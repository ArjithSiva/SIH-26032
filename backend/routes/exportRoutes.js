const express = require('express');
const Booking = require('../models/Booking');
const Centre = require('../models/Centre');
const Complaint = require('../models/Complaint');
require('../models/Farmer');
const { requireAuth } = require('../middleware/auth');
const { isISODate } = require('../utils/istTime');
const { sendCsv } = require('../utils/csv');
const { logAudit } = require('../utils/audit');

const router = express.Router();
router.use(requireAuth(['admin']));

const LIMIT = 10000;

const BOOKING_COLUMNS = [
  ['Token', (b) => b.token],
  ['Date', (b) => b.date],
  ['Slot', (b) => `${b.startTime}-${b.endTime}`],
  ['Centre', (b) => b.centre?.name],
  ['District', (b) => b.centre?.district],
  ['Farmer', (b) => b.farmer?.name],
  ['Mobile', (b) => b.farmer?.mobileNumber],
  ['Crop', (b) => b.crop],
  ['Quantity', (b) => b.quantity ?? b.plannedQuantity],
  ['Unit', (b) => b.unit],
  ['Queue status', (b) => b.queueStatus],
  ['Stage', (b) => b.procurementStage],
  ['Payment', (b) => b.paymentStatus],
  ['Estimated (Rs)', (b) => b.estimatedValue],
  ['Paid (Rs)', (b) => b.paidAmount],
];

const COMPLAINT_COLUMNS = [
  ['Filed', (c) => c.createdAt],
  ['Status', (c) => c.status],
  ['Category', (c) => c.category],
  ['Centre', (c) => c.centre?.name],
  ['District', (c) => c.centre?.district],
  ['Farmer', (c) => c.farmer?.name],
  ['Mobile', (c) => c.farmer?.mobileNumber],
  ['Message', (c) => c.message],
  ['Admin note', (c) => c.adminNote],
  ['Resolved', (c) => c.resolvedAt],
];

router.get('/:type', async (req, res, next) => {
  try {
    const { type } = req.params;
    if (!['bookings', 'payments', 'complaints'].includes(type)) return res.status(404).json({ message: 'Unknown export' });

    const { from, to, district } = req.query;
    const filter = {};
    if (typeof district === 'string' && district) {
      filter.centre = { $in: await Centre.find({ district }).distinct('_id') };
    }
    const range = {};
    if (isISODate(from)) range.$gte = from;
    if (isISODate(to)) range.$lte = to;

    let rows;
    if (type === 'complaints') {
      const created = {};
      if (range.$gte) created.$gte = new Date(`${range.$gte}T00:00:00+05:30`);
      if (range.$lte) created.$lte = new Date(`${range.$lte}T23:59:59.999+05:30`);
      if (created.$gte || created.$lte) filter.createdAt = created;
      rows = await Complaint.find(filter).sort({ createdAt: -1 }).limit(LIMIT)
        .populate('farmer', 'name mobileNumber').populate('centre', 'name district').lean();
    } else {
      if (range.$gte || range.$lte) filter.date = range;
      if (type === 'payments') filter.paymentStatus = { $in: ['requested', 'processing', 'completed'] };
      rows = await Booking.find(filter).sort({ date: -1, startTime: 1 }).limit(LIMIT)
        .populate('farmer', 'name mobileNumber').populate('centre', 'name district').lean();
    }

    await logAudit(req, { action: 'export.downloaded', entity: type, summary: `Downloaded ${type} CSV (${rows.length} rows)` });
    return sendCsv(res, `harvq-${type}.csv`, type === 'complaints' ? COMPLAINT_COLUMNS : BOOKING_COLUMNS, rows);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
