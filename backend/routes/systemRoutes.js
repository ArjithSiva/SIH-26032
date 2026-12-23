const express = require('express');
const mongoose = require('mongoose');
const { requireAuth } = require('../middleware/auth');
const AiModel = require('../models/AiModel');
const Centre = require('../models/Centre');
const ServiceStatus = require('../models/ServiceStatus');
const { invalidateCentreCaches } = require('../services/redisService');
const { getKeys } = require('../services/ai/keys');
const { refreshRegistry } = require('../services/ai/router');
const { purgeStorage } = require('../services/storagePurge');
const { logAudit } = require('../utils/audit');
const { isCloudinaryConfigured } = require('../lib/fileStore');

const router = express.Router();
router.use(requireAuth(['admin']));

const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);

router.get('/health', wrap(async (req, res) => {
  const statuses = await ServiceStatus.find().lean();
  res.json({
    errors: Object.fromEntries(statuses.filter((s) => s.lastErrorAt).map((s) => [s.service, {
      message: s.lastError,
      at: s.lastErrorAt,
      resolved: Boolean(s.lastOkAt && s.lastOkAt > s.lastErrorAt),
    }])),
    database: mongoose.connection.readyState === 1,
    aiKeys: { groq: getKeys('groq').length, gemini: getKeys('gemini').length },
    cloudinary: isCloudinaryConfigured(),
    redis: Boolean(process.env.UPSTASH_REDIS_REST_URL),
    email: Boolean(process.env.MAIL_API_KEY),
    bhashini: Boolean(process.env.BHASHINI_API_KEY),
    cron: Boolean(process.env.CRON_SECRET),
  });
}));

router.get('/ai-models', wrap(async (req, res) => {
  res.json({ models: await AiModel.find().sort({ provider: 1, score: -1 }).lean() });
}));

router.post('/ai-models/refresh', wrap(async (req, res) => {
  const providers = await refreshRegistry();
  await logAudit(req, { action: 'system.models_refreshed', summary: 'Refreshed the AI model list' });
  res.json({ providers });
}));

// One minimum for every centre. Centres below it are raised to it.
router.put('/inventory-minimum', wrap(async (req, res) => {
  const minimum = Number(req.body?.minimum);
  if (!Number.isInteger(minimum) || minimum < 0 || minimum > 1000000) {
    return res.status(400).json({ message: 'Enter a whole number of bags' });
  }
  await Centre.updateMany({}, { $set: { 'policyLimits.minInventoryCapacity': minimum } });
  const raised = await Centre.updateMany({ inventoryCapacity: { $lt: minimum } }, { $set: { inventoryCapacity: minimum } });
  await invalidateCentreCaches();
  await logAudit(req, { action: 'centre.inventory_minimum', summary: `Set the minimum storage to ${minimum} bags; raised ${raised.modifiedCount} centre(s)` });
  return res.json({ minimum, raised: raised.modifiedCount });
}));

router.get('/storage', wrap(async (req, res) => {
  res.json(await purgeStorage({ dryRun: true }));
}));

router.post('/storage/purge', wrap(async (req, res) => {
  const summary = await purgeStorage();
  await logAudit(req, { action: 'system.storage_purged', summary: `Deleted ${summary.deleted} old file(s)` });
  res.json(summary);
}));

module.exports = router;
