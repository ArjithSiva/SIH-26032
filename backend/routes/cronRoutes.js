const express = require('express');
const crypto = require('crypto');
const { refreshRegistry } = require('../services/ai/router');
const { purgeStorage } = require('../services/storagePurge');
const { markMissed } = require('../services/missedBookings');
const { emailTomorrowsReminders, sendAllDueReminders } = require('../services/reminders');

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
    // Shares this daily run so bookings nobody opens still get closed.
    const missed = await markMissed();
    res.json({ ...(await purgeStorage()), missed });
  } catch (err) {
    next(err);
  }
});

router.get('/reminders', cronOnly, async (req, res, next) => {
  try {
    res.json({ emailed: await emailTomorrowsReminders() });
  } catch (err) {
    next(err);
  }
});

router.get('/due-reminders', cronOnly, async (req, res, next) => {
  try {
    const missed = await markMissed();
    res.json({ sent: await sendAllDueReminders(), missed });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
