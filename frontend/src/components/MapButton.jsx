import { MapPin } from 'lucide-react';
import { centreMapUrl } from '../utils/centreMap.js';
import { tx } from '../i18n/runtime.js';
import { useLanguage } from '../context/LanguageContext.jsx';

/**
 * Reusable Option A "View on Map" button (no font-semibold no-underline hover:opacity-80, no emoji).
 * Returns null if the centre has no coordinates/address to link to.
 */
export default function MapButton({ centre, label = 'View on Map', className = '' }) {
  useLanguage();
  const url = centreMapUrl(centre);
  if (!url) return null;

  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded border-[1.5px] border-border-strong bg-surface px-2.5 py-1 text-[12px] font-bold text-primary no-underline shadow-sm transition-colors hover:border-primary hover:bg-primary-light ${className}`}
    >
      <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{tx(label)}</span>
    </a>
  );
}
