import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Languages, Pause, Play, Search, Square, Volume2 } from 'lucide-react';
import api from '../api/api.js';
import { useLanguage, SUPPORTED_LANGS } from '../context/LanguageContext.jsx';
import { readAloud } from '../utils/readAloud.js';
import { loadUserPrefs } from '../utils/preferences.js';
import { detectTextLanguage } from '../utils/langDetect.js';
import RichText from './RichText.jsx';
import { tx } from '../i18n/runtime.js';
import AppInput from './AppInput.jsx';

const button =
  'inline-flex min-h-[36px] items-center gap-1.5 rounded border border-border-strong bg-paper px-2.5 py-1 text-[12px] font-bold text-primary hover:bg-primary-light disabled:opacity-60';

const QUICK_CODES = ['ta', 'hi', 'ml', 'te', 'kn', 'en'];

/** An AI answer with formatting, auto-language read aloud, and 22-language translation picker. */
export default function AiReply({ text }) {
  const { lang, t } = useLanguage();
  const [state, setState] = useState('idle');
  const [translations, setTranslations] = useState({});
  const [activeTarget, setActiveTarget] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [voiceNote, setVoiceNote] = useState('');
  const player = useRef(null);
  const menuRef = useRef(null);

  const sourceLang = useMemo(() => detectTextLanguage(text, lang), [text, lang]);
  const shown = activeTarget && translations[activeTarget] ? translations[activeTarget] : text;
  const shownLang = useMemo(() => detectTextLanguage(shown, activeTarget || sourceLang), [shown, activeTarget, sourceLang]);

  const quickLangs = useMemo(() => {
    const preferred = lang && lang !== sourceLang ? [lang, ...QUICK_CODES] : QUICK_CODES;
    const unique = [...new Set(preferred)].filter((code) => code !== sourceLang);
    return unique.map((code) => SUPPORTED_LANGS.find((l) => l.code === code)).filter(Boolean);
  }, [lang, sourceLang]);

  const allOtherLangs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SUPPORTED_LANGS.filter((l) => l.code !== sourceLang).filter(
      (l) => !q || l.label.toLowerCase().includes(q) || l.code.includes(q)
    );
  }, [query, sourceLang]);

  useEffect(() => () => player.current?.stop(), []);
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [menuOpen]);

  const autoPlayed = useRef(false);
  useEffect(() => {
    if (autoPlayed.current || !text) return;
    if (loadUserPrefs().autoReadAi) {
      autoPlayed.current = true;
      player.current = readAloud(text, sourceLang, setState, { onWarning: setVoiceNote });
    }
  }, [text, sourceLang]);

  const listen = () => {
    setVoiceNote('');
    if (state === 'playing') return player.current.pause();
    if (state === 'paused') return player.current.resume();
    player.current = readAloud(shown, shownLang, setState, { onWarning: setVoiceNote });
    return undefined;
  };

  async function translateTo(target) {
    player.current?.stop();
    setError('');
    setVoiceNote('');
    setMenuOpen(false);
    if (!target || target === sourceLang) {
      setActiveTarget(null);
      return;
    }
    if (translations[target]) {
      setActiveTarget(target);
      return;
    }
    setBusy(true);
    try {
      const { data } = await api.post('/ai/translate', { text, target, source: sourceLang });
      setTranslations((prev) => ({ ...prev, [target]: data.translatedText }));
      setActiveTarget(target);
    } catch (err) {
      setError(err.response?.data?.message || t('ai.translateFailed'));
    } finally {
      setBusy(false);
    }
  }

  const activeLabel = activeTarget
    ? SUPPORTED_LANGS.find((l) => l.code === activeTarget)?.label || activeTarget
    : null;
  const Icon = state === 'playing' ? Pause : state === 'paused' ? Play : Volume2;

  return (
    <div>
      <div className="selectable-text" data-selectable="true">
        <RichText text={shown} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-border pt-2">
        <button type="button" className={button} onClick={listen} disabled={state === 'loading'}>
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          {t(state === 'playing' ? 'ai.pause' : state === 'paused' ? 'ai.resume' : state === 'loading' ? 'common.loading' : 'ai.listen')}
        </button>
        {state !== 'idle' && (
          <button type="button" className={button} onClick={() => player.current?.stop()}>
            <Square className="h-3.5 w-3.5" aria-hidden="true" />
            {t('ai.stop')}
          </button>
        )}

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            className={button}
            aria-expanded={menuOpen}
            disabled={busy}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <Languages className="h-3.5 w-3.5" aria-hidden="true" />
            {busy ? (
              <span>{t('common.loading')}</span>
            ) : activeLabel ? (
              <span translate="no" data-no-translate="true">{activeLabel}</span>
            ) : (
              <span>{tx('Translate')}</span>
            )}
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${menuOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>

          {menuOpen && (
            <div className="animate-enter absolute left-0 z-30 mt-1.5 w-64 rounded-lg border border-border-strong bg-surface p-2.5 shadow-card-hover">
              {activeTarget && (
                <button
                  type="button"
                  onClick={() => translateTo(null)}
                  className="mb-2 flex min-h-[36px] w-full items-center justify-between rounded border border-border-strong bg-paper px-2.5 text-left text-[12px] font-bold text-primary hover:bg-primary-light"
                >
                  <span>{t('ai.original')}</span>
                </button>
              )}
              <div className="mb-2 flex flex-wrap gap-1.5">
                {quickLangs.map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => translateTo(item.code)}
                    className={`rounded border px-2 py-1 text-[11px] font-bold transition-colors ${
                      activeTarget === item.code
                        ? 'border-primary bg-primary text-white'
                        : 'border-border-strong bg-paper text-ink hover:bg-primary-light'
                    }`}
                  >
                    <span translate="no" data-no-translate="true">{item.label}</span>
                  </button>
                ))}
              </div>
              <div className="relative mb-2">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" aria-hidden="true" />
                <AppInput
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={tx('Search 22 languages...')}
                  className="w-full rounded border border-border-strong bg-paper py-1.5 pl-8 pr-2 text-[12px] text-ink focus:border-primary focus:outline-none"
                />
              </div>
              <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
                {allOtherLangs.map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => translateTo(item.code)}
                    className={`flex min-h-[34px] w-full items-center justify-between rounded px-2 text-left text-[12px] font-semibold ${
                      activeTarget === item.code ? 'bg-primary text-white' : 'text-ink hover:bg-primary-light'
                    }`}
                  >
                    <span translate="no" data-no-translate="true" className="truncate">{item.label}</span>
                    {activeTarget === item.code && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {activeTarget && (
          <button type="button" className={button} onClick={() => translateTo(null)}>
            {t('ai.original')}
          </button>
        )}
      </div>
      {voiceNote && <p className="mt-1 text-small text-muted">{voiceNote}</p>}
      {error && <p className="mt-1 text-small text-danger">{tx(error)}</p>}
    </div>
  );
}
