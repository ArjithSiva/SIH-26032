/**
 * With no SMS provider, a code shown on screen (or a simulated caller ID) lets
 * whoever knows a farmer's number act as them. When DEMO_OTP_NUMBERS is a
 * comma-separated list, only those numbers are allowed (use "*" to allow all).
 * With no list, SIMULATE_OTP=true allows any valid number even on Vercel/prod;
 * otherwise only local development allows any.
 */
function isDemoNumber(mobileNumber, env = process.env) {
  const list = String(env.DEMO_OTP_NUMBERS || '').split(',').map((n) => n.trim()).filter(Boolean);
  if (list.includes('*')) return true;
  if (list.length) return list.includes(String(mobileNumber));
  if (env.SIMULATE_OTP === 'true') return true;
  return env.NODE_ENV !== 'production' && !env.VERCEL;
}

module.exports = { isDemoNumber };
