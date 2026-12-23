const mongoose = require('mongoose');
const ServiceStatus = require('../models/ServiceStatus');

const failing = new Set();
const lastOkWrite = new Map();

async function save(service, fields) {
  if (mongoose.connection.readyState !== 1) return;
  try {
    await ServiceStatus.updateOne({ service }, { $set: fields }, { upsert: true });
  } catch {
    // Status tracking must never break the request it is observing.
  }
}

/** Strips anything that looks like a key or token before it is stored. */
const clean = (text) => String(text || 'Unknown error')
  .replace(/(key|token|secret|password)=([^&\s]+)/gi, '$1=***')
  .replace(/(gsk_|AIza|re_|Bearer )[A-Za-z0-9_\-.]{8,}/g, '$1***')
  .slice(0, 300);

function noteError(service, err) {
  failing.add(service);
  return save(service, { lastError: clean(err?.message || err), lastErrorAt: new Date() });
}

// Successes are written at most once a minute, or straight away after a failure.
function noteOk(service) {
  const now = Date.now();
  if (!failing.delete(service) && now - (lastOkWrite.get(service) || 0) < 60000) return Promise.resolve();
  lastOkWrite.set(service, now);
  return save(service, { lastOkAt: new Date(now) });
}

module.exports = { noteError, noteOk, clean };
