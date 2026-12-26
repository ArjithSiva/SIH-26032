const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { getRedis, isRedisConfigured } = require('../services/redisService');

// Serverless instances do not share memory, so the low-traffic limits are
// counted in Upstash when it is configured.
function sharedStore(prefix) {
  if (!isRedisConfigured()) return {};
  let windowMs = 60000;
  const full = (key) => `harvq:limit:${prefix}:${key}`;
  return {
    passOnStoreError: true,
    store: {
      init: (options) => { windowMs = options.windowMs; },
      async increment(key) {
        const redis = getRedis();
        const totalHits = await redis.incr(full(key));
        if (totalHits === 1) await redis.pexpire(full(key), windowMs);
        const ttl = await redis.pttl(full(key));
        return { totalHits, resetTime: new Date(Date.now() + Math.max(0, ttl)) };
      },
      decrement: async (key) => { await getRedis().decr(full(key)); },
      resetKey: async (key) => { await getRedis().del(full(key)); },
    },
  };
}

function userOrIpKey(req) {
  if (req.user?.id) return `user:${req.user.id}`;
  return `ip:${ipKeyGenerator(req.ip)}`;
}

// General API safety net (generous enough for normal browsing + polling).
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 180,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: userOrIpKey,
  message: { message: 'Too many requests. Please slow down and try again.' },
});

// Tighter limiter for auth/OTP/login endpoints.
const authLimiter = rateLimit({
  ...sharedStore('auth'),
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many authentication attempts. Please try again later.' },
});

// Limiter for public IVR endpoints (including simulated booking/lookup + TTS).
const ivrLimiter = rateLimit({
  ...sharedStore('ivr'),
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many IVR requests. Please wait a moment and try again.' },
});

// Limiter for AI endpoints (protects free-tier Groq/Gemini quotas).
const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: userOrIpKey,
  message: { message: 'Too many AI requests. Please wait a moment and try again.' },
});

const speechLimiter = rateLimit({
  ...sharedStore('speech'),
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests. Please wait a moment and try again.' },
});

module.exports = { apiLimiter, authLimiter, ivrLimiter, aiLimiter, speechLimiter };
