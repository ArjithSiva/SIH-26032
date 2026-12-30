/**
 * Client-side bounded TTS audio cache (in-memory Map + IndexedDB).
 * Intentionally client-only so raw WAV base64 audio is never stored in Upstash Redis.
 */

const DB_NAME = 'harvq-tts-cache';
const STORE_NAME = 'audio';
const DB_VERSION = 1;
const MEMORY_MAX = 40;
const IDB_MAX = 60;
const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_TEXT_CHARS = 300; // Cache standard short phrases only

const memoryCache = new Map();

function normalizeCacheText(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

/** Fast deterministic FNV-1a 32-bit hex hash (safe without crypto.subtle). */
function hashText(input) {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function buildSpeechCacheKey(lang, text) {
  const cleanLang = String(lang || 'en').toLowerCase().trim();
  const cleanText = normalizeCacheText(text);
  if (!cleanText || cleanText.length > MAX_TEXT_CHARS) return null;
  return `${cleanLang}:${hashText(cleanText)}:${cleanText.length}`;
}

function isExpired(entry, ttlMs = DEFAULT_TTL_MS) {
  return !entry || !entry.audioBase64 || (Date.now() - Number(entry.createdAt || 0)) > ttlMs;
}

function setMemory(key, entry) {
  if (memoryCache.has(key)) memoryCache.delete(key);
  memoryCache.set(key, entry);
  while (memoryCache.size > MEMORY_MAX) {
    const oldestKey = memoryCache.keys().next().value;
    memoryCache.delete(oldestKey);
  }
}

let dbPromise = null;

function openDb() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

async function idbGet(key) {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbDelete(key) {
  const db = await openDb();
  if (!db) return;
  await new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbPutAndPrune(record, ttlMs = DEFAULT_TTL_MS) {
  const db = await openDb();
  if (!db) return;
  await new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      const getAllReq = store.getAll();
      getAllReq.onsuccess = () => {
        const all = Array.isArray(getAllReq.result) ? getAllReq.result : [];
        const expired = all.filter((item) => isExpired(item, ttlMs));
        for (const item of expired) store.delete(item.key);
        const live = all
          .filter((item) => !isExpired(item, ttlMs))
          .sort((a, b) => Number(a.createdAt || 0) - Number(b.createdAt || 0));
        if (live.length > IDB_MAX) {
          const drop = live.slice(0, live.length - IDB_MAX);
          for (const item of drop) store.delete(item.key);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getCachedSpeech(lang, text, { ttlMs = DEFAULT_TTL_MS } = {}) {
  const key = buildSpeechCacheKey(lang, text);
  if (!key) return null;

  const mem = memoryCache.get(key);
  if (mem) {
    if (!isExpired(mem, ttlMs)) {
      setMemory(key, mem); // refresh LRU position
      return { audioBase64: mem.audioBase64, mimeType: mem.mimeType || 'audio/wav', cache: 'memory' };
    }
    memoryCache.delete(key);
  }

  const persisted = await idbGet(key);
  if (persisted) {
    if (!isExpired(persisted, ttlMs)) {
      const entry = { audioBase64: persisted.audioBase64, mimeType: persisted.mimeType || 'audio/wav', createdAt: persisted.createdAt };
      setMemory(key, entry);
      return { ...entry, cache: 'indexeddb' };
    }
    await idbDelete(key);
  }

  return null;
}

export async function setCachedSpeech(lang, text, audioBase64, mimeType = 'audio/wav', { ttlMs = DEFAULT_TTL_MS } = {}) {
  const key = buildSpeechCacheKey(lang, text);
  if (!key || !audioBase64) return false;
  const record = {
    key,
    audioBase64: String(audioBase64),
    mimeType: String(mimeType || 'audio/wav'),
    createdAt: Date.now(),
  };
  setMemory(key, record);
  await idbPutAndPrune(record, ttlMs);
  return true;
}

export async function clearSpeechCache() {
  memoryCache.clear();
  const db = await openDb();
  if (!db) return;
  await new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export const SPEECH_CACHE_LIMITS = {
  memoryMax: MEMORY_MAX,
  idbMax: IDB_MAX,
  ttlMs: DEFAULT_TTL_MS,
  maxTextChars: MAX_TEXT_CHARS,
};
