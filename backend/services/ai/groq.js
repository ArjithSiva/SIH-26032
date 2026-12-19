const axios = require('axios');

const BASE_URL = 'https://api.groq.com/openai/v1';
const MODEL_CACHE_MS = 60 * 60 * 1000; // 1 hour

let cachedCatalog = null; // { fetchedAt, models: [] }

function isConfigured() {
  return Boolean(process.env.GROQ_API_KEY && process.env.GROQ_API_KEY.trim());
}

function getApiKey() {
  return (process.env.GROQ_API_KEY || '').trim();
}

function classifyCapabilities(id) {
  const lower = id.toLowerCase();
  if (/whisper/.test(lower)) return ['stt'];
  if (/guard|tts|orpheus|embed|rerank|playai|distil/i.test(lower)) return [];
  const caps = ['chat', 'json'];
  if (/vision|\bvl\b|qwen3\.8|muse-spark|llama-4-scout|llama-4-maverick|llava/i.test(lower)) caps.push('vision');
  return caps;
}

function isReasoningModel(id) {
  return /qwen3|gpt-oss|deepseek-r1|reasoning/i.test(id);
}

function scoreModel(id, caps) {
  let score = 0;
  if (caps.includes('stt')) {
    if (/turbo/i.test(id)) score += 20;
    if (/large-v3/i.test(id)) score += 10;
    return score;
  }
  if (/llama-3\.3-70b/i.test(id)) score += 30;
  if (/llama-3\.1-8b/i.test(id)) score += 20;
  if (/llama-4-scout/i.test(id)) score += 25;
  if (/qwen|mixtral|gemma|gpt-oss/i.test(id)) score += 12;
  if (/instant/i.test(id)) score += 6;
  return score;
}

async function discoverModels({ forceRefresh = false } = {}) {
  if (!isConfigured()) return [];
  if (!forceRefresh && cachedCatalog && Date.now() - cachedCatalog.fetchedAt < MODEL_CACHE_MS) {
    return cachedCatalog.models;
  }

  const { data } = await axios.get(`${BASE_URL}/models`, {
    headers: { Authorization: `Bearer ${getApiKey()}` },
    timeout: 12000,
  });

  const raw = Array.isArray(data?.data) ? data.data : [];
  const models = raw
    .filter((m) => m?.id && m.active !== false)
    .map((m) => {
      const id = String(m.id);
      const capabilities = classifyCapabilities(id);
      return {
        provider: 'groq',
        id,
        displayName: id,
        capabilities,
        contextWindow: m.context_window || null,
        score: scoreModel(id, capabilities),
      };
    })
    .filter((m) => m.capabilities.length > 0)
    .sort((a, b) => b.score - a.score);

  cachedCatalog = { fetchedAt: Date.now(), models };
  return models;
}

async function generate({
  messages = [],
  systemPrompt = '',
  capability = 'chat',
  jsonMode = false,
  imageBase64 = null,
  imageMimeType = 'image/jpeg',
  temperature = 0.4,
  maxTokens = 1024,
}) {
  if (!isConfigured()) {
    throw new Error('Groq API key is not configured');
  }

  const models = await discoverModels();
  const candidates = models.filter((m) => m.capabilities.includes(capability)).slice(0, 3);
  if (candidates.length === 0) {
    throw new Error(`No Groq models discovered for capability "${capability}"`);
  }

  const formattedMessages = [];
  if (systemPrompt) {
    formattedMessages.push({ role: 'system', content: systemPrompt });
  }
  messages.forEach((m, idx) => {
    const isLastUser = idx === messages.length - 1 && m.role !== 'assistant';
    if (imageBase64 && isLastUser) {
      formattedMessages.push({
        role: 'user',
        content: [
          { type: 'text', text: String(m.content || '') },
          {
            type: 'image_url',
            image_url: { url: `data:${imageMimeType || 'image/jpeg'};base64,${imageBase64}` },
          },
        ],
      });
    } else {
      formattedMessages.push({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: String(m.content || ''),
      });
    }
  });

  let lastErr;
  for (const model of candidates) {
    try {
      const body = {
        model: model.id,
        messages: formattedMessages,
        temperature,
        max_tokens: maxTokens,
        ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
        ...(jsonMode && isReasoningModel(model.id) ? { reasoning_format: 'hidden' } : {}),
      };

      const { data } = await axios.post(`${BASE_URL}/chat/completions`, body, {
        headers: {
          Authorization: `Bearer ${getApiKey()}`,
          'Content-Type': 'application/json',
        },
        timeout: 25000,
      });

      const text = String(data?.choices?.[0]?.message?.content || '').trim();
      if (!text) {
        throw new Error(`Groq model ${model.id} returned an empty response`);
      }

      return {
        provider: 'groq',
        model: model.id,
        text,
      };
    } catch (err) {
      const status = err.response?.status;
      const detail = err.response?.data?.error?.message || err.message;
      lastErr = new Error(`Groq (${model.id})${status ? ` HTTP ${status}` : ''}: ${detail}`);
      // Retry next discovered model on transient errors, missing models, or strict JSON 400 errors.
      if (status === 404 || status === 429 || (status && status >= 500) || !status || (jsonMode && status === 400)) {
        continue;
      }
      throw lastErr;
    }
  }

  throw lastErr || new Error('All discovered Groq models failed');
}

async function transcribe({ audioBuffer, filename = 'audio.webm', mimeType = 'audio/webm', language = '' }) {
  if (!isConfigured()) {
    throw new Error('Groq API key is not configured');
  }

  const models = await discoverModels();
  const sttModels = models.filter((m) => m.capabilities.includes('stt')).slice(0, 2);
  if (sttModels.length === 0) {
    throw new Error('No Groq Whisper STT models discovered');
  }

  let lastErr;
  for (const model of sttModels) {
    try {
      const form = new FormData();
      const blob = new Blob([audioBuffer], { type: mimeType || 'audio/webm' });
      form.append('file', blob, filename);
      form.append('model', model.id);
      if (language && /^[a-z]{2}$/.test(language)) {
        form.append('language', language);
      }

      const res = await fetch(`${BASE_URL}/audio/transcriptions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${getApiKey()}` },
        body: form,
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`HTTP ${res.status}: ${text.slice(0, 300)}`);
      }
      const data = await res.json();
      const transcript = String(data?.text || '').trim();
      if (!transcript) throw new Error('Empty transcription returned');
      return {
        provider: 'groq',
        model: model.id,
        text: transcript,
      };
    } catch (err) {
      lastErr = new Error(`Groq STT (${model.id}): ${err.message}`);
    }
  }

  throw lastErr || new Error('All Groq STT models failed');
}

module.exports = {
  isConfigured,
  discoverModels,
  generate,
  transcribe,
};
