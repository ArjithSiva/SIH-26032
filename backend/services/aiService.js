const Groq = require('groq-sdk');
const { GoogleGenAI } = require('@google/genai');
const { CROP_CATALOG } = require('../data/cropCatalog');

const GROQ_MODEL = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

let groqClient = null;
let geminiClient = null;

function getGroq() {
  if (!process.env.GROQ_API_KEY) return null;
  if (!groqClient) groqClient = new Groq({ apiKey: process.env.GROQ_API_KEY });
  return groqClient;
}

function getGemini() {
  if (!process.env.GEMINI_API_KEY) return null;
  if (!geminiClient) geminiClient = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return geminiClient;
}

/**
 * Safely extracts and parses JSON from an LLM text response (handles markdown
 * code fences and surrounding prose).
 */
function parseJsonResponse(rawText) {
  if (!rawText || typeof rawText !== 'string') return null;
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(candidate.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

/**
 * HarvQ Kisan Assistant: Groq primary (`llama-3.3-70b-versatile`), Gemini fallback.
 */
async function askKisanAssistant({ message, lang = 'en', contextSummary = '' }) {
  const catalogLine = CROP_CATALOG.map(
    (c) => `${c.crop}: ₹${c.ratePerUnit}/${c.unit} (max moisture ${c.maxMoisturePct}%)`
  ).join('; ');

  const systemPrompt = [
    'You are the HarvQ Kisan Assistant for Tamil Nadu Direct Procurement Centres (DPCs).',
    'Give concise, practical, respectful guidance grounded strictly in the provided catalog and farmer context.',
    `Official crop catalog: ${catalogLine}.`,
    contextSummary ? `Farmer context: ${contextSummary}` : '',
    `Respond in language code "${lang}" (if non-English, keep crop codes/tokens intact).`,
    'Never invent fake MSP prices or fake Aadhaar numbers.',
  ]
    .filter(Boolean)
    .join('\n');

  const groq = getGroq();
  if (groq) {
    try {
      const completion = await groq.chat.completions.create({
        model: GROQ_MODEL,
        temperature: 0.3,
        max_tokens: 450,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: String(message || '') },
        ],
      });
      const reply = completion?.choices?.[0]?.message?.content?.trim();
      if (reply) return { reply, provider: 'groq', model: GROQ_MODEL };
    } catch (err) {
      console.warn('[aiService] Groq assistant failed, trying Gemini fallback:', err.message);
    }
  }

  const gemini = getGemini();
  if (gemini) {
    try {
      const res = await gemini.models.generateContent({
        model: GEMINI_MODEL,
        contents: `${systemPrompt}\n\nFarmer question: ${message}`,
      });
      const reply = res?.text?.trim();
      if (reply) return { reply, provider: 'gemini', model: GEMINI_MODEL };
    } catch (err) {
      console.warn('[aiService] Gemini fallback failed:', err.message);
    }
  }

  throw Object.assign(new Error('AI assistant is temporarily unavailable. Please retry shortly.'), {
    status: 503,
  });
}

/**
 * Gemini multimodal Crop Quality Pre-Check.
 * Compares an uploaded grain/crop photo against the crop's catalog rules and
 * returns structured readiness JSON.
 */
async function analyzeCropQuality({ imageBase64, mimeType = 'image/jpeg', cropName = 'Paddy' }) {
  const gemini = getGemini();
  if (!gemini) {
    throw Object.assign(new Error('Gemini vision API is not configured.'), { status: 503 });
  }

  const spec =
    CROP_CATALOG.find((c) => c.crop.toLowerCase() === String(cropName).toLowerCase()) ||
    CROP_CATALOG[0];

  const prompt = `Inspect this ${spec.crop} grain/crop photo for Tamil Nadu DPC procurement readiness.
Catalog standards: max moisture ${spec.maxMoisturePct}%, bagging rule: "${spec.baggingRule}".
Return ONLY valid JSON with keys:
{
  "readinessStatus": "ready" | "needs_drying" | "needs_cleaning" | "unclear",
  "observations": ["concise bullet", "..."],
  "moistureRisk": "low" | "medium" | "high" | "unknown",
  "prepChecklist": ["step 1", "step 2", "..."],
  "estimatedGradeNote": "brief visual note for officer inspection"
}`;

  const res = await gemini.models.generateContent({
    model: GEMINI_MODEL,
    contents: [
      {
        role: 'user',
        parts: [
          { text: prompt },
          { inlineData: { mimeType, data: imageBase64 } },
        ],
      },
    ],
    config: { responseMimeType: 'application/json' },
  });

  const parsed = parseJsonResponse(res?.text);
  if (!parsed) {
    throw Object.assign(new Error('Could not parse structured quality check response.'), {
      status: 502,
    });
  }

  return {
    crop: spec.crop,
    standards: {
      maxMoisturePct: spec.maxMoisturePct,
      baggingRule: spec.baggingRule,
    },
    readinessStatus: parsed.readinessStatus || 'unclear',
    observations: Array.isArray(parsed.observations) ? parsed.observations : [],
    moistureRisk: parsed.moistureRisk || 'unknown',
    prepChecklist: Array.isArray(parsed.prepChecklist) ? parsed.prepChecklist : [],
    estimatedGradeNote: parsed.estimatedGradeNote || '',
    provider: 'gemini',
    model: GEMINI_MODEL,
  };
}

/**
 * Gemini OCR Assist for Patta/Chitta land records.
 * Strictly extracts ONLY non-sensitive fields — never returns Aadhaar digits.
 */
async function extractLandRecordFields({ imageBase64, mimeType = 'image/jpeg' }) {
  const gemini = getGemini();
  if (!gemini) {
    throw Object.assign(new Error('Gemini OCR API is not configured.'), { status: 503 });
  }

  const prompt = `Extract ONLY non-sensitive Tamil Nadu land record fields (Patta/Chitta) from this image.
NEVER extract, repeat, or return any Aadhaar number or government ID digits.
Return ONLY valid JSON with keys (use empty string "" if unreadable):
{
  "surveyNumber": "",
  "village": "",
  "taluk": "",
  "district": "",
  "acreage": "",
  "ownerName": ""
}`;

  const res = await gemini.models.generateContent({
    model: GEMINI_MODEL,
    contents: [
      {
        role: 'user',
        parts: [
          { text: prompt },
          { inlineData: { mimeType, data: imageBase64 } },
        ],
      },
    ],
    config: { responseMimeType: 'application/json' },
  });

  const parsed = parseJsonResponse(res?.text);
  if (!parsed) {
    throw Object.assign(new Error('Could not extract structured fields from document.'), {
      status: 502,
    });
  }

  // Strip any accidental 12-digit numeric sequences (extra guard against Aadhaar leakage).
  const scrub = (v) => String(v || '').replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '').trim();

  return {
    surveyNumber: scrub(parsed.surveyNumber),
    village: scrub(parsed.village),
    taluk: scrub(parsed.taluk),
    district: scrub(parsed.district),
    acreage: scrub(parsed.acreage),
    ownerName: scrub(parsed.ownerName),
    provider: 'gemini',
    model: GEMINI_MODEL,
  };
}

module.exports = {
  parseJsonResponse,
  askKisanAssistant,
  analyzeCropQuality,
  extractLandRecordFields,
};
