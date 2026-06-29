const express = require('express');
const router = express.Router();
const controller = require('../controllers/search.controller');
const asyncHandler = require('../utils/asyncHandler');
const { optionalAuth } = require('../middleware/auth');

router.use(optionalAuth);

router.get('/ai/recommendations', asyncHandler(controller.aiRecommendations));
router.post('/ai/chat', asyncHandler(controller.aiChat));
router.get('/seats', asyncHandler(controller.seats));
router.get('/cities', asyncHandler(controller.cities));
router.get('/:type', asyncHandler(controller.search));

module.exports = router;
