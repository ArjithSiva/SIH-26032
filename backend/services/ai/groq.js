const axios = require('axios');
const { getKeys } = require('./keys');
const registry = require('./registry');
const { withFailover } = require('./failover');

const BASE_URL = 'https://api.groq.com/openai/v1';

const isConfigured = () => getKeys('groq').length > 0;

function classifyCapabilities(id) {
  const lower = id.toLowerCase();
  if (/whisper/.test(lower)) return ['stt'];
  if (/guard|safeguard|tts|orpheus|embed|rerank|playai/.test(lower)) return [];
  const caps = ['chat', 'json'];
  if (/vision|\bvl\b|llama-4|scout|maverick|llava/.test(lower)) caps.push('vision');
  return caps;
}

const isReasoningModel = (id) => /qwen|gpt-oss|deepseek|reasoning/i.test(id);

// Generic ranking so tomorrow's models sort sensibly without a code change.
function scoreModel(id, contextWindow = 0) {
  if (/whisper/i.test(id)) return (/turbo/i.test(id) ? 20 : 0) + Number(/v(\d+)/i.exec(id)?.[1] || 0);
  const billions = Number(/(\d+)b\b/i.exec(id)?.[1] || 0);
  let score = Math.min(billions, 120) / 4 + Math.min(contextWindow, 200000) / 20000;
  if (/compound/i.test(id)) score -= 30; // agentic system, slower
  if (/preview|exp/i.test(id)) score -= 5;
  return score;
}

async function listModels(key) {
  const { data } = await axios.get(`${BASE_URL}/models`, {
    headers: { Authorization: `Bearer ${key}` },
    timeout: 12000,
  });
  return (data?.data || [])
    .filter((m) => m?.id && m.active !== false)
    .map((m) => ({
      modelId: String(m.id),
      capabilities: classifyCapabilities(String(m.id)),
      score: scoreModel(String(m.id), m.context_window || 0),
    }))
    .filter((m) => m.capabilities.length > 0);
}

async function probe(model, key) {
  await axios.post(
    `${BASE_URL}/chat/completions`,
    { model, messages: [{ role: 'user', content: 'Reply OK' }], max_completion_tokens: 16 },
    { headers: { Authorization: `Bearer ${key}` }, timeout: 8000 }
  );
}

const adapter = { listModels, probe };

async function discoverModels({ forceRefresh = false } = {}) {
  if (!isConfigured()) return [];
  const models = await registry.getModels('groq', adapter, { forceRefresh });
  return models.map((m) => ({ provider: 'groq', id: m.modelId, capabilities: m.capabilities, score: m.score }));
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
  deadlineMs,
}) {
  const formatted = systemPrompt ? [{ role: 'system', content: systemPrompt }] : [];
  messages.forEach((m, idx) => {
    const role = m.role === 'assistant' ? 'assistant' : 'user';
    const text = String(m.content || '');
    if (imageBase64 && idx === messages.length - 1 && role === 'user') {
      formatted.push({
        role,
        content: [
          { type: 'text', text },
          { type: 'image_url', image_url: { url: `data:${imageMimeType};base64,${imageBase64}` } },
        ],
      });
    } else {
      formatted.push({ role, content: text });
    }
  });

  return withFailover({
    provider: 'groq',
    adapter,
    capability,
    preferred: process.env.GROQ_MODEL,
    deadlineMs,
    attempt: async (model, key, timeout) => {
      const reasoning = isReasoningModel(model);
      const { data } = await axios.post(
        `${BASE_URL}/chat/completions`,
        {
          model,
          messages: formatted,
          temperature,
          // Reasoning models spend tokens thinking before they answer.
          max_completion_tokens: reasoning ? Math.max(maxTokens, 2048) : maxTokens,
          ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
        },
        { headers: { Authorization: `Bearer ${key}` }, timeout }
      );
      const text = String(data?.choices?.[0]?.message?.content || '')
        .replace(/<think>[\s\S]*?<\/think>/g, '')
        .trim();
      if (!text) throw new Error('empty response');
      return { provider: 'groq', model, text };
    },
  });
}

async function transcribe({ audioBuffer, filename = 'audio.webm', mimeType = 'audio/webm', language = '' }) {
  return withFailover({
    provider: 'groq',
    adapter,
    capability: 'stt',
    attempt: async (model, key) => {
      const form = new FormData();
      form.append('file', new Blob([audioBuffer], { type: mimeType || 'audio/webm' }), filename);
      form.append('model', model);
      if (/^[a-z]{2}$/.test(language)) form.append('language', language);
      const res = await fetch(`${BASE_URL}/audio/transcriptions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}` },
        body: form,
      });
      if (!res.ok) {
        const body = await res.text();
        throw Object.assign(new Error(body.slice(0, 200)), { response: { status: res.status } });
      }
      const text = String((await res.json())?.text || '').trim();
      if (!text) throw new Error('empty transcription');
      return { provider: 'groq', model, text };
    },
  });
}

module.exports = {
  isConfigured,
  listModels,
  discoverModels,
  generate,
  transcribe,
  classifyCapabilities,
  scoreModel,
  adapter,
};
