const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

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
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many authentication attempts. Please try again later.' },
});

// Limiter for public IVR endpoints (including simulated booking/lookup + TTS).
const ivrLimiter = rateLimit({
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

module.exports = { apiLimiter, authLimiter, ivrLimiter, aiLimiter };
