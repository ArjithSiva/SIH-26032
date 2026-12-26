import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { usePWA } from '../context/PWAContext.jsx';
import { tx } from '../i18n/runtime.js';

const THRESHOLD = 72;
const MAX_PULL = 110;

function isBlockedTarget(target) {
  if (!target?.closest) return false;
  return Boolean(
    target.closest(
      '.leaflet-container, [role="dialog"], [aria-modal="true"], input, textarea, select, [contenteditable="true"], [contenteditable=""]'
    )
  );
}

function isAnyAncestorScrolled(target) {
  let node = target;
  while (node && node !== document.body && node !== document.documentElement) {
    if (node.scrollTop > 0) return true;
    node = node.parentElement;
  }
  return false;
}

/** Mobile-only HarvQ-themed pull-to-refresh indicator. */
export default function PullToRefresh() {
  const { reloadAppToUpdate } = usePWA();
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startYRef = useRef(null);
  const pullRef = useRef(0);
  const stuckRef = useRef(null);

  // A page restored from the back/forward cache must not come back mid-spin.
  useEffect(() => {
    const onShow = () => { setRefreshing(false); setPull(0); };
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, []);

  const reset = useCallback(() => {
    startYRef.current = null;
    pullRef.current = 0;
    setPull(0);
  }, []);

  useEffect(() => {
    const onTouchStart = (e) => {
      if (refreshing) return;
      if (window.innerWidth >= 768) return;
      if (e.touches.length !== 1) return;
      if (window.scrollY > 0) return;
      if (document.body.style.overflow === 'hidden') return;
      if (isBlockedTarget(e.target) || isAnyAncestorScrolled(e.target)) return;
      startYRef.current = e.touches[0].clientY;
    };

    const onTouchMove = (e) => {
      if (startYRef.current == null || refreshing) return;
      if (e.touches.length !== 1 || window.scrollY > 0) {
        reset();
        return;
      }
      const delta = e.touches[0].clientY - startYRef.current;
      if (delta <= 0) {
        pullRef.current = 0;
        setPull(0);
        return;
      }
      const damped = Math.min(MAX_PULL, Math.round(delta * 0.45));
      pullRef.current = damped;
      setPull(damped);
    };

    const onTouchEnd = () => {
      if (startYRef.current == null) return;
      const dist = pullRef.current;
      startYRef.current = null;
      if (dist >= THRESHOLD) {
        setRefreshing(true);
        setPull(56);
        reloadAppToUpdate().catch(() => window.location.reload());
        // Never leave the spinner up if the reload is blocked or slow (for example offline).
        clearTimeout(stuckRef.current);
        stuckRef.current = setTimeout(() => { setRefreshing(false); reset(); }, 8000);
      } else {
        pullRef.current = 0;
        setPull(0);
      }
    };

    document.addEventListener('touchstart', onTouchStart, { passive: true });
    document.addEventListener('touchmove', onTouchMove, { passive: true });
    document.addEventListener('touchend', onTouchEnd, { passive: true });
    document.addEventListener('touchcancel', reset, { passive: true });

    return () => {
      document.removeEventListener('touchstart', onTouchStart);
      document.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('touchend', onTouchEnd);
      document.removeEventListener('touchcancel', reset);
    };
  }, [refreshing, reloadAppToUpdate, reset]);

  if (pull <= 4 && !refreshing) return null;
  const ready = pull >= THRESHOLD;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-0 z-[70] flex justify-center md:hidden"
      style={{
        paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
        transform: `translate3d(0, ${Math.min(pull, 64) - 48}px, 0)`,
        transition: startYRef.current == null ? 'transform 0.2s ease-out' : 'none',
      }}
    >
      <div className="inline-flex items-center gap-2 rounded-full border border-border-strong bg-paper px-3.5 py-2 text-[12px] font-bold text-primary shadow-card-hover">
        {refreshing ? (
          <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
        ) : (
          <RefreshCw
            className="h-4 w-4 text-primary transition-transform"
            style={{ transform: `rotate(${Math.min(pull * 2.5, 180)}deg)` }}
            aria-hidden="true"
          />
        )}
        <span>
          {refreshing ? tx('Refreshing...') : ready ? tx('Release to refresh') : tx('Pull to refresh')}
        </span>
      </div>
    </div>
  );
}
