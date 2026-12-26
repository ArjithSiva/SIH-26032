import { todayIST } from '../utils/bookingState.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Clock, Maximize2, Minimize2, RefreshCw } from 'lucide-react';
import api from '../api/api.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import { tx } from '../i18n/runtime.js';

export default function KioskDisplay() {
  const { centreCode } = useParams();
  const { t } = useLanguage();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [now, setNow] = useState(new Date());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const etagRef = useRef(null);

  const load = useCallback(async ({ force = false } = {}) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    try {
      const headers = !force && etagRef.current ? { 'If-None-Match': etagRef.current } : {};
      const res = await api.get(`/queue/kiosk/${encodeURIComponent(centreCode || '')}`, {
        headers,
        validateStatus: (status) => (status >= 200 && status < 300) || status === 304,
      });
      if (res.status === 304) return;
      const nextEtag = res.headers?.etag || res.headers?.ETag;
      if (nextEtag) etagRef.current = nextEtag;
      if (res.data) {
        setData(res.data);
        setError('');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load yard display');
    }
  }, [centreCode]);

  useEffect(() => {
    etagRef.current = null;
    load({ force: true });
    const tick = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      load();
    };
    const poll = setInterval(tick, 6000);
    const clock = setInterval(() => setNow(new Date()), 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') load();
    };
    const onOnline = () => load();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    return () => {
      clearInterval(poll);
      clearInterval(clock);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
    };
  }, [load]);

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => {});
    }
  }

  return (
    <div className="min-h-screen bg-paper px-5 py-6 text-ink">
      {/* Top Yard Banner */}
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-lg bg-primary px-6 py-4 text-white shadow-card">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-widest text-accent-light">
            {t('kiosk.liveBoard')} · {centreCode}
          </p>
          <h1 className="mt-1 text-[28px] font-bold leading-tight text-white md:text-[36px]">
            {tx(data?.centre?.name) || centreCode}
          </h1>
          {data?.centre && (
            <p className="text-p2 text-white/85">
              {tx(data.centre.taluk)}, {tx(data.centre.district)} · {data.centre.openingTime}–{data.centre.closingTime}
            </p>
          )}
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right font-mono">
            <p className="text-[22px] font-bold text-accent-light">{now.toLocaleTimeString('en-IN')}</p>
            <p className="text-[12px] text-white/80">{data?.date || todayIST(0, now)}</p>
          </div>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={tx("Toggle fullscreen")}
            className="rounded-lg border border-white/40 bg-white/10 p-2.5 text-white hover:bg-white/20"
          >
            {isFullscreen ? <Minimize2 className="h-5 w-5" aria-hidden="true" /> : <Maximize2 className="h-5 w-5" aria-hidden="true" />}
          </button>
          <button
            type="button"
            onClick={load}
            aria-label={tx("Refresh display")}
            className="rounded-lg border border-white/40 bg-white/10 p-2.5 text-white hover:bg-white/20"
          >
            <RefreshCw className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {error && (
        <div className="mt-5 rounded-lg border-2 border-danger bg-danger-light p-4 text-p1-strong text-danger">
          {tx(error)}
        </div>
      )}

      {/* KPI Strip */}
      {data?.summary && (
        <div className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-4">
          <div className="card text-center">
            <p className="text-small-strong uppercase text-muted">{tx("Total Booked")}</p>
            <p className="mt-1 font-mono text-[38px] font-bold leading-none text-primary">{data.summary.totalBooked}</p>
          </div>
          <div className="card text-center">
            <p className="text-small-strong uppercase text-muted">{tx("Now Serving")}</p>
            <p className="mt-1 font-mono text-[38px] font-bold leading-none text-accent">{data.summary.processing}</p>
          </div>
          <div className="card text-center">
            <p className="text-small-strong uppercase text-muted">{tx("Waiting")}</p>
            <p className="mt-1 font-mono text-[38px] font-bold leading-none text-ink">{data.summary.waiting}</p>
          </div>
          <div className="card text-center">
            <p className="text-small-strong uppercase text-muted">{tx("Completed")}</p>
            <p className="mt-1 font-mono text-[38px] font-bold leading-none text-primary">{data.summary.completed}</p>
          </div>
        </div>
      )}

      {/* Main Split: Now Serving + Next Up */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2" aria-live="polite">
        <section className="rounded-lg border-2 border-accent bg-surface p-6 shadow-card">
          <h2 className="text-[20px] font-bold uppercase tracking-wider text-accent">
            {t('kiosk.nowServing')}
          </h2>
          {data?.nowServing?.length ? (
            <div className="mt-4 space-y-3">
              {data.nowServing.map((b) => (
                <div key={b.token} className="rounded-lg border-2 border-primary bg-primary-light px-5 py-4">
                  <p className="font-mono text-[26px] font-bold text-primary md:text-[32px]">{b.token}</p>
                  <p className="mt-1 flex items-center gap-2 text-p1 font-semibold text-ink">
                    <Clock className="h-4 w-4 text-accent" aria-hidden="true" />
                    <span>{b.startTime}–{b.endTime} · {tx(b.crop) || tx("Grain")}</span>
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-6 text-center text-p1 text-muted">{tx("No token actively called yet.")}</p>
          )}
        </section>

        <section className="rounded-lg border-2 border-border-strong bg-surface p-6 shadow-card">
          <h2 className="text-[20px] font-bold uppercase tracking-wider text-primary">
            {t('kiosk.nextUp')}
          </h2>
          {data?.nextUp?.length ? (
            <ul className="mt-4 divide-y divide-border">
              {data.nextUp.map((b, i) => (
                <li key={b.token} className="flex items-center justify-between gap-3 py-3">
                  <div className="flex items-center gap-3">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface-alt font-mono text-small-strong text-primary">
                      {i + 1}
                    </span>
                    <span className="font-mono text-[18px] font-bold text-ink">{b.token}</span>
                  </div>
                  <span className="font-mono text-small font-semibold text-muted">
                    {b.startTime}–{b.endTime}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-6 text-center text-p1 text-muted">{tx("No waiting tokens in queue.")}</p>
          )}
        </section>
      </div>
    </div>
  );
}
