import { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Globe2, Search, Volume2, X } from 'lucide-react';
import { useLanguage, SUPPORTED_LANGS } from '../context/LanguageContext.jsx';
import { useA11y } from '../context/A11yContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import api from '../api/api.js';
import { tx } from '../i18n/runtime.js';
import { tapHaptic } from '../utils/haptics.js';
import { loadUserPrefs, markSetupDone, saveUserPrefs } from '../utils/preferences.js';

const TOP_LANG_CODES = ['en', 'ta', 'hi', 'te', 'ml', 'kn'];
const TEXT_OPTIONS = [
  { id: 'normal', label: 'Normal' },
  { id: 'large', label: 'Large' },
  { id: 'xlarge', label: 'Extra Large' },
];

export default function FirstRunSetup({ onDone }) {
  const { lang, setLang } = useLanguage();
  const { prefs, setPrefs } = useA11y();
  const { session } = useAuth();
  const [step, setStep] = useState(1);
  const [showAllLangs, setShowAllLangs] = useState(false);
  const [query, setQuery] = useState('');
  const [autoReadAi, setAutoReadAi] = useState(() => loadUserPrefs().autoReadAi);

  const primaryLangs = useMemo(
    () => TOP_LANG_CODES.map((c) => SUPPORTED_LANGS.find((l) => l.code === c)).filter(Boolean),
    []
  );
  const extraLangs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SUPPORTED_LANGS.filter((l) => !TOP_LANG_CODES.includes(l.code)).filter(
      (l) => !q || l.label.toLowerCase().includes(q) || l.code.includes(q)
    );
  }, [query]);

  function finish(savedLang = lang) {
    const userPrefs = saveUserPrefs({ ...loadUserPrefs(), autoReadAi });
    markSetupDone();
    tapHaptic(12);
    if (session?.role === 'farmer' && session?.profile?._id) {
      api
        .put(`/farmers/${session.profile._id}/preferences`, {
          preferredLanguage: savedLang,
          preferences: {
            textSize: prefs.textSize,
            highContrast: prefs.highContrast,
            readableSpacing: prefs.readableSpacing,
            reduceMotion: prefs.reduceMotion,
            autoReadAi: userPrefs.autoReadAi,
          },
        })
        .catch(() => {});
    }
    onDone?.();
  }

  function skip() {
    markSetupDone();
    onDone?.();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tx('Language and accessibility setup')}
      className="animate-enter fixed inset-0 z-[90] flex flex-col overflow-y-auto bg-paper p-4 sm:items-center sm:justify-center sm:p-6"
      style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))', paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
    >
      <div className="mx-auto w-full max-w-lg rounded-lg border border-border-strong bg-surface p-5 shadow-card-hover sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3 border-b border-border pb-3">
          <div className="min-w-0">
            <p className="text-small-strong uppercase tracking-wider text-accent">
              {tx('Step {current} of 2', { current: step })}
            </p>
            <h1 className="text-h2 text-ink">
              {step === 1 ? tx('Choose Your Language') : tx('Display & Voice Preferences')}
            </h1>
          </div>
          <button
            type="button"
            onClick={skip}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded border border-border-strong bg-paper px-3 text-small-strong text-ink hover:bg-surface-alt"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            <span>{tx('Skip')}</span>
          </button>
        </div>

        {step === 1 ? (
          <div className="space-y-4">
            <p className="text-p2 text-muted">
              {tx('Pick the language you are most comfortable reading. You can change it anytime in Settings.')}
            </p>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {primaryLangs.map((item) => {
                const active = lang === item.code;
                return (
                  <button
                    key={item.code}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setLang(item.code);
                      tapHaptic(8);
                    }}
                    className={`flex min-h-[52px] min-w-0 items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors active:scale-[0.98] ${
                      active
                        ? 'border-primary bg-primary text-white'
                        : 'border-border-strong bg-paper text-ink hover:bg-primary-light'
                    }`}
                  >
                    <span className="truncate text-p2-strong">{item.label}</span>
                    {active && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              aria-expanded={showAllLangs}
              onClick={() => setShowAllLangs((v) => !v)}
              className="flex min-h-[44px] w-full items-center justify-between rounded-lg border border-border-strong bg-surface-alt px-3.5 text-p2-strong text-ink hover:bg-primary-light"
            >
              <span className="flex items-center gap-2">
                <Globe2 className="h-4 w-4 text-primary" aria-hidden="true" />
                {tx('All 22 Indian languages')}
              </span>
              {showAllLangs ? <ChevronUp className="h-4 w-4" aria-hidden="true" /> : <ChevronDown className="h-4 w-4" aria-hidden="true" />}
            </button>

            {showAllLangs && (
              <div className="space-y-2.5 rounded-lg border border-border-strong bg-paper p-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={tx('Search language...')}
                    className="field-input pl-9"
                  />
                </div>
                <div className="grid max-h-48 grid-cols-2 gap-2 overflow-y-auto pr-1">
                  {extraLangs.map((item) => {
                    const active = lang === item.code;
                    return (
                      <button
                        key={item.code}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setLang(item.code);
                          tapHaptic(8);
                        }}
                        className={`flex min-h-[44px] min-w-0 items-center justify-between gap-1.5 rounded border px-2.5 py-1.5 text-left text-small-strong ${
                          active ? 'border-primary bg-primary text-white' : 'border-border-strong bg-surface text-ink hover:bg-primary-light'
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        {active && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                      </button>
                    );
                  })}
                  {extraLangs.length === 0 && (
                    <p className="col-span-2 py-3 text-center text-small text-muted">{tx('No matching language found.')}</p>
                  )}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                tapHaptic(8);
                setStep(2);
              }}
              className="btn-primary min-h-[48px] w-full"
            >
              {tx('Continue')}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <p className="field-label">{tx('Text Size')}</p>
              <div className="grid grid-cols-3 gap-2">
                {TEXT_OPTIONS.map((opt) => {
                  const active = prefs.textSize === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setPrefs((p) => ({ ...p, textSize: opt.id }));
                        tapHaptic(6);
                      }}
                      className={`min-h-[44px] min-w-0 rounded border px-2 py-2 text-center text-small-strong break-words ${
                        active ? 'border-primary bg-primary text-white' : 'border-border-strong bg-paper text-ink hover:bg-primary-light'
                      }`}
                    >
                      {tx(opt.label)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <ToggleRow
                label={tx('High Contrast')}
                desc={tx('Stronger borders and darker text for bright outdoor sunlight.')}
                checked={Boolean(prefs.highContrast)}
                onToggle={() => setPrefs((p) => ({ ...p, highContrast: !p.highContrast }))}
              />
              <ToggleRow
                label={tx('Reduce Motion')}
                desc={tx('Keep screen transitions calm and minimal.')}
                checked={Boolean(prefs.reduceMotion)}
                onToggle={() => setPrefs((p) => ({ ...p, reduceMotion: !p.reduceMotion }))}
              />
              <ToggleRow
                icon={Volume2}
                label={tx('Auto-read AI Replies')}
                desc={tx('Speak answers aloud automatically in Agri AI.')}
                checked={autoReadAi}
                onToggle={() => setAutoReadAi((v) => !v)}
              />
            </div>

            <div className="rounded-lg border border-border-strong bg-paper p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-accent">{tx('Live Preview')}</p>
              <p className="mt-1 text-p1-strong text-ink">{tx('HarvQ DPC Smart Procurement Queue')}</p>
              <p className="text-p2 text-muted">{tx('Book a slot, track your queue token, and receive MSP updates.')}</p>
            </div>

            <div className="flex gap-2">
              <button type="button" onClick={() => setStep(1)} className="btn-outline min-h-[48px] flex-1">
                {tx('Back')}
              </button>
              <button type="button" onClick={() => finish(lang)} className="btn-primary min-h-[48px] flex-1">
                {tx('Save & Start')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ToggleRow({ icon: Icon, label, desc, checked, onToggle }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => {
        tapHaptic(6);
        onToggle();
      }}
      className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-lg border border-border-strong bg-paper px-3.5 py-2.5 text-left hover:bg-surface-alt"
    >
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-p2-strong text-ink">
          {Icon && <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />}
          <span className="break-words">{label}</span>
        </p>
        <p className="text-small text-muted">{desc}</p>
      </div>
      <span
        className={`relative h-6 w-11 shrink-0 rounded-full border border-border-strong transition-colors ${
          checked ? 'bg-primary' : 'bg-surface'
        }`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0.5 bg-muted'
          }`}
        />
      </span>
    </button>
  );
}
