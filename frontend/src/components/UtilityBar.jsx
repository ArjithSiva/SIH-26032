import LanguageMenu from './LanguageMenu.jsx';
import AccessibilityMenu from './AccessibilityMenu.jsx';
import { tx } from '../i18n/runtime.js';
import { useLanguage } from '../context/LanguageContext.jsx';

export const UTILITY_BAR_DESKTOP_LABEL = 'DPC Smart Procurement Queue System';

const trigger =
  'grid h-7 w-9 place-items-center rounded border border-white/25 bg-white/10 text-white transition-colors hover:bg-white/20';

// Desktop identity strip. Phones get the same two icons inside the header.
export default function UtilityBar() {
  useLanguage();
  return (
    <div className="hidden select-none bg-primary text-small text-white/95 lg:block">
      <div className="flex min-h-[2.25rem] w-full items-center justify-between gap-2 px-5 py-1 xl:px-8">
        <span className="truncate text-[11px] font-medium tracking-wide text-white/90">
          {tx(UTILITY_BAR_DESKTOP_LABEL)}
        </span>
        <div className="flex shrink-0 items-center gap-2">
          <LanguageMenu triggerClassName={trigger} />
          <AccessibilityMenu triggerClassName={trigger} />
        </div>
      </div>
    </div>
  );
}
