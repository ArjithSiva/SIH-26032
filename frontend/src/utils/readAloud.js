import api from '../api/api.js';
import { loadUserPrefs } from './preferences.js';
import { detectTextLanguage, getVoiceLocale } from './langDetect.js';
import { sanitizeForSpeech, hasSpeakableText } from './speechText.js';
import { getCachedSpeech, setCachedSpeech } from './speechCache.js';

export const plainText = (markdown) => String(markdown || '')
  .replace(/^\s*(#{1,6}|[-*•])\s+/gm, '')
  .replace(/\*\*|__|`|\*|\|/g, '')
  .replace(/[ \t]+/g, ' ')
  .trim();

/** Sentence-sized pieces, so pausing loses at most one sentence on engines that cannot pause. */
export function toChunks(text, max = 220) {
  const parts = plainText(text).match(/[^.!?।\n]+[.!?।]*/g) || [];
  return parts.flatMap((p) => p.match(new RegExp(`[\\s\\S]{1,${max}}(\\s|$)|[\\s\\S]{1,${max}}`, 'g')) || [])
    .map((p) => p.trim())
    .filter(Boolean);
}

// --- Shared single-active playback state/controller ---
let active = null;
let anonymousSeq = 0;
let snapshot = {
  ownerId: null,
  state: 'idle', // 'loading' | 'playing' | 'paused' | 'idle'
  source: null,  // 'cache' | 'bhashini' | 'device' | 'unavailable' | null
  warning: '',
};
const listeners = new Set();

function emit(next) {
  snapshot = { ...snapshot, ...next };
  listeners.forEach((fn) => {
    try { fn(snapshot); } catch { /* ignore subscriber errors */ }
  });
}

export function subscribeReadAloud(listener) {
  if (typeof listener !== 'function') return () => {};
  listeners.add(listener);
  try { listener(snapshot); } catch { /* ignore */ }
  return () => listeners.delete(listener);
}

export function getReadAloudSnapshot() {
  return snapshot;
}

export function stopActiveReadAloud() {
  if (active) {
    const prev = active;
    active = null;
    prev.stop();
  } else if (snapshot.state !== 'idle' || snapshot.ownerId !== null) {
    emit({ ownerId: null, state: 'idle', source: null, warning: '' });
  }
}

/**
 * Reads `text` aloud. Returns { pause, resume, stop, repeat }; `onState` receives
 * 'loading' | 'playing' | 'paused' | 'idle'. Starting a new reading automatically
 * stops the previous one and resets its button state.
 *
 * Options:
 * - ownerId: string identifying the card/button so shared subscribers stay in sync.
 * - explicitLang: true to prioritize `lang` over script auto-detection (recommended for UI cards).
 * - rate: speech speed override.
 * - voicePreference: 'default' | 'server' | 'device'.
 * - onWarning: (message: string) => void
 * - onSource: (source: 'cache' | 'bhashini' | 'device' | 'unavailable') => void
 */
export function readAloud(text, lang, onState, options = {}) {
  if (active) {
    const prev = active;
    active = null;
    prev.stop();
  }

  const ownerId = options.ownerId || `anon-${++anonymousSeq}`;
  const notifyState = (nextState) => {
    if (typeof onState === 'function') onState(nextState);
    if (active === control || nextState === 'idle') {
      emit({
        ownerId: nextState === 'idle' && snapshot.ownerId === ownerId ? null : ownerId,
        state: nextState,
      });
    }
  };
  const notifyWarning = (message) => {
    const msg = String(message || '');
    options.onWarning?.(msg);
    if (active === control) emit({ warning: msg });
  };
  const notifySource = (source) => {
    options.onSource?.(source);
    if (active === control) emit({ source });
  };

  const safeText = sanitizeForSpeech(plainText(text));
  if (!safeText || !hasSpeakableText(safeText)) {
    const noop = { pause() {}, resume() {}, stop() {}, repeat() {} };
    options.onWarning?.('Nothing safe to read aloud.');
    options.onSource?.('unavailable');
    if (typeof onState === 'function') onState('idle');
    emit({ ownerId: null, state: 'idle', source: 'unavailable', warning: 'Nothing safe to read aloud.' });
    return noop;
  }

  const saved = loadUserPrefs();
  const rate = Number.isFinite(Number(options.rate)) ? Number(options.rate) : saved.speechRate;
  const voicePreference = options.voicePreference || saved.voicePreference || 'default';
  const requestedLang = String(lang || '').trim().toLowerCase();
  const effectiveLang = options.explicitLang && requestedLang
    ? requestedLang
    : detectTextLanguage(safeText, requestedLang || 'en');

  const chunks = toChunks(safeText);
  let index = 0;
  let audio = null;
  let paused = false;
  let stopped = false;
  let useServer = voicePreference !== 'device';
  let run = 0;

  const finish = (finalSource) => {
    if (stopped) return;
    stopped = true;
    audio = null;
    if (active === control) active = null;
    if (finalSource) options.onSource?.(finalSource);
    if (typeof onState === 'function') onState('idle');
    emit({
      ownerId: snapshot.ownerId === ownerId ? null : snapshot.ownerId,
      state: 'idle',
      ...(finalSource ? { source: finalSource } : {}),
    });
  };

  async function playAudioBase64(audioBase64, mimeType, source, current, next) {
    audio = new Audio(`data:${mimeType || 'audio/wav'};base64,${audioBase64}`);
    audio.playbackRate = rate;
    audio.onended = next;
    audio.onerror = () => {
      if (!current()) return;
      audio = null;
      useServer = false;
      play();
    };
    await audio.play();
    if (current()) {
      notifySource(source);
      notifyState('playing');
    }
  }

  async function play() {
    const mine = ++run;
    const current = () => !stopped && !paused && mine === run;
    if (!current()) return;
    if (index >= chunks.length) {
      finish();
      return;
    }
    const chunk = chunks[index];
    const next = () => {
      if (current()) {
        index += 1;
        audio = null;
        play();
      }
    };

    if (useServer) {
      notifyState('loading');
      try {
        // 1. Client-side cache first (in-memory Map + bounded IndexedDB, 24h TTL)
        const cached = await getCachedSpeech(effectiveLang, chunk);
        if (!current()) return;
        if (cached?.audioBase64) {
          await playAudioBase64(cached.audioBase64, cached.mimeType, 'cache', current, next);
          return;
        }

        // 2. Live Bhashini TTS via backend
        const { data } = await api.post('/voice/tts', { text: chunk, lang: effectiveLang });
        if (!current()) return;
        if (data?.audioBase64) {
          setCachedSpeech(effectiveLang, chunk, data.audioBase64, data.mimeType || 'audio/wav').catch(() => {});
          await playAudioBase64(data.audioBase64, data.mimeType || 'audio/wav', 'bhashini', current, next);
          return;
        }
      } catch {
        audio = null;
      }
      useServer = false;
      if (!current()) return;
    }

    // 3. Browser speechSynthesis fallback
    if (typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
      notifyWarning('Voice playback is not available on this device. Please read the text shown.');
      finish('unavailable');
      return;
    }

    try {
      const utterance = new SpeechSynthesisUtterance(chunk);
      const locale = getVoiceLocale(effectiveLang);
      utterance.lang = locale;
      utterance.rate = rate;
      const voices = window.speechSynthesis.getVoices?.() || [];
      const match = voices.find((v) => v.lang?.toLowerCase().startsWith(effectiveLang.toLowerCase()));
      if (match) utterance.voice = match;
      else if (voices.length > 0 && effectiveLang !== 'en') {
        notifyWarning(`No ${effectiveLang.toUpperCase()} device voice installed; playback may use fallback.`);
      }
      utterance.onend = next;
      utterance.onerror = () => {
        if (!current()) return;
        notifyWarning('Voice playback failed. Please read the text shown.');
        finish('unavailable');
      };
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
      notifySource('device');
      notifyState('playing');
    } catch {
      notifyWarning('Voice playback failed. Please read the text shown.');
      finish('unavailable');
    }
  }

  const control = {
    ownerId,
    pause() {
      if (stopped) return;
      paused = true;
      if (audio) audio.pause();
      else window.speechSynthesis?.cancel();
      notifyState('paused');
    },
    resume() {
      if (stopped || !paused) return;
      paused = false;
      if (audio) {
        audio.play().then(() => {
          if (!stopped && !paused) notifyState('playing');
        }).catch(() => {
          audio = null;
          useServer = false;
          play();
        });
      } else {
        play();
      }
    },
    repeat() {
      if (stopped) return readAloud(text, lang, onState, options);
      audio?.pause();
      audio = null;
      window.speechSynthesis?.cancel();
      paused = false;
      index = 0;
      useServer = voicePreference !== 'device';
      emit({ warning: '' });
      play();
      return control;
    },
    stop() {
      if (stopped) return;
      audio?.pause();
      if (typeof window !== 'undefined') window.speechSynthesis?.cancel();
      finish();
    },
  };

  active = control;
  emit({ ownerId, state: 'loading', source: null, warning: '' });
  play();
  return control;
}
