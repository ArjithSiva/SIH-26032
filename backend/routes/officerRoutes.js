// Centre-panel tools. The centre always comes from the signed token, never the request.
const express = require('express');
const mongoose = require('mongoose');
const { z } = require('zod');
const Booking = require('../models/Booking');
const Centre = require('../models/Centre');
const Farmer = require('../models/Farmer');
const { stockFor } = require('../utils/capacity');
const Slot = require('../models/Slot');
const HandoverNote = require('../models/HandoverNote');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { objectIdSchema, mobileSchema } = require('../validators/schemas');
const { reserveSlot, isClosedOn } = require('../services/bookingService');
const { ensureSlotsForDate } = require('../utils/slotGenerator');
const { broadcastEvent } = require('../utils/notificationSimulator');
const { emitQueueUpdate } = require('../lib/realtime');
const { invalidateCentreCaches } = require('../services/redisService');
const { todayIST, timeIST, isISODate } = require('../utils/istTime');
const { sendCsv } = require('../utils/csv');
const { logAudit } = require('../utils/audit');

const router = express.Router();
router.use(requireAuth(['officer']));
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);
const fail = (status, message, extra) => Object.assign(new Error(message), { status, extra });

const date = z.string().refine(isISODate, 'Choose a valid date');

async function myCentre(req) {
  const centre = await Centre.findById(req.user.centre);
  if (!centre) throw fail(404, 'Centre not found');
  return centre;
}

async function inTransaction(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => { result = await work(session); });
    return result;
  } finally {
    await session.endSession();
  }
}

router.get('/today', wrap(async (req, res) => {
  const centre = await myCentre(req);
  const today = todayIST();
  const now = timeIST();
  const [slots, bookings, note] = await Promise.all([
    ensureSlotsForDate(centre, today),
    Booking.find({ centre: centre._id, date: today }).populate('farmer', 'name').sort({ startTime: 1, dailyQueueNumber: 1 }).lean(),
    HandoverNote.findOne({ centre: centre._id }).sort({ createdAt: -1 }).lean(),
  ]);
  const count = (fn) => bookings.filter(fn).length;
  res.json({
    date: today,
    now,
    closed: isClosedOn(centre, today),
    counts: {
      booked: count((b) => b.queueStatus !== 'cancelled'),
      arrived: count((b) => b.procurementStage !== 'booked' && b.queueStatus !== 'cancelled'),
      waiting: count((b) => b.queueStatus === 'waiting'),
      done: count((b) => b.queueStatus === 'completed'),
      absent: count((b) => b.queueStatus === 'absent'),
    },
    // Only farmers already at the yard can be called.
    nextUp: bookings
      .filter((b) => b.queueStatus === 'waiting' && b.procurementStage !== 'booked')
      .sort((a, b) => new Date(a.checkedInAt) - new Date(b.checkedInAt))
      .slice(0, 5)
      .map((b) => ({ token: b.token, farmer: b.farmer?.name, startTime: b.startTime })),
    slots: slots.map((s) => ({ _id: s._id, startTime: s.startTime, endTime: s.endTime, bookedCount: s.bookedCount, capacity: s.capacity, isClosed: s.isClosed })),
    crops: centre.crops.map((c) => c.name),
    latestNote: note,
  });
}));

const walkInBody = z.object({
  name: z.string().trim().min(1, 'Farmer name is required').max(120),
  mobileNumber: mobileSchema,
  crop: z.string().trim().min(1, 'Choose a crop').max(60),
  quantity: z.coerce.number().positive().max(100000),
  slotId: objectIdSchema,
});

router.post('/walk-in', validate({ body: walkInBody }), wrap(async (req, res) => {
  const { name, mobileNumber, crop, quantity, slotId } = req.body;
  const today = todayIST();
  const { booking, centre } = await inTransaction(async (session) => {
    const centreDoc = await Centre.findById(req.user.centre).session(session);
    const slot = await Slot.findById(slotId).session(session);
    if (!centreDoc || !slot || String(slot.centre) !== String(centreDoc._id)) throw fail(404, 'Slot not found');
    if (slot.date !== today) throw fail(400, 'Walk-in tokens are for today only');
    if (slot.endTime <= timeIST()) throw fail(409, 'That slot has already ended');

    const accepted = centreDoc.crops.find((c) => c.name === crop);
    if (centreDoc.crops.length && !accepted) throw fail(400, 'This centre does not accept that crop');
    if (accepted?.maxQuantity && quantity > accepted.maxQuantity) {
      throw fail(400, `This centre accepts at most ${accepted.maxQuantity} per farmer for ${crop}`);
    }

    let farmer = await Farmer.findOne({ mobileNumber }).session(session);
    if (!farmer) {
      [farmer] = await Farmer.create([{ name, mobileNumber, registeredVia: 'centre_staff', registeredAt: centreDoc.name }], { session });
    }
    const existing = await Booking.findOne({ farmer: farmer._id, centre: centreDoc._id, date: today, queueStatus: { $in: ['waiting', 'processing'] } }).session(session);
    if (existing) throw fail(409, `This farmer already has token ${existing.token} today`);

    const created = await reserveSlot(session, {
      farmer,
      slot,
      centre: centreDoc,
      crop,
      plannedQuantity: quantity,
      bank: farmer.bankDetails,
      channel: 'walk_in',
      // Standing at the counter means already checked in.
      extra: { procurementStage: 'checked_in', checkedInAt: new Date() },
    });
    return { booking: created, centre: centreDoc };
  });

  emitQueueUpdate(req, centre._id, { bookingId: booking._id, status: 'checked_in' });
  await broadcastEvent(req.app.get('io'), {
    farmer: booking.farmer,
    event: 'booking_confirmed',
    templates: { sms: `Token ${booking.token} issued at ${centre.name}. You are in today's queue.` },
  });
  await logAudit(req, { action: 'queue.walk_in', entity: 'Booking', entityId: booking._id, summary: `Walk-in token ${booking.token}` });
  res.status(201).json(booking);
}));

router.get('/stock', wrap(async (req, res) => {
  res.json(await stockFor(await myCentre(req)));
}));

// Bags that have left the centre free up space for new bookings.
const dispatchBody = z.object({ bags: z.coerce.number().int().min(1).max(1000000) });

router.post('/stock/dispatch', validate({ body: dispatchBody }), wrap(async (req, res) => {
  const { bags } = req.body;
  const centre = await myCentre(req);
  const { used } = await stockFor(centre);
  if (bags > used) return res.status(400).json({ message: `Only ${used} bags are in stock` });
  await Centre.updateOne({ _id: centre._id }, { $inc: { stockDispatched: bags } });
  await invalidateCentreCaches();
  await logAudit(req, { action: 'centre.stock_dispatched', entity: 'Centre', entityId: centre._id, summary: `Dispatched ${bags} bag(s)` });
  return res.json(await stockFor(await myCentre(req)));
}));

router.get('/closures', wrap(async (req, res) => {
  const centre = await myCentre(req);
  res.json(centre.closures.filter((c) => c.date >= todayIST()).sort((a, b) => a.date.localeCompare(b.date)));
}));

const closureBody = z.object({
  date,
  reason: z.string().trim().min(1, 'Give a reason farmers will understand').max(160),
  confirm: z.boolean().optional(),
});

router.post('/closures', validate({ body: closureBody }), wrap(async (req, res) => {
  const { date: day, reason, confirm } = req.body;
  if (day < todayIST()) return res.status(400).json({ message: 'The date cannot be in the past' });

  const { cancelled, centre } = await inTransaction(async (session) => {
    const centreDoc = await Centre.findById(req.user.centre).session(session);
    if (!centreDoc) throw fail(404, 'Centre not found');
    if (isClosedOn(centreDoc, day)) throw fail(409, 'That date is already marked closed');

    const open = await Booking.find({ centre: centreDoc._id, date: day, queueStatus: 'waiting', procurementStage: 'booked' }).session(session);
    if (open.length && !confirm) throw fail(409, `${open.length} farmer(s) are booked that day`, { affected: open.length });

    for (const b of open) {
      b.queueStatus = 'cancelled';
      await b.save({ session });
      await Slot.updateOne({ _id: b.slot, bookedCount: { $gt: 0 } }, { $inc: { bookedCount: -1 } }, { session });
    }
    centreDoc.closures.push({ date: day, reason });
    await centreDoc.save({ session });
    return { cancelled: open, centre: centreDoc };
  });

  await invalidateCentreCaches();
  emitQueueUpdate(req, centre._id, { status: 'closed' });
  await Promise.all(cancelled.map((b) => broadcastEvent(req.app.get('io'), {
    farmer: b.farmer,
    event: 'booking_cancelled',
    templates: { sms: `${centre.name} is closed on ${day} (${reason}). Token ${b.token} is cancelled. Please book another date.` },
  })));
  await logAudit(req, { action: 'centre.closed', entity: 'Centre', entityId: centre._id, summary: `Closed on ${day}: ${reason} (${cancelled.length} booking(s) cancelled)` });
  return res.status(201).json({ cancelled: cancelled.length });
}));

router.delete('/closures/:date', validate({ params: z.object({ date }) }), wrap(async (req, res) => {
  const result = await Centre.updateOne({ _id: req.user.centre }, { $pull: { closures: { date: req.params.date } } });
  if (!result.modifiedCount) return res.status(404).json({ message: 'That date is not marked closed' });
  await invalidateCentreCaches();
  await logAudit(req, { action: 'centre.reopened', entity: 'Centre', entityId: req.user.centre, summary: `Reopened ${req.params.date}` });
  return res.json({ ok: true });
}));

// Marks everyone who never arrived, once their slot is over. Checked-in farmers are untouched.
router.post('/no-shows', validate({ body: z.object({ date }) }), wrap(async (req, res) => {
  const day = req.body.date;
  const today = todayIST();
  if (day > today) return res.status(400).json({ message: 'That day has not happened yet' });

  const marked = await inTransaction(async (session) => {
    const filter = { centre: req.user.centre, date: day, queueStatus: 'waiting', procurementStage: 'booked' };
    if (day === today) filter.endTime = { $lte: timeIST() };
    const late = await Booking.find(filter).session(session);
    for (const b of late) {
      b.queueStatus = 'absent';
      await b.save({ session });
      await Slot.updateOne({ _id: b.slot, bookedCount: { $gt: 0 } }, { $inc: { bookedCount: -1 } }, { session });
    }
    return late.length;
  });

  if (marked) {
    emitQueueUpdate(req, req.user.centre, { status: 'absent' });
    await logAudit(req, { action: 'queue.no_shows', entity: 'Centre', entityId: req.user.centre, summary: `Marked ${marked} no-show(s) for ${day}` });
  }
  return res.json({ marked });
}));

router.get('/day-sheet', wrap(async (req, res) => {
  const day = isISODate(req.query.date) ? req.query.date : todayIST();
  const centre = await myCentre(req);
  const rows = await Booking.find({ centre: centre._id, date: day, queueStatus: { $ne: 'cancelled' } })
    .populate('farmer', 'name mobileNumber').sort({ startTime: 1, dailyQueueNumber: 1 }).lean();
  if (req.query.format === 'csv') {
    await logAudit(req, { action: 'export.downloaded', entity: 'day-sheet', summary: `Downloaded day sheet for ${day}` });
    return sendCsv(res, `harvq-${centre.codePrefix || 'centre'}-${day}.csv`, [
      ['No', (b) => b.dailyQueueNumber],
      ['Token', (b) => b.token],
      ['Slot', (b) => `${b.startTime}-${b.endTime}`],
      ['Farmer', (b) => b.farmer?.name],
      ['Mobile', (b) => b.farmer?.mobileNumber],
      ['Crop', (b) => b.crop],
      ['Planned', (b) => b.plannedQuantity],
      ['Weighed', (b) => b.quantity],
      ['Status', (b) => b.queueStatus],
    ], rows);
  }
  return res.json({ date: day, centre: { name: centre.name, codePrefix: centre.codePrefix, district: centre.district }, bookings: rows });
}));

router.get('/handover', wrap(async (req, res) => {
  res.json(await HandoverNote.find({ centre: req.user.centre }).sort({ createdAt: -1 }).limit(30).lean());
}));

const noteBody = z.object({
  text: z.string().trim().min(1, 'Write a note first').max(500),
  author: z.string().trim().max(60).optional(),
});

router.post('/handover', validate({ body: noteBody }), wrap(async (req, res) => {
  const note = await HandoverNote.create({ ...req.body, centre: req.user.centre });
  await logAudit(req, { action: 'centre.handover', entity: 'HandoverNote', entityId: note._id, summary: 'Added a handover note' });
  res.status(201).json(note);
}));

module.exports = router;
