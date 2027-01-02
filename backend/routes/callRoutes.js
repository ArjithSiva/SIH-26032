const express = require('express');
const mongoose = require('mongoose');
const { requireAuth } = require('../middleware/auth');
const Booking = require('../models/Booking');
const { isCallConfigured, assertCanCall, callPass } = require('../services/callService');
const { broadcastEvent } = require('../utils/notificationSimulator');

const router = express.Router();
const RENOTIFY_MS = 60 * 1000;

router.get('/status', (req, res) => res.json({ enabled: isCallConfigured() }));

async function load(req) {
  const booking = mongoose.isValidObjectId(req.params.bookingId) && (await Booking.findById(req.params.bookingId));
  if (!booking) throw Object.assign(new Error('Booking not found'), { status: 404 });
  return booking;
}

router.post('/:bookingId/join', requireAuth(['farmer', 'officer']), async (req, res, next) => {
  try {
    if (!isCallConfigured()) return res.status(503).json({ message: 'Voice calls are not set up yet' });
    const booking = await load(req);
    assertCanCall(req.user, booking);
    if (req.user.role === 'farmer') {
      const fresh = !booking.callRequestedAt || Date.now() - booking.callRequestedAt.getTime() > RENOTIFY_MS;
      await Booking.updateOne({ _id: booking._id }, { callRequestedAt: new Date() });
      if (fresh) {
        await broadcastEvent({
          recipientRole: 'officer',
          centre: booking.centre,
          event: 'call_requested',
          data: { bookingId: String(booking._id), token: booking.token },
          templates: { push: `Token ${booking.token} is asking to talk. Open the queue and press Join call.` },
        });
      }
    }
    return res.json(await callPass({
      role: req.user.role,
      id: req.user.id,
      name: req.user.role === 'officer' ? 'Procurement centre' : `Token ${booking.token}`,
      bookingId: booking._id,
    }));
  } catch (err) {
    return next(err);
  }
});

router.post('/:bookingId/end', requireAuth(['farmer', 'officer']), async (req, res, next) => {
  try {
    const booking = await load(req);
    const mine = req.user.role === 'farmer'
      ? String(booking.farmer) === String(req.user.id)
      : String(booking.centre) === String(req.user.centre);
    if (!mine) return res.status(403).json({ message: 'Not authorised' });
    await Booking.updateOne({ _id: booking._id }, { $unset: { callRequestedAt: 1 } });
    return res.json({ ended: true });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
