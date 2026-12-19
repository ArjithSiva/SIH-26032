const axios = require('axios');

const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
const MODEL_CACHE_MS = 60 * 60 * 1000; // 1 hour

let cachedCatalog = null; // { fetchedAt, models: [] }

function isConfigured() {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim());
}

function getApiKey() {
  return (process.env.GEMINI_API_KEY || '').trim();
}

function isExcludedModel(name) {
  return /embed|imagen|veo|tts|audio|live|aqa|robotics|computer-use|learnlm|deep-research/i.test(name);
}

function scoreModel(name) {
  let score = 0;
  if (/flash/i.test(name)) score += 30;
  if (/flash-lite/i.test(name)) score -= 5;
  if (/latest$/i.test(name)) score += 10;
  if (/pro/i.test(name)) score += 15;
  if (/2\.5/.test(name)) score += 12;
  if (/2\.0/.test(name)) score += 8;
  if (/exp|preview/i.test(name)) score -= 4;
  return score;
}

async function discoverModels({ forceRefresh = false } = {}) {
  if (!isConfigured()) return [];
  if (!forceRefresh && cachedCatalog && Date.now() - cachedCatalog.fetchedAt < MODEL_CACHE_MS) {
    return cachedCatalog.models;
  }

  const { data } = await axios.get(`${BASE_URL}/models`, {
    params: { key: getApiKey(), pageSize: 100 },
    timeout: 12000,
  });

  const raw = Array.isArray(data?.models) ? data.models : [];
  const models = raw
    .filter((m) => {
      const methods = Array.isArray(m.supportedGenerationMethods) ? m.supportedGenerationMethods : [];
      if (!methods.includes('generateContent')) return false;
      const shortName = String(m.name || '').replace(/^models\//, '');
      if (!/^gemini-/i.test(shortName)) return false;
      if (isExcludedModel(shortName)) return false;
      return true;
    })
    .map((m) => {
      const id = String(m.name || '').replace(/^models\//, '');
      const capabilities = ['chat', 'json', 'vision'];
      return {
        provider: 'gemini',
        id,
        displayName: m.displayName || id,
        capabilities,
        inputTokenLimit: m.inputTokenLimit || null,
        outputTokenLimit: m.outputTokenLimit || null,
        score: scoreModel(id),
      };
    })
    .sort((a, b) => b.score - a.score);

  cachedCatalog = { fetchedAt: Date.now(), models };
  return models;
}

function buildContents({ messages = [], imageBase64, imageMimeType }) {
  const contents = messages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: String(m.content || '') }],
  }));

  if (imageBase64) {
    const mimeType = imageMimeType || 'image/jpeg';
    if (contents.length === 0) {
      contents.push({ role: 'user', parts: [] });
    }
    const last = contents[contents.length - 1];
    last.parts.push({
      inline_data: { mime_type: mimeType, data: imageBase64 },
    });
  }

  return contents;
}

async function generate({
  messages = [],
  systemPrompt = '',
  capability = 'chat',
  jsonMode = false,
  imageBase64 = null,
  imageMimeType = 'image/jpeg',
  temperature = 0.4,
  maxOutputTokens = 1024,
}) {
  if (!isConfigured()) {
    throw new Error('Gemini API key is not configured');
  }

  const models = await discoverModels();
  const candidates = models.filter((m) => m.capabilities.includes(capability)).slice(0, 3);
  if (candidates.length === 0) {
    throw new Error(`No Gemini models discovered for capability "${capability}"`);
  }

  const contents = buildContents({ messages, imageBase64, imageMimeType });
  let lastErr;

  for (const model of candidates) {
    try {
      const body = {
        contents,
        generationConfig: {
          temperature,
          maxOutputTokens,
          ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
        },
      };
      if (systemPrompt) {
        body.systemInstruction = { parts: [{ text: systemPrompt }] };
      }

      const { data } = await axios.post(`${BASE_URL}/models/${model.id}:generateContent`, body, {
        params: { key: getApiKey() },
        headers: { 'Content-Type': 'application/json' },
        timeout: 25000,
      });

      const text = (data?.candidates?.[0]?.content?.parts || [])
        .map((p) => p.text || '')
        .join('')
        .trim();

      if (!text) {
        throw new Error(`Gemini model ${model.id} returned an empty response`);
      }

      return {
        provider: 'gemini',
        model: model.id,
        text,
      };
    } catch (err) {
      const status = err.response?.status;
      const detail = err.response?.data?.error?.message || err.message;
      lastErr = new Error(`Gemini (${model.id})${status ? ` HTTP ${status}` : ''}: ${detail}`);
      // Try next discovered model on transient / quota / missing errors.
      if (status === 404 || status === 429 || (status && status >= 500) || !status) {
        continue;
      }
      throw lastErr;
    }
  }

  throw lastErr || new Error('All discovered Gemini models failed');
}

module.exports = {
  isConfigured,
  discoverModels,
  generate,
};
