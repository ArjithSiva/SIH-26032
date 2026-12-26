/**
 * "Your turn is near": sent once, when a checked-in farmer has at most
 * ALERT_AHEAD farmers in front of them in the same slot.
 */
const Booking = require('../models/Booking');
const { broadcastEvent } = require('../utils/notificationSimulator');

const ALERT_AHEAD = 2;

async function sendTurnAlerts(slotId) {
  const next = await Booking.find({ slot: slotId, queueStatus: 'waiting', procurementStage: { $ne: 'booked' } })
    .sort({ checkedInAt: 1 })
    .limit(ALERT_AHEAD + 1)
    .select('token farmer turnAlertSentAt')
    .lean();

  let sent = 0;
  for (const [ahead, booking] of next.entries()) {
    if (booking.turnAlertSentAt) continue;
    // eslint-disable-next-line no-await-in-loop
    if (!(await Booking.findOneAndUpdate({ _id: booking._id, turnAlertSentAt: null }, { turnAlertSentAt: new Date() }))) continue;
    const position = ahead === 0 ? 'You are next' : `${ahead} farmer${ahead > 1 ? 's' : ''} ahead of you`;
    const message = `Your turn is near: ${position} (token ${booking.token}). Please stay close to the counter.`;
    // eslint-disable-next-line no-await-in-loop
    await broadcastEvent({ farmer: booking.farmer, event: 'turn_near', templates: { sms: message, push: message } });
    sent += 1;
  }
  return sent;
}

// An alert problem must never fail the officer's action.
const alertQueue = (slotId) => sendTurnAlerts(slotId).catch((err) => console.warn('[turn-alert]', err.message));

module.exports = { sendTurnAlerts, alertQueue, ALERT_AHEAD };
