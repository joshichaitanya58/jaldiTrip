const { getPool } = require('../config/db');
const mailer = require('../utils/mailer');
const logger = require('../utils/logger');



exports.userDashboard = async (req, res) => {
    const pool = getPool();
    try {
        const userId = req.user.id;

        // Fetch Real Bookings from DB
        const [bookingRows] = await pool.query('SELECT * FROM bookings WHERE user_id = ? ORDER BY created_at DESC', [userId]);
        
        const now = new Date();
        const parsedBookings = bookingRows.map(b => {
            let details = {};
            try {
                details = typeof b.details === 'string' ? JSON.parse(b.details) : (b.details || {});
            } catch (error) {
                details = {};
            }

            let currentStatus = b.status || '';
            
            // Map pending drafts to 'draft' status for the frontend
            if (details.isDraft && currentStatus.toLowerCase() === 'pending') {
                currentStatus = 'draft';
            }

            // Auto-complete trips 30 hours after their travel date/time
            if (['pending', 'confirmed'].includes(currentStatus.toLowerCase())) {
                const depDateStr = details.departureDate || details.date;
                if (depDateStr) {
                    const depDate = new Date(depDateStr);
                    if (!isNaN(depDate.getTime()) && new Date(depDate.getTime() + 30 * 60 * 60 * 1000) <= now) {
                        currentStatus = 'completed';
                        // Update status in the background
                        const bgPool = getPool();
                        bgPool.query('UPDATE bookings SET status = ? WHERE id = ?', ['completed', b.id])
                        .then(async () => {
                            try {
                                const pool = getPool();
                                const [userRows] = await pool.query('SELECT email, fullName FROM users WHERE id = ?', [userId]);
                                if (userRows.length && userRows[0].email && typeof mailer.sendReviewRequestEmail === 'function') {
                                    const route = details.route || [details.from, details.to].filter(Boolean).join(' -> ') || details.city || details.name || 'your trip';
                                    await mailer.sendReviewRequestEmail(userRows[0].email, userRows[0].fullName, { id: b.id, route });
                                }
                            } catch (e) {}
                        }).catch(() => {});
                    }
                }
            }

            return {
                id: String(b.id),
                bookingType: b.booking_type,
                status: currentStatus,
                details,
                createdAt: b.created_at,
                pnr: b.pnr || null
            };
        });

        // Identify Upcoming Trips automatically based on travel date
        const upcomingTrips = parsedBookings.filter(b => {
            const statusLow = (b.status || '').toLowerCase();
            if (['cancelled', 'completed', 'draft'].includes(statusLow)) return false;
            if (statusLow === 'pending') return true;
            const depDateStr = b.details.departureDate || b.details.date;
            if (!depDateStr) return false;
            return new Date(depDateStr) >= now;
        });

        const bookingHistory = parsedBookings.filter(b => !['pending', 'draft'].includes((b.status || '').toLowerCase()));
        
        const tripDrafts = parsedBookings.filter(b => {
            if ((b.status || '').toLowerCase() !== 'draft') return false;
            const draftAge = now - new Date(b.createdAt);
            if (draftAge > 60 * 60 * 1000) {
                // Expire 1-hour old drafts in the background
                const bgPool = getPool();
                bgPool.query('UPDATE bookings SET status = ? WHERE id = ?', ['cancelled', b.id]).catch(() => {});
                return false;
            }
            return true;
        });

        // Fetch Real Wallet Balance & Transactions
        let wallet = { id: null, balance: 0, currency: 'INR' };
        try {
            const [walletRows] = await pool.query('SELECT id, balance, currency FROM wallets WHERE user_id = ?', [userId]);
            if (walletRows.length > 0) wallet = walletRows[0];
        } catch (e) {
            console.warn('Wallet table not found or query failed. Using default 0 balance.');
        }
        
        let walletTransactions = [];
        if (wallet.id) {
            try {
                const [txRows] = await pool.query('SELECT type, amount, description, created_at FROM wallet_transactions WHERE wallet_id = ? ORDER BY created_at DESC LIMIT 10', [wallet.id]);
                walletTransactions = txRows;
            } catch (e) {
                console.warn('Wallet transactions query failed.');
            }
        }

        // Fetch Real Notifications
        let notificationRows = [];
        try {
            const [nRows] = await pool.query('SELECT title, message, type, is_read, created_at FROM notifications WHERE user_id = ? OR user_id IS NULL ORDER BY created_at DESC LIMIT 10', [userId]);
            notificationRows = nRows;
        } catch (e) {
            console.warn('Notifications table not found. Returning empty notifications.');
        }

        // Fetch Recent Searches
        let recentSearches = [];
        try {
            const [searchRows] = await pool.query(`
                SELECT search_type, search_query FROM user_searches WHERE user_id = ? GROUP BY search_type, search_query ORDER BY MAX(created_at) DESC LIMIT 5
            `, [userId]);
            recentSearches = searchRows.map(r => ({ type: r.search_type, query: (typeof r.search_query === 'string' ? JSON.parse(r.search_query) : r.search_query) }));
        } catch(e) { logger.warn('Failed to fetch recent searches:', e.message); }

        // Check and update Premium Expiry
        let currentMembership = req.user.membership || 'normal';
        let premiumExpiresAt = null;
        try {
            const [uRows] = await pool.query('SELECT membership, premium_expires_at FROM users WHERE id = ?', [userId]);
            if (uRows.length > 0) {
                currentMembership = uRows[0].membership;
                premiumExpiresAt = uRows[0].premium_expires_at;
                if (currentMembership === 'premium' && premiumExpiresAt && new Date(premiumExpiresAt) < new Date()) {
                    currentMembership = 'normal';
                    premiumExpiresAt = null;
                    const bgPool = getPool();
                    bgPool.query('UPDATE users SET membership = ?, premium_expires_at = NULL WHERE id = ?', ['normal', userId]).then(() => {
                        try {
                            mailer.sendPremiumExpiryEmail(req.user.email, req.user.fullName).catch(logger.warn);
                        } catch(e) {}
                    }).catch(() => {});
                }
            }
        } catch(e) {}

        const premiumFeatures = currentMembership === 'premium' || req.user.role === 'premium'
            ? { prioritySupport: true, earlyAccessDeals: true, loyaltyPoints: Math.floor(Number(wallet.balance) * 0.1) || 1840, exclusiveDiscounts: [], expiresAt: premiumExpiresAt }
            : {};

        // Fetch User's Support Tickets
        let userTickets = [];
        try {
            const [tRows] = await pool.query('SELECT id, subject, message, priority, status, created_at FROM support_tickets WHERE user_id = ? ORDER BY created_at DESC', [userId]);
            userTickets = tRows;
        } catch(e) {}

        // Fetch Active Offers
        let activeOffers = [];
        try {
            const currentRole = req.user.role || 'user';
            const [offerRows] = await pool.query(`
                SELECT id, title, code, discount_type, discount_value, target_role, starts_at, ends_at 
                FROM offers 
                WHERE is_active = 1 
                  AND (target_role = 'all' OR target_role = ? OR target_role = ?)
                  AND (starts_at IS NULL OR starts_at <= NOW()) 
                  AND (ends_at IS NULL OR ends_at >= NOW())
                ORDER BY created_at DESC
            `, [currentMembership, currentRole]);
            activeOffers = offerRows;
        } catch (e) {
            console.warn('Offers query failed.', e.message);
        }

        res.json({
            welcome: `Welcome back, ${req.user.fullName}`,
            role: req.user.role || 'user',
            membership: currentMembership,
            recentSearches: recentSearches,
            savedDestinations: [], // Can be populated from a wishlist table in future
            upcomingTrips: upcomingTrips,
            bookingHistory: bookingHistory,
            tripDrafts: tripDrafts,
            wallet: { balance: Number(wallet.balance), currency: wallet.currency, transactions: walletTransactions },
            rewards: { points: premiumFeatures.loyaltyPoints || 250 },
            offers: activeOffers,
            notifications: notificationRows.length > 0 ? notificationRows : [
                { title: 'Welcome to JaldiTrip', message: 'Your booking updates, wallet transactions, and reminders will appear here.' }
            ],
            supportTickets: userTickets,
            travelAssistant: {
                suggestions: ['Try a package for Goa to save on hotel + flight.', 'Set price alerts for your next flight.']
            },
            premium: premiumFeatures
        });
    } catch (error) {
        console.error('Dashboard Error:', error);
        res.status(500).json({ message: 'Error loading dashboard data' });
    }
};

exports.createTicket = async (req, res) => {
    const { subject, message, priority = 'normal' } = req.body;
    const userId = req.user.id;

    const HttpError = require('../utils/httpError');
    if (!subject || !message) {
        throw new HttpError(400, 'Subject and message are required.');
    }

    const pool = getPool();
    const [result] = await pool.query(
        'INSERT INTO support_tickets (user_id, subject, message, priority) VALUES (?, ?, ?, ?)',
        [userId, subject, message, priority]
    );

    res.status(201).json({
        message: 'Support ticket created successfully',
        ticketId: result.insertId
    });
};
