import { useEffect, useRef, useState } from 'react';
import { Languages, Pause, Play, Square, Volume2 } from 'lucide-react';
import api from '../api/api.js';
import { useLanguage, SUPPORTED_LANGS } from '../context/LanguageContext.jsx';
import { readAloud } from '../utils/readAloud.js';
import { loadUserPrefs } from '../utils/preferences.js';
import RichText from './RichText.jsx';
import { tx } from '../i18n/runtime.js';

const button = 'inline-flex min-h-[36px] items-center gap-1.5 rounded border border-border-strong bg-paper px-2.5 py-1 text-[12px] font-bold text-primary hover:bg-primary-light disabled:opacity-60';

/** Mostly Latin letters means the text is in English. */
const looksEnglish = (text) => {
  const letters = text.match(/\p{L}/gu) || [];
  return letters.filter((c) => /[a-z]/i.test(c)).length > letters.length * 0.6;
};

/** An AI answer with formatting, read aloud (play, pause, stop) and translation. */
export default function AiReply({ text }) {
  const { lang, t } = useLanguage();
  const [state, setState] = useState('idle');
  const [translation, setTranslation] = useState(null);
  const [showTranslation, setShowTranslation] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const player = useRef(null);

  const target = looksEnglish(text) ? (lang === 'en' ? 'ta' : lang) : 'en';
  const targetName = SUPPORTED_LANGS.find((l) => l.code === target)?.label || target;
  const shown = showTranslation && translation?.target === target ? translation.text : text;
  const shownLang = looksEnglish(shown) ? 'en' : showTranslation ? target : lang;

  const autoPlayed = useRef(false);
  useEffect(() => () => player.current?.stop(), []);
  useEffect(() => {
    if (autoPlayed.current || !text) return;
    if (loadUserPrefs().autoReadAi) {
      autoPlayed.current = true;
      player.current = readAloud(text, looksEnglish(text) ? 'en' : lang, setState);
    }
  }, [text, lang]);

  const listen = () => {
    if (state === 'playing') return player.current.pause();
    if (state === 'paused') return player.current.resume();
    player.current = readAloud(shown, shownLang, setState);
    return undefined;
  };

  async function translate() {
    player.current?.stop();
    setError('');
    if (showTranslation) return setShowTranslation(false);
    if (translation?.target !== target) {
      setBusy(true);
      try {
        const { data } = await api.post('/ai/translate', { text, target });
        setTranslation({ target, text: data.translatedText });
      } catch (err) {
        setError(err.response?.data?.message || t('ai.translateFailed'));
        setBusy(false);
        return undefined;
      }
      setBusy(false);
    }
    return setShowTranslation(true);
  }

  const Icon = state === 'playing' ? Pause : state === 'paused' ? Play : Volume2;

  return (
    <div>
      <RichText text={shown} />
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
        <button type="button" className={button} onClick={translate} disabled={busy}>
          <Languages className="h-3.5 w-3.5" aria-hidden="true" />
          {busy ? t('common.loading') : showTranslation ? t('ai.original') : t('ai.translateTo', { language: targetName })}
        </button>
      </div>
      {error && <p className="mt-1 text-small text-danger">{tx(error)}</p>}
    </div>
  );
}
