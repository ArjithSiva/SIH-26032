const express = require('express');
const {
  getPrompt,
  getAllPrompts,
  translateArbitraryText,
  speak,
  ivrCreateBooking,
  ivrGetBookingsForFarmer,
  ivrGetBookingByToken,
} = require('../controllers/ivrController');
const { requireAuth } = require('../middleware/auth');
const { speechLimiter } = require('../middleware/rateLimit');
const { validate } = require('../middleware/validate');
const { createBookingBody } = require('../validators/schemas');

const router = express.Router();

router.get('/prompts', getAllPrompts);
router.get('/prompt/:step', getPrompt);
// Public for the phone-menu demo, so capped per address and per text length.
const shortText = (req, res, next) => (String(req.body?.text || '').length > 2000
  ? res.status(400).json({ message: 'Text is too long' })
  : next());
router.post('/translate', speechLimiter, shortText, translateArbitraryText);
router.post('/speak', speechLimiter, shortText, speak);

// IVR simulator booking/status endpoints: require the 10-min scoped
// role:'ivr_session' token issued by GET /api/auth/farmer/lookup.
router.post('/bookings', requireAuth(['ivr_session']), validate({ body: createBookingBody }), ivrCreateBooking);
router.get('/bookings/farmer/:farmerId', requireAuth(['ivr_session']), ivrGetBookingsForFarmer);
router.get('/bookings/token/:token', requireAuth(['ivr_session']), ivrGetBookingByToken);

module.exports = router;
