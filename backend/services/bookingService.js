/**
 * The one place a slot is turned into a booking, shared by web, IVR and the
 * centre's walk-in counter. Must run inside a transaction.
 */
const Booking = require('../models/Booking');
const CropRate = require('../models/CropRate');
const { buildToken } = require('../utils/tokenGenerator');
const { assertHasSpace } = require('../utils/capacity');
const { isSlotOver } = require('../utils/istTime');

const isClosedOn = (centre, date) => (centre.closures || []).some((c) => c.date === date);

// The centre's crop list and per-farmer cap. A centre with no list takes any crop.
function assertCropAccepted(centre, crop, quantity) {
  if (!crop || !centre.crops?.length) return;
  const accepted = centre.crops.find((c) => c.name === crop);
  if (!accepted) throw Object.assign(new Error('This centre does not accept that crop'), { status: 400 });
  if (accepted.maxQuantity && quantity > accepted.maxQuantity) {
    throw Object.assign(new Error(`This centre accepts at most ${accepted.maxQuantity} per farmer for ${crop}`), { status: 400 });
  }
}

function assertSlotBookable(centre, slot, now = new Date()) {
  if (isSlotOver(slot, now)) {
    throw Object.assign(new Error('This time slot has already passed'), { status: 409 });
  }
  if (isClosedOn(centre, slot.date)) {
    throw Object.assign(new Error('The centre is closed on this date'), { status: 409 });
  }
  if (slot.isClosed || slot.bookedCount >= slot.capacity) {
    throw Object.assign(new Error('This slot is no longer available'), { status: 409 });
  }
}

async function reserveSlot(session, { farmer, slot, centre, crop, plannedQuantity, bank, channel, extra = {} }) {
  assertSlotBookable(centre, slot);
  if (!Number.isInteger(plannedQuantity) || plannedQuantity < 1) {
    throw Object.assign(new Error('Enter at least 1 bag'), { status: 400 });
  }
  assertCropAccepted(centre, crop, plannedQuantity);
  await assertHasSpace(session, centre, plannedQuantity);

  let unit = null;
  let officialRatePerUnit = null;
  let estimatedValue = null;
  if (crop) {
    const rate = await CropRate.findOne({ crop }).session(session);
    if (rate) {
      unit = rate.unit;
      officialRatePerUnit = rate.ratePerUnit;
      estimatedValue = Number((plannedQuantity * rate.ratePerUnit).toFixed(2));
    }
  }

  slot.bookedCount += 1;
  await slot.save({ session });

  // Daily queue number counts every booking at this centre on this date, inside
  // the transaction so two bookings cannot land on the same number.
  const dailyQueueNumber = (await Booking.countDocuments({ centre: slot.centre, date: slot.date }).session(session)) + 1;
  const token = await buildToken({ centre, date: slot.date, crop, slotId: slot._id, dailyQueueNumber });

  const [booking] = await Booking.create(
    [{
      token,
      farmer: farmer._id,
      centre: slot.centre,
      slot: slot._id,
      date: slot.date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      channel,
      crop,
      unit,
      plannedQuantity,
      officialRatePerUnit,
      estimatedValue,
      dailyQueueNumber,
      bankSnapshot: bank?.accountNumber
        ? {
            accountHolderName: bank.accountHolderName,
            bankName: bank.bankName,
            accountNumberLast4: bank.accountNumber.slice(-4),
            ifscCode: bank.ifscCode,
          }
        : undefined,
      paymentStatus: 'pending',
      ...extra,
    }],
    { session }
  );
  return booking;
}

module.exports = { reserveSlot, assertSlotBookable, assertCropAccepted, isClosedOn };
