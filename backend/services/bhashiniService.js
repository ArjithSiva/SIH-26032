const axios = require('axios');
const { cacheGet, cacheSet } = require('./redisService');
const { noteError, noteOk } = require('../utils/serviceStatus');

const ULCA_CONFIG_URL = 'https://meity-auth.ulcacontrib.org/ulca/apis/v0/model/getModelsPipeline';
const DHRUVA_COMPUTE_URL = 'https://dhruva-api.bhashini.gov.in/services/inference/pipeline';
const DEFAULT_PIPELINE_ID = '64392f96daac500b55c543cd';
const REDIS_CONFIG_KEY = 'harvq:cache:bhashini:pipeline';
const REDIS_CONFIG_TTL_SEC = 6 * 60 * 60; // 6 hours

const ISO_LANG = {
  en: 'en', as: 'as', bn: 'bn', brx: 'brx', doi: 'doi', gu: 'gu', hi: 'hi',
  kn: 'kn', ks: 'ks', kok: 'gom', mai: 'mai', ml: 'ml', mni: 'mni', mr: 'mr',
  ne: 'ne', or: 'or', pa: 'pa', sa: 'sa', sat: 'sat', sd: 'sd', ta: 'ta',
  te: 'te', ur: 'ur',
};

let memoryPipeline = null;

function isBhashiniConfigured() {
  return Boolean(process.env.BHASHINI_USER_ID && process.env.BHASHINI_API_KEY);
}

/**
 * Step 1: ULCA Pipeline Config (cached in Upstash Redis + in-memory fallback).
 */
async function getPipelineConfig() {
  if (memoryPipeline && Date.now() - memoryPipeline.fetchedAt < REDIS_CONFIG_TTL_SEC * 1000) {
    return memoryPipeline;
  }

  const cached = await cacheGet(REDIS_CONFIG_KEY);
  if (cached && cached.inferenceApiKey) {
    memoryPipeline = cached;
    return cached;
  }

  const { data } = await axios.post(
    ULCA_CONFIG_URL,
    {
      pipelineTasks: [{ taskType: 'translation' }, { taskType: 'tts' }, { taskType: 'asr' }],
      pipelineRequestConfig: { pipelineId: process.env.BHASHINI_PIPELINE_ID || DEFAULT_PIPELINE_ID },
    },
    {
      headers: {
        userID: process.env.BHASHINI_USER_ID,
        ulcaApiKey: process.env.BHASHINI_API_KEY,
        'Content-Type': 'application/json',
      },
      timeout: 12000,
    }
  );

  const findService = (taskType) =>
    data.pipelineResponseConfig?.find((c) => c.taskType === taskType)?.config?.[0]?.serviceId || null;

  const config = {
    inferenceApiKey: data.pipelineInferenceAPIEndPoint?.inferenceApiKey?.value || null,
    inferenceEndpoint: data.pipelineInferenceAPIEndPoint?.callbackUrl || DHRUVA_COMPUTE_URL,
    translationServiceId: findService('translation'),
    ttsServiceId: findService('tts'),
    asrServiceId: findService('asr'),
    fetchedAt: Date.now(),
  };

  memoryPipeline = config;
  await cacheSet(REDIS_CONFIG_KEY, config, REDIS_CONFIG_TTL_SEC);
  return config;
}

/**
 * NMT text translation using raw `Authorization: <inferenceKey>` (no Bearer prefix).
 */
async function translate(text, targetLang, sourceLang = 'en') {
  const src = ISO_LANG[sourceLang] || 'en';
  const tgt = ISO_LANG[targetLang];
  if (!text || !tgt || src === tgt) return { translatedText: text, provider: 'passthrough' };
  if (!isBhashiniConfigured()) return { translatedText: text, provider: 'unconfigured' };

  try {
    const pipeline = await getPipelineConfig();
    if (!pipeline.inferenceApiKey || !pipeline.translationServiceId) {
      return { translatedText: text, provider: 'unavailable' };
    }

    const { data } = await axios.post(
      pipeline.inferenceEndpoint,
      {
        pipelineTasks: [
          {
            taskType: 'translation',
            config: {
              language: { sourceLanguage: src, targetLanguage: tgt },
              serviceId: pipeline.translationServiceId,
            },
          },
        ],
        inputData: { input: [{ source: text }] },
      },
      {
        headers: {
          Authorization: pipeline.inferenceApiKey,
          'Content-Type': 'application/json',
        },
        timeout: 10000,
      }
    );

    const translatedText = data?.pipelineResponse?.[0]?.output?.[0]?.target ?? text;
    await noteOk('bhashini');
    return { translatedText, provider: 'bhashini' };
  } catch (err) {
    console.warn('[bhashiniService] translate failed:', err.message);
    await noteError('bhashini', err);
    return { translatedText: text, provider: 'fallback' };
  }
}

/**
 * Text-to-Speech returning base64 audio (WAV) for Gate Pass readouts & AI replies.
 */
async function textToSpeech(text, lang = 'ta', gender = 'female') {
  const iso = ISO_LANG[lang] || 'en';
  if (!isBhashiniConfigured() || !text) return { audioBase64: null, mimeType: 'audio/wav', provider: 'unconfigured' };

  try {
    const pipeline = await getPipelineConfig();
    if (!pipeline.inferenceApiKey || !pipeline.ttsServiceId) {
      return { audioBase64: null, mimeType: 'audio/wav', provider: 'unavailable' };
    }

    const { data } = await axios.post(
      pipeline.inferenceEndpoint,
      {
        pipelineTasks: [
          {
            taskType: 'tts',
            config: {
              language: { sourceLanguage: iso },
              serviceId: pipeline.ttsServiceId,
              gender,
              samplingRate: 8000,
            },
          },
        ],
        inputData: { input: [{ source: String(text).slice(0, 600) }] },
      },
      {
        headers: {
          Authorization: pipeline.inferenceApiKey,
          'Content-Type': 'application/json',
        },
        timeout: 12000,
      }
    );

    const audioBase64 = data?.pipelineResponse?.[0]?.audio?.[0]?.audioContent || null;
    return { audioBase64, mimeType: 'audio/wav', provider: audioBase64 ? 'bhashini' : 'unavailable' };
  } catch (err) {
    console.warn('[bhashiniService] tts failed:', err.message);
    await noteError('bhashini', err);
    return { audioBase64: null, mimeType: 'audio/wav', provider: 'fallback' };
  }
}

/**
 * Speech-to-Text (ASR) for regional voice input (accepts base64 audio).
 */
async function speechToText(audioBase64, lang = 'ta', audioFormat = 'wav') {
  const iso = ISO_LANG[lang] || 'ta';
  if (!isBhashiniConfigured() || !audioBase64) {
    return { transcript: null, provider: 'unconfigured' };
  }

  try {
    const pipeline = await getPipelineConfig();
    if (!pipeline.inferenceApiKey || !pipeline.asrServiceId) {
      return { transcript: null, provider: 'unavailable' };
    }

    const { data } = await axios.post(
      pipeline.inferenceEndpoint,
      {
        pipelineTasks: [
          {
            taskType: 'asr',
            config: {
              language: { sourceLanguage: iso },
              serviceId: pipeline.asrServiceId,
              audioFormat,
              samplingRate: 16000,
            },
          },
        ],
        inputData: { audio: [{ audioContent: audioBase64 }] },
      },
      {
        headers: {
          Authorization: pipeline.inferenceApiKey,
          'Content-Type': 'application/json',
        },
        timeout: 15000,
      }
    );

    const transcript = data?.pipelineResponse?.[0]?.output?.[0]?.source || null;
    return { transcript, provider: transcript ? 'bhashini' : 'unavailable' };
  } catch (err) {
    console.warn('[bhashiniService] asr failed:', err.message);
    await noteError('bhashini', err);
    return { transcript: null, provider: 'fallback' };
  }
}

module.exports = {
  isBhashiniConfigured,
  getPipelineConfig,
  translate,
  textToSpeech,
  speechToText,
  ISO_LANG,
};
