/**
 * Server-side PII sanitizer for HarvQ TTS routes.
 * Mirrors frontend/src/utils/speechText.js so Aadhaar, bank account/IFSC,
 * and Patta/Chitta/land details are never forwarded to Bhashini TTS.
 * Preserves legitimate booking tokens, dates, times, and queue numbers.
 */

const BOOKING_TOKEN_RE = /\b[A-Z]{2,6}-\d{2,4}-\d{8}-[A-Z0-9]+-S\d+-Q\d+\b/gi;
const DATE_RE = /\b(?:\d{4}-\d{2}-\d{2}|\d{2}[/-]\d{2}[/-]\d{4})\b/g;
const TIME_RE = /\b\d{1,2}:\d{2}(?:\s*[–-]\s*\d{1,2}:\d{2})?\b/g;

const LABELED_PII_RE = new RegExp(
  [
    String.raw`\b(?:aadhaa?r|uidai)\b(?:\s*(?:no\.?|number|id))?\s*[:#-]?\s*(?:[xX*\d][\s-]?){4,16}`,
    String.raw`ஆதார்(?:\s*(?:எண்|நம்பர்))?\s*[:#-]?\s*(?:[xX*\d][\s-]?){4,16}`,
    String.raw`\b(?:bank\s*account|account|a\/c|acct)\b(?:\s*(?:no\.?|number))?\s*[:#-]?\s*(?:[xX*\d][\s-]?){4,22}`,
    String.raw`வங்கி\s*கணக்கு(?:\s*(?:எண்|நம்பர்))?\s*[:#-]?\s*(?:[xX*\d][\s-]?){4,22}`,
    String.raw`\b(?:ifsc)\b(?:\s*code)?\s*[:#-]?\s*[A-Za-z0-9]{4,14}`,
    String.raw`ஐஎஃப்எஸ்சி(?:\s*(?:குறியீடு|கோட்))?\s*[:#-]?\s*[A-Za-z0-9]{4,14}`,
    String.raw`\b(?:patta|chitta|survey|sub[\s-]*division|land\s*(?:no\.?|number|id|doc|record|area))\b(?:\s*(?:no\.?|number|id))?\s*[:#-]?\s*[A-Za-z0-9/\-]{1,20}`,
    String.raw`(?:பட்டா|சிட்டா|சர்வே)(?:\s*(?:எண்|நம்பர்))?\s*[:#-]?\s*[A-Za-z0-9/\-]{1,20}`,
    String.raw`\bmasked\b\s+(?:[xX*]{4,}[\s-]?\d{3,6})`,
  ].join('|'),
  'gi'
);

const STANDALONE_IFSC_RE = /\b[A-Z]{4}0[A-Z0-9]{6}\b/gi;
const STANDALONE_AADHAAR_RE = /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g;
const MASKED_ID_RE = /\b(?:X{4,}|\*{4,})[\s-]?\d{3,6}\b/gi;
const STANDALONE_BANK_ACCT_RE = /\b\d{9,18}\b/g;

function protectPattern(text, regex, prefix, store) {
  return text.replace(regex, (match) => {
    const token = `__${prefix}_${store.length}__`;
    store.push({ token, value: match });
    return token;
  });
}

function restoreProtected(text, store) {
  let out = text;
  for (let i = store.length - 1; i >= 0; i -= 1) {
    out = out.split(store[i].token).join(store[i].value);
  }
  return out;
}

function sanitizeForSpeech(rawText) {
  const input = String(rawText || '').trim();
  if (!input) return '';

  const protectedItems = [];
  let text = input;

  text = protectPattern(text, BOOKING_TOKEN_RE, 'HVQTOK', protectedItems);
  text = protectPattern(text, DATE_RE, 'HVQDATE', protectedItems);
  text = protectPattern(text, TIME_RE, 'HVQTIME', protectedItems);

  text = text.replace(LABELED_PII_RE, ' ');
  text = text.replace(STANDALONE_IFSC_RE, ' ');
  text = text.replace(STANDALONE_AADHAAR_RE, ' ');
  text = text.replace(MASKED_ID_RE, ' ');
  text = text.replace(STANDALONE_BANK_ACCT_RE, ' ');

  text = text
    .replace(/\(\s*[-,.:;/]*\s*\)/g, ' ')
    .replace(/([,.:;|•])\s*([,.:;|•])+/g, '$1')
    .replace(/^\s*[,.:;|•\-–—]+\s*/gm, '')
    .replace(/\s*[,:|•\-–—]+\s*$/gm, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+\./g, '.')
    .trim();

  return restoreProtected(text, protectedItems).trim();
}

function hasSpeakableText(rawText) {
  const cleaned = sanitizeForSpeech(rawText);
  if (!cleaned) return false;
  return /[\p{L}\p{N}]/u.test(cleaned);
}

const MAX_TTS_CHARS = 600;

module.exports = { sanitizeForSpeech, hasSpeakableText, MAX_TTS_CHARS };
