import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Download, RefreshCw, Share, WifiOff, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';

const INSTALL_DISMISSED_KEY = 'harvq-install-dismissed';

function isStandaloneMode() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

function isIosSafari() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/i.test(ua) && /Safari/i.test(ua) && !/CriOS|FxiOS/i.test(ua);
}

export default function PwaManager() {
  const [online, setOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(INSTALL_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [showIosGuide, setShowIosGuide] = useState(false);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const onBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    if (!isStandaloneMode() && !dismissed && isIosSafari()) {
      setShowIosGuide(true);
    }

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, [dismissed]);

  async function handleInstall() {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    try {
      await deferredPrompt.userChoice;
    } finally {
      setDeferredPrompt(null);
    }
  }

  function dismissInstall() {
    setDismissed(true);
    setDeferredPrompt(null);
    setShowIosGuide(false);
    try {
      localStorage.setItem(INSTALL_DISMISSED_KEY, '1');
    } catch {}
  }

  const showInstallBanner = !isStandaloneMode() && !dismissed && (Boolean(deferredPrompt) || showIosGuide);

  return (
    <>
      {/* Slim Offline Status Banner */}
      <AnimatePresence>
        {!online && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            role="status"
            aria-live="polite"
            className="flex items-center justify-center gap-2 border-b border-accent bg-accent-light px-4 py-2 text-small-strong text-accent"
          >
            <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Offline — Showing saved Gate Pass &amp; cached bookings (read-only).</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Install HarvQ Banner (Android/Desktop prompt or iOS Safari guide) */}
      <AnimatePresence>
        {showInstallBanner && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed bottom-4 left-4 z-40 max-w-sm rounded-lg border-[1.5px] border-border-strong bg-surface p-3.5 shadow-card-hover"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary-light text-primary">
                  {deferredPrompt ? (
                    <Download className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Share className="h-4 w-4" aria-hidden="true" />
                  )}
                </span>
                <div>
                  <p className="text-p2-strong text-ink">Install HarvQ</p>
                  {deferredPrompt ? (
                    <p className="text-[12px] text-muted">
                      Access your QR Gate Pass offline at procurement yards.
                    </p>
                  ) : (
                    <p className="text-[12px] text-muted">
                      Tap <strong>Share</strong> in Safari, then <strong>Add to Home Screen</strong>.
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={dismissInstall}
                aria-label="Dismiss install banner"
                className="rounded p-1 text-muted hover:bg-surface-alt hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {deferredPrompt && (
              <button type="button" onClick={handleInstall} className="btn-primary mt-3 w-full py-2 text-small">
                Install App
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* SW Update Toast (registerType: 'prompt') */}
      <AnimatePresence>
        {needRefresh && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            role="status"
            aria-live="polite"
            className="fixed bottom-16 left-4 z-50 flex items-center gap-3 rounded-lg border-2 border-primary bg-surface px-4 py-3 shadow-card-hover"
          >
            <RefreshCw className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="text-p2 font-semibold text-ink">New version available</span>
            <button
              type="button"
              onClick={() => updateServiceWorker(true)}
              className="btn-primary px-3 py-1.5 text-small"
            >
              Reload
            </button>
            <button
              type="button"
              onClick={() => setNeedRefresh(false)}
              aria-label="Dismiss update notification"
              className="rounded p-1 text-muted hover:bg-surface-alt hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
