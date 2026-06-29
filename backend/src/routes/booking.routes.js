const express = require('express');
const router = express.Router();
const controller = require('../controllers/booking.controller');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth } = require('../middleware/auth');
const { requireFields } = require('../middleware/validate');

router.use(requireAuth);
router.get('/', asyncHandler(controller.myBookings));
router.post('/', requireFields(['bookingType', 'details']), asyncHandler(controller.createBooking));
router.post('/:id/cancel', asyncHandler(controller.cancelBooking));
router.get('/:id/refund', asyncHandler(controller.getRefundStatus));
router.post('/:id/review', asyncHandler(controller.submitReview));

module.exports = router;
