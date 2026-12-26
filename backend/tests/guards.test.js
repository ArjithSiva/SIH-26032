const test = require('node:test');
const assert = require('node:assert/strict');
const { assertSlotBookable, assertCropAccepted } = require('../services/bookingService');
const { assertStageMove, assertOpenForCentre } = require('../controllers/procurementController');
const { isSlotOver } = require('../utils/istTime');

const noon = new Date('2026-12-24T06:30:00Z'); // 12:00 in India
const slot = (date, endTime) => ({ date, endTime, capacity: 5, bookedCount: 0 });
const booking = (over) => ({ queueStatus: 'waiting', procurementStage: 'checked_in', paymentStatus: 'pending', ...over });

test('slots are over once their end time passes in India', () => {
  assert.equal(isSlotOver(slot('2026-12-23', '18:00'), noon), true);
  assert.equal(isSlotOver(slot('2026-12-24', '12:00'), noon), true);
  assert.equal(isSlotOver(slot('2026-12-24', '12:30'), noon), false);
  assert.equal(isSlotOver(slot('2026-12-25', '09:00'), noon), false);
  assert.throws(() => assertSlotBookable({}, slot('2026-12-23', '18:00'), noon), /already passed/);
});

test('a centre only takes its own crops, up to the per-farmer limit', () => {
  const centre = { crops: [{ name: 'Paddy', maxQuantity: 50 }] };
  assert.doesNotThrow(() => assertCropAccepted(centre, 'Paddy', 50));
  assert.throws(() => assertCropAccepted(centre, 'Paddy', 51), /at most 50/);
  assert.throws(() => assertCropAccepted(centre, 'Maize', 1), /does not accept/);
  assert.doesNotThrow(() => assertCropAccepted({ crops: [] }, 'Maize', 1000));
});

test('stages only move forward on open bookings', () => {
  assert.doesNotThrow(() => assertStageMove(booking(), 'weighing'));
  assert.throws(() => assertStageMove(booking({ procurementStage: 'quality_verification' }), 'weighing'), /forward/);
  assert.throws(() => assertStageMove(booking({ procurementStage: 'booked' }), 'weighing'), /Check the farmer in/);
  assert.throws(() => assertStageMove(booking({ queueStatus: 'absent' }), 'weighing'), /closed/);
});

test('nothing changes once payment has been requested', () => {
  for (const paymentStatus of ['requested', 'processing', 'completed']) {
    assert.throws(() => assertOpenForCentre(booking({ paymentStatus, procurementStage: 'procurement_completed' })), /already been requested/);
  }
});

test('only real timing or capacity changes rebuild slots', () => {
  const { changesSlots } = require('../utils/slotGenerator');
  const centre = { openingTime: '08:00', closingTime: '17:00', slotDurationMinutes: 60, capacityPerSlot: 10 };
  assert.equal(changesSlots(centre, { capacityPerSlot: '10', openingTime: '08:00' }), false);
  assert.equal(changesSlots(centre, { crops: [] }), false);
  assert.equal(changesSlots(centre, { capacityPerSlot: 12 }), true);
  assert.equal(changesSlots(centre, { closingTime: '18:00' }), true);
});

test('reminders open at the chosen hours before the slot and close when it ends', () => {
  const { isReminderDue } = require('../services/reminders');
  const b = { date: '2026-12-24', startTime: '14:00', endTime: '15:00' };
  assert.equal(isReminderDue(b, 1, noon), false);
  assert.equal(isReminderDue(b, 2, noon), true);
  assert.equal(isReminderDue(b, 24, new Date('2026-12-24T10:00:00Z')), false);
});

test('switched-off channels are dropped but the in-app entry stays', () => {
  const { templatesFor } = require('../utils/notificationSimulator');
  const both = { sms: 'a', whatsapp: 'b' };
  assert.deepEqual(templatesFor(both), both);
  assert.deepEqual(templatesFor(both, { notifyWhatsapp: false }), { sms: 'a' });
  assert.deepEqual(templatesFor(both, { notifySms: false, notifyWhatsapp: false }), { push: 'a' });
});
