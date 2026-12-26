const { todayIST } = require('../utils/istTime');
const express = require('express');
const multer = require('multer');
const { z } = require('zod');
const { requireAuth } = require('../middleware/auth');
const AiQuota = require('../models/AiQuota');
const CropRate = require('../models/CropRate');
const Centre = require('../models/Centre');
const Booking = require('../models/Booking');
const tnCrops = require('../data/tnCrops.json');
const { discoverAllModels, runTask, transcribeAudio } = require('../services/ai/router');
const { getForecast16Days } = require('../services/ai/weatherService');
const {
  askKisanAssistant,
  analyzeCropQuality,
  extractLandRecordFields,
} = require('../services/aiService');
const { uploadBuffer } = require('../services/cloudinaryService');
const { findNearestCentres } = require('../utils/nearestCentres');
const { translate } = require('../services/bhashiniService');

const router = express.Router();

const AI_DISCLAIMER = 'AI-assisted guidance — verify with your local agri officer / DPC.';
const DAILY_QUOTA_LIMIT = Number(process.env.AI_DAILY_QUOTA) || 50;

const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
});

function todayKey() {
  return todayIST();
}

async function consumeQuota(req, task) {
  const userId = String(req.user?.id || req.user?.sub || req.ip || 'anon');
  const dateKey = todayKey();
  const doc = await AiQuota.findOneAndUpdate(
    { userId, dateKey },
    { $inc: { count: 1 }, $set: { lastTask: task } },
    { new: true, upsert: true }
  );
  if (doc.count > DAILY_QUOTA_LIMIT) {
    const err = new Error(`Daily AI quota reached (${DAILY_QUOTA_LIMIT}/day). Please try again tomorrow.`);
    err.status = 429;
    throw err;
  }
  return { used: doc.count, limit: DAILY_QUOTA_LIMIT, remaining: Math.max(0, DAILY_QUOTA_LIMIT - doc.count) };
}

function handleAiError(res, err) {
  const status = err.status || 500;
  return res.status(status).json({
    message: err.message || 'AI service unavailable. Please retry.',
    ...(err.code === 'AI_UNAVAILABLE' ? { code: err.code, detail: (err.providerErrors || []).join(' | ') } : {}),
    disclaimer: AI_DISCLAIMER,
  });
}

// Schemas
const recommendSchema = z.object({
  district: z.string().trim().min(2).max(80).default('Thanjavur'),
  season: z.string().trim().max(40).optional(),
  soilType: z.enum(['alluvial', 'clay', 'loam', 'red', 'black', 'sandy', 'any']).default('any'),
  waterAvailability: z.enum(['low', 'medium', 'high', 'any']).default('any'),
  lang: z.string().trim().max(8).default('en'),
});

const chatSchema = z.object({
  message: z.string().trim().min(2).max(1200),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(1500),
      })
    )
    .max(10)
    .optional(),
  lang: z.string().trim().max(8).default('en'),
  district: z.string().trim().max(80).optional(),
});

const visionSchema = z.object({
  imageBase64: z.string().min(50).max(2_200_000),
  imageMimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']).default('image/jpeg'),
  mode: z.enum(['disease', 'grain_quality']).default('disease'),
  crop: z.string().trim().max(60).optional(),
  lang: z.string().trim().max(8).default('en'),
});

// 1) Dynamic model discovery (cached 1h inside provider adapters).
router.get('/models', requireAuth(), async (req, res) => {
  try {
    const forceRefresh = req.query.refresh === '1';
    const catalog = await discoverAllModels({ forceRefresh });
    return res.json(catalog);
  } catch (err) {
    return handleAiError(res, err);
  }
});

// 2) Live Open-Meteo 16-day forecast + rain-risk summary.
router.get('/weather', requireAuth(), async (req, res) => {
  try {
    const district = String(req.query.district || 'Thanjavur');
    const forecast = await getForecast16Days(district);
    return res.json({ ...forecast, disclaimer: AI_DISCLAIMER });
  } catch (err) {
    return handleAiError(res, err);
  }
});

// 3) Crop & Variety Recommender (deterministic TNAU scoring + Open-Meteo + DPC MSP + AI narrative).
router.post('/recommend-crops', requireAuth(), async (req, res) => {
  try {
    const parsed = recommendSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: 'Invalid input', issues: parsed.error.issues });
    }
    const { district, season, soilType, waterAvailability, lang } = parsed.data;
    const quota = await consumeQuota(req, 'recommend-crops');

    const [forecast, cropRates, nearbyCentres] = await Promise.all([
      getForecast16Days(district).catch(() => null),
      CropRate.find().lean(),
      Centre.find({ district: new RegExp(`^${district}$`, 'i'), status: { $ne: 'closed' } })
        .select('name centreCode taluk crops')
        .limit(8)
        .lean(),
    ]);

    const rateMap = new Map(cropRates.map((r) => [String(r.crop || '').toLowerCase(), r]));
    const currentMonth = new Date().getMonth() + 1;
    const activeSeasonObj =
      tnCrops.seasons.find((s) => s.id === season) ||
      tnCrops.seasons.find((s) => s.months.includes(currentMonth)) ||
      tnCrops.seasons[0];

    const ranked = tnCrops.crops
      .map((c) => {
        let score = 0;
        const reasons = [];
        if (c.seasons.includes(activeSeasonObj.id)) {
          score += 40;
          reasons.push(`Fits ${activeSeasonObj.name} season`);
        }
        if (soilType !== 'any' && c.soils.includes(soilType)) {
          score += 25;
          reasons.push(`Suited for ${soilType} soil`);
        }
        if (waterAvailability !== 'any' && c.waterNeed === waterAvailability) {
          score += 20;
          reasons.push(`Matches ${waterAvailability} water availability`);
        }
        const msp = rateMap.get(c.crop.toLowerCase());
        if (msp) {
          score += 15;
          reasons.push(`Official DPC MSP active (₹${msp.ratePerUnit}/${msp.unit || 'bag'})`);
        }
        const acceptingCentres = nearbyCentres.filter((ct) =>
          (ct.crops || []).some((cr) => String(cr.crop || cr).toLowerCase() === c.crop.toLowerCase())
        ).length;
        return {
          ...c,
          score,
          reasons,
          officialMsp: msp ? { ratePerUnit: msp.ratePerUnit, unit: msp.unit || 'bag' } : null,
          nearbyDpcCount: acceptingCentres,
        };
      })
      .sort((a, b) => b.score - a.score);

    const top3 = ranked.slice(0, 3);
    const rainDays = (forecast?.days || []).filter((d) => d.risk === 'high').length;
    const avgMaxTemp =
      forecast?.days?.length
        ? Math.round(forecast.days.reduce((s, d) => s + d.tempMax, 0) / forecast.days.length)
        : null;

    const systemPrompt =
      'You are HarvQ Agri Advisor for Tamil Nadu farmers. Explain the pre-scored TNAU crop recommendations concisely in plain practical language. Never invent MSP prices; only cite the numbers provided. Reply in the requested language code if non-English.';

    const aiResult = await runTask({
      task: lang === 'ta' ? 'tamil' : 'chat',
      systemPrompt,
      messages: [
        {
          role: 'user',
          content: JSON.stringify({
            language: lang,
            district,
            season: activeSeasonObj.name,
            soilType,
            waterAvailability,
            weatherSummary: { highRainDaysNext16: rainDays, avgMaxTempC: avgMaxTemp },
            topRecommendations: top3.map((c) => ({
              crop: c.crop,
              varieties: c.varieties.slice(0, 3),
              avgBagsPerAcre: c.avgBagsPerAcre,
              officialMsp: c.officialMsp,
              nearbyDpcCount: c.nearbyDpcCount,
            })),
          }),
        },
      ],
      maxTokens: 600,
    });

    return res.json({
      district,
      season: activeSeasonObj,
      recommendations: ranked,
      nearbyCentres,
      forecastSummary: forecast
        ? {
            highRainDays: rainDays,
            avgMaxTempC: avgMaxTemp,
            optimalDryDates: forecast.days.filter((d) => d.risk === 'low').slice(0, 5).map((d) => d.date),
          }
        : null,
      aiSummary: aiResult.text,
      meta: { provider: aiResult.provider, model: aiResult.model, failoverUsed: aiResult.failoverUsed, quota },
      disclaimer: AI_DISCLAIMER,
    });
  } catch (err) {
    return handleAiError(res, err);
  }
});

// 4) Disease / Pest & Pre-Procurement Grain-Quality Vision Analysis.
router.post('/vision-check', requireAuth(), async (req, res) => {
  try {
    const parsed = visionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: 'Invalid image payload', issues: parsed.error.issues });
    }
    const { imageBase64, imageMimeType, mode, crop, lang } = parsed.data;
    const quota = await consumeQuota(req, 'vision-check');

    const modeInstruction =
      mode === 'grain_quality'
        ? 'Inspect the harvested grain sample for pre-procurement readiness: visible discoloration, moisture/fungal clumping, foreign matter, broken grains, and practical tips before hauling to a TNCSC DPC.'
        : 'Inspect the crop leaf/plant photo for likely disease, pest damage, or nutrient deficiency and give immediate safe organic + standard first steps.';

    const systemPrompt =
      'You are HarvQ Agricultural Vision Assistant. Return ONLY valid JSON with keys: ' +
      '{"likelyIssue": string, "confidence": "low"|"medium"|"high", "severity": "low"|"moderate"|"high", "observations": string[], "immediateSteps": string[], "procurementTips": string[]}. ' +
      `Reply values in language "${lang}". ${modeInstruction}`;

    const aiResult = await runTask({
      task: 'vision',
      jsonMode: true,
      systemPrompt,
      imageBase64,
      imageMimeType,
      messages: [
        {
          role: 'user',
          content: `Analyze this ${crop || 'crop'} photo (${mode}). Return strictly JSON matching the schema.`,
        },
      ],
      maxTokens: 700,
    });

    return res.json({
      analysis: aiResult.data,
      meta: { provider: aiResult.provider, model: aiResult.model, failoverUsed: aiResult.failoverUsed, quota },
      disclaimer: AI_DISCLAIMER,
    });
  } catch (err) {
    return handleAiError(res, err);
  }
});

// 5) Regional Agri & Booking Assistant Chat.
router.post('/chat', requireAuth(), async (req, res) => {
  try {
    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: 'Invalid message', issues: parsed.error.issues });
    }
    const { message, history = [], lang, district } = parsed.data;
    const quota = await consumeQuota(req, 'chat');

    // Light live context for the logged-in farmer (read-only).
    const [cropRates, recentBookings] = await Promise.all([
      CropRate.find().lean(),
      req.user?.role === 'farmer' && req.user?.id
        ? Booking.find({ farmer: req.user.id }).sort({ createdAt: -1 }).limit(3).select('token date crop queueStatus paymentStatus').lean()
        : Promise.resolve([]),
    ]);

    const contextNote = JSON.stringify({
      language: lang,
      district: district || 'Tamil Nadu',
      officialMspRates: cropRates.map((r) => `${r.crop}: ₹${r.ratePerUnit}/${r.unit || 'bag'}`),
      farmerRecentBookings: recentBookings,
    });

    const aiResult = await runTask({
      task: lang === 'ta' ? 'tamil' : 'chat',
      systemPrompt:
        `You are HarvQ Agri Assistant helping Tamil Nadu farmers with crops, harvest drying, moisture, and HarvQ DPC slot booking. ` +
        `Reply concisely in language code "${lang}". Live context (never invent missing bookings/prices): ${contextNote}`,
      messages: [...history, { role: 'user', content: message }],
      maxTokens: 700,
    });

    return res.json({
      reply: aiResult.text,
      meta: { provider: aiResult.provider, model: aiResult.model, failoverUsed: aiResult.failoverUsed, quota },
      disclaimer: AI_DISCLAIMER,
    });
  } catch (err) {
    return handleAiError(res, err);
  }
});

// 6) Voice-to-Text (Groq Whisper dynamic model discovery).
router.post('/stt', requireAuth(), memoryUpload.single('audio'), async (req, res) => {
  try {
    if (!req.file?.buffer) {
      return res.status(400).json({ message: 'Audio file is required' });
    }
    const quota = await consumeQuota(req, 'stt');
    const result = await transcribeAudio({
      audioBuffer: req.file.buffer,
      filename: req.file.originalname || 'voice.webm',
      mimeType: req.file.mimetype || 'audio/webm',
      language: String(req.body?.language || '').slice(0, 2),
    });
    return res.json({
      transcript: result.text,
      meta: { provider: result.provider, model: result.model, quota },
      disclaimer: AI_DISCLAIMER,
    });
  } catch (err) {
    return handleAiError(res, err);
  }
});

// 7) Wait-Time & Official MSP Reference Insights.
router.get('/insights', requireAuth(), async (req, res) => {
  try {
    const district = String(req.query.district || '');
    const filter = district ? { district: new RegExp(`^${district}$`, 'i') } : {};
    const [cropRates, centreCount] = await Promise.all([
      CropRate.find().lean(),
      Centre.countDocuments({ ...filter, status: { $ne: 'closed' } }),
    ]);

    // Transparent rule-based wait-time estimate (never ML black box).
    const activeBookings = await Booking.countDocuments({
      queueStatus: { $in: ['waiting', 'processing'] },
    });
    const estMinutesPerFarmer = 12;

    return res.json({
      centreCount,
      activeBookingsStatewide: activeBookings,
      estMinutesPerFarmer,
      mspRates: cropRates.map((r) => ({
        crop: r.crop,
        ratePerUnit: r.ratePerUnit,
        unit: r.unit || 'bag',
        mandiReferenceNote: 'Official Admin MSP is authoritative; verify live local mandi auction rates separately.',
      })),
      disclaimer: AI_DISCLAIMER,
    });
  } catch (err) {
    return handleAiError(res, err);
  }
});

// 7) HarvQ Kisan Assistant (model picked from the registry)
// Grounded with official crop catalog, farmer's nearest eligible centres, and active booking.
// Bhashini first; an AI model when it is unavailable.
const LANGUAGE_NAMES = new Intl.DisplayNames(['en'], { type: 'language' });

router.post('/translate', requireAuth(['farmer', 'officer', 'admin']), async (req, res) => {
  const text = String(req.body?.text || '').trim().slice(0, 3000);
  const target = String(req.body?.target || '').trim();
  const source = String(req.body?.source || (target === 'en' ? 'ta' : 'en')).trim();
  if (!text || !/^[a-z]{2,3}$/.test(target)) return res.status(400).json({ message: 'text and target are required' });
  if (source === target) return res.json({ translatedText: text });
  try {
    if (text.length <= 2000) {
      const first = await translate(text, target, source);
      if (first.provider === 'bhashini') return res.json({ translatedText: first.translatedText });
    }
    const langName = LANGUAGE_NAMES.of(target) || target;
    const result = await runTask({
      task: 'tamil',
      systemPrompt: `Translate the user's message into ${langName}. Keep the Markdown formatting and all numbers. Reply with the translation only.`,
      messages: [{ role: 'user', content: text }],
      temperature: 0.1,
      maxTokens: 2048,
    });
    return res.json({ translatedText: result.text });
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.status ? err.message : 'Translation failed' });
  }
});

router.post('/assistant', requireAuth(['farmer', 'officer', 'admin']), async (req, res) => {
  try {
    const { message, lang = 'en', detectedLang, pincode } = req.body || {};
    const replyLang = /^[a-z]{2,3}$/.test(String(detectedLang || '')) ? String(detectedLang) : String(lang || 'en');
    if (!message || String(message).trim().length < 2) {
      return res.status(400).json({ message: 'Please enter a question.' });
    }
    const quota = await consumeQuota(req, 'assistant');

    const contextParts = [];
    const pin = String(pincode || '').replace(/\D/g, '');
    if (pin.length === 6) {
      const { centres } = await findNearestCentres({ pincode: pin, limit: 3 });
      if (centres.length) {
        contextParts.push(
          `Nearest centres to pincode ${pin}: ${centres
            .map((n) => `${n.name} (${n.distanceKm} km, accepts: ${(n.crops || []).map((c) => c.name).join(', ') || 'Paddy'})`)
            .join('; ')}`
        );
      }
    }

    if (req.user?.role === 'farmer') {
      const latest = await Booking.findOne({
        farmer: req.user.id,
        queueStatus: { $in: ['waiting', 'processing'] },
      })
        .sort({ date: 1 })
        .populate('centre', 'name')
        .lean();
      if (latest) {
        contextParts.push(
          `Active booking: token ${latest.token}, crop ${latest.crop}, date ${latest.date} ${latest.startTime}-${latest.endTime} at ${latest.centre?.name || 'DPC'}.`
        );
      }
    }

    const result = await askKisanAssistant({
      message: String(message).trim(),
      lang: replyLang,
      contextSummary: contextParts.join(' | '),
    });

    return res.json({
      ...result,
      quota,
      disclaimer: AI_DISCLAIMER,
    });
  } catch (err) {
    return handleAiError(res, err);
  }
});

// 8) AI Crop Quality Pre-Check (Gemini multimodal + optional Cloudinary photo upload)
router.post('/crop-check', requireAuth(['farmer', 'officer', 'admin']), memoryUpload.single('photo'), async (req, res) => {
  try {
    await consumeQuota(req, 'crop-check');
    const cropName = String(req.body?.crop || 'Paddy').trim();

    let imageBase64 = req.body?.imageBase64 || null;
    let mimeType = req.body?.mimeType || 'image/jpeg';
    let photoUrl = null;

    if (req.file?.buffer) {
      imageBase64 = req.file.buffer.toString('base64');
      mimeType = req.file.mimetype || 'image/jpeg';
      try {
        const stored = await uploadBuffer({
          buffer: req.file.buffer,
          originalname: req.file.originalname,
          folder: 'crop-photos',
          prefix: 'check',
        });
        photoUrl = stored.url;
      } catch (uploadErr) {
        console.warn('[ai/crop-check] Photo storage skipped:', uploadErr.message);
      }
    }

    if (!imageBase64) {
      return res.status(400).json({ message: 'Please upload a crop or grain photo.' });
    }

    const result = await analyzeCropQuality({ imageBase64, mimeType, cropName });
    return res.json({ ...result, photoUrl, disclaimer: AI_DISCLAIMER });
  } catch (err) {
    return handleAiError(res, err);
  }
});

// 9) Land Record OCR Assist (Gemini multimodal, strictly excludes Aadhaar digits)
router.post('/land-record-extract', requireAuth(['farmer', 'officer', 'admin']), memoryUpload.single('document'), async (req, res) => {
  try {
    await consumeQuota(req, 'land-record-extract');

    let imageBase64 = req.body?.imageBase64 || null;
    let mimeType = req.body?.mimeType || 'image/jpeg';
    let documentUrl = null;

    if (req.file?.buffer) {
      imageBase64 = req.file.buffer.toString('base64');
      mimeType = req.file.mimetype || 'image/jpeg';
      try {
        const stored = await uploadBuffer({
          buffer: req.file.buffer,
          originalname: req.file.originalname,
          folder: 'land-records',
          prefix: 'patta',
        });
        documentUrl = stored.url;
      } catch (uploadErr) {
        console.warn('[ai/land-record-extract] Document storage skipped:', uploadErr.message);
      }
    }

    if (!imageBase64) {
      return res.status(400).json({ message: 'Please upload a Patta/Chitta document image.' });
    }

    const extracted = await extractLandRecordFields({ imageBase64, mimeType });
    return res.json({ ...extracted, documentUrl, disclaimer: AI_DISCLAIMER });
  } catch (err) {
    return handleAiError(res, err);
  }
});

module.exports = router;
