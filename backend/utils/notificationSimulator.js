const Notification = require('../models/Notification');
const Farmer = require('../models/Farmer');
const { sendPush } = require('../services/pushService');

/**
 * Records a notification as a real SMS/WhatsApp/push send would. Nothing is
 * sent to a telecom provider yet; calling one here is the only change needed.
 *
 * recipientRole picks who it is for: 'farmer' (needs `farmer`), 'officer'
 * (needs `centre`) or 'admin' (one shared inbox).
 */
async function sendNotification({ recipientRole = 'farmer', farmer, centre, channel, event, message }) {
  return Notification.create({
    recipientRole,
    farmer: recipientRole === 'farmer' ? farmer : undefined,
    centre: recipientRole === 'officer' ? centre : undefined,
    channel,
    event,
    message,
  });
}

// Applies a farmer's SMS / WhatsApp switches. The in-app entry is never
// switched off: if nothing else is left the message is kept as 'push'.
function templatesFor(templates, preferences = {}) {
  const off = { sms: preferences.notifySms === false, whatsapp: preferences.notifyWhatsapp === false };
  const kept = Object.fromEntries(Object.entries(templates).filter(([channel]) => !off[channel]));
  return Object.keys(kept).length ? kept : { push: Object.values(templates)[0] };
}

/**
 * Fans a single event out across the channels the brief lists (SMS,
 * WhatsApp, push). Each channel gets its own row/message so the simulator
 * panel can show all three "arriving" the way a farmer would actually see them.
 */
async function broadcastEvent({ recipientRole = 'farmer', farmer, centre, event, templates: all }) {
  let templates = all;
  if (recipientRole === 'farmer' && (all.sms || all.whatsapp)) {
    const found = await Farmer.findById(farmer).select('preferences.notifySms preferences.notifyWhatsapp').lean();
    templates = templatesFor(all, found?.preferences);
  }
  const channels = Object.keys(templates);
  const results = await Promise.all(
    channels.map((channel) =>
      sendNotification({ recipientRole, farmer, centre, channel, event, message: templates[channel] })
    )
  );
  if (recipientRole === 'farmer') {
    await sendPush(farmer, all.push || all.sms || Object.values(all)[0])
      .catch((err) => console.warn('[push]', err.message));
  }
  return results;
}

module.exports = { sendNotification, broadcastEvent, templatesFor };
