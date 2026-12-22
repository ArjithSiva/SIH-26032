/**
 * All API keys for a provider: GROQ_API_KEY (may be comma-separated) plus
 * GROQ_API_KEY_2 ... _9, and the same for GEMINI. Key values are never logged.
 */
function getKeys(provider, env = process.env) {
  const base = `${provider.toUpperCase()}_API_KEY`;
  const names = [base, ...Array.from({ length: 8 }, (_, i) => `${base}_${i + 2}`)];
  const keys = names.flatMap((n) => String(env[n] || '').split(','));
  return [...new Set(keys.map((k) => k.trim().replace(/^["']|["']$/g, '')).filter(Boolean))];
}

module.exports = { getKeys };
