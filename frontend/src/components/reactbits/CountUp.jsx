import { useEffect, useState } from 'react';
import useInViewOnce from '../../hooks/useInViewOnce.js';

/**
 * React Bits-style CountUp number ticker for live HarvQ stats.
 * Respects prefers-reduced-motion and Indian locale number grouping.
 */
export default function CountUp({
  to,
  from = 0,
  duration = 1.0,
  prefix = '',
  suffix = '',
  className = '',
}) {
  const [ref, inView] = useInViewOnce();
  const prefersReduced =
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
    document.documentElement.classList.contains('a11y-reduce-motion');
  const [value, setValue] = useState(prefersReduced ? to : from);

  useEffect(() => {
    if (prefersReduced) {
      setValue(to);
      return undefined;
    }
    if (!inView) return undefined;

    let rafId;
    const start = performance.now();
    const ms = Math.max(200, duration * 1000);

    const step = (now) => {
      const progress = Math.min((now - start) / ms, 1);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(from + (to - from) * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [inView, to, from, duration, prefersReduced]);

  return (
    <span ref={ref} className={`tabular-nums ${className}`}>
      {prefix}
      {Number(value).toLocaleString('en-IN')}
      {suffix}
    </span>
  );
}
