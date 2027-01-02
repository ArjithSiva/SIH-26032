/**
 * Firebase Cloud Messaging (HTTP v1) sender with zero extra npm dependencies.
 * Uses Node's built-in `crypto` to sign a short-lived RS256 service-account JWT
 * and caches the OAuth2 access token in module memory (~55 min TTL).
 *
 * Completely safe when `FIREBASE_SERVICE_ACCOUNT_JSON` is unset: returns 0 without throwing.
 * Uses bounded `AbortSignal.timeout(2500)` so Vercel serverless functions never stall.
 */
const crypto = require('crypto');
const DeviceToken = require('../models/DeviceToken');

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const SEND_TIMEOUT_MS = 2500;
const ACCESS_TOKEN_TTL_MS = 55 * 60 * 1000;

let cachedAccessToken = null;
let cachedTokenExpiresAt = 0;

function parseServiceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw || !String(raw).trim()) return null;
  try {
    const parsed = JSON.parse(String(raw).trim());
    if (!parsed.project_id || !parsed.client_email || !parsed.private_key) return null;
    return parsed;
  } catch {
    return null;
  }
}

const isFcmConfigured = () => Boolean(parseServiceAccount());

function base64Url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

async function getAccessToken(sa) {
  if (cachedAccessToken && Date.now() < cachedTokenExpiresAt) {
    return cachedAccessToken;
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64Url(JSON.stringify({
    iss: sa.client_email,
    scope: FCM_SCOPE,
    aud: TOKEN_URL,
    iat: nowSec,
    exp: nowSec + 3600,
  }));
  const signingInput = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = base64Url(signer.sign(sa.private_key));
  const assertion = `${signingInput}.${signature}`;

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-by-bearer',
      assertion,
    }).toString(),
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`FCM OAuth2 token exchange failed (${res.status})`);
  }
  const json = await res.json();
  cachedAccessToken = json.access_token;
  cachedTokenExpiresAt = Date.now() + ACCESS_TOKEN_TTL_MS;
  return cachedAccessToken;
}

/**
 * Coerces all FCM `data` payload values to non-null strings and omits empty/null entries.
 */
function coerceFcmData(data = {}) {
  const out = {};
  if (!data || typeof data !== 'object') return out;
  for (const [key, value] of Object.entries(data)) {
    if (value === null || value === undefined) continue;
    const str = String(value).trim();
    if (!str) continue;
    out[String(key)] = str;
  }
  return out;
}

/**
 * Only prune stale tokens on definitive registration errors (404 / UNREGISTERED
 * or 400 INVALID_ARGUMENT explicitly naming registration token).
 * Never prune on transient 429/500/503 responses.
 */
function shouldPruneToken(status, bodyText = '') {
  if (status === 404) return true;
  const upper = String(bodyText || '').toUpperCase();
  if (upper.includes('UNREGISTERED')) return true;
  if (
    status === 400 &&
    upper.includes('INVALID_ARGUMENT') &&
    upper.includes('REGISTRATION TOKEN')
  ) {
    return true;
  }
  return false;
}

async function sendToTokens(tokens, { title = 'HarvQ', body = '', data = {}, highPriority = false } = {}) {
  const sa = parseServiceAccount();
  if (!sa || !tokens.length) return 0;

  let accessToken;
  try {
    accessToken = await getAccessToken(sa);
  } catch (err) {
    console.warn('[fcm] auth failed:', err.message);
    return 0;
  }

  const endpoint = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(sa.project_id)}/messages:send`;
  const cleanData = coerceFcmData(data);
  const channelId = highPriority ? 'harvq_calls' : channelForEvent(cleanData.event);

  const results = await Promise.all(
    tokens.map(async (row) => {
      const payload = {
        message: {
          token: row.token,
          notification: { title: String(title || 'HarvQ'), body: String(body || '') },
          data: cleanData,
          android: {
            priority: highPriority ? 'high' : 'normal',
            notification: { channel_id: channelId },
          },
        },
      };
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
        });
        if (res.ok) return 1;
        const errText = await res.text().catch(() => '');
        if (shouldPruneToken(res.status, errText)) {
          await DeviceToken.deleteOne({ _id: row._id }).catch(() => {});
        } else {
          console.warn('[fcm] send failed:', res.status);
        }
        return 0;
      } catch (err) {
        console.warn('[fcm] send error:', err.message);
        return 0;
      }
    })
  );

  return results.reduce((a, b) => a + b, 0);
}

function channelForEvent(event = '') {
  const e = String(event).toLowerCase();
  if (e.includes('call')) return 'harvq_calls';
  if (e.includes('complaint')) return 'harvq_complaints';
  if (e.includes('announcement')) return 'harvq_announcements';
  return 'harvq_queue';
}

async function sendFcmToUser(userId, message) {
  if (!isFcmConfigured() || !userId) return 0;
  const rows = await DeviceToken.find({ userId }).lean();
  return sendToTokens(rows, message);
}

async function sendFcmToCentre(centreId, message) {
  if (!isFcmConfigured() || !centreId) return 0;
  const rows = await DeviceToken.find({ role: 'officer', centre: centreId }).lean();
  return sendToTokens(rows, message);
}

async function sendFcmToRole(role, message) {
  if (!isFcmConfigured() || !role) return 0;
  const rows = await DeviceToken.find({ role }).lean();
  return sendToTokens(rows, message);
}

module.exports = {
  isFcmConfigured,
  coerceFcmData,
  shouldPruneToken,
  channelForEvent,
  sendFcmToUser,
  sendFcmToCentre,
  sendFcmToRole,
};
