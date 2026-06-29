const BookingModel = require('../models/booking.model');
const HttpError = require('../utils/httpError');
const { getPool } = require('../config/db');
const mailer = require('../utils/mailer');
const logger = require('../utils/logger');



const bookingTypes = new Set(['flights', 'trains', 'buses', 'hotels', 'packages']);

function validateBookingBody(body) {
    if (!bookingTypes.has(body.bookingType)) {
        throw new HttpError(400, 'Unsupported booking type.');
    }

    const details = body.details || {};
    const travelDate = details.departureDate || details.date;
    if (travelDate) {
        const requestedDate = new Date(`${String(travelDate).slice(0, 10)}T00:00:00`);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        if (!Number.isNaN(requestedDate.getTime()) && requestedDate < today) {
            throw new HttpError(400, 'Past travel dates are not allowed.');
        }
    }

    if (Array.isArray(details.passengers)) {
        details.passengers.forEach((passenger, index) => {
            if (!passenger.name || Number(passenger.age) < 1 || Number(passenger.age) > 120) {
                throw new HttpError(400, `Passenger ${index + 1} has invalid details.`);
            }
            if (passenger.gender && !['M', 'F', 'O'].includes(String(passenger.gender).toUpperCase())) {
                throw new HttpError(400, `Passenger ${index + 1} has an invalid gender value.`);
            }
        });
    }
}

exports.createBooking = async (req, res) => {
    validateBookingBody(req.body);
    
    if (req.body.isDraft) {
        const pool = getPool();
        const details = req.body.details || {};
        details.isDraft = true;

        let pnr = '';
        let isUnique = false;
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        while (!isUnique) {
            pnr = 'JT' + Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
            const [existing] = await pool.query('SELECT id FROM bookings WHERE pnr = ?', [pnr]);
            if (!existing.length) {
                isUnique = true;
            }
        }

        const [result] = await pool.query(
            'INSERT INTO bookings (user_id, booking_type, details, status, pnr) VALUES (?, ?, ?, ?, ?)',
            [req.user.id, req.body.bookingType, JSON.stringify(details), 'pending', pnr]
        );
        return res.status(201).json({ message: 'Draft saved successfully', booking: { id: result.insertId, pnr } });
    }

    const booking = await BookingModel.create({
        userId: req.user.id,
        bookingType: req.body.bookingType,
        details: req.body.details
    });

    // After successful booking, check if we should save passengers to user's profile
    if (req.body.details?.passengers?.length > 0) {
        (async () => {
            try {
                const pool = getPool();
                const [userRows] = await pool.query('SELECT saved_passengers FROM users WHERE id = ?', [req.user.id]);
                if (userRows.length > 0) {
                    const saved = userRows[0].saved_passengers ? (typeof userRows[0].saved_passengers === 'string' ? JSON.parse(userRows[0].saved_passengers) : userRows[0].saved_passengers) : [];
                    const savedNames = new Set(saved.map(p => (p.name || '').toLowerCase()));
                    const newPassengers = req.body.details.passengers.filter(p => p.name && !savedNames.has(p.name.toLowerCase()));
                    
                    if (newPassengers.length > 0) {
                        const updatedPassengers = [...saved, ...newPassengers.map(p => ({ name: p.name, age: p.age, gender: p.gender }))];
                        await pool.query('UPDATE users SET saved_passengers = ? WHERE id = ?', [JSON.stringify(updatedPassengers), req.user.id]);
                    }
                }
            } catch (e) { logger.warn('Could not auto-save passengers to profile:', e.message); }
        })();
    }

    res.status(201).json({ message: 'Booking created successfully', booking });
};

exports.myBookings = async (req, res) => {
    const bookings = await BookingModel.findByUser(req.user.id);
    res.json({ bookings });
};

exports.cancelBooking = async (req, res) => {
    const bookingId = req.params.id;
    const userId = req.user.id;

    const pool = getPool();
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        // Check if booking exists and belongs to the user
        const [booking] = await connection.query(
            'SELECT id, status, details FROM bookings WHERE id = ? AND user_id = ? FOR UPDATE',
            [bookingId, userId]
        );
        if (!booking.length) {
            throw new HttpError(404, 'Booking not found or access denied.');
        }

        const currentStatus = booking[0].status.toLowerCase();
        if (currentStatus === 'cancelled' || currentStatus === 'cancel_requested') {
            throw new HttpError(400, 'Booking is already cancelled or cancel requested.');
        }

        // Update booking status
        await connection.query('UPDATE bookings SET status = ? WHERE id = ?', ['cancel_requested', bookingId]);

        // Get payment details to create refund if any
        const [payment] = await connection.query(
            'SELECT id, amount FROM payments WHERE booking_id = ? AND status = ? LIMIT 1',
            [bookingId, 'success']
        );

        let refundAmount = 0;
        let paymentId = null;

        if (payment.length) {
            refundAmount = Number(payment[0].amount);
            paymentId = payment[0].id;
        } else {
            // Fallback: parse amount from booking details
            let details = {};
            try {
                details = typeof booking[0].details === 'string' ? JSON.parse(booking[0].details) : (booking[0].details || {});
            } catch (e) {}
            refundAmount = Number(details.total || details.payableAmount || details.price || 0);
        }

        // Create refund entry
        await connection.query(
            'INSERT INTO refunds (booking_id, payment_id, amount, status, reason) VALUES (?, ?, ?, ?, ?)',
            [bookingId, paymentId, refundAmount, 'requested', 'User initiated cancellation']
        );

        await connection.commit();

        // Send Cancellation Request Email
        const [userRows] = await connection.query('SELECT email, fullName FROM users WHERE id = ?', [userId]);
        if (userRows.length > 0) {
            mailer.sendCancellationRequestEmail(userRows[0].email, userRows[0].fullName, bookingId, refundAmount).catch(logger.warn);
        }

        res.json({
            message: 'Cancellation request created successfully',
            bookingId: bookingId,
            refundStatus: 'requested'
        });
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

exports.getRefundStatus = async (req, res) => {
    const bookingId = req.params.id;
    const userId = req.user.id;

    const pool = getPool();
    // Check if booking exists
    const [booking] = await pool.query('SELECT id FROM bookings WHERE id = ? AND user_id = ?', [bookingId, userId]);
    if (!booking.length) {
        throw new HttpError(404, 'Booking not found.');
    }

    const [refund] = await pool.query('SELECT * FROM refunds WHERE booking_id = ? ORDER BY created_at DESC LIMIT 1', [bookingId]);
    if (!refund.length) {
        return res.json({ status: 'no_refund', message: 'No refund requested for this booking.' });
    }

    res.json({
        status: refund[0].status,
        amount: Number(refund[0].amount),
        createdAt: refund[0].created_at,
        reason: refund[0].reason
    });
};


exports.submitReview = async (req, res) => {
    const bookingId = req.params.id;
    const userId = req.user.id;
    const { rating, comment } = req.body;

    if (!rating || isNaN(rating) || rating < 1 || rating > 5) {
        throw new HttpError(400, 'A valid rating between 1 and 5 is required.');
    }

    const pool = getPool();
    // Check if booking exists, belongs to user and is completed
    const [booking] = await pool.query('SELECT id, status FROM bookings WHERE id = ? AND user_id = ?', [bookingId, userId]);
    if (!booking.length) {
        throw new HttpError(404, 'Booking not found or access denied.');
    }

    if (booking[0].status.toLowerCase() !== 'completed') {
        throw new HttpError(400, 'You can only review trips that have been completed.');
    }

    // Check if the user has already reviewed this booking to prevent duplicates
    const [existing] = await pool.query('SELECT id FROM reviews WHERE booking_id = ? AND user_id = ?', [bookingId, userId]);
    if (existing.length) {
        throw new HttpError(400, 'You have already reviewed this booking.');
    }

    await pool.query(
        'INSERT INTO reviews (user_id, booking_id, rating, comment) VALUES (?, ?, ?, ?)',
        [userId, bookingId, Number(rating), comment || '']
    );

    res.status(201).json({ message: 'Review saved successfully' });
};
