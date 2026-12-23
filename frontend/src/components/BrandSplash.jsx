import { useEffect, useState } from 'react';
import useAppMode from '../hooks/useAppMode.js';
import harvqLogo from '../assets/harvq-logo.svg';

const SPLASH_KEY = 'harvq-splash-seen';

/**
 * Cold-launch splash screen shown in standalone installed PWA mode only.
 * Uses the existing harvq-logo.svg file directly so the logo can be swapped later
 * without touching this component.
 */
export default function BrandSplash() {
  const appMode = useAppMode();
  const [visible, setVisible] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return !sessionStorage.getItem(SPLASH_KEY);
    } catch {
      return false;
    }
  });
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (!appMode || !visible) return undefined;
    try {
      sessionStorage.setItem(SPLASH_KEY, '1');
    } catch {
      // Ignore storage errors.
    }
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const fadeDelay = reduced ? 80 : 420;
    const hideDelay = reduced ? 200 : 700;

    const fadeTimer = setTimeout(() => setFading(true), fadeDelay);
    const hideTimer = setTimeout(() => setVisible(false), hideDelay);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, [appMode, visible]);

  if (!appMode || !visible) return null;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#14532D] transition-opacity duration-300 ${
        fading ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <img
        src={harvqLogo}
        alt=""
        className={`h-20 w-20 rounded-2xl transition-transform duration-300 ${
          fading ? 'scale-105' : 'scale-100'
        }`}
      />
      <p className="mt-4 text-h2 tracking-tight text-[#FAF8F3]">HarvQ</p>
    </div>
  );
}
