const { getPool } = require('../config/db');
const HttpError = require('../utils/httpError');
const mailer = require('../utils/mailer');
const logger = require('../utils/logger');

exports.upgradePremium = async (req, res) => {
    const userId = req.user.id;
    const PREMIUM_COST = 999; // Annual membership cost in INR
    const paymentMethod = req.body.paymentMethod || 'Wallet';

    try {
        // Start transaction
        const pool = getPool();
        const connection = await pool.getConnection();
        try {
            await connection.beginTransaction();

            // Check current membership
            const [userRows] = await connection.query(
                'SELECT membership, email, fullName FROM users WHERE id = ?',
                [userId]
            );

            if (!userRows.length) {
                throw new HttpError(404, 'User not found.');
            }

            const user = userRows[0];
            if (user.membership === 'premium') {
                throw new HttpError(400, 'You are already a Premium member.');
            }

            let newBalance = 0;

            if (paymentMethod === 'Wallet') {
                // Get wallet balance
                let [walletRows] = await connection.query(
                    'SELECT id, balance FROM wallets WHERE user_id = ? FOR UPDATE',
                    [userId]
                );

                let walletId = null;
                let currentBalance = 0;

                if (walletRows.length > 0) {
                    walletId = walletRows[0].id;
                    currentBalance = Number(walletRows[0].balance);
                } else {
                    // Create wallet if it doesn't exist
                    const [walletResult] = await connection.query(
                        'INSERT INTO wallets (user_id, balance, currency) VALUES (?, ?, ?)',
                        [userId, 0, 'INR']
                    );
                    walletId = walletResult.insertId;
                }

                // Check if wallet has sufficient balance
                if (currentBalance < PREMIUM_COST) {
                    throw new HttpError(400, `Insufficient wallet balance. Required: ₹${PREMIUM_COST}, Available: ₹${currentBalance}`);
                }

                // Deduct amount from wallet
                newBalance = currentBalance - PREMIUM_COST;
                await connection.query(
                    'UPDATE wallets SET balance = ? WHERE id = ?',
                    [newBalance, walletId]
                );

                // Record wallet transaction
                await connection.query(
                    'INSERT INTO wallet_transactions (wallet_id, type, amount, description) VALUES (?, ?, ?, ?)',
                    [walletId, 'debit', PREMIUM_COST, 'Premium membership upgrade']
                );
            } else {
                // For UPI and Cards, no wallet deduction. Just fetch current balance to return it safely.
                let [walletRows] = await connection.query(
                    'SELECT balance FROM wallets WHERE user_id = ?',
                    [userId]
                );
                newBalance = walletRows.length > 0 ? Number(walletRows[0].balance) : 0;
            }

            // Update user membership
            await connection.query(
                'UPDATE users SET membership = ?, premium_expires_at = DATE_ADD(NOW(), INTERVAL 365 DAY) WHERE id = ?',
                ['premium', userId]
            );

            // Create notification
            await connection.query(
                'INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)',
                [userId, 'Premium Upgrade Successful', `Congratulations! You are now a JaldiTrip Premium member (Paid via ${paymentMethod}). Enjoy exclusive deals and rewards.`, 'success']
            );

            await connection.commit();

            // Send Premium Upgrade Email
            try {
                const expiresAt = new Date();
                expiresAt.setDate(expiresAt.getDate() + 365);
                mailer.sendPremiumUpgradeEmail(user.email, user.fullName, expiresAt).catch(logger.warn);
            } catch(e) { logger.warn('Failed to send premium upgrade email:', e.message); }

            res.json({
                message: 'Premium upgrade successful!',
                membership: 'premium',
                walletBalance: newBalance,
                amountDeducted: paymentMethod === 'Wallet' ? PREMIUM_COST : 0,
                paymentMethod: paymentMethod
            });
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    } catch (error) {
        console.error('Premium upgrade error:', error);
        if (error instanceof HttpError) {
            return res.status(error.statusCode).json({ message: error.message });
        }
        res.status(500).json({ message: 'Premium upgrade failed: ' + error.message });
    }
};

exports.getUserProfile = async (req, res) => {
    const userId = req.user.id;

    try {
        const pool = getPool();
        const [userRows] = await pool.query(
            'SELECT * FROM users WHERE id = ?',
            [userId]
        );

        if (!userRows.length) {
            throw new HttpError(404, 'User not found.');
        }

        const user = userRows[0];

        let savedPassengers = [];
        try {
            if (user.saved_passengers) {
                savedPassengers = typeof user.saved_passengers === 'string' ? JSON.parse(user.saved_passengers) : user.saved_passengers;
            }
        } catch(e) {}

        // Handle premium expiry check on profile load
        let currentMembership = user.membership || 'normal';
        if (currentMembership === 'premium' && user.premium_expires_at && new Date(user.premium_expires_at) < new Date()) {
            currentMembership = 'normal';
            // Update in background
            getPool()
                .then(p => p.query('UPDATE users SET membership = ?, premium_expires_at = NULL WHERE id = ?', ['normal', userId]))
                .then(() => {
                try {
                    mailer.sendPremiumExpiryEmail(user.email, user.fullName).catch(logger.warn);
                } catch(e) {}
                }).catch(() => {});
        }

        // Get wallet info
        const [walletRows] = await pool.query(
            'SELECT balance, currency FROM wallets WHERE user_id = ?',
            [userId]
        );

        const wallet = walletRows.length > 0 ? walletRows[0] : { balance: 0, currency: 'INR' };

        res.json({
            id: user.id,
            email: user.email,
            fullName: user.fullName,
            phone: user.phone || '',
            role: user.role || 'user',
            membership: currentMembership,
            savedPassengers: savedPassengers,
            wallet: {
                balance: Number(wallet.balance),
                currency: wallet.currency
            },
            joinedAt: user.created_at
        });
    } catch (error) {
        console.error('Get profile error:', error);
        if (error instanceof HttpError) {
            return res.status(error.statusCode).json({ message: error.message });
        }
        res.status(500).json({ message: 'Failed to fetch profile: ' + error.message });
    }
};

exports.updateProfile = async (req, res) => {
    const userId = req.user.id;
    const { fullName, phone, savedPassengers } = req.body;

    const fields = [];
    const params = [];

    if (fullName !== undefined) {
        fields.push('fullName = ?');
        params.push(fullName);
    }

    if (phone !== undefined) {
        fields.push('phone = ?');
        params.push(phone);
    }

    if (savedPassengers !== undefined) {
        fields.push('saved_passengers = ?');
        params.push(JSON.stringify(savedPassengers));
    }

    if (fields.length === 0) {
        throw new HttpError(400, 'At least one field is required to update.');
    }

    try {
        const pool = getPool();
        params.push(userId);
        await pool.query(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, params);

        res.json({ message: 'Profile updated successfully' });
    } catch (error) {
        console.error('Update profile error:', error);
        if (error.code === 'ER_BAD_FIELD_ERROR') {
             return res.status(500).json({ message: 'Database schema update required. Please run: ALTER TABLE users ADD COLUMN saved_passengers JSON;' });
        }
        res.status(500).json({ message: 'Failed to update profile: ' + error.message });
    }
};
