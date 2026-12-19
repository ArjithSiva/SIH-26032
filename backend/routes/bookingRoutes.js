const express = require('express');
const {
  createBooking,
  rescheduleBooking,
  cancelBooking,
  getBookingByToken,
  getBookingsForFarmer,
} = require('../controllers/bookingController');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { createBookingBody, rescheduleBookingBody } = require('../validators/schemas');

const router = express.Router();

router.post('/', requireAuth(['farmer', 'officer', 'admin']), validate({ body: createBookingBody }), createBooking);
router.put('/:id/reschedule', requireAuth(['farmer']), validate({ body: rescheduleBookingBody }), rescheduleBooking);
router.delete('/:id/cancel', requireAuth(['farmer']), cancelBooking);
router.get('/token/:token', requireAuth(['farmer', 'officer', 'admin']), getBookingByToken);
router.get('/farmer/:farmerId', requireAuth(['farmer', 'officer', 'admin']), getBookingsForFarmer);

module.exports = router;
