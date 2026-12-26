/**
 * A booking whose day is over and whose farmer never checked in is missed.
 * It is stored as 'absent' (shown as "Missed"), which already frees storage
 * space, and it no longer expects a payment.
 */
const Booking = require('../models/Booking');
const Slot = require('../models/Slot');
const { todayIST } = require('../utils/istTime');

const missedFilter = (filter = {}, today = todayIST()) => ({
  ...filter,
  queueStatus: 'waiting',
  procurementStage: 'booked',
  date: filter.date && filter.date < today ? filter.date : { $lt: today },
});

async function markMissed(filter = {}) {
  // Asking about today or a future day: nothing there can be missed yet.
  if (filter.date && filter.date >= todayIST()) return 0;
  const stale = await Booking.find(missedFilter(filter)).select('_id').lean();
  let marked = 0;
  for (const { _id } of stale) {
    // Conditional update, so two requests at once cannot free the same seat twice.
    const booking = await Booking.findOneAndUpdate(
      missedFilter({ _id }),
      { $set: { queueStatus: 'absent', paymentStatus: 'not_applicable' } },
      { new: true }
    );
    if (!booking) continue;
    await Slot.updateOne({ _id: booking.slot, bookedCount: { $gt: 0 } }, { $inc: { bookedCount: -1 } });
    marked += 1;
  }
  return marked;
}

module.exports = { markMissed, missedFilter };
