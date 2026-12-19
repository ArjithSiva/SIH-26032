import { useLanguage, SUPPORTED_LANGS } from '../context/LanguageContext.jsx';
import ThemedSelect from './ThemedSelect.jsx';
import AccessibilityMenu from './AccessibilityMenu.jsx';

// Thin Option A identity, accessibility & language utility strip above the main header.
export default function UtilityBar() {
  const { lang, setLang, t } = useLanguage();

  return (
    <div className="border-b-2 border-accent-bright bg-primary text-small text-white/95">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-5 py-1.5">
        <span className="text-[11px] font-medium tracking-wide text-white/90">
          SIH 26032 · Tamil Nadu DPC Smart Procurement Queue Demo
        </span>
        <div className="flex items-center gap-2.5">
          <AccessibilityMenu />
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-white/90">{t('common.language')}</span>
            <ThemedSelect
              value={lang}
              onChange={setLang}
              options={SUPPORTED_LANGS.map((l) => ({ value: l.code, label: l.label }))}
              ariaLabel={t('common.language')}
              className="min-w-[132px] [&_button]:border-white/25 [&_button]:bg-white/10 [&_button]:px-2.5 [&_button]:py-1 [&_button]:text-[12px] [&_button]:text-white [&_button_svg]:text-white/80 [&_button_span]:text-white"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
