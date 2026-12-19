import { useMemo, useState } from 'react';
import { Bell, ChevronDown, Trash2, X } from 'lucide-react';
import { useSocket } from '../context/SocketContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import { useUI } from '../context/UIContext.jsx';

const CHANNEL_KEYS = {
  sms: 'notificationSimulator.channel.sms',
  whatsapp: 'notificationSimulator.channel.whatsapp',
  push: 'notificationSimulator.channel.push',
  ivr_voice: 'notificationSimulator.channel.ivrVoice',
};

const CLEARED_AT_KEY = 'harvq-sim-notifications-cleared-at';
const DISMISSED_IDS_KEY = 'harvq-sim-notifications-dismissed-ids';

function loadDismissedIds() {
  try {
    const raw = localStorage.getItem(DISMISSED_IDS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function NotificationSimulatorPanel() {
  const { t } = useLanguage();
  const { feed } = useSocket();
  const { mobileDrawerOpen, notificationsOpen: open, setNotificationsOpen: setOpen } = useUI();
  const [clearedAt, setClearedAt] = useState(() => {
    try {
      return Number(localStorage.getItem(CLEARED_AT_KEY) || 0);
    } catch {
      return 0;
    }
  });
  const [dismissedIds, setDismissedIds] = useState(loadDismissedIds);

  // Hide notifications older than browser-local clearedAt or individually dismissed
  // without deleting anything from MongoDB.
  const visibleFeed = useMemo(() => {
    const dismissedSet = new Set(dismissedIds);
    return feed.filter((n) => {
      if (n._id && dismissedSet.has(n._id)) return false;
      const ts = new Date(n.createdAt).getTime();
      return Number.isNaN(ts) || ts > clearedAt;
    });
  }, [feed, clearedAt, dismissedIds]);

  function handleClear() {
    const now = Date.now();
    setClearedAt(now);
    try {
      localStorage.setItem(CLEARED_AT_KEY, String(now));
    } catch {}
  }

  function handleDismissOne(id) {
    if (!id) return;
    setDismissedIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id].slice(-200);
      try {
        localStorage.setItem(DISMISSED_IDS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }

  // Hide floating trigger/panel while the mobile drawer is open so the
  // Profile + Log out pill at the bottom of the drawer is 100% unobstructed.
  if (mobileDrawerOpen) return null;

  return (
    <div
      style={{
        bottom: 'max(1rem, env(safe-area-inset-bottom))',
        right: 'max(1rem, env(safe-area-inset-right))',
      }}
      className="fixed z-40 flex flex-col items-end gap-2"
    >
      {open && (
        <div
          role="dialog"
          aria-label={t('notificationSimulator.panelTitle')}
          className="w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-lg border-[1.5px] border-border-strong bg-surface shadow-card-hover animate-pop-in"
        >
          <div className="flex items-center justify-between border-b border-border bg-primary px-4 py-2.5 text-white">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-accent-light" aria-hidden="true" />
              <h3 className="text-p2-medium text-white">{t('notificationSimulator.panelTitle')}</h3>
            </div>
            <div className="flex items-center gap-1">
              {visibleFeed.length > 0 && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-bold text-white/90 hover:bg-white/15 hover:text-white"
                  aria-label="Clear all notifications"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Clear</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded p-1 text-white/85 hover:bg-white/15 hover:text-white"
                aria-label={t('common.close')}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto p-3" aria-live="polite">
            {visibleFeed.length === 0 && (
              <p className="p-3 text-center text-p2 text-muted">{t('notificationSimulator.empty')}</p>
            )}
            {visibleFeed.map((n) => (
              <div key={n._id} className="mb-2 rounded border border-border bg-paper p-3 last:mb-0">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="badge bg-primary-light text-primary-dark">
                    {CHANNEL_KEYS[n.channel] ? t(CHANNEL_KEYS[n.channel]) : n.channel}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-small text-muted">
                      {new Date(n.createdAt).toLocaleTimeString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDismissOne(n._id)}
                      aria-label="Dismiss notification"
                      className="rounded p-0.5 text-muted hover:bg-surface-alt hover:text-ink"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <p className="text-p2 text-ink">{n.message}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Mobile (< sm): compact Bell icon-only trigger with unread count badge.
          Desktop (sm+): full button with label. */}
      <button
        type="button"
        aria-expanded={open}
        aria-label={open ? t('notificationSimulator.hide') : t('notificationSimulator.button')}
        onClick={() => setOpen((v) => !v)}
        className="relative inline-flex h-12 w-12 items-center justify-center rounded-full bg-primary text-white shadow-card-hover transition-colors hover:bg-primary-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:h-auto sm:w-auto sm:gap-2 sm:rounded-lg sm:px-4 sm:py-2.5 sm:text-p2 sm:font-bold"
      >
        {open ? (
          <ChevronDown className="h-5 w-5 sm:h-4 sm:w-4" aria-hidden="true" />
        ) : (
          <Bell className="h-5 w-5 sm:h-4 sm:w-4" aria-hidden="true" />
        )}
        <span className="hidden sm:inline">
          {open ? t('notificationSimulator.hide') : t('notificationSimulator.button')}
        </span>
        {visibleFeed.length > 0 && !open && (
          <span className="absolute -right-1 -top-1 grid min-w-[20px] place-items-center rounded-full bg-accent-bright px-1.5 py-0.5 font-mono text-[11px] font-bold leading-none text-ink sm:static sm:ml-1">
            {visibleFeed.length > 99 ? '99+' : visibleFeed.length}
          </span>
        )}
      </button>
    </div>
  );
}
