import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

const PWAContext = createContext(null);
const INSTALL_SNOOZE_KEY = 'harvq-install-snoozed-until';
const SNOOZE_DAYS = 7;

function detectStandalone() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

function detectPlatform() {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

export function PWAProvider({ children }) {
  const [online, setOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isStandalone, setIsStandalone] = useState(detectStandalone);
  const [platform] = useState(detectPlatform);
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [installModalOpen, setInstallModalOpen] = useState(false);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    // An installed app can stay open for days, so look for a new build on return and hourly.
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      const check = () => { if (!document.hidden && navigator.onLine) registration.update().catch(() => {}); };
      document.addEventListener('visibilitychange', check);
      setInterval(check, 60 * 60 * 1000);
    },
  });

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
      setInstallModalOpen(false);
    };

    const mql = window.matchMedia?.('(display-mode: standalone)');
    const onDisplayModeChange = (e) => setIsStandalone(Boolean(e.matches));

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    mql?.addEventListener?.('change', onDisplayModeChange);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
      mql?.removeEventListener?.('change', onDisplayModeChange);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt) return { outcome: 'unavailable' };
    deferredPrompt.prompt();
    try {
      const choice = await deferredPrompt.userChoice;
      return choice;
    } finally {
      setDeferredPrompt(null);
    }
  }, [deferredPrompt]);

  const openInstallModal = useCallback(() => {
    if (isStandalone) return;
    setInstallModalOpen(true);
  }, [isStandalone]);
  const closeInstallModal = useCallback(() => {
    setInstallModalOpen(false);
    try {
      const until = Date.now() + SNOOZE_DAYS * 24 * 60 * 60 * 1000;
      localStorage.setItem(INSTALL_SNOOZE_KEY, String(until));
    } catch {}
  }, []);

  const triggerInstall = useCallback(async () => {
    if (isStandalone) return;
    if (deferredPrompt) {
      await promptInstall();
      return;
    }
    setInstallModalOpen(true);
  }, [isStandalone, deferredPrompt, promptInstall]);

  const value = useMemo(
    () => ({
      online,
      isStandalone,
      platform,
      canPromptInstall: Boolean(deferredPrompt),
      installModalOpen,
      openInstallModal,
      closeInstallModal,
      promptInstall,
      triggerInstall,
      needRefresh,
      setNeedRefresh,
      updateServiceWorker,
    }),
    [
      online,
      isStandalone,
      platform,
      deferredPrompt,
      installModalOpen,
      openInstallModal,
      closeInstallModal,
      promptInstall,
      triggerInstall,
      needRefresh,
      setNeedRefresh,
      updateServiceWorker,
    ]
  );

  return <PWAContext.Provider value={value}>{children}</PWAContext.Provider>;
}

export function usePWA() {
  const ctx = useContext(PWAContext);
  if (!ctx) {
    return {
      online: true,
      isStandalone: false,
      platform: 'desktop',
      canPromptInstall: false,
      installModalOpen: false,
      openInstallModal: () => {},
      closeInstallModal: () => {},
      promptInstall: async () => ({ outcome: 'unavailable' }),
      triggerInstall: async () => {},
      needRefresh: false,
      setNeedRefresh: () => {},
      updateServiceWorker: () => {},
    };
  }
  return ctx;
}
