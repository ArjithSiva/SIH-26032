const { Redis } = require('@upstash/redis');

let client = null;
let initAttempted = false;

function isRedisConfigured() {
  return Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

/**
 * Returns the shared Upstash Redis client when configured, or null so callers
 * degrade gracefully on local/dev environments without Redis env vars.
 */
function getRedis() {
  if (initAttempted) return client;
  initAttempted = true;
  if (!isRedisConfigured()) return null;
  try {
    client = Redis.fromEnv();
  } catch (err) {
    console.warn('[redis] Initialization failed, falling back to no-op:', err.message);
    client = null;
  }
  return client;
}

// Reset helper for unit tests.
function _resetForTest(mockClient = null) {
  client = mockClient;
  initAttempted = mockClient !== null;
}

async function cacheGet(key) {
  const redis = getRedis();
  if (!redis) return null;
  try {
    return await redis.get(key);
  } catch (err) {
    console.warn('[redis] cacheGet failed:', err.message);
    return null;
  }
}

async function cacheSet(key, value, ttlSeconds = 120) {
  const redis = getRedis();
  if (!redis) return false;
  try {
    await redis.set(key, value, { ex: Math.max(1, Math.floor(ttlSeconds)) });
    return true;
  } catch (err) {
    console.warn('[redis] cacheSet failed:', err.message);
    return false;
  }
}

async function cacheDel(...keys) {
  const redis = getRedis();
  if (!redis || keys.length === 0) return 0;
  try {
    return await redis.del(...keys);
  } catch (err) {
    console.warn('[redis] cacheDel failed:', err.message);
    return 0;
  }
}

async function invalidateCentreCaches() {
  return cacheDel(
    'harvq:cache:centres:all',
    'harvq:cache:crop-rates',
    'harvq:cache:bhashini:pipeline'
  );
}

/**
 * Atomic slot-booking concurrency lock: SET key val EX ttlSeconds NX.
 * Returns a token string when acquired, null if locked by another caller,
 * or 'bypass' when Redis is not configured (so local Mongo transactions stay primary).
 */
async function acquireLock(lockKey, ttlSeconds = 15) {
  const redis = getRedis();
  if (!redis) return 'bypass';
  const token = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  try {
    const res = await redis.set(lockKey, token, { ex: ttlSeconds, nx: true });
    return res === 'OK' ? token : null;
  } catch (err) {
    console.warn('[redis] acquireLock failed, bypassing:', err.message);
    return 'bypass';
  }
}

async function releaseLock(lockKey, token) {
  if (!token || token === 'bypass') return;
  const redis = getRedis();
  if (!redis) return;
  try {
    const current = await redis.get(lockKey);
    if (current === token) {
      await redis.del(lockKey);
    }
  } catch (err) {
    console.warn('[redis] releaseLock failed:', err.message);
  }
}

/**
 * Fixed-window OTP rate limiter using Redis INCR + EXPIRE.
 * Always allows when Redis is unconfigured (express-rate-limit remains active).
 */
async function checkOtpRateLimit(identifier, maxAttempts = 5, windowSeconds = 600) {
  const redis = getRedis();
  if (!redis) return { allowed: true, remaining: maxAttempts };
  const key = `harvq:ratelimit:otp:${identifier}`;
  try {
    const count = await redis.incr(key);
    if (count === 1) await redis.expire(key, windowSeconds);
    return {
      allowed: count <= maxAttempts,
      count,
      remaining: Math.max(0, maxAttempts - count),
    };
  } catch (err) {
    console.warn('[redis] checkOtpRateLimit failed:', err.message);
    return { allowed: true, remaining: maxAttempts };
  }
}

async function storeOtp(mobileNumber, code, ttlSeconds = 300) {
  return cacheSet(`harvq:otp:${mobileNumber}`, String(code), ttlSeconds);
}

async function readOtp(mobileNumber) {
  const val = await cacheGet(`harvq:otp:${mobileNumber}`);
  return val != null ? String(val) : null;
}

async function clearOtp(mobileNumber) {
  return cacheDel(`harvq:otp:${mobileNumber}`);
}

module.exports = {
  isRedisConfigured,
  getRedis,
  _resetForTest,
  cacheGet,
  cacheSet,
  cacheDel,
  invalidateCentreCaches,
  acquireLock,
  releaseLock,
  checkOtpRateLimit,
  storeOtp,
  readOtp,
  clearOtp,
};
