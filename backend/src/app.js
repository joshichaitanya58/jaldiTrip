const express = require('express');
const path = require('path');
const logger = require('./utils/logger');
const { securityHeaders, rateLimit } = require('./middleware/security');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();
const frontendPath = path.join(__dirname, '../../frontend');

app.use(securityHeaders);
app.use(rateLimit);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

app.use((req, res, next) => {
    logger.info(`${req.method} ${req.originalUrl}`);
    next();
});

app.use(express.static(frontendPath));

app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/search', require('./routes/search.routes'));
app.use('/api/bookings', require('./routes/booking.routes'));
app.use('/api/payments', require('./routes/payment.routes'));
app.use('/api/dashboard', require('./routes/dashboard.routes'));
app.use('/api/admin', require('./routes/admin.routes'));
app.use('/api/user', require('./routes/user.routes'));

app.get('/', (req, res) => {
    res.sendFile(path.join(frontendPath, 'index.html'));
});

app.use(notFound);
app.use(errorHandler);

// Start background worker to auto-complete passed bookings every 5 minutes
const { autoCompletePassedBookings } = require('./utils/bookingHelper');
autoCompletePassedBookings(); // Run once at startup
const timer = setInterval(autoCompletePassedBookings, 5 * 60 * 1000);
if (timer && typeof timer.unref === 'function') {
    timer.unref();
}

module.exports = app;
