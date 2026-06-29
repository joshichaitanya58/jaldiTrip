const { getPool } = require('../config/db');
const mailer = require('./mailer');
const logger = require('./logger');

const autoCompletePassedBookings = async () => {
    try {
        const pool = getPool();
        const [bookings] = await pool.query(
            "SELECT id, user_id, details FROM bookings WHERE status IN ('pending', 'confirmed')"
        );
        const now = new Date();
        let completedCount = 0;

        for (const b of bookings) {
            let details = {};
            try {
                details = typeof b.details === 'string' ? JSON.parse(b.details) : (b.details || {});
            } catch (e) {
                continue;
            }

            const depDateStr = details.departureDate || details.date;
            if (depDateStr) {
                const depDate = new Date(depDateStr);
                if (!isNaN(depDate.getTime())) {
                    // Check if 30 hours have passed since travel date
                    const targetCompletionTime = new Date(depDate.getTime() + 30 * 60 * 60 * 1000);
                    if (targetCompletionTime <= now) {
                        await pool.query('UPDATE bookings SET status = ? WHERE id = ?', ['completed', b.id]);
                        completedCount++;
                        
                        // Send review request email in the background
                        try {
                            const [userRows] = await pool.query('SELECT email, fullName FROM users WHERE id = ?', [b.user_id]);
                            if (userRows.length && userRows[0].email && typeof mailer.sendReviewRequestEmail === 'function') {
                                const route = details.route || [details.from, details.to].filter(Boolean).join(' -> ') || details.city || details.name || 'your trip';
                                await mailer.sendReviewRequestEmail(userRows[0].email, userRows[0].fullName, { id: b.id, route });
                            }
                        } catch (emailErr) {
                            logger.warn(`Failed to send review email for booking #${b.id}: ${emailErr.message}`);
                        }
                    }
                }
            }
        }
        if (completedCount > 0) {
            logger.info(`Auto-completed ${completedCount} bookings whose departure date was more than 30 hours ago.`);
        }
    } catch (error) {
        logger.error('Error in autoCompletePassedBookings: ' + error.message);
    }
};

module.exports = {
    autoCompletePassedBookings
};
