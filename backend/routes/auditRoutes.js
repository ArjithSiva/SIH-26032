const express = require('express');
const AuditLog = require('../models/AuditLog');
const { requireAuth } = require('../middleware/auth');
const { isISODate } = require('../utils/istTime');
const { sendCsv } = require('../utils/csv');

const router = express.Router();
router.use(requireAuth(['admin']));
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);

const PAGE_SIZE = 30;

// Only plain strings reach the query; dates are whole IST days.
function auditFilter(query) {
  const text = (v) => (typeof v === 'string' ? v.trim() : '');
  const filter = {};
  const role = text(query.role);
  const area = text(query.area).replace(/[^a-z]/g, '');
  const q = text(query.q).slice(0, 60);
  if (['admin', 'officer', 'system'].includes(role)) filter.actorRole = role;
  if (area) filter.action = new RegExp(`^${area}\\.`);
  if (q) {
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ summary: re }, { actorName: re }];
  }
  const range = {};
  if (isISODate(query.from)) range.$gte = new Date(`${query.from}T00:00:00+05:30`);
  if (isISODate(query.to)) range.$lte = new Date(`${query.to}T23:59:59.999+05:30`);
  if (range.$gte || range.$lte) filter.createdAt = range;
  return filter;
}

router.get('/', wrap(async (req, res) => {
  const filter = auditFilter(req.query);
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const [items, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean(),
    AuditLog.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) });
}));

router.get('/export', wrap(async (req, res) => {
  const rows = await AuditLog.find(auditFilter(req.query)).sort({ createdAt: -1 }).limit(10000).lean();
  return sendCsv(res, 'harvq-audit-log.csv', [
    ['Time (UTC)', (r) => r.createdAt],
    ['Role', (r) => r.actorRole],
    ['Who', (r) => r.actorName],
    ['Action', (r) => r.action],
    ['Details', (r) => r.summary],
  ], rows);
}));

module.exports = router;
module.exports.auditFilter = auditFilter;
