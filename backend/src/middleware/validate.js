const HttpError = require('../utils/httpError');

function requireFields(fields) {
    return function validateBody(req, res, next) {
        const missing = fields.filter(field => !req.body || req.body[field] === undefined || req.body[field] === '');
        if (missing.length) {
            return next(new HttpError(400, `Missing required fields: ${missing.join(', ')}`));
        }
        next();
    };
}

function validateFieldFormats(validations) {
    return function checkFormats(req, res, next) {
        if (!req.body) return next();

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        const phoneRegex = /^\+?[0-9\s-]{10,15}$/;

        for (const [field, rules] of Object.entries(validations)) {
            const val = req.body[field];
            if (val === undefined || val === '') continue;

            if (rules.isEmail && !emailRegex.test(val)) {
                return next(new HttpError(400, `Field '${field}' must be a valid email address.`));
            }

            if (rules.isPhone && !phoneRegex.test(val)) {
                return next(new HttpError(400, `Field '${field}' must be a valid phone number (10 to 15 digits).`));
            }

            if (rules.minLength && String(val).length < rules.minLength) {
                return next(new HttpError(400, `Field '${field}' must be at least ${rules.minLength} characters long.`));
            }
        }
        next();
    };
}

module.exports = { requireFields, validateFieldFormats };
