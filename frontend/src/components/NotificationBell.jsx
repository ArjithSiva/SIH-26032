import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { Bell, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import { useLiveNotifications } from '../hooks/useLiveNotifications.js';
import NotificationCentre from './NotificationCentre.jsx';
import { tx } from '../i18n/runtime.js';

function inboxUrl(session) {
  const id = session?.profile?._id || session?.profile?.id;
  if (session?.role === 'admin') return '/notifications/admin';
  if (session?.role === 'farmer' && id) return `/notifications/farmer/${id}`;
  const centre = session?.profile?.centre?._id || session?.profile?.centre;
  if (session?.role === 'officer' && centre) return `/notifications/centre/${centre}`;
  return null;
}

const readSeen = (key) => {
  try { return Number(localStorage.getItem(key)) || 0; } catch { return 0; }
};

function Count({ value, className }) {
  if (!value) return null;
  return (
    <span className={`grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent px-1 font-mono text-[10px] font-bold leading-none text-white ${className}`}>
      {value > 9 ? '9+' : value}
    </span>
  );
}

/**
 * Header bell below the desktop breakpoint, labelled button bottom-right on
 * desktop. Opens a small panel on desktop and a bottom sheet on phones.
 */
export default function NotificationBell({ triggerClassName }) {
  const { session } = useAuth();
  const url = inboxUrl(session);
  if (!url) return null;
  return <Bellbox key={url} url={url} triggerClassName={triggerClassName} showSpeak={session?.role === 'farmer'} />;
}

function Bellbox({ url, triggerClassName, showSpeak = false }) {
  const { t } = useLanguage();
  const { pathname } = useLocation();
  const { notifications } = useLiveNotifications({ intervalMs: 15000 });
  const [open, setOpen] = useState(false);
  const seenKey = `harvq-notif-seen:${url}`;
  const [seen, setSeen] = useState(() => readSeen(seenKey));
  const closeRef = useRef(null);
  const openerRef = useRef(null);

  const unread = notifications.filter((n) => new Date(n.createdAt).getTime() > seen).length;
  const newest = notifications[0] ? new Date(notifications[0].createdAt).getTime() : 0;

  // Whatever is listed while the panel is open counts as read.
  useEffect(() => {
    if (!open || newest <= seen) return;
    setSeen(newest);
    try { localStorage.setItem(seenKey, String(newest)); } catch {}
  }, [open, newest, seen, seenKey]);

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return undefined;
    closeRef.current?.focus();
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      openerRef.current?.focus();
    };
  }, [open]);

  const toggle = (e) => {
    openerRef.current = e.currentTarget;
    setOpen((v) => !v);
  };
  const label = tx('Notifications');
  const spoken = unread ? `${label} (${unread})` : label;
  const onKiosk = pathname.startsWith('/kiosk/');
  if (onKiosk) return null;

  return (
    <>
      <button type="button" onClick={toggle} aria-label={spoken} aria-haspopup="dialog" aria-expanded={open} className={`relative ${triggerClassName} lg:!hidden`}>
        <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
        <Count value={unread} className="absolute -right-1.5 -top-1.5" />
      </button>

      {/* Portals: the blurred header would otherwise trap fixed positioning. */}
      {createPortal(
        <>
          <button
            type="button"
            onClick={toggle}
            aria-label={spoken}
            aria-haspopup="dialog"
            aria-expanded={open}
            className="no-print fixed bottom-5 right-5 z-40 hidden h-12 items-center gap-2 rounded-full border border-primary bg-primary px-5 text-p2 font-bold text-white shadow-card-hover hover:bg-primary-dark lg:inline-flex"
          >
            <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
            <span>{label}</span>
            <Count value={unread} className="!bg-paper !text-primary" />
          </button>

          {open && (
            <div className="no-print fixed inset-0 z-[60]">
              <button type="button" tabIndex={-1} aria-label={t('panel.close')} onClick={() => setOpen(false)} className="absolute inset-0 h-full w-full cursor-default bg-ink/45 lg:bg-transparent" />
              <div
                role="dialog"
                aria-modal="true"
                aria-label={label}
                className="animate-enter absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-lg border-t border-border-strong bg-surface p-3 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-card-hover lg:inset-x-auto lg:bottom-20 lg:right-5 lg:w-[400px] lg:rounded-lg lg:border"
              >
                <NotificationCentre
                  fetchUrl={url}
                  clearUrl={url}
                  showSpeak={showSpeak}
                  closeButton={
                    <button ref={closeRef} type="button" onClick={() => setOpen(false)} aria-label={t('panel.close')} className="grid h-10 w-10 place-items-center rounded hover:bg-surface-alt">
                      <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                  }
                />
              </div>
            </div>
          )}
        </>,
        document.body
      )}
    </>
  );
}
