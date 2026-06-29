const jwt = require('jsonwebtoken');
const UserModel = require('../models/user.model');
const HttpError = require('../utils/httpError');

async function requireAuth(req, res, next) {
    try {
        const authHeader = req.headers.authorization || '';
        const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

        if (!token) {
            throw new HttpError(401, 'Authentication token required.');
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'change-this-secret');
        const user = await UserModel.findById(decoded.id);

        if (!user) {
            throw new HttpError(401, 'User session is no longer valid.');
        }

        req.user = user;
        next();
    } catch (error) {
        next(error.statusCode ? error : new HttpError(401, 'Invalid or expired token.'));
    }
}

async function optionalAuth(req, res, next) {
    try {
        const authHeader = req.headers.authorization || '';
        const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

        if (token) {
            const decoded = jwt.verify(token, process.env.JWT_SECRET || 'change-this-secret');
            const user = await UserModel.findById(decoded.id);
            if (user) {
                req.user = user;
            }
        }
    } catch (error) {
        // Silently consume errors since auth is optional
    }
    next();
}

function allowRoles(...roles) {
    return function roleGuard(req, res, next) {
        if (!req.user || !roles.includes(req.user.role || 'user')) {
            return next(new HttpError(403, 'You do not have permission to access this resource.'));
        }
        next();
    };
}

module.exports = { requireAuth, optionalAuth, allowRoles };
