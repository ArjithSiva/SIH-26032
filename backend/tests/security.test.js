const test = require('node:test');
const assert = require('node:assert');
const { isDemoNumber } = require('../utils/demoAccess');
const { maskFarmer } = require('../middleware/farmerAccess');
const { lookupFarmerByMobile } = require('../controllers/authController');
const { assertCanCall, callPass } = require('../services/callService');
const { isPushEndpoint } = require('../services/pushService');
const { verifyProvider, clearMemory } = require('../services/ai/registry');

const response = () => ({
  code: 200,
  status(code) { this.code = code; return this; },
  json(body) { this.body = body; return this; },
});

test('simulated OTP allows any number with SIMULATE_OTP=true or *, otherwise only listed demo numbers', () => {
  assert.equal(isDemoNumber('9876543210', { VERCEL: '1' }), false);
  assert.equal(isDemoNumber('9111111111', { VERCEL: '1', SIMULATE_OTP: 'true' }), true);
  assert.equal(isDemoNumber('9111111111', { VERCEL: '1', DEMO_OTP_NUMBERS: '*' }), true);
  assert.equal(isDemoNumber('9876543210', { VERCEL: '1', DEMO_OTP_NUMBERS: '9876543210, 9000000000' }), true);
  assert.equal(isDemoNumber('9111111111', { DEMO_OTP_NUMBERS: '9876543210' }), false);
  assert.equal(isDemoNumber('9111111111', { VERCEL: '1', SIMULATE_OTP: 'true', DEMO_OTP_NUMBERS: '9876543210' }), false);
});

test('farmer lookup refuses a query object instead of a number', async () => {
  const res = response();
  await lookupFarmerByMobile({ query: { mobileNumber: { $ne: 'x' } } }, res, (err) => { throw err; });
  assert.ok(res.code >= 400 && !res.body.token);
});

test('officers see only the last four digits', () => {
  const masked = maskFarmer({ mobileNumber: '9000000000', aadharNumber: '123412341234', bankDetails: { accountNumber: '000111222333' } });
  assert.equal(masked.aadharNumber, 'XXXX1234');
  assert.equal(masked.bankDetails.accountNumber, 'XXXX2333');
});

test('call passes are limited to the booking and its centre', () => {
  const booking = { farmer: 'f1', centre: 'c1', queueStatus: 'waiting', date: '2999-01-01', callRequestedAt: new Date() };
  assert.doesNotThrow(() => assertCanCall({ role: 'farmer', id: 'f1' }, booking));
  assert.doesNotThrow(() => assertCanCall({ role: 'officer', centre: 'c1' }, booking));
  assert.throws(() => assertCanCall({ role: 'farmer', id: 'f2' }, booking), /not your booking/);
  assert.throws(() => assertCanCall({ role: 'officer', centre: 'c2' }, booking), /centre/);
  assert.throws(() => assertCanCall({ role: 'officer', centre: 'c1' }, { ...booking, callRequestedAt: null }), /no longer waiting/);
  assert.throws(() => assertCanCall({ role: 'farmer', id: 'f1' }, { ...booking, queueStatus: 'cancelled' }), /closed/);
});

test('a call pass is audio only and for one room', async () => {
  Object.assign(process.env, { LIVEKIT_URL: 'wss://example.invalid', LIVEKIT_API_KEY: 'testkey', LIVEKIT_API_SECRET: 'x'.repeat(32) });
  const { token, room } = await callPass({ role: 'farmer', id: 'f1', name: 'Token 1', bookingId: 'b1' });
  const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
  assert.equal(room, 'harvq-b1');
  assert.equal(claims.video.room, 'harvq-b1');
  assert.deepEqual(claims.video.canPublishSources, ['microphone']);
  assert.equal(claims.video.canPublishData, false);
});

test('push is only sent to real push services', () => {
  assert.ok(isPushEndpoint('https://fcm.googleapis.com/fcm/send/abc'));
  assert.ok(isPushEndpoint('https://web.push.apple.com/abc'));
  for (const bad of ['http://fcm.googleapis.com/x', 'https://127.0.0.1/x', 'https://fcm.googleapis.com.evil.test/x', 'nonsense']) {
    assert.equal(isPushEndpoint(bad), false, bad);
  }
});

test('the default AI model is one that answered a test call', async () => {
  clearMemory();
  const rows = [3, 2, 1].map((score) => ({ modelId: `m${score}`, capabilities: ['chat'], score }));
  const store = { list: async () => rows, replace: async () => ({}), remove: async () => {} };
  const adapter = {
    listModels: async () => rows,
    probe: async (id) => { if (id === 'm3') throw Object.assign(new Error('gone'), { response: { status: 404 } }); },
  };
  assert.equal(await verifyProvider('test', adapter, { store, keys: ['k'] }), 'm2');
  assert.equal(rows[0].working, false);
  clearMemory();
});
