import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import enDict from '../locales/en.json';
import { interpolateTemplate } from '../utils/i18nInterpolate.js';
import { onTranslations, setRuntimeLanguage, tx } from '../i18n/runtime.js';

// English is bundled eagerly as the instant zero-flash fallback.
// The 22 Eighth-Schedule locales are lazy-loaded on demand into separate
// `locale-<code>-*.js` chunks and cached offline via Workbox CacheFirst
// after selection, cutting ~1.72 MB from the initial JS bundle.
const localeLoaders = import.meta.glob('../locales/*.json');
const DICTIONARIES = { en: enDict };

const NATIVE_NAMES = {
  en: 'English', as: 'অসমীয়া', bn: 'বাংলা', brx: 'बड़ो', doi: 'डोगरी',
  gu: 'ગુજરાતી', hi: 'हिन्दी', kn: 'ಕನ್ನಡ', ks: 'کٲشُر', kok: 'कोंकणी',
  mai: 'मैथिली', ml: 'മലയാളം', mni: 'মৈতৈলোন্', mr: 'मराठी', ne: 'नेपाली',
  or: 'ଓଡ଼ିଆ', pa: 'ਪੰਜਾਬੀ', sa: 'संस्कृतम्', sat: 'ᱥᱟᱱᱛᱟᱲᱤ', sd: 'سنڌي',
  ta: 'தமிழ்', te: 'తెలుగు', ur: 'اردو',
};

const AVAILABLE_CODES = new Set(['en']);
const LOADER_BY_CODE = {};
for (const path in localeLoaders) {
  const match = path.match(/([a-z]+)\.json$/);
  if (!match) continue;
  const code = match[1];
  if (NATIVE_NAMES[code]) {
    AVAILABLE_CODES.add(code);
    if (code !== 'en') LOADER_BY_CODE[code] = localeLoaders[path];
  }
}

// Only list a language if its locale file actually exists (generated) -
// keeps the switcher honest rather than offering a language with nothing
// behind it.
export const SUPPORTED_LANGS = Array.from(AVAILABLE_CODES)
  .sort((a, b) => (a === 'en' ? -1 : b === 'en' ? 1 : NATIVE_NAMES[a].localeCompare(NATIVE_NAMES[b])))
  .map((code) => ({ code, label: NATIVE_NAMES[code] }));

const LanguageContext = createContext(null);

async function ensureLocaleLoaded(code) {
  if (!code || code === 'en' || DICTIONARIES[code]) return DICTIONARIES[code] || DICTIONARIES.en;
  const loader = LOADER_BY_CODE[code];
  if (!loader) return DICTIONARIES.en;
  const mod = await loader();
  DICTIONARIES[code] = mod.default ?? mod;
  return DICTIONARIES[code];
}

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => localStorage.getItem('siteLang') || 'en');
  const [loadedVersion, setLoadedVersion] = useState(0);

  // Preload saved non-English locale immediately on boot.
  useEffect(() => {
    let active = true;
    if (lang !== 'en' && !DICTIONARIES[lang]) {
      ensureLocaleLoaded(lang)
        .then(() => {
          if (active) setLoadedVersion((v) => v + 1);
        })
        .catch(() => {
          // Keep English fallback quietly if offline before first fetch.
        });
    }
    return () => {
      active = false;
    };
  }, [lang]);

  const setLang = useCallback((code) => {
    const next = AVAILABLE_CODES.has(code) ? code : 'en';
    localStorage.setItem('siteLang', next);
    setLangState(next);
    if (next !== 'en' && !DICTIONARIES[next]) {
      ensureLocaleLoaded(next)
        .then(() => setLoadedVersion((v) => v + 1))
        .catch(() => {
          // Keep English fallback if chunk cannot be loaded.
        });
    }
  }, []);

  // Re-render when the server sends translations for text seen on screen.
  useEffect(() => onTranslations(() => setLoadedVersion((v) => v + 1)), []);

  // Set during render so that tx() in the children below already sees the language.
  setRuntimeLanguage(lang, DICTIONARIES[lang]);

  const t = useMemo(() => {
    const dict = DICTIONARIES[lang] || DICTIONARIES.en;
    return (key, params) => {
      const english = DICTIONARIES.en[key];
      // Not in the locale file yet: translate the English on the fly.
      const template = lang !== 'en' && english && (!dict[key] || dict[key] === english) ? tx(english) : (dict[key] ?? english ?? key);
      return interpolateTemplate(template, params);
    };
    // loadedVersion triggers recompute once a lazy locale chunk resolves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, loadedVersion]);

  return <LanguageContext.Provider value={{ lang, setLang, t }}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}
