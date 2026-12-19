import { useMemo, useState } from 'react';
import { Bell, ChevronDown, Trash2, X } from 'lucide-react';
import { useSocket } from '../context/SocketContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';

const CHANNEL_KEYS = {
  sms: 'notificationSimulator.channel.sms',
  whatsapp: 'notificationSimulator.channel.whatsapp',
  push: 'notificationSimulator.channel.push',
  ivr_voice: 'notificationSimulator.channel.ivrVoice',
};

const CLEARED_AT_KEY = 'harvq-sim-notifications-cleared-at';

export default function NotificationSimulatorPanel() {
  const { t } = useLanguage();
  const { feed } = useSocket();
  const [open, setOpen] = useState(false);
  const [clearedAt, setClearedAt] = useState(() => {
    try {
      return Number(localStorage.getItem(CLEARED_AT_KEY) || 0);
    } catch {
      return 0;
    }
  });

  // Hide notifications older than browser-local clearedAt without deleting from MongoDB.
  const visibleFeed = useMemo(
    () =>
      feed.filter((n) => {
        const ts = new Date(n.createdAt).getTime();
        return Number.isNaN(ts) || ts > clearedAt;
      }),
    [feed, clearedAt]
  );

  function handleClear() {
    const now = Date.now();
    setClearedAt(now);
    try {
      localStorage.setItem(CLEARED_AT_KEY, String(now));
    } catch {}
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2">
      {open && (
        <div
          role="dialog"
          aria-label={t('notificationSimulator.panelTitle')}
          className="w-80 overflow-hidden rounded-lg border-[1.5px] border-border-strong bg-surface shadow-card-hover animate-pop-in"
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
                  aria-label="Clear notifications"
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
                <div className="mb-1 flex items-center justify-between">
                  <span className="badge bg-primary-light text-primary-dark">
                    {CHANNEL_KEYS[n.channel] ? t(CHANNEL_KEYS[n.channel]) : n.channel}
                  </span>
                  <span className="font-mono text-small text-muted">
                    {new Date(n.createdAt).toLocaleTimeString()}
                  </span>
                </div>
                <p className="text-p2 text-ink">{n.message}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="btn-primary shadow-card-hover"
      >
        {open ? (
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Bell className="h-4 w-4" aria-hidden="true" />
        )}
        <span>{open ? t('notificationSimulator.hide') : t('notificationSimulator.button')}</span>
        {visibleFeed.length > 0 && !open && (
          <span className="ml-1 rounded-full bg-accent-bright px-2 py-0.5 font-mono text-[11px] font-bold text-ink">
            {visibleFeed.length}
          </span>
        )}
      </button>
    </div>
  );
}
