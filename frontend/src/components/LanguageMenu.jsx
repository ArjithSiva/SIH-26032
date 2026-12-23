import { useEffect, useRef, useState } from 'react';
import { Check, Languages } from 'lucide-react';
import { useLanguage, SUPPORTED_LANGS } from '../context/LanguageContext.jsx';

/** Icon-only language picker (the Japanese/English "translate" glyph). */
export default function LanguageMenu({ triggerClassName }) {
  const { lang, setLang, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    const onOutside = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const currentLabel = SUPPORTED_LANGS.find((l) => l.code === lang)?.label || 'English';

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t('common.language')}
        title={t('common.language')}
        onClick={() => setOpen((v) => !v)}
        className={`${triggerClassName} !flex !w-auto items-center gap-1.5 px-2`}
      >
        <Languages className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
        <span translate="no" data-no-translate="true" className="max-w-[5.5rem] truncate text-[12px] font-bold">
          {currentLabel}
        </span>
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label={t('common.language')}
          className="fixed inset-x-3 top-14 z-50 max-h-[60vh] overflow-y-auto rounded-lg border border-border-strong bg-surface py-1 text-ink shadow-card-hover animate-pop-in sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-56"
        >
          {SUPPORTED_LANGS.map((l) => (
            <li key={l.code} role="option" aria-selected={l.code === lang}>
              <button
                type="button"
                onClick={() => {
                  setLang(l.code);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between px-3.5 py-2.5 text-left text-p2 ${
                  l.code === lang ? 'bg-primary-light font-bold text-primary' : 'hover:bg-surface-alt'
                }`}
              >
                <span translate="no" data-no-translate="true">{l.label}</span>
                {l.code === lang && <Check className="h-4 w-4" aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
