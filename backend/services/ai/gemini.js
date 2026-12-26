const axios = require('axios');
const { getKeys } = require('./keys');
const registry = require('./registry');
const { withFailover } = require('./failover');

const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';

const isConfigured = () => getKeys('gemini').length > 0;

const isExcludedModel = (name) =>
  /embed|imagen|image|veo|tts|audio|live|aqa|robotics|computer-use|learnlm|deep-research|customtools/i.test(name);

// Prefer the newest stable Flash model: newest version wins, previews lose.
function scoreModel(name) {
  const version = Number(/gemini-(\d+(?:\.\d+)?)/i.exec(name)?.[1] || 0);
  let score = version * 20;
  if (/flash/i.test(name)) score += 30;
  if (/lite/i.test(name)) score -= 10;
  if (/pro/i.test(name)) score += 10; // good, but tight free-tier limits
  if (/latest$/i.test(name)) score += 45;
  if (/exp|preview/i.test(name)) score -= 25;
  return score;
}

async function listModels(key) {
  const found = [];
  let pageToken;
  do {
    const { data } = await axios.get(`${BASE_URL}/models`, {
      headers: { 'x-goog-api-key': key },
      params: { pageSize: 200, ...(pageToken ? { pageToken } : {}) },
      timeout: 12000,
    });
    for (const m of data?.models || []) {
      const id = String(m.name || '').replace(/^models\//, '');
      if (!(m.supportedGenerationMethods || []).includes('generateContent')) continue;
      if (!/^gemini-/i.test(id) || isExcludedModel(id)) continue;
      found.push({ modelId: id, capabilities: ['chat', 'json', 'vision'], score: scoreModel(id) });
    }
    pageToken = data?.nextPageToken;
  } while (pageToken);
  return found;
}

async function probe(model, key) {
  await axios.post(
    `${BASE_URL}/models/${model}:generateContent`,
    { contents: [{ role: 'user', parts: [{ text: 'Reply OK' }] }], generationConfig: { maxOutputTokens: 16 } },
    { headers: { 'x-goog-api-key': key }, timeout: 8000 }
  );
}

const adapter = { listModels, probe };

async function discoverModels({ forceRefresh = false } = {}) {
  if (!isConfigured()) return [];
  const models = await registry.getModels('gemini', adapter, { forceRefresh });
  return models.map((m) => ({ provider: 'gemini', id: m.modelId, capabilities: m.capabilities, score: m.score }));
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
  deadlineMs,
}) {
  const body = {
    contents: buildContents({ messages, imageBase64, imageMimeType }),
    generationConfig: {
      temperature,
      // Thinking tokens count against this limit, so keep headroom.
      maxOutputTokens: Math.max(maxOutputTokens, 4096),
      ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
    },
    ...(systemPrompt ? { systemInstruction: { parts: [{ text: systemPrompt }] } } : {}),
  };

  return withFailover({
    provider: 'gemini',
    adapter,
    capability,
    preferred: process.env.GEMINI_MODEL,
    deadlineMs,
    attempt: async (model, key, timeout) => {
      const { data } = await axios.post(`${BASE_URL}/models/${model}:generateContent`, body, {
        headers: { 'x-goog-api-key': key },
        timeout,
      });
      const text = (data?.candidates?.[0]?.content?.parts || [])
        .filter((p) => !p.thought)
        .map((p) => p.text || '')
        .join('')
        .trim();
      if (!text) throw new Error('empty response');
      return { provider: 'gemini', model, text };
    },
  });
}

module.exports = { isConfigured, listModels, discoverModels, generate, scoreModel, adapter };
