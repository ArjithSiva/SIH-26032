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
const { validate } = require('../middleware/validate');
const { createBookingBody } = require('../validators/schemas');

const router = express.Router();

router.get('/prompts', getAllPrompts);
router.get('/prompt/:step', getPrompt);
router.post('/translate', translateArbitraryText);
router.post('/speak', speak);

// IVR simulator booking/status endpoints: delegate server-side to the exact
// same bookingController functions so /api/bookings can stay fully authenticated.
router.post('/bookings', validate({ body: createBookingBody }), ivrCreateBooking);
router.get('/bookings/farmer/:farmerId', ivrGetBookingsForFarmer);
router.get('/bookings/token/:token', ivrGetBookingByToken);

module.exports = router;
