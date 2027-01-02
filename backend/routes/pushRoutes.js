const express = require('express');
const { z } = require('zod');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const PushSubscription = require('../models/PushSubscription');
const DeviceToken = require('../models/DeviceToken');
const { isPushConfigured, isPushEndpoint } = require('../services/pushService');

const router = express.Router();
const MAX_DEVICES = 5;

router.get('/key', (req, res) => {
  res.json({ publicKey: isPushConfigured() ? process.env.VAPID_PUBLIC_KEY : null });
});

const body = z.object({
  endpoint: z.string().max(1000).refine(isPushEndpoint, 'Unsupported push service'),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(10).max(100) }),
});

router.post('/subscribe', requireAuth(['farmer']), validate({ body }), async (req, res, next) => {
  try {
    const { endpoint, keys } = req.body;
    // The same browser now belongs to whoever signed in last.
    await PushSubscription.updateOne({ endpoint }, { farmer: req.user.id, keys }, { upsert: true });
    const extra = await PushSubscription.find({ farmer: req.user.id }).sort({ updatedAt: -1 }).skip(MAX_DEVICES).select('_id');
    if (extra.length) await PushSubscription.deleteMany({ _id: { $in: extra.map((e) => e._id) } });
    res.status(201).json({ subscribed: true });
  } catch (err) {
    next(err);
  }
});

// --- Native mobile FCM device tokens (additive; Web Push above is untouched) ---
const deviceTokenBody = z.object({
  token: z.string().trim().min(20).max(4096),
  platform: z.enum(['android', 'ios']).default('android'),
});

router.post(
  '/device-token',
  requireAuth(['farmer', 'officer', 'admin']),
  validate({ body: deviceTokenBody }),
  async (req, res, next) => {
    try {
      const { token, platform } = req.body;
      // Rebind device token to whoever signed in last on shared DPC devices.
      await DeviceToken.updateOne(
        { token },
        {
          userId: req.user.id,
          role: req.user.role,
          centre: req.user.role === 'officer' ? req.user.centre : undefined,
          platform,
        },
        { upsert: true }
      );
      const extra = await DeviceToken.find({ userId: req.user.id })
        .sort({ updatedAt: -1 })
        .skip(MAX_DEVICES)
        .select('_id');
      if (extra.length) {
        await DeviceToken.deleteMany({ _id: { $in: extra.map((e) => e._id) } });
      }
      res.status(201).json({ registered: true });
    } catch (err) {
      next(err);
    }
  }
);

const deleteTokenBody = z.object({
  token: z.string().trim().min(20).max(4096),
});

router.delete(
  '/device-token',
  requireAuth(['farmer', 'officer', 'admin']),
  validate({ body: deleteTokenBody }),
  async (req, res, next) => {
    try {
      // Strictly scoped to the authenticated user.
      await DeviceToken.deleteOne({ token: req.body.token, userId: req.user.id });
      res.json({ unregistered: true });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
