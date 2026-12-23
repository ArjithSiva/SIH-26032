const DEVANAGARI_LANGS = new Set(['hi', 'mr', 'ne', 'sa', 'kok', 'mai', 'doi', 'brx']);
const BENGALI_LANGS = new Set(['bn', 'as', 'mni']);
const ARABIC_LANGS = new Set(['ur', 'ks', 'sd']);

const SCRIPT_RULES = [
  { re: /[\u0B80-\u0BFF]/, lang: 'ta' },
  { re: /[\u0D00-\u0D7F]/, lang: 'ml' },
  { re: /[\u0C00-\u0C7F]/, lang: 'te' },
  { re: /[\u0C80-\u0CFF]/, lang: 'kn' },
  { re: /[\u0A80-\u0AFF]/, lang: 'gu' },
  { re: /[\u0A00-\u0A7F]/, lang: 'pa' },
  { re: /[\u0B00-\u0B7F]/, lang: 'or' },
  { re: /[\u1C50-\u1C7F]/, lang: 'sat' },
  { re: /[\u0900-\u097F]/, family: DEVANAGARI_LANGS, defaultLang: 'hi' },
  { re: /[\u0980-\u09FF]/, family: BENGALI_LANGS, defaultLang: 'bn' },
  { re: /[\u0600-\u06FF]/, family: ARABIC_LANGS, defaultLang: 'ur' },
];

export const VOICE_LOCALES = {
  en: 'en-IN',
  ta: 'ta-IN',
  hi: 'hi-IN',
  ml: 'ml-IN',
  te: 'te-IN',
  kn: 'kn-IN',
  bn: 'bn-IN',
  mr: 'mr-IN',
  gu: 'gu-IN',
  pa: 'pa-IN',
  or: 'or-IN',
  ur: 'ur-IN',
  as: 'as-IN',
  ne: 'ne-IN',
  sa: 'sa-IN',
  kok: 'kok-IN',
  mai: 'mai-IN',
  doi: 'doi-IN',
  brx: 'brx-IN',
  ks: 'ks-IN',
  sd: 'sd-IN',
  mni: 'mni-IN',
  sat: 'sat-IN',
};

/**
 * Detects the dominant language of `text` using Unicode script ranges.
 * Falls back to `fallback` (default 'en') for Latin/ASCII text or ambiguous scripts.
 */
export function detectTextLanguage(text, fallback = 'en') {
  const s = String(text || '');
  const counts = [];
  for (const rule of SCRIPT_RULES) {
    const matches = s.match(new RegExp(rule.re.source, 'g'));
    if (matches?.length) {
      const code = rule.family ? (rule.family.has(fallback) ? fallback : rule.defaultLang) : rule.lang;
      counts.push({ code, count: matches.length });
    }
  }
  const latinCount = (s.match(/[A-Za-z]/g) || []).length;
  counts.sort((a, b) => b.count - a.count);
  if (counts.length && counts[0].count >= Math.max(2, latinCount * 0.25)) {
    return counts[0].code;
  }
  if (latinCount > 0) return 'en';
  return fallback || 'en';
}

export function getVoiceLocale(code) {
  return VOICE_LOCALES[code] || 'en-IN';
}
