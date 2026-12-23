import { tx } from '../i18n/runtime.js';
import { useLanguage } from '../context/LanguageContext.jsx';
export function SkeletonLine({ className = 'h-4 w-full' }) {
  return <div className={`skeleton ${className}`} aria-hidden="true" />;
}

export function SkeletonCard({ lines = 3, className = '' }) {
  useLanguage();
  return (
    <div className={`card space-y-3 ${className}`} role="status" aria-label={tx("Loading")}>
      <SkeletonLine className="h-5 w-1/3" />
      {Array.from({ length: lines }).map((_, idx) => (
        <SkeletonLine key={idx} className={`h-4 ${idx === lines - 1 ? 'w-2/3' : 'w-full'}`} />
      ))}
    </div>
  );
}

export function SkeletonGrid({ count = 3, className = 'grid gap-4 sm:grid-cols-3' }) {
  return (
    <div className={className}>
      {Array.from({ length: count }).map((_, idx) => (
        <SkeletonCard key={idx} lines={2} />
      ))}
    </div>
  );
}
