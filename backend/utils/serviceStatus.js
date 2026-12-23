const crypto = require('crypto');
const mongoose = require('mongoose');
const ServiceStatus = require('../models/ServiceStatus');
const { getKeys } = require('../services/ai/keys');

const failing = new Set();
const lastOkWrite = new Map();

/** Non-sensitive 12-char SHA-256 fingerprint of an AI provider's configured key pool. */
function getKeyFingerprint(service) {
  if (service !== 'gemini' && service !== 'groq') return '';
  const keys = getKeys(service).slice().sort();
  if (!keys.length) return '';
  return crypto.createHash('sha256').update(keys.join('|')).digest('hex').slice(0, 12);
}

async function save(service, fields) {
  if (mongoose.connection.readyState !== 1) return;
  try {
    await ServiceStatus.updateOne({ service }, { $set: fields }, { upsert: true });
  } catch {
    // Status tracking must never break the request it is observing.
  }
}

/** Strips anything that looks like a key or token and clips cleanly on a word boundary. */
const clean = (text, max = 400) => {
  const s = String(text || 'Unknown error')
    .replace(/(key|token|secret|password)=([^&\s]+)/gi, '$1=***')
    .replace(/(gsk_|AIza|re_|Bearer )[A-Za-z0-9_\-.]{8,}/g, '$1***')
    .replace(/\s+/g, ' ')
    .trim();
  if (s.length <= max) return s;
  const cut = s.lastIndexOf(' ', max);
  return `${s.slice(0, cut > max * 0.6 ? cut : max).trim()}…`;
};

function noteError(service, err) {
  failing.add(service);
  return save(service, {
    lastError: clean(err?.message || err),
    lastErrorAt: new Date(),
    keyFingerprint: getKeyFingerprint(service),
  });
}

// Successes are written at most once a minute, or straight away after a failure.
function noteOk(service, force = false) {
  const now = Date.now();
  if (!force && !failing.delete(service) && now - (lastOkWrite.get(service) || 0) < 60000) {
    return Promise.resolve();
  }
  failing.delete(service);
  lastOkWrite.set(service, now);
  return save(service, {
    lastOkAt: new Date(now),
    keyFingerprint: getKeyFingerprint(service),
  });
}

module.exports = { noteError, noteOk, clean, getKeyFingerprint };
