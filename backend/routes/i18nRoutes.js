const crypto = require('crypto');
const express = require('express');
const { rateLimit } = require('express-rate-limit');
const Translation = require('../models/Translation');
const bhashini = require('../utils/bhashiniClient');
const { noteError, noteOk } = require('../utils/serviceStatus');

const router = express.Router();

const LANGS = new Set(['as', 'bn', 'brx', 'doi', 'gu', 'hi', 'kn', 'ks', 'kok', 'mai', 'ml', 'mni', 'mr', 'ne', 'or', 'pa', 'sa', 'sat', 'sd', 'ta', 'te', 'ur']);
const MAX_TEXTS = 40;
const MAX_LENGTH = 600;

const limiter = rateLimit({ windowMs: 60 * 1000, limit: 120, standardHeaders: true, legacyHeaders: false });

const hashOf = (s) => crypto.createHash('sha1').update(s).digest('hex');
const placeholders = (s) => (s.match(/\{\w+\}/g) || []).sort().join();

// Public on purpose: the landing, about and schedule pages are read before login.
router.post('/translate', limiter, async (req, res, next) => {
  try {
    const { lang, texts } = req.body || {};
    const valid =
      LANGS.has(lang) &&
      Array.isArray(texts) &&
      texts.length >= 1 &&
      texts.length <= MAX_TEXTS &&
      texts.every((x) => typeof x === 'string' && x.length >= 1 && x.length <= MAX_LENGTH);
    if (!valid) return res.status(400).json({ message: 'Send a supported lang and up to 40 short strings' });

    const hashes = texts.map(hashOf);
    const cached = await Translation.find({ lang, hash: { $in: hashes } }).lean();
    const known = new Map(cached.map((c) => [c.hash, c.text]));
    const missing = [...new Set(texts.filter((_, i) => !known.has(hashes[i])))];

    if (missing.length && bhashini.isConfigured()) {
      try {
        const out = await bhashini.translateBatchRaw(missing, lang, 'en');
        const writes = [];
        missing.forEach((source, i) => {
          const text = typeof out[i] === 'string' ? out[i].trim() : '';
          // A translation that drops a {placeholder} would lose the number or name.
          if (!text || placeholders(text) !== placeholders(source)) return;
          const hash = hashOf(source);
          known.set(hash, text);
          writes.push({ updateOne: { filter: { lang, hash }, update: { $set: { source, text } }, upsert: true } });
        });
        if (writes.length) await Translation.bulkWrite(writes, { ordered: false });
        await noteOk('bhashini');
      } catch (err) {
        console.warn('[i18n] Bhashini translation failed:', err.message);
        await noteError('bhashini', err);
      }
    }

    res.json({ translations: hashes.map((h) => known.get(h) ?? null) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
