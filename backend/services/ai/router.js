const gemini = require('./gemini');
const groq = require('./groq');
const registry = require('./registry');

const PROVIDERS = { gemini, groq };

// Routing policy per HARVQ_PLAN.md 6.1.2:
// - chat            -> Groq primary, Gemini fallback
// - json/vision/ta  -> Gemini primary, Groq fallback
// - stt             -> Groq Whisper primary
const TASK_ORDER = {
  chat: ['groq', 'gemini'],
  json: ['gemini', 'groq'],
  vision: ['gemini', 'groq'],
  tamil: ['gemini', 'groq'],
  stt: ['groq'],
};

async function refreshRegistry() {
  // Groq and Gemini are listed and tested separately, each getting its own default.
  return Promise.all(Object.entries(PROVIDERS).map(async ([name, p]) => {
    const summary = await registry.syncProvider(name, p.adapter);
    const defaultModel = summary.ok ? await registry.verifyProvider(name, p.adapter).catch(() => null) : null;
    return { ...summary, defaultModel };
  }));
}

async function discoverAllModels({ forceRefresh = false } = {}) {
  const [geminiRes, groqRes] = await Promise.allSettled([
    gemini.discoverModels({ forceRefresh }),
    groq.discoverModels({ forceRefresh }),
  ]);

  const providers = {
    gemini: {
      configured: gemini.isConfigured(),
      ok: geminiRes.status === 'fulfilled',
      error: geminiRes.status === 'rejected' ? geminiRes.reason?.message : null,
      models: geminiRes.status === 'fulfilled' ? geminiRes.value : [],
    },
    groq: {
      configured: groq.isConfigured(),
      ok: groqRes.status === 'fulfilled',
      error: groqRes.status === 'rejected' ? groqRes.reason?.message : null,
      models: groqRes.status === 'fulfilled' ? groqRes.value : [],
    },
  };

  return {
    cachedAt: new Date().toISOString(),
    providers,
    models: [...providers.gemini.models, ...providers.groq.models],
  };
}

function extractJsonObject(raw) {
  const trimmed = String(raw || '').trim();
  const unfenced = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  return JSON.parse(unfenced);
}

async function runTask({
  task = 'chat',
  messages = [],
  systemPrompt = '',
  jsonMode = false,
  imageBase64 = null,
  imageMimeType = 'image/jpeg',
  temperature = 0.4,
  maxTokens = 1024,
  forceProvider = null,
}) {
  const order = forceProvider
    ? [forceProvider, ...(TASK_ORDER[task] || ['groq', 'gemini']).filter((p) => p !== forceProvider)]
    : TASK_ORDER[task] || ['groq', 'gemini'];

  const capability = task === 'vision' ? 'vision' : task === 'json' || jsonMode ? 'json' : 'chat';
  const errors = [];
  // Both providers together must answer before the 60 s function limit.
  const startedAt = Date.now();

  for (const name of order) {
    const provider = PROVIDERS[name];
    if (!provider || !provider.isConfigured()) {
      errors.push(`${name}: not configured`);
      continue;
    }

    try {
      const result = await provider.generate({
        messages,
        systemPrompt,
        capability,
        jsonMode: Boolean(jsonMode || task === 'json'),
        imageBase64,
        imageMimeType,
        temperature,
        maxOutputTokens: maxTokens,
        maxTokens,
        deadlineMs: name === order[0] && order.length > 1 ? 30000 : Math.max(8000, 52000 - (Date.now() - startedAt)),
      });

      if (jsonMode || task === 'json') {
        const parsed = extractJsonObject(result.text);
        return {
          ...result,
          data: parsed,
          failoverUsed: name !== order[0],
          attemptedErrors: errors,
        };
      }

      return {
        ...result,
        failoverUsed: name !== order[0],
        attemptedErrors: errors,
      };
    } catch (err) {
      errors.push(err.message.startsWith(`${name}:`) ? err.message : `${name}: ${err.message}`);
    }
  }

  console.warn('[ai] all providers failed:', errors.join(' | '));
  const error = new Error('AI assistant is temporarily unavailable. Please retry shortly.');
  error.status = 503;
  error.code = 'AI_UNAVAILABLE';
  error.providerErrors = errors;
  throw error;
}

async function transcribeAudio(params) {
  if (!groq.isConfigured()) {
    const err = new Error('Voice transcription provider (Groq Whisper) is not configured.');
    err.status = 503;
    throw err;
  }
  return groq.transcribe(params);
}

module.exports = {
  discoverAllModels,
  refreshRegistry,
  runTask,
  transcribeAudio,
};
