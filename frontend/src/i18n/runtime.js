// One translation path for the whole app:
//   1. the generated locale file (npm run generate:translations),
//   2. otherwise the server, which asks Bhashini once and caches the answer.
// Until an answer arrives, the English text is shown.
import en from '../locales/en.json';
import api from '../api/api.js';
import { interpolateTemplate } from '../utils/i18nInterpolate.js';

const KEY_BY_ENGLISH = new Map();
for (const [key, value] of Object.entries(en)) if (!KEY_BY_ENGLISH.has(value)) KEY_BY_ENGLISH.set(value, key);

const BATCH = 40;
let lang = 'en';
let dict = en;
let cache = {};
let queue = new Set();
let asked = new Set();
let timer = null;
const listeners = new Set();

const storeKey = (code) => `harvqText:${code}`;

export function setRuntimeLanguage(code, dictionary) {
  if (code !== lang) {
    queue = new Set();
    asked = new Set();
    try {
      cache = JSON.parse(localStorage.getItem(storeKey(code))) || {};
    } catch {
      cache = {};
    }
  }
  lang = code;
  dict = dictionary || en;
}

export function onTranslations(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Words only: skip numbers, codes such as ARY-001 and text already in another script.
export function isTranslatable(s) {
  return typeof s === 'string' && s.length <= 600 && /[A-Za-z]{2}/.test(s) && !/^[A-Z0-9_\-/:. ]*\d[A-Z0-9_\-/:. ]*$/.test(s) && s.trim() !== 'HarvQ';
}

async function flush() {
  timer = null;
  const code = lang;
  const texts = [...queue].slice(0, BATCH);
  texts.forEach((s) => queue.delete(s));
  if (!texts.length || code === 'en') return;
  try {
    const { data } = await api.post('/i18n/translate', { lang: code, texts });
    if (code !== lang) return;
    let changed = false;
    texts.forEach((s, i) => {
      if (data.translations[i]) {
        cache[s] = data.translations[i];
        changed = true;
      }
    });
    if (changed) {
      try {
        localStorage.setItem(storeKey(code), JSON.stringify(cache));
      } catch {
        // Storage full or blocked: translations still work for this visit.
      }
      listeners.forEach((fn) => fn());
    }
  } catch {
    // Offline or rate limited: allow another try later.
    texts.forEach((s) => asked.delete(s));
    return;
  }
  if (queue.size) schedule();
}

function schedule() {
  if (!timer) timer = setTimeout(flush, 80);
}

function lookup(text) {
  const key = KEY_BY_ENGLISH.get(text);
  if (key && dict[key] && dict[key] !== text) return dict[key];
  if (cache[text]) return cache[text];
  if (!asked.has(text)) {
    asked.add(text);
    queue.add(text);
    schedule();
  }
  return text;
}

/** Translate a piece of English text. Anything else is returned unchanged. */
export function tx(value, params) {
  if (typeof value !== 'string') return value;
  const core = value.trim();
  const out = lang !== 'en' && isTranslatable(core) ? value.replace(core, lookup(core)) : value;
  return interpolateTemplate(out, params);
}
