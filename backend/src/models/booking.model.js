const { getPool } = require('../config/db');
const { validateFemaleAdjacency } = require('../services/seatSafety.service');

function parseDetails(details) {
    if (!details) return {};
    if (typeof details === 'object') return details;
    try {
        return JSON.parse(details);
    } catch (error) {
        return {};
    }
}

function normalizeBooking(row) {
    return {
        id: row.id,
        userId: row.user_id,
        fullName: row.fullName,
        email: row.email,
        bookingType: row.booking_type,
        pnr: row.pnr || null,
        status: row.status || 'confirmed',
        details: parseDetails(row.details),
        createdAt: row.created_at
    };
}

module.exports = {
    async create({ userId, bookingType, details }) {
        const pool = getPool();
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            const [existingRows] = await connection.query(
                `SELECT id, status, details
                 FROM bookings
                 WHERE booking_type = ? AND status IN ('pending', 'confirmed')`,
                [bookingType]
            );
            validateFemaleAdjacency({ type: bookingType, details, existingRows });

            // Generate unique PNR
            let pnr = '';
            let isUnique = false;
            const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
            while (!isUnique) {
                pnr = 'JT' + Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
                const [existing] = await connection.query('SELECT id FROM bookings WHERE pnr = ?', [pnr]);
                if (!existing.length) {
                    isUnique = true;
                }
            }

            const [result] = await connection.query(
                'INSERT INTO bookings (user_id, booking_type, status, details, pnr) VALUES (?, ?, ?, ?, ?)',
                [userId, bookingType, 'pending', JSON.stringify(details), pnr]
            );

            if (Array.isArray(details?.passengers) && details.passengers.length) {
                const values = details.passengers.map(passenger => [
                    result.insertId,
                    passenger.name,
                    Number(passenger.age || 0),
                    passenger.gender || null,
                    passenger.seat || null,
                    passenger.documentNo || null
                ]);

                await connection.query(
                    'INSERT INTO passengers (booking_id, full_name, age, gender, seat_no, document_no) VALUES ?',
                    [values]
                );
            }

            await connection.commit();
            return { id: result.insertId, userId, bookingType, status: 'pending', details, pnr };
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    },

    async findByUser(userId) {
        const pool = getPool();
        const [rows] = await pool.query(
            'SELECT * FROM bookings WHERE user_id = ? ORDER BY created_at DESC',
            [userId]
        );
        return rows.map(normalizeBooking);
    },

    async list({ limit = 50, offset = 0 } = {}) {
        const pool = getPool();
        const [rows] = await pool.query(
            `SELECT bookings.*, users.fullName, users.email
             FROM bookings
             LEFT JOIN users ON users.id = bookings.user_id
             ORDER BY bookings.created_at DESC
             LIMIT ? OFFSET ?`,
            [Number(limit), Number(offset)]
        );
        return rows.map(normalizeBooking);
    },

    async count() {
        const pool = getPool();
        const [rows] = await pool.query('SELECT COUNT(*) AS total FROM bookings');
        return rows[0].total;
    },

    async revenueEstimate() {
        const pool = getPool();
        const [rows] = await pool.query(`
            SELECT SUM(COALESCE(
                CAST(JSON_UNQUOTE(JSON_EXTRACT(details, '$.total')) AS DECIMAL(10,2)),
                CAST(JSON_UNQUOTE(JSON_EXTRACT(details, '$.price')) AS DECIMAL(10,2)),
                CAST(JSON_UNQUOTE(JSON_EXTRACT(details, '$.fare')) AS DECIMAL(10,2)),
                0
            )) AS total_revenue
            FROM bookings
        `);
        return Number(rows[0].total_revenue || 0);
    },

    async updateStatus(id, status) {
        const pool = getPool();
        const validStatuses = ['pending', 'confirmed', 'cancel_requested', 'cancelled', 'completed'];
        if (!validStatuses.includes(status)) {
            throw new Error('Invalid booking status specified.');
        }

        const [result] = await pool.query('UPDATE bookings SET status = ? WHERE id = ?', [status, id]);
        if (result.affectedRows === 0) {
            throw new Error('Booking not found.');
        }

        const [rows] = await pool.query(
            `SELECT bookings.*, users.fullName, users.email
             FROM bookings
             LEFT JOIN users ON users.id = bookings.user_id
             WHERE bookings.id = ?
             LIMIT 1`,
            [id]
        );

        if (!rows[0]) {
            throw new Error('Booking not found after update.');
        }

        return normalizeBooking(rows[0]);
    }
};
