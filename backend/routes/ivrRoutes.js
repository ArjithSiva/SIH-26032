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
const { validate } = require('../middleware/validate');
const { createBookingBody } = require('../validators/schemas');

const router = express.Router();

router.get('/prompts', getAllPrompts);
router.get('/prompt/:step', getPrompt);
router.post('/translate', translateArbitraryText);
router.post('/speak', speak);

// IVR simulator booking/status endpoints: require the 10-min scoped
// role:'ivr_session' token issued by GET /api/auth/farmer/lookup.
router.post('/bookings', requireAuth(['ivr_session']), validate({ body: createBookingBody }), ivrCreateBooking);
router.get('/bookings/farmer/:farmerId', requireAuth(['ivr_session']), ivrGetBookingsForFarmer);
router.get('/bookings/token/:token', requireAuth(['ivr_session']), ivrGetBookingByToken);

module.exports = router;
