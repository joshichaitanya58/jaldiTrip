const express = require('express');
const router = express.Router();
const controller = require('../controllers/dashboard.controller');
const asyncHandler = require('../utils/asyncHandler');
const { requireAuth } = require('../middleware/auth');

router.get('/me', requireAuth, asyncHandler(controller.userDashboard));
router.post('/tickets', requireAuth, asyncHandler(controller.createTicket));

module.exports = router;
