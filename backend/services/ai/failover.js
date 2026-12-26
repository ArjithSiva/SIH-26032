/**
 * Tries models (best first) against every key. A retired model is removed from
 * the registry; a rejected or rate-limited key moves on to the next key.
 */
const { getKeys } = require('./keys');
const registry = require('./registry');
const { noteError, noteOk } = require('../../utils/serviceStatus');

const RETIRED = /decommission|deprecat|no longer (available|supported)|not found|does not exist|not supported for/i;
const DEAD_KEY_ERROR = /free tier is not available|billing|api key not valid|invalid api key|permission denied/i;

function clipMessage(msg, max = 320) {
  const s = String(msg || '').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const cut = s.lastIndexOf(' ', max);
  return `${s.slice(0, cut > max * 0.6 ? cut : max).trim()}…`;
}

async function withFailover({ provider, adapter, capability, attempt, preferred, deadlineMs = 40000 }) {
  const keys = getKeys(provider);
  if (!keys.length) throw new Error(`${provider}: no API key set`);

  const all = await registry.getModels(provider, adapter);
  const usable = all.filter((m) => m.capabilities.includes(capability));
  // GROQ_MODEL / GEMINI_MODEL only reorder the list; a stale value is ignored.
  // Otherwise the model that passed its test call leads.
  usable.sort((a, b) => Number(b.modelId === preferred) - Number(a.modelId === preferred) || registry.rank(a) - registry.rank(b));
  if (!usable.length) throw new Error(`${provider}: no ${capability} model available to these keys`);

  const started = Date.now();
  const deadKeys = new Set();
  let lastError = 'no attempt made';
  for (const model of usable.slice(0, 5)) {
    for (let i = 0; i < keys.length; i += 1) {
      if (deadKeys.has(i)) continue;
      if (Date.now() - started > deadlineMs) {
        await noteError(provider, `timed out (${lastError})`);
        throw new Error(`${provider}: timed out (${lastError})`);
      }
      try {
        const left = Math.max(3000, deadlineMs - (Date.now() - started));
        const result = await attempt(model.modelId, keys[i], Math.min(25000, left));
        await noteOk(provider);
        return result;
      } catch (err) {
        const status = err.response?.status;
        const detail = err.response?.data?.error?.message || err.message;
        lastError = `${model.modelId}${status ? ` HTTP ${status}` : ''}: ${clipMessage(detail)}`;
        if (status === 401 || (status === 403 && DEAD_KEY_ERROR.test(detail)) || /api key not valid/i.test(detail)) {
          deadKeys.add(i);
          continue;
        }
        if (status === 403 || status === 429) continue;
        if (status === 404 || (status === 400 && RETIRED.test(detail))) {
          await registry.forgetModel(provider, model.modelId);
        }
        break; // next model
      }
    }
    if (deadKeys.size >= keys.length) break;
  }
  await noteError(provider, lastError);
  throw new Error(`${provider}: ${lastError}`);
}

module.exports = { withFailover, RETIRED };
