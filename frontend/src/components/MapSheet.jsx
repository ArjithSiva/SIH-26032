import { lazy, Suspense, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.jsx';
import { SkeletonCard } from './Skeleton.jsx';

const CentreMap = lazy(() => import('../pages/CentreMap.jsx'));

/** The DPC map on top of the current screen, so a half-finished booking is not lost. */
export default function MapSheet({ onClose }) {
  const { t } = useLanguage();
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={t('centreMap.navLabel')} className="animate-enter fixed inset-0 z-[60] overflow-y-auto bg-paper" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <div className="sticky top-0 z-[1100] flex items-center justify-between border-b border-border bg-surface px-4 py-2">
        <p className="text-p1-strong">{t('centreMap.navLabel')}</p>
        <button type="button" onClick={onClose} aria-label={t('panel.close')} className="grid h-11 w-11 place-items-center rounded hover:bg-surface-alt">
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <Suspense fallback={<div className="p-4"><SkeletonCard lines={4} /></div>}>
        <CentreMap />
      </Suspense>
    </div>,
    document.body
  );
}
