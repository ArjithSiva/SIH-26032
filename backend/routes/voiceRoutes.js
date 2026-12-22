const express = require('express');
const { translate, textToSpeech, speechToText, isBhashiniConfigured } = require('../services/bhashiniService');

const router = express.Router();

// POST /api/voice/translate  { text, targetLang, sourceLang? }
router.post('/translate', async (req, res) => {
  try {
    const { text, targetLang, sourceLang = 'en' } = req.body || {};
    if (!text || !targetLang) {
      return res.status(400).json({ message: 'text and targetLang are required' });
    }
    const result = await translate(String(text).slice(0, 2000), String(targetLang), String(sourceLang));
    return res.json({ ...result, configured: isBhashiniConfigured() });
  } catch (err) {
    return res.status(500).json({ message: err.message || 'Translation failed' });
  }
});

// POST /api/voice/tts  { text, lang?, gender? }
router.post('/tts', async (req, res) => {
  try {
    const { text, lang = 'ta', gender = 'female' } = req.body || {};
    if (!text) return res.status(400).json({ message: 'text is required' });
    const result = await textToSpeech(String(text), String(lang), String(gender));
    return res.json({ ...result, configured: isBhashiniConfigured() });
  } catch (err) {
    return res.status(500).json({ message: err.message || 'Text-to-speech failed' });
  }
});

// POST /api/voice/asr  { audioBase64, lang?, audioFormat? }
router.post('/asr', async (req, res) => {
  try {
    const { audioBase64, lang = 'ta', audioFormat = 'wav' } = req.body || {};
    if (!audioBase64) return res.status(400).json({ message: 'audioBase64 is required' });
    const result = await speechToText(String(audioBase64), String(lang), String(audioFormat));
    return res.json({ ...result, configured: isBhashiniConfigured() });
  } catch (err) {
    return res.status(500).json({ message: err.message || 'Speech-to-text failed' });
  }
});

module.exports = router;
