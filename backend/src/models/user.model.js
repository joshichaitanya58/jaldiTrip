const bcrypt = require('bcryptjs');
const { getPool } = require('../config/db'); // Corrected import

function normalizeUser(row) {
    if (!row) return null;
    return {
        id: row.id,
        fullName: row.fullName || row.full_name || 'Traveler',
        email: row.email,
        phone: row.phone,
        role: row.role || 'user',
        membership: row.membership || 'normal',
        createdAt: row.created_at
    };
}

async function findRawByIdentifier(identifier) {
    const pool = getPool();
    const [rows] = await pool.query('SELECT * FROM users WHERE email = ? OR phone = ? LIMIT 1', [identifier, identifier]);
    return rows[0];
}

module.exports = {
    async findById(id) {
        const pool = getPool();
        const [rows] = await pool.query('SELECT * FROM users WHERE id = ? LIMIT 1', [id]);
        return normalizeUser(rows[0]);
    },

    async findByIdentifier(identifier) {
        const pool = getPool();
        const row = await findRawByIdentifier(identifier);
        return normalizeUser(row);
    },

    async create({ fullName, email, phone, password }) {
        const pool = getPool();
        const hashedPassword = await bcrypt.hash(password, 10);
        const [result] = await pool.query(
            'INSERT INTO users (fullName, email, phone, password) VALUES (?, ?, ?, ?)',
            [fullName, email, phone, hashedPassword]
        );
        return this.findById(result.insertId);
    },

    async verifyPassword(identifier, password) {
        const pool = getPool();
        const row = await findRawByIdentifier(identifier);
        if (!row) return null;
        const ok = await bcrypt.compare(password, row.password);
        return ok ? normalizeUser(row) : null;
    },

    async list({ limit = 25, offset = 0 } = {}) {
        const pool = getPool();
        const [rows] = await pool.query(
            `SELECT users.id, users.fullName, users.email, users.phone, users.role, users.membership,
                    users.created_at, COUNT(bookings.id) AS totalBookings
             FROM users
             LEFT JOIN bookings ON bookings.user_id = users.id
             GROUP BY users.id
             ORDER BY users.created_at DESC
             LIMIT ? OFFSET ?`,
            [Number(limit), Number(offset)]
        );
        return rows.map(row => ({ ...normalizeUser(row), totalBookings: Number(row.totalBookings || 0) }));
    },

    async count() {
        const pool = getPool();
        const [rows] = await pool.query('SELECT COUNT(*) AS total FROM users');
        return rows[0].total;
    },

    async updateRole(id, role) {
        const pool = getPool();
        const validRoles = ['guest', 'user', 'premium', 'admin'];
        if (!validRoles.includes(role)) {
            throw new Error('Invalid role specified.');
        }

        await pool.query('UPDATE users SET role = ? WHERE id = ?', [role, id]);
        return this.findById(id);
    }
};
