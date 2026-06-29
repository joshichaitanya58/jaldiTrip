const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { OAuth2Client } = require('google-auth-library');
const UserModel = require('../models/user.model');
const HttpError = require('../utils/httpError');
const { getPool } = require('../config/db');
const mailer = require('../utils/mailer');
const logger = require('../utils/logger');

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

function signToken(user) {
    return jwt.sign(
        { id: user.id, role: user.role || 'user', membership: user.membership || 'normal' },
        process.env.JWT_SECRET || 'change-this-secret',
        { expiresIn: process.env.JWT_EXPIRES_IN || '1d' }
    );
}

exports.signup = async (req, res) => {
    const { fullName, email, phone, password, otp } = req.body;
    if (!otp) {
        throw new HttpError(400, 'OTP is required for registration.');
    }

    // Verify OTP against the database
    const pool = getPool();
    const [otpRows] = await pool.query(
        'SELECT * FROM otps WHERE identifier = ? AND purpose = ? AND is_used = 0 AND expires_at > NOW() ORDER BY created_at DESC LIMIT 1',
        [email, 'signup']
    );

    if (!otpRows.length) {
        throw new HttpError(400, 'No active OTP found or OTP has expired. Please request a new one.');
    }

    const match = await bcrypt.compare(otp, otpRows[0].otp_hash);
    if (!match) {
        throw new HttpError(400, 'Invalid OTP code. Please check and try again.');
    }

    const existing = await UserModel.findByIdentifier(email);
    if (existing) {
        throw new HttpError(409, 'A user already exists with this email.');
    }

    const user = await UserModel.create({ fullName, email, phone, password });
    
    // Auto-create wallet for new user with welcome bonus
    // const pool = await getPool(); // Pool is already available
    try {
        const [walletResult] = await pool.query('INSERT INTO wallets (user_id, balance, currency) VALUES (?, 500.00, "INR")', [user.id]);
        await pool.query('INSERT INTO wallet_transactions (wallet_id, type, amount, description) VALUES (?, "credit", 500.00, "Sign-up Welcome Bonus")', [walletResult.insertId]);
        logger.info(`Auto-created wallet for user #${user.id} with welcome bonus.`);
    } catch (e) {
        logger.warn('Failed to auto-create wallet:', e.message);
    }

    // Mark OTP as used in the database
    await pool.query('UPDATE otps SET is_used = 1 WHERE id = ?', [otpRows[0].id]);

    res.status(201).json({ message: 'Signup successful', user, token: signToken(user) });
};

exports.login = async (req, res) => {
    const { identifier, password, otp } = req.body;
    const pool = getPool();

    // Normal Password Login check
    const user = await UserModel.verifyPassword(identifier, password);
    if (!user) {
        // Even if user not found, we need to check OTP to prevent user enumeration
        throw new HttpError(401, 'Invalid credentials.');
    }

    // Verify OTP check
    const [otpRows] = await pool.query(
        'SELECT * FROM otps WHERE identifier = ? AND purpose = ? AND is_used = 0 AND expires_at > NOW() ORDER BY created_at DESC LIMIT 1',
        [identifier, 'login']
    );

    if (!otpRows.length) {
        throw new HttpError(400, 'No active OTP found or OTP has expired.');
    }

    const match = await bcrypt.compare(otp, otpRows[0].otp_hash);
    if (!match) {
        throw new HttpError(400, 'Invalid OTP code.');
    }

    await pool.query('UPDATE otps SET is_used = 1 WHERE id = ?', [otpRows[0].id]);

    res.json({ message: 'Login successful', user, token: signToken(user) });
};

exports.googleLogin = async (req, res) => {
    const { credential } = req.body;
    if (!credential) {
        throw new HttpError(400, 'Google credential is required.');
    }

    // Verify Google Token securely
    const ticket = await googleClient.verifyIdToken({
        idToken: credential,
        audience: process.env.GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    const googleEmail = payload.email;
    const googleName = payload.name;

    let user = await UserModel.findByIdentifier(googleEmail);
    if (!user) {
        user = await UserModel.create({
            fullName: googleName,
            email: googleEmail,
            phone: `google-${Date.now()}`,
            password: `Google-${Date.now()}-${Math.random().toString(36).slice(-8)}`
        });
        
        // Auto-create wallet for Google users
        const pool = getPool();
        try {
            const [walletResult] = await pool.query('INSERT INTO wallets (user_id, balance, currency) VALUES (?, 500.00, "INR")', [user.id]);
            await pool.query('INSERT INTO wallet_transactions (wallet_id, type, amount, description) VALUES (?, "credit", 500.00, "Google Sign-up Welcome Bonus")', [walletResult.insertId]);
        } catch (e) {
            logger.warn('Failed to create wallet for Google user:', e.message);
        }
    }

    res.json({ message: 'Google login successful', user, token: signToken(user) });
};

exports.sendOtp = async (req, res) => {
    const { email, purpose } = req.body;
    const pool = getPool();

    if (!email) {
        throw new HttpError(400, 'Email address is required.');
    }

    const validPurposes = ['signup', 'login', 'forgot_password'];
    if (!purpose || !validPurposes.includes(purpose)) {
        throw new HttpError(400, 'Invalid purpose specified for OTP.');
    }

    // Additional check for login and forgot_password to ensure user exists
    if (purpose === 'login' || purpose === 'forgot_password') {
        const user = await UserModel.findByIdentifier(email);
        if (!user) {
            throw new HttpError(404, 'No account registered with this email.');
        }
    }

    // Generate random 6-digit OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const otpHash = await bcrypt.hash(otp, 10);
    const expiresAt = Date.now() + 5 * 60 * 1000; // 5 minutes validity
    const expiresAtSQL = new Date(expiresAt).toISOString().slice(0, 19).replace('T', ' ');

    // Invalidate previous OTPs for the same purpose
    await pool.query('UPDATE otps SET is_used = 1 WHERE identifier = ? AND purpose = ?', [email, purpose]);

    // Store new OTP in the database
    await pool.query('INSERT INTO otps (identifier, otp_hash, purpose, expires_at) VALUES (?, ?, ?, ?)', [email, otpHash, purpose, expiresAtSQL]);
    
    // Send email using mailer utility
    await mailer.sendOtpEmail(email, otp);

    const payload = { message: 'OTP sent successfully.' };
    
    // Fallback: Expose the OTP in response in dev/test mode if SMTP settings are missing
    if (!process.env.SMTP_HOST || process.env.NODE_ENV === 'test') {
        payload.demoOtp = otp;
    }

    res.json(payload);
};

exports.forgotPassword = async (req, res) => {
    const { identifier, otp, newPassword } = req.body;
    if (!identifier || !otp) {
        throw new HttpError(400, 'Valid identifier and OTP are required.');
    }

    // Verify OTP in Database
    const pool = getPool();
    const [otpRows] = await pool.query(
        'SELECT * FROM otps WHERE identifier = ? AND purpose = ? AND is_used = 0 AND expires_at > NOW() ORDER BY created_at DESC LIMIT 1',
        [identifier, 'forgot_password']
    );

    if (!otpRows.length) {
        throw new HttpError(400, 'No active OTP found or OTP has expired.');
    }

    const match = await bcrypt.compare(otp, otpRows[0].otp_hash);
    if (!match) {
        throw new HttpError(400, 'Invalid OTP code.');
    }

    // Optional: Reset password if newPassword is provided
    if (newPassword) {
        const pool = getPool();
        const hashedPassword = await bcrypt.hash(newPassword, 10);
        await pool.query('UPDATE users SET password = ? WHERE email = ? OR phone = ?', [hashedPassword, identifier, identifier]);
        return res.json({ message: 'Password has been reset successfully.' });
    }

    await pool.query('UPDATE otps SET is_used = 1 WHERE id = ?', [otpRows[0].id]);

    res.json({ message: 'OTP verified successfully. You can now reset your password.' });
};

exports.me = async (req, res) => {
    res.json({ user: req.user });
};

exports.getGoogleConfig = async (req, res) => {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
        return res.status(400).json({ 
            error: 'Google OAuth not configured. Set GOOGLE_CLIENT_ID in .env' 
        });
    }
    res.json({ clientId });
};
