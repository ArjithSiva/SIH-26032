import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../api/api.js';

const POLL_INTERVAL_MS = 6000;

/**
 * Zero-infra live notifications hook using ETag / 304 Not Modified polling.
 * Set `mode="feed"` for the public Notification Simulator panel, or
 * `mode="scoped"` for the signed-in farmer/officer/admin inbox.
 */
export function useLiveNotifications({
  enabled = true,
  mode = 'scoped',
  intervalMs = POLL_INTERVAL_MS,
} = {}) {
  const [notifications, setNotifications] = useState([]);
  const etagRef = useRef(null);

  const endpoint = mode === 'feed' ? '/notifications/feed' : '/notifications/live';

  const fetchLive = useCallback(
    async ({ force = false } = {}) => {
      if (!enabled) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

      try {
        const headers = !force && etagRef.current ? { 'If-None-Match': etagRef.current } : {};
        const res = await api.get(endpoint, {
          headers,
          validateStatus: (status) => (status >= 200 && status < 300) || status === 304,
        });

        if (res.status === 304) return;
        const nextEtag = res.headers?.etag || res.headers?.ETag;
        if (nextEtag) etagRef.current = nextEtag;
        if (Array.isArray(res.data)) setNotifications(res.data);
      } catch {
        // Keep last good list quietly during transient polls.
      }
    },
    [enabled, endpoint]
  );

  useEffect(() => {
    etagRef.current = null;
    if (!enabled) {
      setNotifications([]);
      return undefined;
    }

    fetchLive({ force: true });

    const tick = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      fetchLive();
    };

    const id = setInterval(tick, intervalMs);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') fetchLive();
    };
    const onOnline = () => fetchLive();

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);

    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
    };
  }, [enabled, intervalMs, fetchLive]);

  const refresh = useCallback(() => fetchLive({ force: true }), [fetchLive]);

  return { notifications, refresh, setNotifications };
}
