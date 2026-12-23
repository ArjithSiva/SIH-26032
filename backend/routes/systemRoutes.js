const express = require('express');
const mongoose = require('mongoose');
const { requireAuth } = require('../middleware/auth');
const AiModel = require('../models/AiModel');
const Centre = require('../models/Centre');
const ServiceStatus = require('../models/ServiceStatus');
const { invalidateCentreCaches } = require('../services/redisService');
const { getKeys } = require('../services/ai/keys');
const { refreshRegistry } = require('../services/ai/router');
const geminiAdapter = require('../services/ai/gemini');
const groqAdapter = require('../services/ai/groq');
const { purgeStorage } = require('../services/storagePurge');
const { logAudit } = require('../utils/audit');
const { isCloudinaryConfigured } = require('../lib/fileStore');
const { getKeyFingerprint, noteError, noteOk } = require('../utils/serviceStatus');

const router = express.Router();
router.use(requireAuth(['admin']));

const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);

router.get('/health', wrap(async (req, res) => {
  const statuses = await ServiceStatus.find().lean();
  const errors = {};
  for (const s of statuses) {
    if (!s.lastErrorAt) continue;
    // Automatically hide stale AI errors written under a previous API key pool.
    if (s.service === 'gemini' || s.service === 'groq') {
      const currentFp = getKeyFingerprint(s.service);
      if (s.keyFingerprint && currentFp && s.keyFingerprint !== currentFp) continue;
    }
    errors[s.service] = {
      message: s.lastError,
      at: s.lastErrorAt,
      resolved: Boolean(s.lastOkAt && s.lastOkAt > s.lastErrorAt),
    };
  }
  res.json({
    errors,
    database: mongoose.connection.readyState === 1,
    aiKeys: { groq: getKeys('groq').length, gemini: getKeys('gemini').length },
    cloudinary: isCloudinaryConfigured(),
    redis: Boolean(process.env.UPSTASH_REDIS_REST_URL),
    email: Boolean(process.env.MAIL_API_KEY),
    bhashini: Boolean(process.env.BHASHINI_API_KEY),
    cron: Boolean(process.env.CRON_SECRET),
  });
}));

// Admin-only live probe for Gemini or Groq: sends one tiny prompt through the
// active key pool and immediately updates ServiceStatus (never returns raw keys).
router.post('/health/test/:service', wrap(async (req, res) => {
  const service = String(req.params.service || '').toLowerCase();
  if (service !== 'gemini' && service !== 'groq') {
    return res.status(400).json({ message: 'Only gemini and groq can be tested here' });
  }
  const adapter = service === 'gemini' ? geminiAdapter : groqAdapter;
  try {
    const result = await adapter.generate({
      capability: 'chat',
      systemPrompt: 'Reply with the single word OK.',
      messages: [{ role: 'user', content: 'OK' }],
      maxOutputTokens: 16,
      maxTokens: 16,
      temperature: 0,
    });
    await noteOk(service, true);
    await logAudit(req, { action: `system.${service}_tested`, summary: `Live ${service} check passed (${result.model})` });
    return res.json({ ok: true, service, model: result.model });
  } catch (err) {
    await noteError(service, err);
    return res.status(502).json({ ok: false, service, message: err.message });
  }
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
