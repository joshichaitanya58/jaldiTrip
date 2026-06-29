const logger = require('../utils/logger');

function notFound(req, res) {
    res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
}

function errorHandler(err, req, res, next) {
    const statusCode = err.statusCode || 500;
    logger.error(err.message, {
        method: req.method,
        path: req.originalUrl,
        statusCode
    });

    res.status(statusCode).json({
        message: statusCode === 500 ? 'Internal server error' : err.message
    });
}

module.exports = { notFound, errorHandler };
