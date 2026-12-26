import { lazy, Suspense, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.jsx';
import { SkeletonCard } from './Skeleton.jsx';

const CentreMap = lazy(() => import('../pages/CentreMap.jsx'));

/**
 * The DPC map below the sticky top Navbar (mobile) or as a full sheet (desktop),
 * keeping mobile bottom nav intact and auto-closing when the user switches tabs/routes.
 */
export default function MapSheet({ onClose }) {
  const { t } = useLanguage();
  const { pathname, search } = useLocation();
  const initialRoute = useRef(`${pathname}${search}`);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    const onBottomNavClick = (e) => {
      if (e.target.closest?.('nav[aria-label] a')) onClose();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('click', onBottomNavClick, true);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('click', onBottomNavClick, true);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  useEffect(() => {
    if (`${pathname}${search}` !== initialRoute.current) onClose();
  }, [pathname, search, onClose]);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('centreMap.navLabel')}
      className="animate-enter fixed inset-x-0 top-[calc(3.5rem+env(safe-area-inset-top))] bottom-[calc(4rem+env(safe-area-inset-bottom))] z-[25] overflow-y-auto overflow-x-hidden bg-paper md:top-0 md:bottom-0 md:z-[60]"
    >
      <div className="sticky top-0 z-[1100] flex items-center justify-between gap-2 border-b border-border-strong bg-surface px-4 py-1.5">
        <p className="truncate text-p2-strong text-ink">{t('centreMap.navLabel')}</p>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('panel.close')}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-ink hover:bg-surface-alt"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <Suspense fallback={<div className="p-4"><SkeletonCard lines={4} /></div>}>
        <CentreMap embedded />
      </Suspense>
    </div>,
    document.body
  );
}
