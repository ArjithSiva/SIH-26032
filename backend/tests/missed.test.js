const test = require('node:test');
const assert = require('node:assert/strict');
const { markMissed, missedFilter } = require('../services/missedBookings');
const { todayIST } = require('../utils/istTime');

test('only waiting, never checked-in bookings from past days are missed', () => {
  assert.deepEqual(missedFilter({ farmer: 'f' }, '2026-12-24'), {
    farmer: 'f', queueStatus: 'waiting', procurementStage: 'booked', date: { $lt: '2026-12-24' },
  });
  assert.equal(missedFilter({ date: '2026-12-20' }, '2026-12-24').date, '2026-12-20');
});

test('nothing dated today or later is ever marked', async () => {
  // Returns before touching the database.
  assert.equal(await markMissed({ date: todayIST() }), 0);
  assert.equal(await markMissed({ date: '2999-01-01' }), 0);
});
