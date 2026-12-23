import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { interpolateTemplate } from '../src/utils/i18nInterpolate.js';
import {
  loadOfflineGatePass,
  purgeUserOfflineCaches,
  saveOfflineGatePass,
} from '../src/utils/offlineCache.js';

const require = createRequire(import.meta.url);
const schemas = require('../../backend/validators/schemas.js');
const { cropCode, dateCompact } = require('../../backend/utils/tokenGenerator.js');
const { resolvePincodeCoords, haversineKm } = require('../../backend/utils/pincodeGeo.js');
const { CROP_CATALOG } = require('../../backend/data/cropCatalog.js');
const redisService = require('../../backend/services/redisService.js');
const { parseJsonResponse } = require('../../backend/services/aiService.js');
const tnCrops = require('../../backend/data/tnCrops.json');
import { shouldShowInstallButton } from '../src/utils/pwaHelpers.js';
import { getBottomNavTabs, shouldShowBottomNav } from '../src/utils/mobileNav.js';
import {
  markSetupDone,
  mergeServerPrefs,
  sanitizeUserPrefs,
  shouldShowFirstRunSetup,
} from '../src/utils/preferences.js';
import { detectTextLanguage, getVoiceLocale } from '../src/utils/langDetect.js';
import {
  NATIVE_LANGUAGE_NAMES,
  isTranslatable,
  setRuntimeLanguage,
  tx,
} from '../src/i18n/runtime.js';
import {
  MAX_AI_THREADS,
  clearAiThreads,
  deleteAiThread,
  loadAiThreads,
  saveAiThread,
  threadPreview,
} from '../src/utils/aiHistory.js';

describe('Backend zod validators (schemas.js)', () => {
  it('validates a valid 10-digit farmer mobile for OTP', () => {
    expect(schemas.requestOtpBody.safeParse({ mobileNumber: '9876543210' }).success).toBe(true);
    expect(schemas.requestOtpBody.safeParse({ mobileNumber: '12345' }).success).toBe(false);
    expect(schemas.requestOtpBody.safeParse({ mobileNumber: 'abcdefghij' }).success).toBe(false);
  });

  it('validates farmer registration payload', () => {
    const ok = schemas.registerFarmerBody.safeParse({
      name: 'Arjith Kumar',
      mobileNumber: '9876543211',
      preferredLanguage: 'ta',
    });
    expect(ok.success).toBe(true);

    const bad = schemas.registerFarmerBody.safeParse({
      name: '',
      mobileNumber: '9876543211',
    });
    expect(bad.success).toBe(false);
  });

  it('validates booking creation IDs and quantity', () => {
    const validId = '507f1f77bcf86cd799439011';
    expect(
      schemas.createBookingBody.safeParse({
        farmerId: validId,
        slotId: validId,
        crop: 'Paddy',
        plannedQuantity: 25,
        channel: 'web',
      }).success
    ).toBe(true);

    expect(
      schemas.createBookingBody.safeParse({
        farmerId: 'not-an-id',
        slotId: validId,
      }).success
    ).toBe(false);

    expect(
      schemas.createBookingBody.safeParse({
        farmerId: validId,
        slotId: validId,
        plannedQuantity: -5,
      }).success
    ).toBe(false);
  });

  it('validates centre policy clamping bounds', () => {
    expect(
      schemas.centreUpdateBody.safeParse({
        openingTime: '08:30',
        closingTime: '17:30',
        slotDurationMinutes: 60,
        capacityPerSlot: 20,
      }).success
    ).toBe(true);

    expect(
      schemas.centreUpdateBody.safeParse({
        slotDurationMinutes: 5,
      }).success
    ).toBe(false);

    expect(
      schemas.centreUpdateBody.safeParse({
        capacityPerSlot: 999,
      }).success
    ).toBe(false);
  });

  it('validates crop MSP rate upsert requires positive rate', () => {
    expect(schemas.cropRateUpsertBody.safeParse({ crop: 'Paddy', ratePerUnit: 2300 }).success).toBe(true);
    expect(schemas.cropRateUpsertBody.safeParse({ crop: 'Paddy', ratePerUnit: 0 }).success).toBe(false);
    expect(schemas.cropRateUpsertBody.safeParse({ crop: 'Paddy', ratePerUnit: -100 }).success).toBe(false);
  });
});

describe('Token formatting helpers (tokenGenerator.js)', () => {
  it('formats crop codes in uppercase alphanumeric', () => {
    expect(cropCode('Paddy')).toBe('PADDY');
    expect(cropCode('Black Gram')).toBe('BLACKGRAM');
    expect(cropCode('')).toBe('CROP');
    expect(cropCode('---')).toBe('CROP');
  });

  it('compacts ISO dates for token segment', () => {
    expect(dateCompact('2026-09-08')).toBe('20260908');
    expect(dateCompact('')).toBe('');
  });
});

describe('TNAU crop dataset & deterministic scoring', () => {
  it('contains valid seasons and crops with required fields', () => {
    expect(Array.isArray(tnCrops.seasons)).toBe(true);
    expect(tnCrops.seasons.length).toBeGreaterThanOrEqual(4);
    expect(Array.isArray(tnCrops.crops)).toBe(true);
    expect(tnCrops.crops.length).toBeGreaterThanOrEqual(5);

    for (const crop of tnCrops.crops) {
      expect(typeof crop.crop).toBe('string');
      expect(crop.seasons.length).toBeGreaterThan(0);
      expect(crop.soils.length).toBeGreaterThan(0);
      expect(crop.varieties.length).toBeGreaterThan(0);
      expect(['low', 'medium', 'high']).toContain(crop.waterNeed);
    }
  });

  it('ranks Paddy highest for Samba + alluvial + high water + active MSP', () => {
    const scoreCrop = (c, { season, soilType, waterAvailability, mspSet }) => {
      let score = 0;
      if (c.seasons.includes(season)) score += 40;
      if (soilType !== 'any' && c.soils.includes(soilType)) score += 25;
      if (waterAvailability !== 'any' && c.waterNeed === waterAvailability) score += 20;
      if (mspSet.has(c.crop.toLowerCase())) score += 15;
      return score;
    };

    const mspSet = new Set(['paddy', 'maize']);
    const ranked = tnCrops.crops
      .map((c) => ({
        crop: c.crop,
        score: scoreCrop(c, {
          season: 'samba',
          soilType: 'alluvial',
          waterAvailability: 'high',
          mspSet,
        }),
      }))
      .sort((a, b) => b.score - a.score);

    expect(ranked[0].crop).toBe('Paddy');
    expect(ranked[0].score).toBe(100);
  });
});

describe('Frontend i18n interpolation helper', () => {
  it('interpolates multiple params cleanly and preserves unknown placeholders', () => {
    expect(
      interpolateTemplate('Slot {start} to {end} has {count} bookings.', {
        start: '09:00',
        end: '10:00',
        count: 3,
      })
    ).toBe('Slot 09:00 to 10:00 has 3 bookings.');
  });

  it('returns original template when params are omitted', () => {
    expect(interpolateTemplate('Hello {name}', undefined)).toBe('Hello {name}');
  });
});

describe('Offline Gate Pass cache isolation (offlineCache.js)', () => {
  let store;

  beforeEach(() => {
    store = new Map();
    vi.stubGlobal('localStorage', {
      get length() {
        return store.size;
      },
      key: (i) => Array.from(store.keys())[i] ?? null,
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    });
    vi.stubGlobal('caches', {
      delete: vi.fn().mockResolvedValue(true),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('saves, loads, and purges offline gate pass snapshots without touching unrelated keys', async () => {
    localStorage.setItem('siteLang', 'ta');
    saveOfflineGatePass('TNJ-001-20260908-PADDY-S1-Q01', {
      booking: { token: 'TNJ-001-20260908-PADDY-S1-Q01', crop: 'Paddy' },
      qrDataUrl: 'data:image/png;base64,abc',
    });

    const loaded = loadOfflineGatePass('TNJ-001-20260908-PADDY-S1-Q01');
    expect(loaded.booking.crop).toBe('Paddy');
    expect(loaded.savedAt).toBeTruthy();

    await purgeUserOfflineCaches();

    expect(loadOfflineGatePass('TNJ-001-20260908-PADDY-S1-Q01')).toBeNull();
    expect(localStorage.getItem('siteLang')).toBe('ta');
    expect(globalThis.caches.delete).toHaveBeenCalledWith('harvq-api-read-only');
  });
});

describe('Expanded crop catalog & pincode distance helpers', () => {
  it('ships 12 unique crops with valid codes and positive MSP rates', () => {
    expect(CROP_CATALOG.length).toBeGreaterThanOrEqual(12);
    const codes = new Set(CROP_CATALOG.map((c) => c.cropCode));
    expect(codes.size).toBe(CROP_CATALOG.length);
    for (const c of CROP_CATALOG) {
      expect(c.ratePerUnit).toBeGreaterThan(0);
      expect(c.unitWeightKg).toBe(50);
    }
  });

  it('resolves Chennai pincode 600100 accurately and ranks nearby hubs closer than Thanjavur', () => {
    const origin = resolvePincodeCoords('600100');
    expect(origin).not.toBeNull();
    expect(origin.precision).toBe('exact');
    expect(origin.district).toBe('Chennai');

    const distSholinganallur = haversineKm(origin.lat, origin.lng, 12.9010, 80.2279);
    const distTambaram = haversineKm(origin.lat, origin.lng, 12.9249, 80.1000);
    const distThanjavur = haversineKm(origin.lat, origin.lng, 10.7870, 79.1378);

    expect(distSholinganallur).toBeLessThan(10);
    expect(distTambaram).toBeLessThan(15);
    expect(distSholinganallur).toBeLessThan(distThanjavur);
  });
});

describe('Redis fallback/caching, AI JSON parsing & PWA install visibility', () => {
  it('degrades gracefully when Redis is unconfigured', async () => {
    redisService._resetForTest(null);
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    expect(await redisService.cacheGet('missing-key')).toBeNull();
    expect(await redisService.cacheSet('k', 'v', 60)).toBe(false);
    expect(await redisService.acquireLock('slot:1')).toBe('bypass');
    expect((await redisService.checkOtpRateLimit('9876543210')).allowed).toBe(true);
  });

  it('caches and retrieves values via mocked Redis client', async () => {
    const store = new Map();
    const mock = {
      get: async (k) => store.get(k) ?? null,
      set: async (k, v) => { store.set(k, v); return 'OK'; },
      del: async (...keys) => keys.reduce((n, k) => n + (store.delete(k) ? 1 : 0), 0),
    };
    redisService._resetForTest(mock);
    expect(await redisService.cacheSet('harvq:test', { ok: true }, 60)).toBe(true);
    expect(await redisService.cacheGet('harvq:test')).toEqual({ ok: true });
    expect(await redisService.cacheDel('harvq:test')).toBe(1);
    redisService._resetForTest(null);
  });

  it('parses structured JSON from raw, fenced, and prose-wrapped AI outputs', () => {
    expect(parseJsonResponse('{"readinessStatus":"ready"}')).toEqual({ readinessStatus: 'ready' });
    expect(parseJsonResponse('```json\n{"moistureRisk":"low"}\n```')).toEqual({ moistureRisk: 'low' });
    expect(parseJsonResponse('Here is the result:\n{"surveyNumber":"123/4"}\nDone.')).toEqual({ surveyNumber: '123/4' });
    expect(parseJsonResponse('not json at all')).toBeNull();
    expect(parseJsonResponse('')).toBeNull();
  });

  it('hides PWA install buttons when running in standalone mode', () => {
    expect(shouldShowInstallButton(true)).toBe(false);
    expect(shouldShowInstallButton(false)).toBe(true);
  });

  it('returns role-aware mobile bottom navigation tabs and hides on kiosk screens', () => {
    const farmerTabs = getBottomNavTabs('farmer').map((t) => t.label);
    expect(farmerTabs).toEqual(['Home', 'Book Slot', 'Payments', 'Kisan AI', 'Profile']);

    const guestTabs = getBottomNavTabs(null).map((t) => t.label);
    expect(guestTabs).toEqual(['Overview', 'About', 'Centres', 'Map', 'IVR', 'Login']);

    // Installed phone app: no Overview, About or IVR anywhere.
    for (const role of [null, 'farmer', 'officer', 'admin']) {
      const paths = getBottomNavTabs(role, { appMode: true }).map((t) => t.to);
      expect(paths).not.toContain('/ivr');
      expect(paths).not.toContain('/about');
      expect(paths).not.toContain('/welcome');
    }

    expect(shouldShowBottomNav('/farmer/home')).toBe(true);
    expect(shouldShowBottomNav('/centres/map')).toBe(true);
    expect(shouldShowBottomNav('/kiosk/ARY-001')).toBe(false);
  });
});

describe('First-run setup & farmer preference helpers (preferences.js)', () => {
  function memStorage() {
    const map = new Map();
    return {
      getItem: (k) => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, String(v)),
    };
  }

  it('shows setup only once on entry routes and skips deep links', () => {
    const storage = memStorage();
    expect(shouldShowFirstRunSetup('/', storage)).toBe(true);
    expect(shouldShowFirstRunSetup('/farmer/login', storage)).toBe(true);
    expect(shouldShowFirstRunSetup('/admin', storage)).toBe(false);
    expect(shouldShowFirstRunSetup('/farmer/track/TNJ-001', storage)).toBe(false);
    expect(shouldShowFirstRunSetup('/kiosk/ARY-001', storage)).toBe(false);

    markSetupDone(storage);
    expect(shouldShowFirstRunSetup('/', storage)).toBe(false);
  });

  it('sanitizes audio and notification preferences to valid bounds', () => {
    const clean = sanitizeUserPrefs({
      autoReadAi: 1,
      speechRate: 9.9,
      voicePreference: 'invalid',
      reminderHoursBefore: 99,
      notifyEmail: true,
    });
    expect(clean.autoReadAi).toBe(true);
    expect(clean.speechRate).toBe(1.5);
    expect(clean.voicePreference).toBe('default');
    expect(clean.reminderHoursBefore).toBe(2);
    expect(clean.notifyEmail).toBe(true);
    expect(clean.notifySms).toBe(true);
  });

  it('applies server preferences on fresh browser without overwriting explicit local setup', () => {
    const serverFarmer = {
      preferredLanguage: 'ta',
      preferences: { textSize: 'large', highContrast: true, autoReadAi: true, speechRate: 1.2 },
    };
    const fresh = mergeServerPrefs({
      localUserPrefs: { autoReadAi: false, speechRate: 1.0 },
      localA11yPrefs: { textSize: 'normal', highContrast: false },
      localLang: 'en',
      serverFarmer,
      hasLocalSetup: false,
    });
    expect(fresh.lang).toBe('ta');
    expect(fresh.a11y.textSize).toBe('large');
    expect(fresh.a11y.highContrast).toBe(true);
    expect(fresh.user.autoReadAi).toBe(true);
    expect(fresh.user.speechRate).toBe(1.2);

    const existing = mergeServerPrefs({
      localUserPrefs: { autoReadAi: false, speechRate: 0.8 },
      localA11yPrefs: { textSize: 'normal', highContrast: false },
      localLang: 'ml',
      serverFarmer,
      hasLocalSetup: true,
    });
    expect(existing.lang).toBe('ml');
    expect(existing.a11y.textSize).toBe('normal');
    expect(existing.user.autoReadAi).toBe(false);
    expect(existing.user.speechRate).toBe(0.8);
  });
});

describe('Language & TTS script detection (langDetect.js)', () => {
  it('detects Tamil, Malayalam, Hindi, Telugu, Kannada, Bengali, and English', () => {
    expect(detectTextLanguage('வணக்கம், நெல் கொள்முதல்')).toBe('ta');
    expect(detectTextLanguage('നമസ്കാരം, നെല്ല് സംഭരണം')).toBe('ml');
    expect(detectTextLanguage('नमस्ते, धान खरीद केंद्र', 'hi')).toBe('hi');
    expect(detectTextLanguage('नमस्ते, धान खरीद केंद्र', 'mr')).toBe('mr');
    expect(detectTextLanguage('నమస్కారం, ధాన్యం కొనుగోలు')).toBe('te');
    expect(detectTextLanguage('ನಮಸ್ಕಾರ, ಭತ್ತ ಖರೀದಿ')).toBe('kn');
    expect(detectTextLanguage('Book a slot at Thanjavur DPC')).toBe('en');
  });

  it('maps language codes to BCP-47 voice locales', () => {
    expect(getVoiceLocale('ta')).toBe('ta-IN');
    expect(getVoiceLocale('ml')).toBe('ml-IN');
    expect(getVoiceLocale('hi')).toBe('hi-IN');
    expect(getVoiceLocale('en')).toBe('en-IN');
    expect(getVoiceLocale('unknown')).toBe('en-IN');
  });
});

describe('Language autonyms never translate (runtime.js)', () => {
  afterEach(() => {
    setRuntimeLanguage('en', {});
  });

  it('marks English and every native language endonym as non-translatable', () => {
    const names = Object.values(NATIVE_LANGUAGE_NAMES);
    expect(names).toContain('English');
    expect(names).toContain('தமிழ்');
    expect(names).toContain('हिन्दी');
    expect(names).toContain('മലയാളം');

    setRuntimeLanguage('ta', {});
    for (const label of names) {
      expect(isTranslatable(label)).toBe(false);
      expect(tx(label)).toBe(label);
    }
    expect(isTranslatable('Book Slot')).toBe(true);
  });
});

describe('Agri AI History storage helpers (aiHistory.js)', () => {
  function memStorage() {
    const map = new Map();
    return {
      getItem: (k) => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, String(v)),
      removeItem: (k) => map.delete(k),
    };
  }

  it('scopes threads per user, deletes single, clears all, and enforces cap', () => {
    const storage = memStorage();
    saveAiThread('u1', {
      id: 't1',
      lang: 'ta',
      updatedAt: 1000,
      messages: [
        { role: 'user', text: 'நெல் ஈரப்பதம்?' },
        { role: 'assistant', text: '17% அதிகபட்சம்' },
      ],
    }, storage);
    saveAiThread('u2', {
      id: 't2',
      lang: 'en',
      updatedAt: 2000,
      messages: [{ role: 'user', text: 'MSP rate?' }],
    }, storage);

    expect(loadAiThreads('u1', storage)).toHaveLength(1);
    expect(loadAiThreads('u2', storage)).toHaveLength(1);
    expect(threadPreview([{ role: 'user', text: 'a'.repeat(100) }]).length).toBeLessThanOrEqual(80);

    // Enforce MAX_AI_THREADS cap
    for (let i = 0; i < MAX_AI_THREADS + 5; i += 1) {
      saveAiThread('u3', {
        id: `cap-${i}`,
        lang: 'en',
        updatedAt: 1000 + i,
        messages: [{ role: 'user', text: `q ${i}` }],
      }, storage);
    }
    expect(loadAiThreads('u3', storage)).toHaveLength(MAX_AI_THREADS);

    deleteAiThread('u1', 't1', storage);
    expect(loadAiThreads('u1', storage)).toHaveLength(0);

    clearAiThreads('u3', storage);
    expect(loadAiThreads('u3', storage)).toHaveLength(0);
  });
});
