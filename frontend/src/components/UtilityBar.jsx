import { useLanguage, SUPPORTED_LANGS } from '../context/LanguageContext.jsx';
import ThemedSelect from './ThemedSelect.jsx';
import AccessibilityMenu from './AccessibilityMenu.jsx';

export const UTILITY_BAR_DESKTOP_LABEL = 'Tamil Nadu DPC Smart Procurement Queue';

// Thin Option A identity, accessibility & language utility strip above the main header.
// On mobile (< md), tagline copy is omitted and controls stay right-aligned in one strip.
export default function UtilityBar() {
  const { lang, setLang, t } = useLanguage();

  return (
    <div className="select-none border-b border-accent-bright/80 bg-primary text-small text-white/95">
      <div className="mx-auto flex min-h-[2.25rem] max-w-6xl items-center justify-between gap-2 px-3 py-1 sm:px-5">
        <span className="hidden truncate text-[11px] font-medium tracking-wide text-white/90 md:inline">
          {UTILITY_BAR_DESKTOP_LABEL}
        </span>
        <div className="ml-auto flex shrink-0 items-center justify-end gap-2">
          <AccessibilityMenu />
          <div className="flex items-center gap-1.5">
            <span className="hidden text-[11px] font-bold text-white/90 sm:inline">{t('common.language')}</span>
            <ThemedSelect
              value={lang}
              onChange={setLang}
              options={SUPPORTED_LANGS.map((l) => ({ value: l.code, label: l.label }))}
              ariaLabel={t('common.language')}
              className="min-w-[112px] sm:min-w-[132px] [&_button]:border-white/25 [&_button]:bg-white/10 [&_button]:px-2 [&_button]:py-1 [&_button]:text-[12px] [&_button]:text-white [&_button_svg]:text-white/80 [&_button_span]:text-white"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
