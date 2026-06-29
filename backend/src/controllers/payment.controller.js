const { getPool } = require('../config/db');
const HttpError = require('../utils/httpError');
const logger = require('../utils/logger');
const mailer = require('../utils/mailer');



exports.createPayment = async (req, res) => {
    const { bookingId, amount, method, walletUsed = 0 } = req.body;
    const userId = req.user.id;
    const payableAmount = Number(amount);
    const walletAmount = Number(walletUsed || 0);
    const invoiceNo = `INV-${Date.now()}-${userId}`;
    const transactionId = `JTXN-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`;
    const pool = getPool();
    const connection = await pool.getConnection();

    try {
        if (!Number.isFinite(payableAmount) || payableAmount < 0) {
            throw new HttpError(400, 'Valid payment amount is required.');
        }

        await connection.beginTransaction();

        const [bookingRows] = await connection.query(
            'SELECT id, status, booking_type, details, created_at FROM bookings WHERE id = ? AND user_id = ? LIMIT 1',
            [bookingId, userId]
        );

        if (!bookingRows.length) {
            throw new HttpError(404, 'Booking not found for this user.');
        }

        if (bookingRows[0].status === 'pending') {
            const draftAge = new Date() - new Date(bookingRows[0].created_at);
            if (draftAge > 60 * 60 * 1000) {
                throw new HttpError(400, 'This draft has expired after 1 hour. The seats have been released. Please search and book again.');
            }
        }

        const [userRows] = await connection.query('SELECT email, fullName FROM users WHERE id = ?', [userId]);
        const user = userRows[0];

        if (walletAmount > 0) {
            const [walletRows] = await connection.query(
                'SELECT id, balance FROM wallets WHERE user_id = ? FOR UPDATE',
                [userId]
            );

            if (!walletRows.length || Number(walletRows[0].balance) < walletAmount) {
                throw new HttpError(400, 'Wallet balance is not sufficient.');
            }

            await connection.query('UPDATE wallets SET balance = balance - ? WHERE id = ?', [walletAmount, walletRows[0].id]);
            await connection.query(
                'INSERT INTO wallet_transactions (wallet_id, type, amount, description) VALUES (?, ?, ?, ?)',
                [walletRows[0].id, 'debit', walletAmount, `Used for Booking #${bookingId}`]
            );
        }

        const [result] = await connection.query(
            `INSERT INTO payments (user_id, booking_id, amount, method, status, transaction_id, invoice_no)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [userId, bookingId, payableAmount, method, 'success', transactionId, invoiceNo]
        );

        await connection.query('UPDATE bookings SET status = ? WHERE id = ?', ['confirmed', bookingId]);
        await connection.commit();

        // Send Invoice and Booking Confirmation Emails
        if (user && user.email) {
            try {
                if (typeof mailer.sendInvoiceEmail === 'function') {
                    await mailer.sendInvoiceEmail(user.email, user.fullName, payableAmount, walletAmount, method, invoiceNo, transactionId, bookingId);
                }
                if (typeof mailer.sendBookingConfirmationEmail === 'function') {
                    let parsedDetails = {};
                    try {
                        parsedDetails = typeof bookingRows[0].details === 'string' ? JSON.parse(bookingRows[0].details) : (bookingRows[0].details || {});
                    } catch (e) {}
                    
                    await mailer.sendBookingConfirmationEmail(user.email, user.fullName, {
                        id: bookingId,
                        type: bookingRows[0].booking_type,
                        details: parsedDetails,
                        amount: payableAmount,
                        transactionId
                    });
                }
            } catch (emailError) {
                logger.warn('Failed to send booking emails:', emailError.message);
            }
        }

        res.status(201).json({
            message: 'Payment successful',
            paymentId: result.insertId,
            invoice: { invoiceNo, transactionId, status: 'generated' }
        });
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

exports.addMoneyToWallet = async (req, res) => {
    const { amount } = req.body;
    const userId = req.user.id;
    const parsedAmount = Number(amount);

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
        throw new HttpError(400, 'Valid amount is required.');
    }

    const pool = getPool();
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        
        // Fetch user info for sending the email
        const [userRows] = await connection.query('SELECT email, fullName FROM users WHERE id = ?', [userId]);
        const user = userRows[0];

        let [walletRows] = await connection.query('SELECT id FROM wallets WHERE user_id = ? FOR UPDATE', [userId]);
        let walletId;

        if (!walletRows.length) {
            const [insertRes] = await connection.query('INSERT INTO wallets (user_id, balance, currency) VALUES (?, ?, "INR")', [userId, parsedAmount]);
            walletId = insertRes.insertId;
        } else {
            walletId = walletRows[0].id;
            await connection.query('UPDATE wallets SET balance = balance + ? WHERE id = ?', [parsedAmount, walletId]);
        }

        await connection.query(
            'INSERT INTO wallet_transactions (wallet_id, type, amount, description) VALUES (?, ?, ?, ?)',
            [walletId, 'credit', parsedAmount, 'Added money to wallet']
        );

        await connection.commit();

        // Send Confirmation Email
        if (user && user.email) {
            try {
                if (typeof mailer.sendWalletTopupEmail === 'function') {
                    await mailer.sendWalletTopupEmail(user.email, user.fullName, parsedAmount);
                }
            } catch (emailError) {
                logger.warn('Failed to send wallet confirmation email:', emailError.message);
            }
        }

        res.status(200).json({ message: 'Money added successfully.', balance: parsedAmount });
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

exports.getUpiConfig = async (req, res) => {
    res.json({ upiId: (process.env.MERCHANT_UPI_ID || 'jalditrip@upi').trim() });
};
