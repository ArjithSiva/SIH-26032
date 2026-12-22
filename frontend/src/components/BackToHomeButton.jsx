import { Link } from 'react-router-dom';
import useAppMode from '../hooks/useAppMode.js';
import { useLanguage } from '../context/LanguageContext.jsx';

/**
 * Persistent, high-contrast "← Back to Home" button for all login and
 * registration pages (Task 2.3).
 */
export default function BackToHomeButton({ to = '/welcome', label, className = '' }) {
  const { t } = useLanguage();
  const appMode = useAppMode();
  if (appMode) return null; // the installed app has no marketing home
  return (
    <Link
      to={to}
      className={`mb-4 inline-flex items-center gap-1.5 rounded border-[1.5px] border-border-strong bg-surface px-3.5 py-2 text-p2 font-bold text-ink shadow-sm transition-colors hover:border-primary hover:bg-primary-light hover:text-primary ${className}`}
    >
      <span aria-hidden="true">←</span>
      <span>{label || t('nav.backToHome')}</span>
    </Link>
  );
}
