import { useEffect, useState } from 'react';
import { Megaphone, X } from 'lucide-react';
import api from '../api/api.js';
import { tx } from '../i18n/runtime.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import { buildNoticeSpeech } from '../utils/speechText.js';
import SpeakButton from './SpeakButton.jsx';

/**
 * Admin broadcast banner. `audience` = 'farmer' | 'officer'. Fetches active
 * announcements (GET /announcements/active) and lets the user dismiss each one
 * for the rest of the browser session. Renders nothing when there are none.
 */
export default function AnnouncementBanner({ audience = 'farmer', district, className = '' }) {
  useLanguage();
  const [items, setItems] = useState([]);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem('harvq-dismissed-announcements') || '[]');
    } catch {
      return [];
    }
  });

  useEffect(() => {
    let active = true;
    api
      .get('/announcements/active', { params: { audience, district: district || undefined } })
      .then(({ data }) => active && setItems(Array.isArray(data) ? data : []))
      .catch(() => active && setItems([]));
    return () => {
      active = false;
    };
  }, [audience, district]);

  const visible = items.filter((a) => !dismissed.includes(a._id));
  if (visible.length === 0) return null;

  const dismiss = (id) => {
    const next = [...dismissed, id];
    setDismissed(next);
    try {
      sessionStorage.setItem('harvq-dismissed-announcements', JSON.stringify(next));
    } catch {
      /* storage unavailable - dismissal just won't persist */
    }
  };

  return (
    <div className={`space-y-2 ${className}`} role="region" aria-label={tx("Announcements")}>
      {visible.map((a) => (
        <div key={a._id} className="flex flex-wrap items-start gap-3 rounded border border-border-strong bg-accent-light px-4 py-3 text-accent-dark">
          <Megaphone className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-p2-strong break-words">{tx(a.title)}</p>
            {a.body && <p className="mt-0.5 text-p2 break-words">{tx(a.body)}</p>}
            {audience === 'farmer' && (
              <SpeakButton
                ownerId={`announcement-${a._id}`}
                text={buildNoticeSpeech({ title: tx(a.title), body: a.body ? tx(a.body) : '' })}
                compact
                className="mt-2"
              />
            )}
          </div>
          <button type="button" onClick={() => dismiss(a._id)} aria-label={tx("Dismiss announcement")} className="grid h-8 w-8 shrink-0 place-items-center rounded hover:bg-white/50">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}
