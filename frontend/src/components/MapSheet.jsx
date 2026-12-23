import { lazy, Suspense, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.jsx';
import { SkeletonCard } from './Skeleton.jsx';
import { tx } from '../i18n/runtime.js';

const CentreMap = lazy(() => import('../pages/CentreMap.jsx'));

/** The DPC map on top of the current screen, keeping bottom nav intact and preserving booking state. */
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
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('centreMap.navLabel')}
      className="animate-enter fixed inset-x-0 top-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-[35] overflow-y-auto bg-paper md:bottom-0 md:z-[60]"
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
    >
      <div className="sticky top-0 z-[1100] flex items-center justify-between gap-2 border-b border-border-strong bg-surface px-3 py-2">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border-strong bg-paper px-3 text-small-strong text-primary hover:bg-primary-light"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{tx('Back to Book Slot')}</span>
        </button>
        <p className="truncate text-p2-strong text-ink">{t('centreMap.navLabel')}</p>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('panel.close')}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-lg hover:bg-surface-alt"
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
