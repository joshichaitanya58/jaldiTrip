const express = require('express');
const router = express.Router();
const controller = require('../controllers/auth.controller');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth } = require('../middleware/auth');
const { requireFields, validateFieldFormats } = require('../middleware/validate');

router.post('/signup', 
    requireFields(['fullName', 'email', 'phone', 'password', 'otp']), 
    validateFieldFormats({
        email: { isEmail: true },
        phone: { isPhone: true },
        password: { minLength: 6 }
    }),
    asyncHandler(controller.signup)
);

router.post('/login', requireFields(['identifier', 'password', 'otp']), asyncHandler(controller.login));
router.post('/google', requireFields(['credential']), asyncHandler(controller.googleLogin));

router.post('/otp/send', 
    requireFields(['email', 'purpose']), 
    validateFieldFormats({ email: { isEmail: true } }), 
    asyncHandler(controller.sendOtp)
);

router.post('/forgot-password', asyncHandler(controller.forgotPassword));
router.get('/me', requireAuth, asyncHandler(controller.me));
router.get('/config/google', asyncHandler(controller.getGoogleConfig));

module.exports = router;
