import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

const PWAContext = createContext(null);
const INSTALL_SNOOZE_KEY = 'harvq-install-snoozed-until';
const SW_RELOAD_GUARD_KEY = 'harvq-sw-reload-ts';
const SNOOZE_DAYS = 7;

export function detectStandalone() {
  if (typeof window === 'undefined') return false;
  return (
    Boolean(window.matchMedia?.('(display-mode: standalone)').matches) ||
    window.navigator?.standalone === true
  );
}

function isMapElement(target) {
  return Boolean(target?.closest?.('.leaflet-container'));
}

function isEditableElement(target) {
  return Boolean(target?.closest?.('input, textarea, select, [contenteditable="true"], [contenteditable=""]'));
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
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const swRegRef = useRef(null);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    // An installed app can stay open for days, so look for a new build on return and hourly.
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      swRegRef.current = registration;
      if (registration.waiting) setNeedRefresh(true);
      const check = () => { if (!document.hidden && navigator.onLine) registration.update().catch(() => {}); };
      document.addEventListener('visibilitychange', check);
      setInterval(check, 60 * 60 * 1000);
    },
  });

  // Apply standalone-only PWA locks (zoom, long-press callout, overscroll).
  // Regular mobile browser tabs are untouched.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('pwa-standalone', isStandalone);
    if (!isStandalone) return () => root.classList.remove('pwa-standalone');

    const onGesture = (e) => {
      if (isMapElement(e.target)) return;
      e.preventDefault();
    };
    const onTouchMove = (e) => {
      if (isMapElement(e.target)) return;
      if (e.touches.length > 1 || (typeof e.scale === 'number' && e.scale !== 1)) {
        e.preventDefault();
      }
    };
    let lastTouchEnd = 0;
    const onTouchEnd = (e) => {
      if (isMapElement(e.target) || isEditableElement(e.target)) return;
      const now = Date.now();
      if (now - lastTouchEnd <= 300 && e.touches.length === 0) {
        e.preventDefault();
      }
      lastTouchEnd = now;
    };

    // Android ignores -webkit-touch-callout, so the long-press menu is cancelled here.
    const onContextMenu = (e) => {
      if (isMapElement(e.target) || isEditableElement(e.target)) return;
      e.preventDefault();
    };
    const viewport = document.querySelector('meta[name="viewport"]');
    const browserViewport = viewport?.getAttribute('content');
    viewport?.setAttribute('content', `${browserViewport}, maximum-scale=1.0, user-scalable=no`);
    document.addEventListener('contextmenu', onContextMenu);

    document.addEventListener('gesturestart', onGesture, { passive: false });
    document.addEventListener('gesturechange', onGesture, { passive: false });
    document.addEventListener('gestureend', onGesture, { passive: false });
    document.addEventListener('touchmove', onTouchMove, { passive: false });
    document.addEventListener('touchend', onTouchEnd, { passive: false });

    return () => {
      root.classList.remove('pwa-standalone');
      if (browserViewport) viewport.setAttribute('content', browserViewport);
      document.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('gesturestart', onGesture);
      document.removeEventListener('gesturechange', onGesture);
      document.removeEventListener('gestureend', onGesture);
      document.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('touchend', onTouchEnd);
    };
  }, [isStandalone]);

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

  const checkForUpdates = useCallback(async () => {
    if (!navigator.onLine) return 'offline';
    setCheckingUpdate(true);
    try {
      await fetch('/sw.js', { cache: 'no-store' }).catch(() => null);
      const reg = swRegRef.current || (await navigator.serviceWorker?.getRegistration?.().catch(() => null));
      if (reg) {
        swRegRef.current = reg;
        await reg.update().catch(() => {});
        if (reg.waiting || reg.installing) {
          setNeedRefresh(true);
          return 'update-available';
        }
      }
      return needRefresh ? 'update-available' : 'up-to-date';
    } catch {
      return 'error';
    } finally {
      setCheckingUpdate(false);
    }
  }, [needRefresh, setNeedRefresh]);

  const reloadAppToUpdate = useCallback(async () => {
    // Guard against infinite reload loops (15s cooldown).
    try {
      const last = Number(sessionStorage.getItem(SW_RELOAD_GUARD_KEY) || 0);
      // Pulled again within 15s: reload the page without clearing caches again.
      if (Date.now() - last < 15000) {
        window.location.reload();
        return true;
      }
      sessionStorage.setItem(SW_RELOAD_GUARD_KEY, String(Date.now()));
    } catch {}

    const reg = swRegRef.current || (await navigator.serviceWorker?.getRegistration?.().catch(() => null));
    if (reg?.waiting) {
      updateServiceWorker(true);
      // If the new worker never takes over, reload anyway.
      setTimeout(() => window.location.reload(), 3000);
      return true;
    }

    // Fallback: clear runtime caches (never auth/localStorage) and reload cleanly.
    if (typeof caches !== 'undefined') {
      try {
        const names = await caches.keys();
        await Promise.all(
          names
            .filter((n) => n.startsWith('workbox-') || n.startsWith('harvq-api-'))
            .map((n) => caches.delete(n))
        );
      } catch {}
    }
    window.location.reload();
    return true;
  }, [updateServiceWorker]);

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
      checkingUpdate,
      checkForUpdates,
      reloadAppToUpdate,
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
      checkingUpdate,
      checkForUpdates,
      reloadAppToUpdate,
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
      checkingUpdate: false,
      checkForUpdates: async () => 'up-to-date',
      reloadAppToUpdate: async () => false,
    };
  }
  return ctx;
}
