import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../api/api.js';

const POLL_INTERVAL_MS = 6000;

/**
 * Zero-infra live queue hook using ETag / 304 Not Modified polling.
 * Pauses automatically when the tab is hidden or the browser is offline.
 */
export function useLiveQueue(centreId, date, { intervalMs = POLL_INTERVAL_MS } = {}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const etagRef = useRef(null);

  const fetchLive = useCallback(
    async ({ force = false } = {}) => {
      if (!centreId || !date) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

      try {
        const headers = !force && etagRef.current ? { 'If-None-Match': etagRef.current } : {};
        const res = await api.get(`/queue/centre/${centreId}/live`, {
          params: { date },
          headers,
          validateStatus: (status) => (status >= 200 && status < 300) || status === 304,
        });

        if (res.status === 304) return;
        const nextEtag = res.headers?.etag || res.headers?.ETag;
        if (nextEtag) etagRef.current = nextEtag;
        setData(res.data);
        setError(null);
      } catch (err) {
        setError(err.response?.data?.message || err.message || 'Queue refresh failed');
      }
    },
    [centreId, date]
  );

  useEffect(() => {
    etagRef.current = null;
    if (!centreId || !date) return undefined;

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
  }, [centreId, date, intervalMs, fetchLive]);

  const refresh = useCallback(() => fetchLive({ force: true }), [fetchLive]);

  return { data, error, refresh };
}
