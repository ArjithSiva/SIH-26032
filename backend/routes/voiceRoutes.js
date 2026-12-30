const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { speechLimiter } = require('../middleware/rateLimit');
const { translate, textToSpeech, speechToText, isBhashiniConfigured } = require('../services/bhashiniService');
const { sanitizeForSpeech, hasSpeakableText, MAX_TTS_CHARS } = require('../utils/speechSanitizer');

const router = express.Router();

// POST /api/voice/translate  { text, targetLang, sourceLang? }
router.post('/translate', requireAuth(), async (req, res) => {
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
router.post('/tts', speechLimiter, async (req, res) => {
  try {
    const { text, lang = 'ta', gender = 'female' } = req.body || {};
    if (!text || !String(text).trim()) {
      return res.status(400).json({ message: 'text is required' });
    }
    const raw = String(text).trim();
    if (raw.length > MAX_TTS_CHARS) {
      return res.status(400).json({ message: `text must be ${MAX_TTS_CHARS} characters or fewer` });
    }
    const safeText = sanitizeForSpeech(raw);
    if (!safeText || !hasSpeakableText(safeText)) {
      return res.status(400).json({ message: 'Nothing safe to read aloud.' });
    }
    const result = await textToSpeech(safeText, String(lang), String(gender));
    return res.json({ ...result, configured: isBhashiniConfigured() });
  } catch (err) {
    return res.status(500).json({ message: err.message || 'Text-to-speech failed' });
  }
});

// POST /api/voice/asr  { audioBase64, lang?, audioFormat? }
router.post('/asr', requireAuth(), async (req, res) => {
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
