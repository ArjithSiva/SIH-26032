import api from '../api/api.js';
import { loadUserPrefs } from './preferences.js';

const VOICE = { en: 'en-IN', ta: 'ta-IN', hi: 'hi-IN', te: 'te-IN', ml: 'ml-IN', kn: 'kn-IN', mr: 'mr-IN', bn: 'bn-IN', gu: 'gu-IN', pa: 'pa-IN', ur: 'ur-IN' };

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

let active = null;

/**
 * Reads `text` aloud. Returns { pause, resume, stop }; `onState` receives
 * 'loading' | 'playing' | 'paused' | 'idle'. Starting a new reading stops the old one.
 */
export function readAloud(text, lang, onState, options = {}) {
  active?.stop();
  const saved = loadUserPrefs();
  const rate = Number.isFinite(Number(options.rate)) ? Number(options.rate) : saved.speechRate;
  const voicePreference = options.voicePreference || saved.voicePreference || 'default';
  const chunks = toChunks(text);
  let index = 0;
  let audio = null;
  let paused = false;
  let stopped = false;
  let useServer = voicePreference !== 'device';
  let run = 0;

  const finish = () => {
    stopped = true;
    onState('idle');
  };

  async function play() {
    const mine = ++run;
    const current = () => !stopped && !paused && mine === run;
    if (!current()) return;
    if (index >= chunks.length) return finish();
    const next = () => { if (current()) { index += 1; audio = null; play(); } };

    if (useServer) {
      onState('loading');
      try {
        const { data } = await api.post('/voice/tts', { text: chunks[index], lang });
        if (!current()) return undefined;
        if (data?.audioBase64) {
          audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
          audio.playbackRate = rate;
          audio.onended = next;
          audio.onerror = next;
          await audio.play();
          if (current()) onState('playing');
          return undefined;
        }
      } catch {
        audio = null;
      }
      useServer = false;
      if (!current()) return undefined;
    }

    if (!window.speechSynthesis) return finish();
    const utterance = new SpeechSynthesisUtterance(chunks[index]);
    utterance.lang = VOICE[lang] || 'en-IN';
    utterance.rate = rate;
    utterance.onend = next;
    utterance.onerror = next;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    onState('playing');
    return undefined;
  }

  const control = {
    pause() {
      if (stopped) return;
      paused = true;
      if (audio) audio.pause();
      else window.speechSynthesis?.cancel();
      onState('paused');
    },
    resume() {
      if (stopped || !paused) return;
      paused = false;
      if (audio) {
        audio.play();
        onState('playing');
      } else play();
    },
    stop() {
      if (stopped) return;
      audio?.pause();
      window.speechSynthesis?.cancel();
      finish();
    },
  };
  active = control;
  play();
  return control;
}
