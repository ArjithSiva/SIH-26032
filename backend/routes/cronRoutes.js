const express = require('express');
const crypto = require('crypto');
const { refreshRegistry } = require('../services/ai/router');
const { purgeStorage } = require('../services/storagePurge');

const router = express.Router();

// Vercel Cron sends "Authorization: Bearer <CRON_SECRET>".
function cronOnly(req, res, next) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return res.status(503).json({ message: 'CRON_SECRET is not configured' });
  const given = Buffer.from(req.headers.authorization || '');
  const expected = Buffer.from(`Bearer ${secret}`);
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
    return res.status(401).json({ message: 'Not authorised' });
  }
  return next();
}

router.get('/ai-models', cronOnly, async (req, res, next) => {
  try {
    res.json({ providers: await refreshRegistry() });
  } catch (err) {
    next(err);
  }
});

router.get('/storage-purge', cronOnly, async (req, res, next) => {
  try {
    res.json(await purgeStorage());
  } catch (err) {
    next(err);
  }
});

module.exports = router;
