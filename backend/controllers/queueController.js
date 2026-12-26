const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const { logAudit } = require('../utils/audit');
const Centre = require('../models/Centre');
const Slot = require('../models/Slot');
const { broadcastEvent } = require('../utils/notificationSimulator');
const { ensureSlotsForDate } = require('../utils/slotGenerator');
const { assertOfficerOwnsCentre } = require('../middleware/auth');
const { alertQueue } = require('../services/turnAlerts');
const { markMissed } = require('../services/missedBookings');
const { todayIST, timeIST } = require('../utils/istTime');
const { sendWithETag } = require('../lib/realtime');

// GET /api/queue/centre/:centreId/date/:date
// Everything an officer's dashboard needs to render "today's queue" - or
// any other day's, since the date is just a path param the frontend's date
// picker can set to whatever day the officer wants to review.
async function getCentreQueue(req, res) {
  try {
    const { centreId, date } = req.params;
    assertOfficerOwnsCentre(req, centreId);
    await markMissed({ centre: centreId, date });

    const bookings = await Booking.find({ centre: centreId, date })
      .populate('farmer', 'name mobileNumber')
      .sort({ startTime: 1, createdAt: 1 });

    const centre = await Centre.findById(centreId);
    const slots = centre ? await ensureSlotsForDate(centre, date) : [];
    const totalCapacityToday = slots.reduce((sum, s) => sum + s.capacity, 0);

    const completed = bookings.filter((b) => b.queueStatus === 'completed').length;
    const cancelledOrAbsent = bookings.filter((b) => ['cancelled', 'absent'].includes(b.queueStatus)).length;

    const summary = {
      totalBooked: bookings.length,
      checkedIn: bookings.filter((b) => b.procurementStage !== 'booked').length,
      completed,
      waiting: bookings.filter((b) => b.queueStatus === 'waiting').length,
      remainingToday: Math.max(totalCapacityToday - completed - cancelledOrAbsent, 0),
    };

    res.json({ bookings, summary });
  } catch (err) {
    res.status(err.status || 500).json({ message: err.message || 'Could not fetch queue', error: err.message });
  }
}

// POST /api/queue/:bookingId/check-in
async function checkIn(req, res) {
  try {
    const booking = await Booking.findById(req.params.bookingId);
    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    assertOfficerOwnsCentre(req, booking.centre);

    const today = todayIST();
    if (booking.queueStatus !== 'waiting' || booking.date < today) {
      return res.status(409).json({ message: 'This booking is closed and can no longer be checked in' });
    }
    if (booking.date !== today) {
      return res.status(409).json({ message: 'Farmers can only be checked in on their booked date' });
    }
    if (booking.procurementStage !== 'booked') {
      return res.status(409).json({ message: 'This farmer is already checked in' });
    }

    booking.checkedInAt = new Date();
    booking.procurementStage = 'checked_in';
    booking.lateArrival = timeIST() > booking.endTime;
    await booking.save();


    await logAudit(req, { action: 'queue.check_in', entity: 'Booking', entityId: booking._id, summary: `Checked in ${booking.token}` });
    res.json(booking);
  } catch (err) {
    res.status(err.status || 500).json({ message: err.message || 'Check-in failed' });
  }
}

// POST /api/queue/:bookingId/call-next
// Marks this booking as "processing" (and, if another booking in the same
// slot was already processing, completes it first).
async function callNext(req, res) {
  try {
    const booking = await Booking.findById(req.params.bookingId);
    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    assertOfficerOwnsCentre(req, booking.centre);

    if (booking.queueStatus !== 'waiting' || booking.procurementStage === 'booked') {
      return res.status(409).json({ message: 'Only a checked-in, waiting farmer can be called' });
    }

    await Booking.updateMany(
      { slot: booking.slot, queueStatus: 'processing' },
      { queueStatus: 'completed', completedAt: new Date() }
    );

    booking.queueStatus = 'processing';
    booking.calledAt = new Date();
    await booking.save();

    await broadcastEvent({
      farmer: booking.farmer,
      event: 'queue_approaching',
      templates: {
        push: `Your turn is approaching. Token ${booking.token} is now being processed.`,
      },
    });

    await logAudit(req, { action: 'queue.called', entity: 'Booking', entityId: booking._id, summary: `Called ${booking.token}` });
    await alertQueue(booking.slot);
    res.json(booking);
  } catch (err) {
    res.status(err.status || 500).json({ message: err.message || 'Could not advance queue' });
  }
}

// POST /api/queue/:bookingId/mark-absent
// A no-show still needs to free up its seat - previously this only flipped
// queueStatus to 'absent' and left the slot's bookedCount untouched, so a
// slot with an absent farmer stayed "full" for the rest of the day even
// though no one would actually occupy that spot. Now it releases the seat
// the same way a cancellation does, so a walk-in (or another farmer's
// reschedule) can take it.
async function markAbsent(req, res) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      const booking = await Booking.findById(req.params.bookingId).session(session);
      if (!booking) throw Object.assign(new Error('Booking not found'), { status: 404 });
      assertOfficerOwnsCentre(req, booking.centre);

      if (booking.queueStatus !== 'waiting') {
        throw Object.assign(new Error('Only a waiting farmer can be marked absent'), { status: 409 });
      }

      const slot = await Slot.findById(booking.slot).session(session);
      if (slot) {
        slot.bookedCount = Math.max(0, slot.bookedCount - 1);
        await slot.save({ session });
      }

      booking.queueStatus = 'absent';
      booking.paymentStatus = 'not_applicable';
      await booking.save({ session });
      result = booking;
    });


    await alertQueue(result.slot);
    await logAudit(req, { action: 'queue.absent', entity: 'Booking', entityId: result._id, summary: `Marked ${result.token} absent` });
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ message: err.message || 'Could not update booking' });
  } finally {
    session.endSession();
  }
}

// GET /api/queue/centre/:centreId/live?date=YYYY-MM-DD
// ETag-enabled live queue endpoint for zero-infra polling on serverless hosts.
async function getCentreQueueLive(req, res) {
  try {
    const { centreId } = req.params;
    const date = req.query.date || todayIST();
    assertOfficerOwnsCentre(req, centreId);
    await markMissed({ centre: centreId, date });

    const bookings = await Booking.find({ centre: centreId, date })
      .populate('farmer', 'name mobileNumber')
      .sort({ startTime: 1, createdAt: 1 });

    const centre = await Centre.findById(centreId);
    const slots = centre ? await ensureSlotsForDate(centre, date) : [];
    const totalCapacityToday = slots.reduce((sum, s) => sum + s.capacity, 0);

    const completed = bookings.filter((b) => b.queueStatus === 'completed').length;
    const cancelledOrAbsent = bookings.filter((b) => ['cancelled', 'absent'].includes(b.queueStatus)).length;

    const summary = {
      totalBooked: bookings.length,
      checkedIn: bookings.filter((b) => b.procurementStage !== 'booked').length,
      completed,
      waiting: bookings.filter((b) => b.queueStatus === 'waiting').length,
      remainingToday: Math.max(totalCapacityToday - completed - cancelledOrAbsent, 0),
    };

    return sendWithETag(req, res, { date, bookings, summary });
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message || 'Could not fetch live queue' });
  }
}

// GET /api/queue/kiosk/:centreCode (public, strictly non-PII for yard TV display)
async function getPublicKioskQueue(req, res) {
  try {
    const centreCode = String(req.params.centreCode || '').trim();
    const date = String(req.query.date || todayIST()).slice(0, 10);
    const escaped = centreCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const centre = await Centre.findOne({
      codePrefix: new RegExp(`^${escaped}$`, 'i'),
    })
      .select('name codePrefix district taluk openingTime closingTime slotDurationMinutes capacityPerSlot')
      .lean();

    if (!centre) {
      return res.status(404).json({ message: 'Centre not found' });
    }

    const bookings = await Booking.find({ centre: centre._id, date })
      .select('token crop startTime endTime queueStatus procurementStage checkedInAt calledAt -_id')
      .sort({ calledAt: -1, checkedInAt: 1, startTime: 1 })
      .lean();

    const slots = await ensureSlotsForDate(
      await Centre.findById(centre._id),
      date
    ).catch(() => []);

    const nowServing = bookings.filter((b) => b.queueStatus === 'processing');
    const nextUp = bookings
      .filter((b) => b.queueStatus === 'waiting')
      .slice(0, 8);

    const payload = {
      centre,
      date,
      summary: {
        totalBooked: bookings.length,
        waiting: bookings.filter((b) => b.queueStatus === 'waiting').length,
        processing: nowServing.length,
        completed: bookings.filter((b) => b.queueStatus === 'completed').length,
      },
      nowServing,
      nextUp,
      slots: (slots || []).map((s) => ({
        startTime: s.startTime,
        endTime: s.endTime,
        bookedCount: s.bookedCount,
        capacity: s.capacity,
        status: s.status,
      })),
    };

    return sendWithETag(req, res, payload);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message || 'Could not load kiosk display' });
  }
}

module.exports = { getCentreQueue, getCentreQueueLive, getPublicKioskQueue, checkIn, callNext, markAbsent };
