const express = require('express');
const {
  createBooking,
  rescheduleBooking,
  cancelBooking,
  getBookingByToken,
  getBookingsForFarmer,
} = require('../controllers/bookingController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.post('/', requireAuth(['farmer', 'officer', 'admin']), createBooking);
router.put('/:id/reschedule', requireAuth(['farmer']), rescheduleBooking);
router.delete('/:id/cancel', requireAuth(['farmer']), cancelBooking);
router.get('/token/:token', requireAuth(['farmer', 'officer', 'admin']), getBookingByToken);
router.get('/farmer/:farmerId', requireAuth(['farmer', 'officer', 'admin']), getBookingsForFarmer);

module.exports = router;
