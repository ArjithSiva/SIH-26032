/**
 * Slot reminders. Serverless hosting has no background worker, so:
 *  - the in-app reminder is created when the farmer's app polls for
 *    notifications and a booking has entered their reminder window;
 *  - the email reminder goes out from a daily cron, the evening before.
 */
const Booking = require('../models/Booking');
const Farmer = require('../models/Farmer');
const { broadcastEvent } = require('../utils/notificationSimulator');
const { todayIST } = require('../utils/istTime');
const { sendAlertEmail } = require('./mailService');

const HOUR = 60 * 60 * 1000;
const at = (date, time) => new Date(`${date}T${time}:00+05:30`).getTime();
const tomorrowIST = (now = new Date()) => todayIST(new Date(now.getTime() + 24 * HOUR));
// Booked, not yet arrived.
const UPCOMING = { queueStatus: 'waiting', procurementStage: 'booked' };

function isReminderDue(booking, hoursBefore, now = new Date()) {
  const t = now.getTime();
  return t >= at(booking.date, booking.startTime) - hoursBefore * HOUR && t < at(booking.date, booking.endTime);
}

const describe = (b) => `token ${b.token} at ${b.centre?.name || 'your centre'}, ${b.date} ${b.startTime}-${b.endTime}`;

// Marking the booking first means two polls at once cannot both send.
const claim = (id, field) => Booking.findOneAndUpdate({ _id: id, [field]: null }, { [field]: new Date() });

async function sendDueReminders(farmerId, now = new Date()) {
  const bookings = await Booking.find({
    ...UPCOMING,
    farmer: farmerId,
    reminderSentAt: null,
    date: { $in: [todayIST(now), tomorrowIST(now)] },
  }).populate('centre', 'name').lean();
  if (!bookings.length) return 0;

  const farmer = await Farmer.findById(farmerId).select('preferences.reminderHoursBefore').lean();
  const hoursBefore = farmer?.preferences?.reminderHoursBefore || 2;

  let sent = 0;
  for (const booking of bookings.filter((b) => isReminderDue(b, hoursBefore, now))) {
    // eslint-disable-next-line no-await-in-loop
    if (!(await claim(booking._id, 'reminderSentAt'))) continue;
    const message = `Reminder: your slot is coming up - ${describe(booking)}.`;
    // eslint-disable-next-line no-await-in-loop
    await broadcastEvent({ farmer: farmerId, event: 'slot_reminder', templates: { push: message } });
    sent += 1;
  }
  return sent;
}

async function emailTomorrowsReminders(now = new Date()) {
  const bookings = await Booking.find({ ...UPCOMING, date: tomorrowIST(now), reminderEmailSentAt: null })
    .populate('farmer', 'name email preferences.notifyEmail')
    .populate('centre', 'name');

  let sent = 0;
  for (const booking of bookings) {
    const { farmer } = booking;
    if (!farmer?.email || !farmer.preferences?.notifyEmail) continue;
    // eslint-disable-next-line no-await-in-loop
    const result = await sendAlertEmail({
      to: farmer.email,
      title: 'Your procurement slot is tomorrow',
      message: `Hello ${farmer.name}, this is a reminder for ${describe(booking)}.`,
    });
    if (result.sent) {
      // eslint-disable-next-line no-await-in-loop
      await claim(booking._id, 'reminderEmailSentAt');
      sent += 1;
    }
  }
  return sent;
}

// For the external scheduler: reaches farmers whose app is closed (by web push).
async function sendAllDueReminders(now = new Date()) {
  const farmers = await Booking.distinct('farmer', {
    ...UPCOMING,
    reminderSentAt: null,
    date: { $in: [todayIST(now), tomorrowIST(now)] },
  });
  let sent = 0;
  for (const farmer of farmers) {
    // eslint-disable-next-line no-await-in-loop
    sent += await sendDueReminders(farmer, now);
  }
  return sent;
}

module.exports = { isReminderDue, sendDueReminders, sendAllDueReminders, emailTomorrowsReminders };
