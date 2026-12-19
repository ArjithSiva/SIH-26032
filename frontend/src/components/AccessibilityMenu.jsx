import { useEffect, useRef, useState } from 'react';
import { SlidersHorizontal, RotateCcw, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useA11y } from '../context/A11yContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';

export default function AccessibilityMenu() {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const { prefs, setPrefs, resetPrefs } = useA11y();
  const rootRef = useRef(null);

  useEffect(() => {
    const onOutside = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const hasCustom =
    prefs.textSize !== 'normal' || prefs.highContrast || prefs.readableSpacing || prefs.reduceMotion;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="harvq-a11y-panel"
        aria-label="Accessibility settings"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[12px] font-bold transition-colors ${
          hasCustom
            ? 'border-accent-bright bg-accent-bright/25 text-accent-light'
            : 'border-white/25 bg-white/10 text-white hover:bg-white/20'
        }`}
      >
        <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} aria-hidden="true" />
        <span className="hidden sm:inline">{t('a11y.button')}</span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id="harvq-a11y-panel"
            role="dialog"
            aria-label="Accessibility options"
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-x-3 top-12 z-50 max-w-[calc(100vw-1.5rem)] rounded-lg border-[1.5px] border-border-strong bg-surface p-4 text-ink shadow-card-hover sm:absolute sm:inset-x-auto sm:left-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-80"
          >
            <div className="mb-3 flex items-center justify-between border-b border-border pb-2">
              <h2 className="text-p2-strong text-ink">{t('a11y.title')}</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close accessibility menu"
                className="rounded p-1 text-muted hover:bg-surface-alt hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3.5 text-p2">
              <div>
                <p className="mb-1.5 text-[12px] font-bold text-muted">{t('a11y.textSize')}</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { key: 'normal', label: 'A', title: 'Normal (100%)' },
                    { key: 'large', label: 'A+', title: 'Large (112.5%)' },
                    { key: 'xlarge', label: 'A++', title: 'Extra Large (125%)' },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      title={opt.title}
                      onClick={() => setPrefs((p) => ({ ...p, textSize: opt.key }))}
                      className={`rounded border-[1.5px] py-1.5 font-bold transition-colors ${
                        prefs.textSize === opt.key
                          ? 'border-primary bg-primary text-white'
                          : 'border-border-strong bg-paper text-ink hover:bg-primary-light'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex cursor-pointer items-center justify-between gap-2">
                <span className="font-medium text-ink">{t('a11y.highContrast')}</span>
                <input
                  type="checkbox"
                  checked={prefs.highContrast}
                  onChange={(e) => setPrefs((p) => ({ ...p, highContrast: e.target.checked }))}
                  className="h-4 w-4 accent-[#14532D]"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between gap-2">
                <span className="font-medium text-ink">{t('a11y.readableSpacing')}</span>
                <input
                  type="checkbox"
                  checked={prefs.readableSpacing}
                  onChange={(e) => setPrefs((p) => ({ ...p, readableSpacing: e.target.checked }))}
                  className="h-4 w-4 accent-[#14532D]"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between gap-2">
                <span className="font-medium text-ink">{t('a11y.reduceMotion')}</span>
                <input
                  type="checkbox"
                  checked={prefs.reduceMotion}
                  onChange={(e) => setPrefs((p) => ({ ...p, reduceMotion: e.target.checked }))}
                  className="h-4 w-4 accent-[#14532D]"
                />
              </label>

              <button
                type="button"
                onClick={resetPrefs}
                className="btn-outline w-full py-1.5 text-small"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('a11y.resetAll')}</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
