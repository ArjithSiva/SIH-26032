const express = require('express');
const mongoose = require('mongoose');
const { requireAuth } = require('../middleware/auth');
const AiModel = require('../models/AiModel');
const { getKeys } = require('../services/ai/keys');
const { refreshRegistry } = require('../services/ai/router');
const { purgeStorage } = require('../services/storagePurge');
const { isCloudinaryConfigured } = require('../lib/fileStore');

const router = express.Router();
router.use(requireAuth(['admin']));

const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);

router.get('/health', wrap(async (req, res) => {
  res.json({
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
  res.json({ providers: await refreshRegistry() });
}));

router.get('/storage', wrap(async (req, res) => {
  res.json(await purgeStorage({ dryRun: true }));
}));

router.post('/storage/purge', wrap(async (req, res) => {
  res.json(await purgeStorage());
}));

module.exports = router;
