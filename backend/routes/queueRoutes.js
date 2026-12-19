const express = require('express');
const { getCentreQueue, getCentreQueueLive, getPublicKioskQueue, checkIn, callNext, markAbsent } = require('../controllers/queueController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// Public, non-PII yard kiosk display endpoint (never exposes farmer names/phones/bank info).
router.get('/kiosk/:centreCode', getPublicKioskQueue);
router.get('/centre/:centreId/live', requireAuth(['officer', 'admin']), getCentreQueueLive);
router.get('/centre/:centreId/date/:date', requireAuth(['officer', 'admin']), getCentreQueue);
router.post('/:bookingId/check-in', requireAuth(['officer', 'admin']), checkIn);
router.post('/:bookingId/call-next', requireAuth(['officer', 'admin']), callNext);
router.post('/:bookingId/mark-absent', requireAuth(['officer', 'admin']), markAbsent);

module.exports = router;
