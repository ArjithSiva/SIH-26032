/**
 * Tries models (best first) against every key. A retired model is removed from
 * the registry; a rejected or rate-limited key moves on to the next key.
 */
const { getKeys } = require('./keys');
const registry = require('./registry');
const { noteError, noteOk } = require('../../utils/serviceStatus');

const RETIRED = /decommission|deprecat|no longer (available|supported)|not found|does not exist|not supported for/i;

async function withFailover({ provider, adapter, capability, attempt, preferred, deadlineMs = 40000 }) {
  const keys = getKeys(provider);
  if (!keys.length) throw new Error(`${provider}: no API key set`);

  const all = await registry.getModels(provider, adapter);
  const usable = all.filter((m) => m.capabilities.includes(capability));
  // GROQ_MODEL / GEMINI_MODEL only reorder the list; a stale value is ignored.
  usable.sort((a, b) => Number(b.modelId === preferred) - Number(a.modelId === preferred));
  if (!usable.length) throw new Error(`${provider}: no ${capability} model available to these keys`);

  const started = Date.now();
  let lastError = 'no attempt made';
  for (const model of usable.slice(0, 5)) {
    for (let i = 0; i < keys.length; i += 1) {
      if (Date.now() - started > deadlineMs) {
        await noteError(provider, `timed out (${lastError})`);
        throw new Error(`${provider}: timed out (${lastError})`);
      }
      try {
        const result = await attempt(model.modelId, keys[i]);
        await noteOk(provider);
        return result;
      } catch (err) {
        const status = err.response?.status;
        const detail = err.response?.data?.error?.message || err.message;
        lastError = `${model.modelId}${status ? ` HTTP ${status}` : ''}: ${String(detail).slice(0, 200)}`;
        if (status === 401 || status === 403 || status === 429 || /api key not valid/i.test(detail)) continue;
        if (status === 404 || (status === 400 && RETIRED.test(detail))) {
          await registry.forgetModel(provider, model.modelId);
        }
        break; // next model
      }
    }
  }
  await noteError(provider, lastError);
  throw new Error(`${provider}: ${lastError}`);
}

module.exports = { withFailover, RETIRED };
