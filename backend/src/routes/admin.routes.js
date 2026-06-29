const express = require('express');
const router = express.Router();
const controller = require('../controllers/admin.controller');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth, allowRoles } = require('../middleware/auth');

router.use(requireAuth, allowRoles('admin'));
router.get('/analytics', asyncHandler(controller.analytics));
router.get('/operations', asyncHandler(controller.operations));
router.get('/users', asyncHandler(controller.users));
router.get('/bookings', asyncHandler(controller.bookings));
router.get('/bookings/track/:pnr', asyncHandler(controller.trackBookingByPnr));
router.put('/users/:id/role', asyncHandler(controller.updateUserRole));
router.put('/bookings/:id/status', asyncHandler(controller.updateBookingStatus));
router.post('/offers', asyncHandler(controller.createOffer));
router.put('/offers/:id/status', asyncHandler(controller.updateOfferStatus));
router.put('/refunds/:id/status', asyncHandler(controller.updateRefundStatus));
router.put('/support/:id', asyncHandler(controller.updateSupportTicket));
router.post('/notify', asyncHandler(controller.sendGlobalNotification));

module.exports = router;
