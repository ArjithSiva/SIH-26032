/**
 * With no SMS provider, a code shown on screen (or a simulated caller ID) lets
 * whoever knows a farmer's number act as them. So both are limited to the
 * numbers in DEMO_OTP_NUMBERS. Local development without a list allows any.
 */
function isDemoNumber(mobileNumber, env = process.env) {
  const list = String(env.DEMO_OTP_NUMBERS || '').split(',').map((n) => n.trim()).filter(Boolean);
  if (list.length) return list.includes(String(mobileNumber));
  return env.NODE_ENV !== 'production' && !env.VERCEL;
}

module.exports = { isDemoNumber };
