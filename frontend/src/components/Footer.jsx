import { Link, useLocation } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext.jsx';
import useAppMode from '../hooks/useAppMode.js';
import logo from '../assets/harvq-logo.svg';
import { tx } from '../i18n/runtime.js';

// Content here is placeholder text in the shape GIGW expects (content
// ownership, last-updated date, contact point, accessibility statement) -
// replace with the real department name/contact/URL before any live
// deployment. Marked data-voiceover-skip so the read-aloud button doesn't
// repeat this on every page.
// Not every Bhashini language code (e.g. "sat", "brx", "mni") is a locale
// tag the browser's Intl/toLocaleDateString actually recognises, and an
// unrecognised one throws a RangeError rather than just falling back -
// this keeps the date formatting safe for those without needing a
// hardcoded list of which codes are/aren't valid BCP-47 tags.
function formatDateSafely(date, lang) {
  try {
    return date.toLocaleDateString(lang, { year: 'numeric', month: 'long', day: 'numeric' });
  } catch {
    return date.toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' });
  }
}

export default function Footer() {
  const { t, lang } = useLanguage();
  const appMode = useAppMode();
  const { pathname } = useLocation();
  if (pathname.startsWith('/kiosk/')) return null;
  return (
    <footer data-voiceover-skip className={`mt-8 border-t border-border bg-surface-alt pb-20 md:mt-16 md:pb-0 ${appMode ? 'hidden md:block' : ''}`}>
      <div className="mx-auto max-w-6xl px-5 py-9 text-small text-muted">
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <div className="flex items-center gap-2.5">
              <img src={logo} alt="HarvQ" className="h-8 w-8" />
              <p className="text-p1-strong text-primary">HarvQ</p>
            </div>
            <p className="mt-2 max-w-md">{t('footer.tagline')}</p>
            <div className="mt-2 flex flex-wrap gap-4">
              <Link to="/welcome" className="font-semibold text-ink no-underline transition-colors hover:text-primary">{tx("Overview")}</Link>
              <Link to="/about" className="font-semibold text-ink no-underline transition-colors hover:text-primary">{t('nav.about')}</Link>
              <Link to="/centres/schedules" className="font-semibold text-ink no-underline transition-colors hover:text-primary">{t('nav.centres')}</Link>
              <Link to="/ivr" className="font-semibold text-ink no-underline transition-colors hover:text-primary">{tx("Keypad IVR Voice")}</Link>
            </div>
          </div>
          <div>
            <p className="text-p2-medium text-ink">{t('footer.contactHeading')}</p>
            <p className="mt-1">{tx("SIH 2026 Problem Statement 26032 · Tamil Nadu DPC Procurement")}</p>
            <p>{tx("OTP, DBT & IVR channels are provided for queue workflow evaluation.")}</p>
            <p className="mt-1">{t('footer.department')}</p>
          </div>
          <div>
            <p className="text-p2-medium text-ink">{t('footer.policiesHeading')}</p>
            <p className="mt-1">{t('footer.contentOwner')}</p>
            <p>{t('footer.lastUpdated')}: {formatDateSafely(new Date(), lang === 'en' ? 'en-IN' : lang)}</p>
            {/* Subtle staff portal links — intentionally kept out of the main public/farmer navbar */}
            <div className="mt-3 flex flex-wrap gap-3 border-t border-border pt-2 text-[11px]">
              <Link to="/officer/login" className="font-semibold text-muted no-underline transition-colors hover:text-primary">{tx("Officer Login")}</Link>
              <Link to="/staff/login" className="font-semibold text-muted no-underline transition-colors hover:text-primary">{tx("State Admin")}</Link>
            </div>
          </div>
        </div>
        <p className="mt-6 border-t border-border pt-4">{t('footer.gigwNote')}</p>
      </div>
    </footer>
  );
}
