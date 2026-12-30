const test = require('node:test');
const assert = require('node:assert');
const { sanitizeForSpeech, hasSpeakableText, MAX_TTS_CHARS } = require('../utils/speechSanitizer');
const voiceRoutes = require('../routes/voiceRoutes');
const { textToSpeech } = require('../services/bhashiniService');

function mockRes() {
  return {
    code: 200,
    body: null,
    status(c) {
      this.code = c;
      return this;
    },
    json(b) {
      this.body = b;
      return this;
    },
  };
}

function getTtsHandler() {
  const layer = voiceRoutes.stack.find((l) => l.route && l.route.path === '/tts' && l.route.methods.post);
  assert.ok(layer, 'POST /tts route should exist');
  // Last middleware on the route stack is the handler (after speechLimiter).
  return layer.route.stack[layer.route.stack.length - 1].handle;
}

test('server sanitizer strips Aadhaar, bank/IFSC, and Patta/Chitta but preserves tokens/dates/times', () => {
  const raw = 'Token TNJ-014-20260908-PADDY-S3-Q05 on 2026-09-08 09:30–10:30 queue 5. Aadhaar 1234 5678 9012. Account 001122334455. IFSC SBIN0001234. Patta 452/1B.';
  const cleaned = sanitizeForSpeech(raw);
  assert.ok(cleaned.includes('TNJ-014-20260908-PADDY-S3-Q05'));
  assert.ok(cleaned.includes('2026-09-08'));
  assert.ok(cleaned.includes('09:30–10:30'));
  assert.ok(cleaned.includes('queue 5'));
  assert.ok(!cleaned.includes('1234 5678 9012'));
  assert.ok(!cleaned.includes('001122334455'));
  assert.ok(!cleaned.includes('SBIN0001234'));
  assert.ok(!cleaned.includes('452/1B'));
});

test('POST /tts rejects empty or whitespace-only text with 400', async () => {
  const handler = getTtsHandler();
  const res = mockRes();
  await handler({ body: { text: '   ', lang: 'ta' } }, res);
  assert.equal(res.code, 400);
});

test('POST /tts rejects text longer than MAX_TTS_CHARS with 400', async () => {
  const handler = getTtsHandler();
  const res = mockRes();
  await handler({ body: { text: 'a'.repeat(MAX_TTS_CHARS + 1), lang: 'ta' } }, res);
  assert.equal(res.code, 400);
  assert.match(res.body.message, /600/);
});

test('POST /tts blocks purely sensitive payloads with 400 before calling Bhashini', async () => {
  const handler = getTtsHandler();
  const res = mockRes();
  await handler({ body: { text: 'Aadhaar: 1234 5678 9012, IFSC: SBIN0001234', lang: 'ta' } }, res);
  assert.equal(res.code, 400);
  assert.match(res.body.message, /Nothing safe/i);
});

test('bhashiniService.textToSpeech returns provider blocked for purely sensitive text', async () => {
  assert.equal(hasSpeakableText('Patta No: 123/4A, Account: 123456789012'), false);
  const result = await textToSpeech('Patta No: 123/4A, Account: 123456789012', 'ta');
  assert.equal(result.provider, 'blocked');
  assert.equal(result.audioBase64, null);
});
