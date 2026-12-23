const express = require('express');
const { z } = require('zod');
const Announcement = require('../models/Announcement');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { objectIdSchema } = require('../validators/schemas');
const { todayIST, isISODate } = require('../utils/istTime');
const { logAudit } = require('../utils/audit');

const router = express.Router();
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);

const body = z.object({
  title: z.string().trim().min(1, 'Title is required').max(120),
  body: z.string().trim().max(500).optional(),
  audience: z.enum(['all', 'farmer', 'officer']).default('all'),
  district: z.string().trim().max(60).optional(),
  lastDay: z.string().refine(isISODate, 'Choose the last day to show this'),
});

// Public: the banner on farmer and centre screens.
router.get('/active', wrap(async (req, res) => {
  const audience = req.query.audience === 'officer' ? 'officer' : 'farmer';
  const district = String(req.query.district || '').trim();
  const items = await Announcement.find({
    lastDay: { $gte: todayIST() },
    audience: { $in: ['all', audience] },
    district: { $in: district ? ['', district] : [''] },
  }).sort({ createdAt: -1 }).limit(5).lean();
  res.json(items);
}));

router.get('/', requireAuth(['admin']), wrap(async (req, res) => {
  res.json(await Announcement.find().sort({ createdAt: -1 }).limit(100).lean());
}));

router.post('/', requireAuth(['admin']), validate({ body }), wrap(async (req, res) => {
  if (req.body.lastDay < todayIST()) return res.status(400).json({ message: 'The last day cannot be in the past' });
  const item = await Announcement.create(req.body);
  await logAudit(req, { action: 'announcement.created', entity: 'Announcement', entityId: item._id, summary: `Announcement "${item.title}" to ${item.audience}` });
  return res.status(201).json(item);
}));

router.delete('/:id', requireAuth(['admin']), validate({ params: z.object({ id: objectIdSchema }) }), wrap(async (req, res) => {
  const item = await Announcement.findByIdAndDelete(req.params.id);
  if (!item) return res.status(404).json({ message: 'Announcement not found' });
  await logAudit(req, { action: 'announcement.removed', entity: 'Announcement', entityId: item._id, summary: `Removed announcement "${item.title}"` });
  return res.json({ ok: true });
}));

module.exports = router;
