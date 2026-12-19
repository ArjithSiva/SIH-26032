import { useEffect } from 'react';
import { CheckCircle2, Download, Monitor, RefreshCw, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { usePWA } from '../context/PWAContext.jsx';

export default function PwaManager() {
  const {
    online,
    isStandalone,
    platform,
    canPromptInstall,
    installModalOpen,
    closeInstallModal,
    promptInstall,
    needRefresh,
    setNeedRefresh,
    updateServiceWorker,
  } = usePWA();

  // Close install modal on Escape.
  useEffect(() => {
    if (!installModalOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') closeInstallModal();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [installModalOpen, closeInstallModal]);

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

      {/* SW Update Toast — positioned bottom-left, clear of the bottom-right notification bell on mobile */}
      <AnimatePresence>
        {needRefresh && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            role="status"
            aria-live="polite"
            className="fixed bottom-4 left-4 right-20 z-40 flex items-center justify-between gap-2.5 rounded-lg border-2 border-primary bg-surface px-3.5 py-2.5 shadow-card-hover sm:right-auto sm:max-w-md"
          >
            <div className="flex min-w-0 items-center gap-2">
              <RefreshCw className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span className="truncate text-p2 font-semibold text-ink">New version available</span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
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
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Cross-Platform Install Modal (Android / iOS Safari / Desktop) */}
      <AnimatePresence>
        {installModalOpen && (
          <>
            <motion.div
              key="pwa-modal-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeInstallModal}
              className="fixed inset-0 z-50 bg-ink/50"
              aria-hidden="true"
            />
            <motion.div
              key="pwa-modal-dialog"
              role="dialog"
              aria-modal="true"
              aria-label="Install HarvQ app"
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="fixed inset-x-4 top-1/2 z-[60] mx-auto max-w-md -translate-y-1/2 rounded-lg border-2 border-ink bg-surface p-5 shadow-card-hover"
            >
              <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary-light text-primary">
                    {platform === 'desktop' ? (
                      <Monitor className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <Smartphone className="h-5 w-5" aria-hidden="true" />
                    )}
                  </span>
                  <div>
                    <h2 className="text-h3 text-ink">Install HarvQ</h2>
                    <p className="text-[12px] text-muted">Offline QR Gate Pass &amp; faster yard access</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeInstallModal}
                  aria-label="Close install instructions"
                  className="rounded p-1.5 text-muted hover:bg-surface-alt hover:text-ink"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="mt-4 space-y-3 text-p2 text-ink">
                {isStandalone ? (
                  <div className="flex items-center gap-2.5 rounded-lg border border-primary/30 bg-primary-light p-3 text-primary">
                    <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <p className="font-semibold">HarvQ is already installed on this device.</p>
                  </div>
                ) : canPromptInstall ? (
                  <>
                    <p className="text-muted">
                      Install HarvQ directly to your {platform === 'desktop' ? 'computer' : 'home screen'} so your booked QR Gate Pass opens even without mobile internet.
                    </p>
                    <button
                      type="button"
                      onClick={async () => {
                        await promptInstall();
                        closeInstallModal();
                      }}
                      className="btn-primary w-full"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      <span>Install App Now</span>
                    </button>
                  </>
                ) : platform === 'ios' ? (
                  <div className="space-y-2.5">
                    <p className="font-semibold text-ink">On iPhone or iPad (Safari):</p>
                    <ol className="space-y-2 text-small text-muted">
                      <li className="flex items-start gap-2 rounded border border-border bg-paper p-2.5">
                        <span className="font-mono font-bold text-primary">1.</span>
                        <span>
                          Tap the <strong className="inline-flex items-center gap-1 text-ink"><Share className="inline h-3.5 w-3.5 text-primary" aria-hidden="true" /> Share</strong> button in Safari&apos;s toolbar.
                        </span>
                      </li>
                      <li className="flex items-start gap-2 rounded border border-border bg-paper p-2.5">
                        <span className="font-mono font-bold text-primary">2.</span>
                        <span>
                          Scroll down and select <strong className="text-ink">Add to Home Screen</strong>.
                        </span>
                      </li>
                      <li className="flex items-start gap-2 rounded border border-border bg-paper p-2.5">
                        <span className="font-mono font-bold text-primary">3.</span>
                        <span>
                          Tap <strong className="text-ink">Add</strong> in the top-right corner to install HarvQ.
                        </span>
                      </li>
                    </ol>
                  </div>
                ) : platform === 'android' ? (
                  <div className="space-y-2.5">
                    <p className="font-semibold text-ink">On Android (Chrome / Edge):</p>
                    <ol className="space-y-2 text-small text-muted">
                      <li className="flex items-start gap-2 rounded border border-border bg-paper p-2.5">
                        <span className="font-mono font-bold text-primary">1.</span>
                        <span>Tap the browser menu (three dots) in the top-right corner.</span>
                      </li>
                      <li className="flex items-start gap-2 rounded border border-border bg-paper p-2.5">
                        <span className="font-mono font-bold text-primary">2.</span>
                        <span>Select <strong className="text-ink">Install app</strong> or <strong className="text-ink">Add to Home screen</strong>.</span>
                      </li>
                    </ol>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <p className="font-semibold text-ink">On Desktop (Chrome / Edge / Safari):</p>
                    <ol className="space-y-2 text-small text-muted">
                      <li className="flex items-start gap-2 rounded border border-border bg-paper p-2.5">
                        <span className="font-mono font-bold text-primary">1.</span>
                        <span>Look for the <strong className="text-ink">Install HarvQ</strong> icon at the right end of your browser address bar.</span>
                      </li>
                      <li className="flex items-start gap-2 rounded border border-border bg-paper p-2.5">
                        <span className="font-mono font-bold text-primary">2.</span>
                        <span>Or open the browser menu and click <strong className="text-ink">Install HarvQ</strong> (or <strong className="text-ink">File → Add to Dock</strong> on macOS Safari).</span>
                      </li>
                    </ol>
                  </div>
                )}
              </div>

              <button type="button" onClick={closeInstallModal} className="btn-outline mt-4 w-full py-2 text-small">
                Close
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
