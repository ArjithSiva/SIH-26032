/**
 * Model registry. No model id is written in the code: we ask each provider
 * what every key can access, store that in MongoDB, and delete rows for
 * models that have disappeared.
 */
const mongoose = require('mongoose');
const AiModel = require('../../models/AiModel');
const { getKeys } = require('./keys');

const MEMORY_MS = 10 * 60 * 1000;
const STALE_MS = 24 * 60 * 60 * 1000;
const memory = new Map(); // provider -> { at, models }

const dbReady = () => mongoose.connection.readyState === 1;

const mongoStore = {
  async list(provider) {
    if (!dbReady()) return [];
    return AiModel.find({ provider }).lean();
  },
  async replace(provider, models) {
    if (!dbReady()) return { added: [], removed: [] };
    const before = (await AiModel.find({ provider }).select('modelId').lean()).map((m) => m.modelId);
    const ids = models.map((m) => m.modelId);
    if (ids.length) {
      await AiModel.bulkWrite(
        models.map((m) => ({
          updateOne: { filter: { provider, modelId: m.modelId }, update: { $set: m }, upsert: true },
        }))
      );
    }
    await AiModel.deleteMany({ provider, modelId: { $nin: ids } });
    return {
      added: ids.filter((id) => !before.includes(id)),
      removed: before.filter((id) => !ids.includes(id)),
    };
  },
  async mark(provider, modelId, working) {
    if (dbReady()) await AiModel.updateOne({ provider, modelId }, { working, checkedAt: new Date() });
  },
  async remove(provider, modelId) {
    if (dbReady()) await AiModel.deleteOne({ provider, modelId });
  },
};

// Tested models first, refused ones last, then by score.
const rank = (m) => (m.working === true ? 0 : m.working === false ? 2 : 1);
const byScore = (a, b) => rank(a) - rank(b) || b.score - a.score || a.modelId.localeCompare(b.modelId);
const MAX_PROBES = 4;

/**
 * Lists models with every key and syncs the store. If no key could be listed
 * (outage, all rejected) the stored list is left untouched.
 */
async function syncProvider(provider, adapter, { store = mongoStore, keys = getKeys(provider) } = {}) {
  if (!keys.length) return { provider, configured: false, keys: 0, ok: false, total: 0, added: [], removed: [] };

  const results = await Promise.allSettled(keys.map((key) => adapter.listModels(key)));
  const seen = new Map();
  const errors = [];
  results.forEach((res, i) => {
    if (res.status === 'rejected') {
      errors.push(`key ${i + 1}: ${res.reason?.response?.status || res.reason?.message || 'failed'}`);
      return;
    }
    for (const model of res.value) {
      const hit = seen.get(model.modelId);
      if (hit) hit.keyCount += 1;
      else seen.set(model.modelId, { ...model, provider, keyCount: 1 });
    }
  });

  if (!seen.size) {
    return { provider, configured: true, keys: keys.length, ok: false, errors, total: 0, added: [], removed: [] };
  }

  const models = [...seen.values()].sort(byScore);
  const diff = await store.replace(provider, models);
  // Keep earlier test results for models that are still listed.
  const tested = new Map((await store.list(provider).catch(() => [])).map((m) => [m.modelId, m.working]));
  memory.set(provider, {
    at: Date.now(),
    models: models.map((m) => ({ ...m, working: tested.get(m.modelId) ?? null })).sort(byScore),
  });
  return { provider, configured: true, keys: keys.length, ok: true, errors, total: models.length, ...diff };
}

async function getModels(provider, adapter, { forceRefresh = false, store = mongoStore } = {}) {
  const cached = memory.get(provider);
  if (!forceRefresh && cached && Date.now() - cached.at < MEMORY_MS) return cached.models;

  if (!forceRefresh) {
    const rows = await store.list(provider).catch(() => []);
    const newest = Math.max(0, ...rows.map((r) => new Date(r.updatedAt || 0).getTime()));
    if (rows.length && Date.now() - newest < STALE_MS) {
      const models = rows.sort(byScore);
      memory.set(provider, { at: Date.now(), models });
      return models;
    }
  }

  const summary = await syncProvider(provider, adapter, { store });
  if (summary.ok) return memory.get(provider).models;
  // Listing failed: fall back to whatever we knew before.
  const rows = await store.list(provider).catch(() => []);
  if (rows.length) return rows.sort(byScore);
  throw new Error(summary.errors?.join(', ') || 'no API key configured');
}

/** Drop a model the provider rejected as unknown or retired. */
async function forgetModel(provider, modelId, { store = mongoStore } = {}) {
  const cached = memory.get(provider);
  if (cached) cached.models = cached.models.filter((m) => m.modelId !== modelId);
  await store.remove(provider, modelId).catch(() => {});
}

/**
 * Makes a real test call to the best candidates until one answers, so the
 * default is a model that works. A busy or slow provider proves nothing and
 * leaves the model as untested.
 */
async function verifyProvider(provider, adapter, { store = mongoStore, keys = getKeys(provider) } = {}) {
  if (!keys.length || !adapter.probe) return null;
  const models = await getModels(provider, adapter, { store });
  const candidates = models.filter((m) => m.capabilities.includes('chat')).sort((a, b) => b.score - a.score);
  for (const model of candidates.slice(0, MAX_PROBES)) {
    let working = null;
    try {
      // eslint-disable-next-line no-await-in-loop
      await adapter.probe(model.modelId, keys[0]);
      working = true;
    } catch (err) {
      const status = err.response?.status;
      if ([400, 403, 404].includes(status)) working = false;
      if (status === 401) return null; // the key is the problem, not the model
    }
    if (working !== null) {
      model.working = working;
      // eslint-disable-next-line no-await-in-loop
      await store.mark?.(provider, model.modelId, working);
    }
    if (working) {
      memory.set(provider, { at: Date.now(), models: [...models].sort(byScore) });
      return model.modelId;
    }
  }
  memory.set(provider, { at: Date.now(), models: [...models].sort(byScore) });
  return null;
}

const clearMemory = () => memory.clear();

module.exports = { verifyProvider, rank, syncProvider, getModels, forgetModel, clearMemory, mongoStore };
