import { useEffect, useState } from 'react';
import api from '../api/api.js';
import { useLiveNotifications } from '../hooks/useLiveNotifications.js';
import { useLanguage } from '../context/LanguageContext.jsx';

// Generic "my notifications" list + Clear button, reused for farmer, officer,
// and admin notification centres. Uses ETag / 304 polling (paused when tab is
// hidden or offline) so live updates work on Vercel serverless without sockets.
export default function NotificationCentre({ fetchUrl, clearUrl, titleKey = 'notificationCentre.title', emptyKey = 'notificationCentre.empty' }) {
  const { t } = useLanguage();
  const { notifications, refresh, setNotifications } = useLiveNotifications({
    enabled: Boolean(fetchUrl),
    mode: 'scoped',
    intervalMs: 6000,
  });
  const [loading, setLoading] = useState(true);
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState('');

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
    <div className="card">
      <div className="flex items-center justify-between">
        <h2 className="text-p1 font-semibold text-primary">{t(titleKey)}</h2>
        {notifications.length > 0 && (
          <button type="button" disabled={clearing} onClick={handleClear} className="text-small text-danger underline">
            {clearing ? t('notificationCentre.clearing') : t('notificationCentre.clear')}
          </button>
        )}
      </div>

      {error && <p className="mt-2 text-small text-danger">{error}</p>}

      {loading ? (
        <p className="mt-3 text-p2 text-muted">{t('common.loading')}</p>
      ) : notifications.length === 0 ? (
        <p className="mt-3 text-p2 text-muted">{t(emptyKey)}</p>
      ) : (
        <div className="mt-3 max-h-96 space-y-2 overflow-y-auto">
          {notifications.map((n) => (
            <div key={n._id} className="rounded border border-border p-3">
              <p className="mb-1 text-small text-muted">{new Date(n.createdAt).toLocaleString()}</p>
              <p className="text-p2 text-ink">{n.message}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
