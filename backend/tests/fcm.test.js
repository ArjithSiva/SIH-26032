const test = require('node:test');
const assert = require('node:assert/strict');
const {
  coerceFcmData,
  shouldPruneToken,
  channelForEvent,
  isFcmConfigured,
  sendFcmToUser,
} = require('../services/fcmService');

test('coerceFcmData converts values to strings and drops empty/null entries', () => {
  const out = coerceFcmData({
    event: 'call_requested',
    bookingId: 12345,
    empty: '',
    missing: null,
    undef: undefined,
    spaced: '  ok  ',
  });
  assert.deepEqual(out, {
    event: 'call_requested',
    bookingId: '12345',
    spaced: 'ok',
  });
});

test('shouldPruneToken prunes only definitive invalid/unregistered errors', () => {
  assert.equal(shouldPruneToken(404, 'not found'), true);
  assert.equal(shouldPruneToken(400, '{"error":{"details":[{"errorCode":"UNREGISTERED"}]}}'), true);
  assert.equal(shouldPruneToken(400, 'INVALID_ARGUMENT: Invalid registration token'), true);
  assert.equal(shouldPruneToken(429, 'QUOTA_EXCEEDED'), false);
  assert.equal(shouldPruneToken(500, 'INTERNAL'), false);
  assert.equal(shouldPruneToken(503, 'UNAVAILABLE'), false);
});

test('channelForEvent maps events to expected Android notification channels', () => {
  assert.equal(channelForEvent('call_requested'), 'harvq_calls');
  assert.equal(channelForEvent('complaint_updated'), 'harvq_complaints');
  assert.equal(channelForEvent('announcement_published'), 'harvq_announcements');
  assert.equal(channelForEvent('turn_alert'), 'harvq_queue');
});

test('sendFcmToUser safely no-ops when FIREBASE_SERVICE_ACCOUNT_JSON is unset', async () => {
  const prev = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  assert.equal(isFcmConfigured(), false);
  const sent = await sendFcmToUser('507f1f77bcf86cd799439011', { title: 'Test', body: 'Hello' });
  assert.equal(sent, 0);
  if (prev !== undefined) process.env.FIREBASE_SERVICE_ACCOUNT_JSON = prev;
});
