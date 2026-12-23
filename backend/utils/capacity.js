/**
 * How many bags a centre can hold. Every booking that is not cancelled or absent
 * occupies space (weighed bags once weighed, planned bags before that) until the
 * centre records the stock as dispatched.
 */
const Booking = require('../models/Booking');
const Centre = require('../models/Centre');

const DEFAULT_INVENTORY_CAPACITY = 5000;
const DEFAULT_MIN_INVENTORY_CAPACITY = 1000;

async function stockFor(centre, session = null) {
  const query = Booking.aggregate([
    { $match: { centre: centre._id, queueStatus: { $nin: ['cancelled', 'absent'] } } },
    { $group: { _id: null, bags: { $sum: { $ifNull: ['$quantity', { $ifNull: ['$plannedQuantity', 0] }] } } } },
  ]);
  if (session) query.session(session);
  const [row] = await query;
  const capacity = centre.inventoryCapacity ?? DEFAULT_INVENTORY_CAPACITY;
  const used = Math.max(0, (row?.bags || 0) - (centre.stockDispatched || 0));
  return { capacity, used, free: Math.max(0, capacity - used) };
}

/** Refuses a booking that would overfill the centre. Call inside the booking transaction. */
async function assertHasSpace(session, centre, bags) {
  // Writing to the centre first makes two simultaneous bookings conflict, so one retries and re-counts.
  await Centre.updateOne({ _id: centre._id }, { $inc: { stockRevision: 1 } }, { session, timestamps: false });
  const { free } = await stockFor(centre, session);
  if (bags > free) {
    const message = free === 0
      ? 'This centre is full. Please choose another centre.'
      : `This centre only has space for ${free} more bags. Lower the quantity or choose another centre.`;
    throw Object.assign(new Error(message), { status: 409 });
  }
}

module.exports = { stockFor, assertHasSpace, DEFAULT_INVENTORY_CAPACITY, DEFAULT_MIN_INVENTORY_CAPACITY };
