/**
 * Web push (free, sent through the browser vendor's own service). Off until the
 * VAPID keys are set. A failed push never fails the action that caused it.
 */
const PushSubscription = require('../models/PushSubscription');

let webpushPromise = null;
let configuredVapidKey = null;

async function getWebPush() {
  if (!webpushPromise) {
    webpushPromise = import('web-push').then((mod) => mod.default || mod);
  }
  const webpush = await webpushPromise;
  if (isPushConfigured()) {
    const subject = process.env.VAPID_SUBJECT || 'mailto:admin@example.com';
    const key = `${subject}|${process.env.VAPID_PUBLIC_KEY}|${process.env.VAPID_PRIVATE_KEY}`;
    if (configuredVapidKey !== key) {
      webpush.setVapidDetails(subject, process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
      configuredVapidKey = key;
    }
  }
  return webpush;
}

// The server posts to the address the browser gives it, so only real push services.
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/];

function isPushEndpoint(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && PUSH_HOSTS.some((host) => host.test(url.hostname));
  } catch {
    return false;
  }
}

const isPushConfigured = () => Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

async function sendPush(farmerId, message) {
  if (!isPushConfigured()) return 0;
  const rows = await PushSubscription.find({ farmer: farmerId }).lean();
  if (!rows.length) return 0;
  const webpush = await getWebPush();
  const options = {
    TTL: 6 * 60 * 60,
    timeout: 5000,
    vapidDetails: {
      subject: process.env.VAPID_SUBJECT || 'mailto:admin@example.com',
      publicKey: process.env.VAPID_PUBLIC_KEY,
      privateKey: process.env.VAPID_PRIVATE_KEY,
    },
  };
  const payload = JSON.stringify({ title: 'HarvQ', body: message, url: '/farmer/home' });
  const results = await Promise.all(rows.map(async (row) => {
    try {
      await webpush.sendNotification({ endpoint: row.endpoint, keys: row.keys }, payload, options);
      return 1;
    } catch (err) {
      // 404 / 410: the browser dropped this subscription.
      if (err.statusCode === 404 || err.statusCode === 410) await PushSubscription.deleteOne({ _id: row._id });
      else console.warn('[push] send failed:', err.statusCode || err.message);
      return 0;
    }
  }));
  return results.reduce((a, b) => a + b, 0);
}

module.exports = { sendPush, isPushConfigured, isPushEndpoint };
