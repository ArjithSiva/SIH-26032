import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import api from '../api/api.js';
import { useLiveNotifications } from '../hooks/useLiveNotifications.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import { tx } from '../i18n/runtime.js';
import { buildNoticeSpeech } from '../utils/speechText.js';
import SpeakButton from './SpeakButton.jsx';

const DISMISSED_IDS_KEY = 'harvq-notif-centre-dismissed-ids';

function loadDismissedIds() {
  try {
    const raw = localStorage.getItem(DISMISSED_IDS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// Generic "my notifications" list + Clear button, reused for farmer, officer,
// and admin notification centres. Uses ETag / 304 polling (paused when tab is
// hidden or offline) so live updates work on Vercel serverless without sockets.
export default function NotificationCentre({
  fetchUrl,
  clearUrl,
  titleKey = 'notificationCentre.title',
  emptyKey = 'notificationCentre.empty',
  closeButton = null,
  showSpeak = false,
}) {
  const { t } = useLanguage();
  const { notifications, setNotifications } = useLiveNotifications({
    enabled: Boolean(fetchUrl),
    mode: 'scoped',
    intervalMs: 6000,
  });
  const [loading, setLoading] = useState(true);
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState('');
  const [dismissedIds, setDismissedIds] = useState(loadDismissedIds);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get(fetchUrl)
      .then(({ data }) => {
        if (active && Array.isArray(data)) setNotifications(data);
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.message || t('notificationCentre.error.loadFailed'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchUrl, t, setNotifications]);

  const visibleNotifications = useMemo(() => {
    const dismissedSet = new Set(dismissedIds);
    return notifications.filter((n) => !n._id || !dismissedSet.has(n._id));
  }, [notifications, dismissedIds]);

  // The page section and the bell panel can both be open: keep dismissals in step.
  useEffect(() => {
    const sync = () => setDismissedIds(loadDismissedIds());
    window.addEventListener('harvq:notif-dismissed', sync);
    return () => window.removeEventListener('harvq:notif-dismissed', sync);
  }, []);

  function handleDismissOne(id) {
    if (!id) return;
    const prev = loadDismissedIds();
    const next = prev.includes(id) ? prev : [...prev, id].slice(-200);
    setDismissedIds(next);
    try {
      localStorage.setItem(DISMISSED_IDS_KEY, JSON.stringify(next));
    } catch {}
    window.dispatchEvent(new Event('harvq:notif-dismissed'));
  }

  async function handleClear() {
    if (!window.confirm(t('notificationCentre.clearConfirm'))) return;
    setClearing(true);
    setError('');
    try {
      await api.delete(clearUrl);
      setNotifications([]);
    } catch (err) {
      setError(err.response?.data?.message || t('notificationCentre.error.clearFailed'));
    } finally {
      setClearing(false);
    }
  }

  return (
    <div className={closeButton ? 'p-1' : 'card'}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-p1 font-semibold text-primary">{t(titleKey)}</h2>
        <div className="ml-auto flex items-center gap-2">
        {visibleNotifications.length > 0 && (
          <button
            type="button"
            disabled={clearing}
            onClick={handleClear}
            className="text-small text-danger font-semibold no-underline hover:opacity-80"
          >
            {clearing ? t('notificationCentre.clearing') : t('notificationCentre.clear')}
          </button>
        )}
        {closeButton}
        </div>
      </div>

      {error && <p className="mt-2 text-small text-danger">{tx(error)}</p>}

      {loading ? (
        <p className="mt-3 text-p2 text-muted">{t('common.loading')}</p>
      ) : visibleNotifications.length === 0 ? (
        <p className="mt-3 text-p2 text-muted">{t(emptyKey)}</p>
      ) : (
        <div className="mt-3 max-h-96 space-y-2 overflow-y-auto">
          {visibleNotifications.map((n) => (
            <div key={n._id} className="rounded border border-border p-3">
              <div className="mb-1 flex items-center justify-between gap-2">
                <p className="text-small text-muted">{new Date(n.createdAt).toLocaleString()}</p>
                <button
                  type="button"
                  onClick={() => handleDismissOne(n._id)}
                  aria-label={tx("Dismiss notification")}
                  className="rounded p-0.5 text-muted hover:bg-surface-alt hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <p className="break-words text-p2 text-ink">{n.message}</p>
              {showSpeak && (
                <SpeakButton
                  ownerId={`notif-${n._id}`}
                  text={buildNoticeSpeech({ message: n.message })}
                  compact
                  className="mt-2"
                />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
