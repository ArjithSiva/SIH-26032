// Loads backend/.env directly so running `npm run generate:translations`
// from backend/ picks up BHASHINI_USER_ID / BHASHINI_API_KEY automatically.
//
// Supported CLI flags:
//   --langs=ta,hi,te   Translate/retry only the listed language codes
//   --failed-only      Skip languages already 100% up-to-date in .meta/<lang>.json
//   --placeholder      Explicitly write English placeholders when Bhashini keys are missing
const fs = require('fs');
const path = require('path');

function loadBackendEnv() {
  const envPath = path.join(__dirname, '..', 'backend', '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!(key in process.env) && value) process.env[key] = value;
  }
}
loadBackendEnv();

const { translateBatchChunked, isConfigured } = require('../backend/utils/bhashiniClient');

const LOCALES_DIR = path.join(__dirname, '..', 'frontend', 'src', 'locales');
const META_DIR = path.join(LOCALES_DIR, '.meta');
const REPORT_PATH = path.join(META_DIR, 'report.json');
const EN_PATH = path.join(LOCALES_DIR, 'en.json');

// All 22 Eighth Schedule languages (IVR simulator keeps its own en/ta/hi/te set).
const TARGET_LANGS = [
  'as', 'bn', 'brx', 'doi', 'gu', 'hi', 'kn', 'ks', 'kok', 'mai', 'ml',
  'mni', 'mr', 'ne', 'or', 'pa', 'sa', 'sat', 'sd', 'ta', 'te', 'ur',
];

function parseArgs(argv) {
  const langsArg = argv.find((a) => a.startsWith('--langs='));
  const requestedLangs = langsArg
    ? langsArg
        .slice('--langs='.length)
        .split(',')
        .map((s) => s.trim())
        .filter((s) => TARGET_LANGS.includes(s))
    : TARGET_LANGS;

  return {
    langs: requestedLangs,
    failedOnly: argv.includes('--failed-only'),
    allowPlaceholder: argv.includes('--placeholder'),
  };
}

function loadJsonSafe(p) {
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {
    return {};
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function run() {
  const { langs, failedOnly, allowPlaceholder } = parseArgs(process.argv.slice(2));
  const en = JSON.parse(fs.readFileSync(EN_PATH, 'utf8'));
  const keys = Object.keys(en);
  const configured = isConfigured();
  const langDelayMs = Number(process.env.BHASHINI_LANG_DELAY_MS ?? 800);

  fs.mkdirSync(META_DIR, { recursive: true });

  if (!configured) {
    if (!allowPlaceholder) {
      console.error(
        '[generate:translations] ERROR: BHASHINI_USER_ID / BHASHINI_API_KEY not configured. ' +
          'Refusing to silently overwrite locale files with English placeholders. ' +
          'Configure keys in backend/.env, or pass --placeholder explicitly if you only want stubs.'
      );
      process.exitCode = 1;
      return;
    }
    console.warn(
      '[generate:translations] --placeholder specified without Bhashini keys; writing English placeholders (NOT marked in .meta/).'
    );
    for (const lang of langs) {
      const outPath = path.join(LOCALES_DIR, `${lang}.json`);
      fs.writeFileSync(outPath, JSON.stringify(en, null, 2) + '\n');
    }
    return;
  }

  if (langs.length === 0) {
    console.error('[generate:translations] No valid target languages matched --langs=.');
    process.exitCode = 1;
    return;
  }

  const summary = [];
  let anyFailures = false;

  for (let idx = 0; idx < langs.length; idx += 1) {
    const lang = langs[idx];
    const outPath = path.join(LOCALES_DIR, `${lang}.json`);
    const metaPath = path.join(META_DIR, `${lang}.json`);
    const existing = loadJsonSafe(outPath);
    const meta = loadJsonSafe(metaPath);

    const toTranslateKeys = keys.filter((k) => meta[k] !== en[k]);

    if (toTranslateKeys.length === 0) {
      if (!failedOnly) {
        console.log(`[generate:translations] ${lang}: up to date (0/${keys.length} pending).`);
      }
      summary.push({ lang, status: 'ok', translated: 0, pending: 0, failed: 0 });
      continue;
    }

    // Keep output JSON complete for every key even while partially translated,
    // without marking untranslated keys as complete in .meta/<lang>.json.
    for (const k of keys) if (!(k in existing)) existing[k] = en[k];

    const translatedKeySet = new Set();
    let emptyReturnedCount = 0;

    const persistChunk = (chunkTexts, chunkTranslations, startIndex) => {
      chunkTexts.forEach((_, i) => {
        const k = toTranslateKeys[startIndex + i];
        const value = chunkTranslations[i];
        if (typeof value === 'string' && value.trim().length > 0) {
          existing[k] = value;
          meta[k] = en[k];
          translatedKeySet.add(k);
        } else {
          emptyReturnedCount += 1;
        }
      });
      fs.writeFileSync(outPath, JSON.stringify(existing, null, 2) + '\n');
      fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2) + '\n');
    };

    try {
      const { failedItems, circuitBreakerTripped, circuitBreakerReason } = await translateBatchChunked(
        toTranslateKeys.map((k) => en[k]),
        lang,
        'en',
        persistChunk
      );
      const translatedCount = translatedKeySet.size;
      const remainingPending = keys.filter((k) => meta[k] !== en[k]).length;
      const failedCount = failedItems.length + emptyReturnedCount;

      if (circuitBreakerTripped || failedCount > 0 || remainingPending > 0) {
        anyFailures = true;
        console.error(
          `[generate:translations] ${lang}: PARTIAL/FAILED - translated ${translatedCount}/${toTranslateKeys.length}, ` +
            `failed=${failedCount}, remainingPending=${remainingPending}` +
            (circuitBreakerReason ? ` (${circuitBreakerReason})` : '')
        );
        summary.push({
          lang,
          status: circuitBreakerTripped ? 'circuit_open' : 'partial',
          translated: translatedCount,
          pending: remainingPending,
          failed: failedCount,
          ...(circuitBreakerReason ? { error: circuitBreakerReason } : {}),
        });
      } else {
        console.log(`[generate:translations] ${lang}: OK - translated ${translatedCount}/${keys.length} string(s).`);
        summary.push({ lang, status: 'ok', translated: translatedCount, pending: 0, failed: 0 });
      }
    } catch (err) {
      anyFailures = true;
      const translatedCount = translatedKeySet.size;
      const remainingPending = keys.filter((k) => meta[k] !== en[k]).length;
      console.error(
        `[generate:translations] ${lang}: FAILED after ${translatedCount}/${toTranslateKeys.length} pending string(s) - ${err.message}`
      );
      summary.push({
        lang,
        status: 'failed',
        translated: translatedCount,
        pending: remainingPending,
        failed: remainingPending,
        error: err.message,
      });
    }

    if (langDelayMs > 0 && idx < langs.length - 1) {
      await sleep(langDelayMs);
    }
  }

  const report = {
    generatedAt: new Date().toISOString(),
    totalKeys: keys.length,
    anyFailures,
    failedLangs: summary.filter((s) => s.status !== 'ok').map((s) => s.lang),
    placeholderWarnings: [],
    summary,
  };

  // Verify {param} interpolation placeholders survived Bhashini translation.
  const paramKeys = keys.filter((k) => /\{[a-zA-Z0-9_]+\}/.test(en[k]));
  for (const lang of langs) {
    const outPath = path.join(LOCALES_DIR, `${lang}.json`);
    const dict = loadJsonSafe(outPath);
    for (const k of paramKeys) {
      const expected = (en[k].match(/\{[a-zA-Z0-9_]+\}/g) || []).sort().join(',');
      const actual = (String(dict[k] || '').match(/\{[a-zA-Z0-9_]+\}/g) || []).sort().join(',');
      if (expected !== actual) {
        report.placeholderWarnings.push({ lang, key: k, expected, actual });
      }
    }
  }
  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2) + '\n');

  console.log('\n[generate:translations] Summary:');
  for (const s of summary) {
    console.log(`  ${s.lang.padEnd(4)}  ${s.status.toUpperCase().padEnd(7)}  translated=${s.translated}  pending=${s.pending}  failed=${s.failed}`);
  }
  if (report.placeholderWarnings.length > 0) {
    console.warn(
      `[generate:translations] WARNING: ${report.placeholderWarnings.length} {param} placeholder mismatch(es) detected — check report.json ("placeholderWarnings") and restore exact {name} tokens.`
    );
  }
  console.log(`[generate:translations] Report written to ${path.relative(path.join(__dirname, '..'), REPORT_PATH)}`);

  if (anyFailures) {
    console.error(
      '[generate:translations] Some languages have untranslated keys. Re-run with `--failed-only` or `--langs=' +
        report.failedLangs.join(',') +
        '` to resume cleanly.'
    );
    process.exitCode = 1;
  } else {
    console.log('[generate:translations] All requested languages completed cleanly.');
  }
}

run().catch((err) => {
  console.error('[generate:translations] Fatal error:', err.message);
  process.exit(1);
});
