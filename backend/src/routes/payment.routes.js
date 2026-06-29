const express = require('express');
const router = express.Router();
const controller = require('../controllers/payment.controller');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth } = require('../middleware/auth');
const { requireFields } = require('../middleware/validate');

router.post('/', requireAuth, requireFields(['bookingId', 'amount', 'method']), asyncHandler(controller.createPayment));
router.post('/wallet/add', requireAuth, asyncHandler(controller.addMoneyToWallet));
router.get('/config/upi', asyncHandler(controller.getUpiConfig));

module.exports = router;
