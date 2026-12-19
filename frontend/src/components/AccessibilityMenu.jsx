import { useEffect, useRef, useState } from 'react';
import { Accessibility, RotateCcw, X } from 'lucide-react';

const STORAGE_KEY = 'harvq-a11y-prefs';
const DEFAULT_PREFS = {
  textSize: 'normal', // 'normal' | 'large' | 'xlarge'
  highContrast: false,
  readableSpacing: false,
  reduceMotion: false,
};

function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : { ...DEFAULT_PREFS };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function applyPrefs(prefs) {
  const root = document.documentElement;
  root.classList.toggle('a11y-text-large', prefs.textSize === 'large');
  root.classList.toggle('a11y-text-xlarge', prefs.textSize === 'xlarge');
  root.classList.toggle('a11y-high-contrast', Boolean(prefs.highContrast));
  root.classList.toggle('a11y-readable-spacing', Boolean(prefs.readableSpacing));
  root.classList.toggle('a11y-reduce-motion', Boolean(prefs.reduceMotion));
}

export default function AccessibilityMenu() {
  const [open, setOpen] = useState(false);
  const [prefs, setPrefs] = useState(loadPrefs);
  const rootRef = useRef(null);

  useEffect(() => {
    applyPrefs(prefs);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {}
  }, [prefs]);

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
        <Accessibility className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Accessibility</span>
      </button>

      {open && (
        <div
          id="harvq-a11y-panel"
          role="dialog"
          aria-label="Accessibility options"
          className="absolute right-0 z-50 mt-2 w-72 rounded-lg border-[1.5px] border-border-strong bg-surface p-4 text-ink shadow-card-hover animate-pop-in"
        >
          <div className="mb-3 flex items-center justify-between border-b border-border pb-2">
            <h2 className="text-p2-strong text-ink">Accessibility</h2>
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
            {/* Text Size */}
            <div>
              <p className="mb-1.5 text-[12px] font-bold text-muted">Text Size</p>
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

            {/* Toggles */}
            <label className="flex cursor-pointer items-center justify-between gap-2">
              <span className="font-medium text-ink">High Contrast</span>
              <input
                type="checkbox"
                checked={prefs.highContrast}
                onChange={(e) => setPrefs((p) => ({ ...p, highContrast: e.target.checked }))}
                className="h-4 w-4 accent-[#14532D]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-2">
              <span className="font-medium text-ink">Readable Spacing</span>
              <input
                type="checkbox"
                checked={prefs.readableSpacing}
                onChange={(e) => setPrefs((p) => ({ ...p, readableSpacing: e.target.checked }))}
                className="h-4 w-4 accent-[#14532D]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-2">
              <span className="font-medium text-ink">Reduce Motion</span>
              <input
                type="checkbox"
                checked={prefs.reduceMotion}
                onChange={(e) => setPrefs((p) => ({ ...p, reduceMotion: e.target.checked }))}
                className="h-4 w-4 accent-[#14532D]"
              />
            </label>

            <button
              type="button"
              onClick={() => setPrefs({ ...DEFAULT_PREFS })}
              className="btn-outline w-full py-1.5 text-small"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset All</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
