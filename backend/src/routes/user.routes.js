const express = require('express');
const router = express.Router();
const controller = require('../controllers/user.controller');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth } = require('../middleware/auth');

// All user routes require authentication
router.use(requireAuth);

router.get('/profile', asyncHandler(controller.getUserProfile));
router.put('/profile', asyncHandler(controller.updateProfile));
router.post('/premium/upgrade', asyncHandler(controller.upgradePremium));

module.exports = router;
