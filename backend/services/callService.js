/**
 * Farmer - officer voice calls through LiveKit. The server only hands out a
 * short-lived, audio-only pass for one booking's room.
 */
const { AccessToken, TrackSource } = require('livekit-server-sdk');
const { todayIST } = require('../utils/istTime');

const RING_MS = 10 * 60 * 1000;

const isCallConfigured = () => Boolean(process.env.LIVEKIT_URL && process.env.LIVEKIT_API_KEY && process.env.LIVEKIT_API_SECRET);
const isRinging = (booking, now = Date.now()) => Boolean(booking.callRequestedAt) && now - new Date(booking.callRequestedAt).getTime() < RING_MS;

// Only an upcoming or in-progress visit can be called about.
function assertCanCall(user, booking, now = new Date()) {
  const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
  if (user.role === 'farmer' && String(booking.farmer) !== String(user.id)) fail(403, 'This is not your booking');
  if (user.role === 'officer' && String(booking.centre) !== String(user.centre)) fail(403, 'Not authorised for this centre');
  if (!['waiting', 'processing'].includes(booking.queueStatus) || booking.date < todayIST(now)) {
    fail(409, 'This booking is closed, so it cannot be called about');
  }
  if (user.role === 'officer' && !isRinging(booking, now.getTime())) fail(409, 'The farmer is no longer waiting on a call');
}

async function callPass({ role, id, name, bookingId }) {
  const room = `harvq-${bookingId}`;
  const token = new AccessToken(process.env.LIVEKIT_API_KEY, process.env.LIVEKIT_API_SECRET, {
    identity: `${role}-${id}`,
    name,
    ttl: '15m',
  });
  token.addGrant({ roomJoin: true, room, canPublish: true, canSubscribe: true, canPublishData: false, canPublishSources: [TrackSource.MICROPHONE] });
  return { url: process.env.LIVEKIT_URL, token: await token.toJwt(), room };
}

module.exports = { isCallConfigured, isRinging, assertCanCall, callPass, RING_MS };
