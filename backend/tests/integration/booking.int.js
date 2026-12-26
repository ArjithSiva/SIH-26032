/**
 * Needs a throwaway MongoDB replica set:
 *   MONGODB_TEST_URI="mongodb://127.0.0.1:27017/?directConnection=true" npm run test:db
 * It drops the harvq_test database first, so never point it at real data.
 */
const test = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const Booking = require('../../models/Booking');
const Centre = require('../../models/Centre');
const Farmer = require('../../models/Farmer');
const Slot = require('../../models/Slot');
const { reserveSlot } = require('../../services/bookingService');

const uri = process.env.MONGODB_TEST_URI;
if (!uri) throw new Error('Set MONGODB_TEST_URI to a throwaway replica set');

const DATE = '2999-01-05';

async function book(farmer, slotId, centreId, bags) {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const slot = await Slot.findById(slotId).session(session);
      const centre = await Centre.findById(centreId).session(session);
      await reserveSlot(session, { farmer, slot, centre, plannedQuantity: bags, channel: 'web' });
    });
  } finally {
    await session.endSession();
  }
}

const settle = async (jobs) => {
  const results = await Promise.allSettled(jobs);
  return {
    ok: results.filter((r) => r.status === 'fulfilled').length,
    errors: results.filter((r) => r.status === 'rejected').map((r) => r.reason.message),
  };
};

test.before(async () => {
  await mongoose.connect(uri, { dbName: 'harvq_test' });
  await mongoose.connection.dropDatabase();
  await Promise.all([Booking, Centre, Farmer, Slot].map((m) => m.init()));
});
test.after(() => mongoose.disconnect());

async function setup(name, { capacity, inventoryCapacity, farmers }) {
  const centre = await Centre.create({ name, district: 'Test', codePrefix: name, inventoryCapacity });
  const slot = await Slot.create({ centre: centre._id, date: DATE, startTime: '09:00', endTime: '10:00', capacity });
  const people = await Farmer.create(Array.from({ length: farmers }, (_, i) => ({
    name: `F${i}`, mobileNumber: `${name === 'SLOT' ? 8 : 7}${String(i).padStart(9, '0')}`,
  })));
  return { centre, slot, people };
}

test('simultaneous bookings never exceed the slot capacity', async () => {
  const { centre, slot, people } = await setup('SLOT', { capacity: 5, inventoryCapacity: 5000, farmers: 20 });
  const { ok, errors } = await settle(people.map((f) => book(f, slot._id, centre._id, 1)));
  assert.equal(ok, 5, errors.join(' | '));
  assert.equal(await Booking.countDocuments({ slot: slot._id }), 5);
  assert.equal((await Slot.findById(slot._id)).bookedCount, 5);
  const numbers = await Booking.distinct('dailyQueueNumber', { slot: slot._id });
  assert.equal(numbers.length, 5);
});

test('simultaneous bookings never overfill the centre', async () => {
  const { centre, slot, people } = await setup('STOCK', { capacity: 50, inventoryCapacity: 30, farmers: 10 });
  const { ok, errors } = await settle(people.map((f) => book(f, slot._id, centre._id, 10)));
  assert.equal(ok, 3, errors.join(' | '));
});

test('the queue queries use an index', async () => {
  const id = new mongoose.Types.ObjectId();
  for (const query of [{ centre: id, date: DATE }, { slot: id, queueStatus: 'waiting' }, { farmer: id }]) {
    // eslint-disable-next-line no-await-in-loop
    const plan = await Booking.find(query).explain('queryPlanner');
    assert.match(JSON.stringify(plan.queryPlanner.winningPlan), /IXSCAN/, JSON.stringify(query));
  }
});
