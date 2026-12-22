const test = require('node:test');
const assert = require('node:assert');
const { getKeys } = require('../services/ai/keys');
const { syncProvider, clearMemory } = require('../services/ai/registry');
const gemini = require('../services/ai/gemini');
const { purgeStorage, selectExpired } = require('../services/storagePurge');

const model = (modelId, score = 1) => ({ modelId, capabilities: ['chat'], score });
const fakeStore = (initial) => {
  let rows = initial.map((id) => model(id));
  return {
    list: async () => rows,
    replace: async (_p, next) => {
      const before = rows.map((r) => r.modelId);
      const ids = next.map((m) => m.modelId);
      rows = next;
      return { added: ids.filter((i) => !before.includes(i)), removed: before.filter((i) => !ids.includes(i)) };
    },
    remove: async () => {},
  };
};

test('keys are collected from every variable and de-duplicated', () => {
  const env = { GROQ_API_KEY: 'a, b', GROQ_API_KEY_2: 'c', GROQ_API_KEY_9: 'a' };
  assert.deepStrictEqual(getKeys('groq', env), ['a', 'b', 'c']);
});

test('registry merges all accounts and deletes retired models', async () => {
  clearMemory();
  const adapter = { listModels: async (key) => (key === 'k1' ? [model('new')] : [model('new'), model('extra')]) };
  const result = await syncProvider('groq', adapter, { store: fakeStore(['old']), keys: ['k1', 'k2'] });
  assert.deepStrictEqual(result.removed, ['old']);
  assert.deepStrictEqual(result.added.sort(), ['extra', 'new']);
});

test('registry keeps the stored list when the provider is down', async () => {
  const store = fakeStore(['old']);
  const adapter = { listModels: async () => { throw new Error('outage'); } };
  const result = await syncProvider('groq', adapter, { store, keys: ['k1'] });
  assert.strictEqual(result.ok, false);
  assert.strictEqual((await store.list()).length, 1);
});

test('newer stable Gemini Flash outranks older and preview models', () => {
  assert.ok(gemini.scoreModel('gemini-3.5-flash') > gemini.scoreModel('gemini-2.5-flash'));
  assert.ok(gemini.scoreModel('gemini-3.5-flash') > gemini.scoreModel('gemini-3.5-flash-preview'));
});

const now = Date.parse('2026-12-22T00:00:00Z');
const file = (public_id, created_at, extra = {}) => ({ public_id, created_at, bytes: 10, ...extra });

test('purge only selects our files older than 30 days', () => {
  const picked = selectExpired([
    file('harvq/a', '2026-10-01T00:00:00Z'),
    file('harvq/b', '2026-12-20T00:00:00Z'),
    file('someone-else/c', '2026-01-01T00:00:00Z'),
    file('d', '2026-10-01T00:00:00Z', { asset_folder: 'harvq/crop-photos' }),
  ], now);
  assert.deepStrictEqual(picked.map((r) => r.public_id), ['harvq/a', 'd']);
});

test('dry run deletes nothing', async () => {
  let calls = 0;
  const api = {
    resources: async () => ({ resources: [file('harvq/a', '2026-01-01T00:00:00Z')] }),
    delete_resources: async () => { calls += 1; return { deleted: {} }; },
  };
  const out = await purgeStorage({ dryRun: true, api, now });
  assert.strictEqual(out.expired, 3);
  assert.strictEqual(calls, 0);
});
