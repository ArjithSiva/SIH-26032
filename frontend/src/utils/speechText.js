/**
 * PII sanitizer & localized text builders for HarvQ read-aloud.
 * Never reads Aadhaar, bank account/IFSC, or Patta/Chitta/land details aloud,
 * while strictly preserving booking tokens, dates, times, and queue numbers.
 */

// HarvQ composite token format: e.g. TNJ-014-20260908-PADDY-S3-Q05
const BOOKING_TOKEN_RE = /\b[A-Z]{2,6}-\d{2,4}-\d{8}-[A-Z0-9]+-S\d+-Q\d+\b/gi;
// Standard ISO / slash dates: 2026-12-30, 30/12/2026, 30-12-2026
const DATE_RE = /\b(?:\d{4}-\d{2}-\d{2}|\d{2}[/-]\d{2}[/-]\d{4})\b/g;
// Time ranges & clock times: 09:30, 09:30-10:30, 09:30–10:30
const TIME_RE = /\b\d{1,2}:\d{2}(?:\s*[–-]\s*\d{1,2}:\d{2})?\b/g;

// Labeled sensitive clauses (English with \b, Tamil without ASCII \b)
const LABELED_PII_RE = new RegExp(
  [
    // Aadhaar labeled value (full or masked)
    String.raw`\b(?:aadhaa?r|uidai)\b(?:\s*(?:no\.?|number|id))?\s*[:#-]?\s*(?:[xX*\d][\s-]?){4,16}`,
    String.raw`ஆதார்(?:\s*(?:எண்|நம்பர்))?\s*[:#-]?\s*(?:[xX*\d][\s-]?){4,16}`,
    // Bank account labeled value (full or masked)
    String.raw`\b(?:bank\s*account|account|a\/c|acct)\b(?:\s*(?:no\.?|number))?\s*[:#-]?\s*(?:[xX*\d][\s-]?){4,22}`,
    String.raw`வங்கி\s*கணக்கு(?:\s*(?:எண்|நம்பர்))?\s*[:#-]?\s*(?:[xX*\d][\s-]?){4,22}`,
    // IFSC labeled value
    String.raw`\b(?:ifsc)\b(?:\s*code)?\s*[:#-]?\s*[A-Za-z0-9]{4,14}`,
    String.raw`ஐஎஃப்எஸ்சி(?:\s*(?:குறியீடு|கோட்))?\s*[:#-]?\s*[A-Za-z0-9]{4,14}`,
    // Patta / Chitta / Survey / Land number labeled value
    String.raw`\b(?:patta|chitta|survey|sub[\s-]*division|land\s*(?:no\.?|number|id|doc|record|area))\b(?:\s*(?:no\.?|number|id))?\s*[:#-]?\s*[A-Za-z0-9/\-]{1,20}`,
    String.raw`(?:பட்டா|சிட்டா|சர்வே)(?:\s*(?:எண்|நம்பர்))?\s*[:#-]?\s*[A-Za-z0-9/\-]{1,20}`,
    // "Masked XXXX1234" label + id
    String.raw`\bmasked\b\s+(?:[xX*]{4,}[\s-]?\d{3,6})`,
  ].join('|'),
  'gi'
);

// Standalone sensitive patterns
const STANDALONE_IFSC_RE = /\b[A-Z]{4}0[A-Z0-9]{6}\b/gi;
const STANDALONE_AADHAAR_RE = /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g;
// Standalone masked Aadhaar / account digits like XXXX1234 or ****2333 or XXXXXXXX1234
const MASKED_ID_RE = /\b(?:X{4,}|\*{4,})[\s-]?\d{3,6}\b/gi;
// Standalone 9–18 digit bank account numbers (never matches 8-digit dates or short queue numbers)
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

/**
 * Strips Aadhaar, bank account/IFSC, and Patta/Chitta/land details while
 * protecting real booking tokens, dates, times, and queue numbers.
 */
export function sanitizeForSpeech(rawText) {
  const input = String(rawText || '').trim();
  if (!input) return '';

  const protectedItems = [];
  let text = input;

  // 1. Protect safe domain identifiers first so PII regexes never touch them.
  text = protectPattern(text, BOOKING_TOKEN_RE, 'HVQTOK', protectedItems);
  text = protectPattern(text, DATE_RE, 'HVQDATE', protectedItems);
  text = protectPattern(text, TIME_RE, 'HVQTIME', protectedItems);

  // 2. Remove labeled and standalone PII.
  text = text.replace(LABELED_PII_RE, ' ');
  text = text.replace(STANDALONE_IFSC_RE, ' ');
  text = text.replace(STANDALONE_AADHAAR_RE, ' ');
  text = text.replace(MASKED_ID_RE, ' ');
  text = text.replace(STANDALONE_BANK_ACCT_RE, ' ');

  // 3. Clean leftover punctuation/separators left by removed segments.
  text = text
    .replace(/\(\s*[-,.:;/]*\s*\)/g, ' ')
    .replace(/([,.:;|•])\s*([,.:;|•])+/g, '$1')
    .replace(/^\s*[,.:;|•\-–—]+\s*/gm, '')
    .replace(/\s*[,:|•\-–—]+\s*$/gm, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+\./g, '.')
    .trim();

  // 4. Restore protected booking tokens, dates, and times.
  return restoreProtected(text, protectedItems).trim();
}

/** Returns true only if meaningful safe text remains after PII removal. */
export function hasSpeakableText(rawText) {
  const cleaned = sanitizeForSpeech(rawText);
  if (!cleaned) return false;
  // Require at least one letter or digit (Unicode aware for Tamil & Indic scripts).
  return /[\p{L}\p{N}]/u.test(cleaned);
}

/**
 * Formats a composite booking token so TTS engines (especially Tamil) pronounce
 * letters, date, slot, and queue number cleanly instead of running them together.
 * Example: "TNJ-014-20260908-PADDY-S3-Q05" -> "T N J, 014, 2026-09-08, PADDY, S 3, Q 5"
 */
export function formatTokenForSpeech(token, lang = 'en') {
  const raw = String(token || '').trim();
  if (!raw) return '';

  const m = raw.match(/^([A-Z]{2,6})-(\d{2,4})-(\d{4})(\d{2})(\d{2})-([A-Z0-9]+)-S(\d+)-Q(\d+)$/i);
  if (!m) {
    return raw.replace(/-/g, ', ').replace(/([A-Za-z])(\d)/g, '$1 $2');
  }
  const [, prefix, centreNo, yyyy, mm, dd, crop, slotNo, queueNo] = m;
  const spacedPrefix = prefix.toUpperCase().split('').join(' ');
  const qNum = Number(queueNo);
  const sNum = Number(slotNo);
  const cropWord = crop.charAt(0).toUpperCase() + crop.slice(1).toLowerCase();
  const isTamil = String(lang || '').toLowerCase().startsWith('ta');

  if (isTamil) {
    return `${spacedPrefix}, ${centreNo}, ${dd}-${mm}-${yyyy}, ${cropWord}, ஸ்லாட் ${sNum}, வரிசை ${qNum}`;
  }
  return `${spacedPrefix}, ${centreNo}, ${yyyy}-${mm}-${dd}, ${cropWord}, slot ${sNum}, queue ${qNum}`;
}

/** Formats HH:MM or HH:MM-HH:MM neatly for clear voice readout. */
export function formatTimeRangeForSpeech(startTime, endTime, lang = 'en') {
  const start = String(startTime || '').trim();
  const end = String(endTime || '').trim();
  if (!start) return '';
  if (!end) return start;
  const isTamil = String(lang || '').toLowerCase().startsWith('ta');
  return isTamil ? `${start} முதல் ${end} வரை` : `${start} to ${end}`;
}

function defaultTranslator(s) {
  return s;
}

/** Builds safe readout text for a notice / announcement / notification. */
export function buildNoticeSpeech({ title, body, message } = {}) {
  const parts = [title, body, message].map((p) => String(p || '').trim()).filter(Boolean);
  return sanitizeForSpeech(parts.join('. '));
}

/** Builds safe readout text for a booking card (never includes Aadhaar, land, or bank details). */
export function buildBookingSpeech(booking, { lang = 'en', tr = defaultTranslator } = {}) {
  if (!booking) return '';
  const tokenText = booking.token ? formatTokenForSpeech(booking.token, lang) : '';
  const centreName = booking.centre?.name ? tr(booking.centre.name) : tr('TNCSC DPC');
  const timeText = formatTimeRangeForSpeech(booking.startTime, booking.endTime, lang);
  const isTamil = String(lang || '').toLowerCase().startsWith('ta');

  const parts = [];
  if (tokenText) {
    parts.push(isTamil ? `டோக்கன் ${tokenText}` : `${tr('Token')} ${tokenText}`);
  }
  if (centreName) {
    parts.push(isTamil ? `மையம் ${centreName}` : `${tr('Centre')} ${centreName}`);
  }
  if (booking.date) {
    parts.push(isTamil ? `தேதி ${booking.date}` : `${tr('Date')} ${booking.date}`);
  }
  if (timeText) {
    parts.push(isTamil ? `நேரம் ${timeText}` : `${tr('Time')} ${timeText}`);
  }
  if (booking.queueStatus) {
    parts.push(isTamil ? `நிலை ${tr(booking.queueStatus)}` : `${tr('Status')} ${tr(booking.queueStatus)}`);
  }

  return sanitizeForSpeech(parts.join('. '));
}

/** Builds safe readout text for the QR Gate Pass card. */
export function buildGatePassSpeech(booking, { lang = 'en', tr = defaultTranslator } = {}) {
  if (!booking) return '';
  const base = buildBookingSpeech(booking, { lang, tr });
  const isTamil = String(lang || '').toLowerCase().startsWith('ta');
  const extras = [];
  if (booking.crop) {
    const qty = booking.plannedQuantity ?? booking.quantity;
    const unit = booking.unit || tr('bags');
    if (qty) {
      extras.push(isTamil ? `பயிர் ${tr(booking.crop)}, ${qty} ${tr(unit)}` : `${tr('Crop')} ${tr(booking.crop)}, ${qty} ${tr(unit)}`);
    } else {
      extras.push(isTamil ? `பயிர் ${tr(booking.crop)}` : `${tr('Crop')} ${tr(booking.crop)}`);
    }
  }
  return sanitizeForSpeech([base, ...extras].filter(Boolean).join('. '));
}

/** Builds safe readout text for the live queue position spotlight. */
export function buildQueueSpeech(booking, queue, { lang = 'en', tr = defaultTranslator } = {}) {
  if (!booking) return '';
  const isTamil = String(lang || '').toLowerCase().startsWith('ta');
  const parts = [];

  if (booking.token) {
    const tokenText = formatTokenForSpeech(booking.token, lang);
    parts.push(isTamil ? `டோக்கன் ${tokenText}` : `${tr('Token')} ${tokenText}`);
  }
  if (booking.centre?.name) {
    parts.push(isTamil ? `மையம் ${tr(booking.centre.name)}` : `${tr('Centre')} ${tr(booking.centre.name)}`);
  }
  if (queue) {
    const ahead = Number(queue.aheadCount);
    if (Number.isFinite(ahead)) {
      if (isTamil) {
        parts.push(ahead === 0 ? 'அடுத்தது உங்கள் முறை' : `உங்களுக்கு முன் ${ahead} விவசாயிகள் உள்ளனர்`);
      } else {
        parts.push(ahead === 0 ? tr('You are next in queue') : `${ahead} ${ahead === 1 ? tr('farmer ahead') : tr('farmers ahead')}`);
      }
    }
    const wait = Number(queue.estimatedWaitMinutes);
    if (Number.isFinite(wait)) {
      parts.push(isTamil ? `மதிப்பிடப்பட்ட காத்திருப்பு நேரம் ${wait} நிமிடங்கள்` : `${tr('Estimated wait')} ${wait} ${tr('minutes')}`);
    }
    if (queue.currentlyProcessing) {
      const nowTok = formatTokenForSpeech(queue.currentlyProcessing, lang);
      parts.push(isTamil ? `இப்போது அழைக்கப்படும் டோக்கன் ${nowTok}` : `${tr('Now serving')} ${nowTok}`);
    }
  }

  return sanitizeForSpeech(parts.join('. '));
}
