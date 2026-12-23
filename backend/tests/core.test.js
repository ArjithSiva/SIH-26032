const test = require('node:test');
const assert = require('node:assert/strict');
const schemas = require('../validators/schemas.js');
const { cropCode, dateCompact } = require('../utils/tokenGenerator.js');
const { resolvePincodeCoords, haversineKm } = require('../utils/pincodeGeo.js');
const { CROP_CATALOG } = require('../data/cropCatalog.js');
const redisService = require('../services/redisService.js');
const { parseJsonResponse } = require('../services/aiService.js');
const tnCrops = require('../data/tnCrops.json');

// --- Backend zod validators (schemas.js) ---
test('validates a valid 10-digit farmer mobile for OTP', () => {
  assert.equal(schemas.requestOtpBody.safeParse({ mobileNumber: '9876543210' }).success, true);
  assert.equal(schemas.requestOtpBody.safeParse({ mobileNumber: '12345' }).success, false);
  assert.equal(schemas.requestOtpBody.safeParse({ mobileNumber: 'abcdefghij' }).success, false);
});

test('validates farmer registration payload', () => {
  const ok = schemas.registerFarmerBody.safeParse({
    name: 'Arjith Kumar',
    mobileNumber: '9876543211',
    preferredLanguage: 'ta',
  });
  assert.equal(ok.success, true);

  const bad = schemas.registerFarmerBody.safeParse({
    name: '',
    mobileNumber: '9876543211',
  });
  assert.equal(bad.success, false);
});

test('validates booking creation IDs and quantity', () => {
  const validId = '507f1f77bcf86cd799439011';
  assert.equal(
    schemas.createBookingBody.safeParse({
      farmerId: validId,
      slotId: validId,
      crop: 'Paddy',
      plannedQuantity: 25,
      channel: 'web',
    }).success,
    true
  );

  assert.equal(
    schemas.createBookingBody.safeParse({
      farmerId: 'not-an-id',
      slotId: validId,
    }).success,
    false
  );

  assert.equal(
    schemas.createBookingBody.safeParse({
      farmerId: validId,
      slotId: validId,
      plannedQuantity: -5,
    }).success,
    false
  );
});

test('validates centre policy clamping bounds', () => {
  assert.equal(
    schemas.centreUpdateBody.safeParse({
      openingTime: '08:30',
      closingTime: '17:30',
      slotDurationMinutes: 60,
      capacityPerSlot: 20,
    }).success,
    true
  );
  assert.equal(schemas.centreUpdateBody.safeParse({ slotDurationMinutes: 5 }).success, false);
  assert.equal(schemas.centreUpdateBody.safeParse({ capacityPerSlot: 999 }).success, false);
});

test('validates crop MSP rate upsert requires positive rate', () => {
  assert.equal(schemas.cropRateUpsertBody.safeParse({ crop: 'Paddy', ratePerUnit: 2300 }).success, true);
  assert.equal(schemas.cropRateUpsertBody.safeParse({ crop: 'Paddy', ratePerUnit: 0 }).success, false);
  assert.equal(schemas.cropRateUpsertBody.safeParse({ crop: 'Paddy', ratePerUnit: -100 }).success, false);
});

// --- Token formatting helpers (tokenGenerator.js) ---
test('formats crop codes in uppercase alphanumeric', () => {
  assert.equal(cropCode('Paddy'), 'PADDY');
  assert.equal(cropCode('Black Gram'), 'BLACKGRAM');
  assert.equal(cropCode(''), 'CROP');
  assert.equal(cropCode('---'), 'CROP');
});

test('compacts ISO dates for token segment', () => {
  assert.equal(dateCompact('2026-09-08'), '20260908');
  assert.equal(dateCompact(''), '');
});

// --- TNAU crop dataset & deterministic scoring ---
test('contains valid seasons and crops with required fields', () => {
  assert.equal(Array.isArray(tnCrops.seasons), true);
  assert.ok(tnCrops.seasons.length >= 4);
  assert.equal(Array.isArray(tnCrops.crops), true);
  assert.ok(tnCrops.crops.length >= 5);

  for (const crop of tnCrops.crops) {
    assert.equal(typeof crop.crop, 'string');
    assert.ok(crop.seasons.length > 0);
    assert.ok(crop.soils.length > 0);
    assert.ok(crop.varieties.length > 0);
    assert.ok(['low', 'medium', 'high'].includes(crop.waterNeed));
  }
});

test('ranks Paddy highest for Samba + alluvial + high water + active MSP', () => {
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

  assert.equal(ranked[0].crop, 'Paddy');
  assert.equal(ranked[0].score, 100);
});

// --- Expanded crop catalog & pincode distance helpers ---
test('ships 12 unique crops with valid codes and positive MSP rates', () => {
  assert.ok(CROP_CATALOG.length >= 12);
  const codes = new Set(CROP_CATALOG.map((c) => c.cropCode));
  assert.equal(codes.size, CROP_CATALOG.length);
  for (const c of CROP_CATALOG) {
    assert.ok(c.ratePerUnit > 0);
    assert.equal(c.unitWeightKg, 50);
  }
});

test('resolves Chennai pincode 600100 accurately and ranks nearby hubs closer than Thanjavur', () => {
  const origin = resolvePincodeCoords('600100');
  assert.notEqual(origin, null);
  assert.equal(origin.precision, 'exact');
  assert.equal(origin.district, 'Chennai');

  const distSholinganallur = haversineKm(origin.lat, origin.lng, 12.901, 80.2279);
  const distTambaram = haversineKm(origin.lat, origin.lng, 12.9249, 80.1);
  const distThanjavur = haversineKm(origin.lat, origin.lng, 10.787, 79.1378);

  assert.ok(distSholinganallur < 10);
  assert.ok(distTambaram < 15);
  assert.ok(distSholinganallur < distThanjavur);
});

// --- Redis fallback/caching & AI JSON parsing ---
test('degrades gracefully when Redis is unconfigured', async () => {
  redisService._resetForTest(null);
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  assert.equal(await redisService.cacheGet('missing-key'), null);
  assert.equal(await redisService.cacheSet('k', 'v', 60), false);
  assert.equal(await redisService.acquireLock('slot:1'), 'bypass');
  assert.equal((await redisService.checkOtpRateLimit('9876543210')).allowed, true);
});

test('caches and retrieves values via mocked Redis client', async () => {
  const store = new Map();
  const mock = {
    get: async (k) => store.get(k) ?? null,
    set: async (k, v) => { store.set(k, v); return 'OK'; },
    del: async (...keys) => keys.reduce((n, k) => n + (store.delete(k) ? 1 : 0), 0),
  };
  redisService._resetForTest(mock);
  assert.equal(await redisService.cacheSet('harvq:test', { ok: true }, 60), true);
  assert.deepEqual(await redisService.cacheGet('harvq:test'), { ok: true });
  assert.equal(await redisService.cacheDel('harvq:test'), 1);
  redisService._resetForTest(null);
});

test('parses structured JSON from raw, fenced, and prose-wrapped AI outputs', () => {
  assert.deepEqual(parseJsonResponse('{"readinessStatus":"ready"}'), { readinessStatus: 'ready' });
  assert.deepEqual(parseJsonResponse('```json\n{"moistureRisk":"low"}\n```'), { moistureRisk: 'low' });
  assert.deepEqual(parseJsonResponse('Here is the result:\n{"surveyNumber":"123/4"}\nDone.'), { surveyNumber: '123/4' });
  assert.equal(parseJsonResponse('not json at all'), null);
  assert.equal(parseJsonResponse(''), null);
});
