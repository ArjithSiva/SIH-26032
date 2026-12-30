import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildBookingSpeech,
  buildGatePassSpeech,
  buildNoticeSpeech,
  buildQueueSpeech,
  formatTokenForSpeech,
  hasSpeakableText,
  sanitizeForSpeech,
} from '../src/utils/speechText.js';
import {
  buildSpeechCacheKey,
  clearSpeechCache,
  getCachedSpeech,
  setCachedSpeech,
} from '../src/utils/speechCache.js';

vi.mock('../src/api/api.js', () => ({
  default: {
    post: vi.fn(),
  },
}));

import api from '../src/api/api.js';
import {
  getReadAloudSnapshot,
  readAloud,
  stopActiveReadAloud,
} from '../src/utils/readAloud.js';

describe('speechText PII sanitization', () => {
  it('strips Aadhaar, masked IDs, bank accounts, IFSC, and Patta/Chitta details', () => {
    const dirty = [
      'Aadhaar: 1234 5678 9012',
      'Masked XXXX1234',
      'Bank account 001122334455',
      'IFSC: SBIN0001234',
      'Patta No: 452/1B',
      'Chitta: 889',
      'ஆதார் எண்: 9988 7766 5544',
      'பட்டா எண்: 102/A',
    ].join('. ');

    const cleaned = sanitizeForSpeech(dirty);
    expect(cleaned).not.toMatch(/1234\s*5678\s*9012/);
    expect(cleaned).not.toMatch(/XXXX1234/i);
    expect(cleaned).not.toMatch(/001122334455/);
    expect(cleaned).not.toMatch(/SBIN0001234/i);
    expect(cleaned).not.toMatch(/452\/1B/);
    expect(cleaned).not.toMatch(/889/);
    expect(cleaned).not.toMatch(/9988\s*7766\s*5544/);
    expect(cleaned).not.toMatch(/102\/A/);
    expect(hasSpeakableText(dirty)).toBe(false);
  });

  it('preserves HarvQ booking tokens, dates, times, and queue numbers', () => {
    const text = 'Token TNJ-014-20260908-PADDY-S3-Q05 on 2026-09-08 from 09:30–10:30, queue 5. Aadhaar 123456789012. IFSC HDFC0004321.';
    const cleaned = sanitizeForSpeech(text);

    expect(cleaned).toContain('TNJ-014-20260908-PADDY-S3-Q05');
    expect(cleaned).toContain('2026-09-08');
    expect(cleaned).toContain('09:30–10:30');
    expect(cleaned).toContain('queue 5');
    expect(cleaned).not.toContain('123456789012');
    expect(cleaned).not.toContain('HDFC0004321');
  });

  it('returns empty for purely sensitive notifications', () => {
    expect(buildNoticeSpeech({ message: 'Bank account: 987654321012, IFSC: ICIC0001234' })).toBe('');
    expect(hasSpeakableText('Aadhaar 4321 8765 2109')).toBe(false);
  });
});

describe('Tamil speech builders', () => {
  const sampleBooking = {
    token: 'TNJ-014-20260908-PADDY-S3-Q05',
    centre: { name: 'Thanjavur DPC' },
    date: '2026-09-08',
    startTime: '09:30',
    endTime: '10:30',
    crop: 'Paddy',
    plannedQuantity: 25,
    unit: 'bags',
    queueStatus: 'waiting',
    aadharNumber: '1234 5678 9012',
    bankDetails: { accountNumber: '001122334455', ifsc: 'SBIN0001234' },
    pattaNumber: '452/1B',
  };

  it('formats composite token clearly for Tamil TTS', () => {
    const out = formatTokenForSpeech(sampleBooking.token, 'ta');
    expect(out).toContain('T N J');
    expect(out).toContain('08-09-2026');
    expect(out).toContain('ஸ்லாட் 3');
    expect(out).toContain('வரிசை 5');
  });

  it('builds Tamil booking, gate pass, and queue readouts without personal identifiers', () => {
    const bookingSpeech = buildBookingSpeech(sampleBooking, { lang: 'ta' });
    expect(bookingSpeech).toContain('டோக்கன்');
    expect(bookingSpeech).toContain('மையம் Thanjavur DPC');
    expect(bookingSpeech).toContain('தேதி 2026-09-08');
    expect(bookingSpeech).toContain('நேரம் 09:30 முதல் 10:30 வரை');
    expect(bookingSpeech).not.toMatch(/1234|001122334455|SBIN0001234|452\/1B/);

    const passSpeech = buildGatePassSpeech(sampleBooking, { lang: 'ta' });
    expect(passSpeech).toContain('பயிர் Paddy, 25 bags');
    expect(passSpeech).not.toMatch(/1234|001122334455|SBIN0001234|452\/1B/);

    const queueSpeech = buildQueueSpeech(
      sampleBooking,
      { aheadCount: 2, estimatedWaitMinutes: 15, currentlyProcessing: 'TNJ-014-20260908-PADDY-S3-Q03' },
      { lang: 'ta' }
    );
    expect(queueSpeech).toContain('உங்களுக்கு முன் 2 விவசாயிகள் உள்ளனர்');
    expect(queueSpeech).toContain('15 நிமிடங்கள்');
    expect(queueSpeech).toContain('வரிசை 3');
  });
});

describe('speechCache', () => {
  beforeEach(async () => {
    await clearSpeechCache();
  });

  it('stores and retrieves cached audio by language and normalized text', async () => {
    expect(buildSpeechCacheKey('ta', '  வணக்கம்   உலகம் ')).toBe(buildSpeechCacheKey('ta', 'வணக்கம் உலகம்'));
    await setCachedSpeech('ta', 'வணக்கம்', 'AAAABBBB', 'audio/wav');
    const hit = await getCachedSpeech('ta', 'வணக்கம்');
    expect(hit?.audioBase64).toBe('AAAABBBB');
    expect(hit?.mimeType).toBe('audio/wav');
    expect(await getCachedSpeech('en', 'வணக்கம்')).toBeNull();
  });

  it('does not cache texts longer than 300 characters', () => {
    expect(buildSpeechCacheKey('ta', 'அ'.repeat(301))).toBeNull();
  });
});

describe('readAloud cache, fallback chain, and single-active playback', () => {
  const originalAudio = globalThis.Audio;
  const originalWindow = globalThis.window;

  beforeEach(async () => {
    vi.clearAllMocks();
    await clearSpeechCache();
    globalThis.Audio = class MockAudio {
      constructor(src) {
        this.src = src;
        this.playbackRate = 1;
        this.onended = null;
        this.onerror = null;
      }
      play() {
        return Promise.resolve();
      }
      pause() {}
    };
  });

  afterEach(() => {
    stopActiveReadAloud();
    globalThis.Audio = originalAudio;
    globalThis.window = originalWindow;
  });

  const flush = () => new Promise((r) => setTimeout(r, 15));

  it('caches repeated standard phrases so the second play skips /api/voice/tts', async () => {
    api.post.mockResolvedValue({ data: { audioBase64: 'WAVDATA', mimeType: 'audio/wav' } });
    const sources = [];

    readAloud('வணக்கம் விவசாயி', 'ta', () => {}, {
      ownerId: 'card-1',
      explicitLang: true,
      onSource: (s) => sources.push(s),
    });
    await flush();
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(api.post).toHaveBeenCalledWith('/voice/tts', { text: 'வணக்கம் விவசாயி', lang: 'ta' });
    expect(sources[0]).toBe('bhashini');

    readAloud('வணக்கம் விவசாயி', 'ta', () => {}, {
      ownerId: 'card-2',
      explicitLang: true,
      onSource: (s) => sources.push(s),
    });
    await flush();
    expect(api.post).toHaveBeenCalledTimes(1); // second play served from client cache
    expect(sources[1]).toBe('cache');
  });

  it('falls back from Bhashini to browser speechSynthesis with explicit lang', async () => {
    api.post.mockRejectedValue(new Error('network down'));
    const spoken = [];
    globalThis.SpeechSynthesisUtterance = class MockUtter {
      constructor(text) {
        this.text = text;
        this.lang = '';
        this.rate = 1;
      }
    };
    globalThis.window = {
      speechSynthesis: {
        cancel: vi.fn(),
        speak: vi.fn((u) => spoken.push(u)),
        getVoices: () => [{ lang: 'ta-IN', name: 'Tamil' }],
      },
    };

    const sources = [];
    readAloud('டோக்கன் தயாராக உள்ளது', 'ta', () => {}, {
      ownerId: 'fallback-1',
      explicitLang: true,
      onSource: (s) => sources.push(s),
    });
    await flush();
    expect(spoken).toHaveLength(1);
    expect(spoken[0].lang).toBe('ta-IN');
    expect(sources).toContain('device');
  });

  it('shows a plain fallback message when both Bhashini and browser speech fail', async () => {
    api.post.mockRejectedValue(new Error('bhashini down'));
    globalThis.window = {};
    const warnings = [];
    const sources = [];

    readAloud('டோக்கன் தயாராக உள்ளது', 'ta', () => {}, {
      ownerId: 'fallback-2',
      explicitLang: true,
      onWarning: (w) => warnings.push(w),
      onSource: (s) => sources.push(s),
    });
    await flush();
    expect(warnings[0]).toMatch(/Voice playback is not available/i);
    expect(sources).toContain('unavailable');
    expect(getReadAloudSnapshot().state).toBe('idle');
  });

  it('stops card A automatically when card B starts playing', async () => {
    api.post.mockResolvedValue({ data: { audioBase64: 'WAVDATA', mimeType: 'audio/wav' } });
    const statesA = [];
    const statesB = [];

    readAloud('Notice one', 'en', (s) => statesA.push(s), {
      ownerId: 'card-A',
      explicitLang: true,
    });
    await flush();
    expect(getReadAloudSnapshot().ownerId).toBe('card-A');

    readAloud('Notice two', 'en', (s) => statesB.push(s), {
      ownerId: 'card-B',
      explicitLang: true,
    });
    await flush();

    expect(statesA[statesA.length - 1]).toBe('idle');
    expect(getReadAloudSnapshot().ownerId).toBe('card-B');
    expect(getReadAloudSnapshot().state).toBe('playing');
  });
});
