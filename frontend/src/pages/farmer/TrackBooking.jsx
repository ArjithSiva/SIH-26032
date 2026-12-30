import { useEffect, useRef, useState, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  Scale,
  ShieldCheck,
  PackageCheck,
  Landmark,
  Wallet,
  ArrowRightLeft,
  XCircle,
  Phone,
} from 'lucide-react';
import api from '../../api/api.js';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { usePWA } from '../../context/PWAContext.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import QRGatePass from '../../components/QRGatePass.jsx';
import MapButton from '../../components/MapButton.jsx';
import SpeakButton from '../../components/SpeakButton.jsx';
import { SkeletonCard } from '../../components/Skeleton.jsx';
import { useCall } from '../../context/CallContext.jsx';
import { loadOfflineGatePass } from '../../utils/offlineCache.js';
import { buildQueueSpeech } from '../../utils/speechText.js';
import { MotionDiv, sectionMotion } from '../../components/motion.js';
import { tx } from '../../i18n/runtime.js';

const PIPELINE = [
  'booked',
  'checked_in',
  'weighing',
  'quality_verification',
  'procurement_completed',
  'payment_processing',
  'payment_completed',
];

const STAGE_KEYS = {
  booked: 'trackBooking.stage.booked',
  checked_in: 'trackBooking.stage.checkedIn',
  weighing: 'trackBooking.stage.weighing',
  quality_verification: 'trackBooking.stage.qualityVerification',
  procurement_completed: 'trackBooking.stage.procurementCompleted',
  payment_processing: 'trackBooking.stage.paymentProcessing',
  payment_completed: 'trackBooking.stage.paymentCompleted',
};

const STAGE_ICONS = {
  booked: Clock,
  checked_in: CheckCircle2,
  weighing: Scale,
  quality_verification: ShieldCheck,
  procurement_completed: PackageCheck,
  payment_processing: Landmark,
  payment_completed: Wallet,
};

export default function TrackBooking() {
  const { token } = useParams();
  const { t, lang } = useLanguage();
  const { online } = usePWA();
  const { enabled: callsOn, startCall, activeId } = useCall();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [betterSlot, setBetterSlot] = useState(null);
  const [rescheduling, setRescheduling] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const etagRef = useRef(null);

  const load = useCallback(({ force = false } = {}) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const cached = loadOfflineGatePass(token);
      if (cached?.booking) {
        setError('');
        setData({
          booking: cached.booking,
          queue: { aheadCount: 0, estimatedWaitMinutes: 0, currentlyProcessing: null },
          estimatedPaymentDate: cached.booking.estimatedPaymentDate || null,
          offlineSnapshot: true,
        });
      }
      return;
    }
    const headers = !force && etagRef.current ? { 'If-None-Match': etagRef.current } : {};
    api
      .get(`/bookings/token/${token}`, {
        headers,
        validateStatus: (status) => (status >= 200 && status < 300) || status === 304,
      })
      .then((res) => {
        if (res.status === 304) return;
        const nextEtag = res.headers?.etag || res.headers?.ETag;
        if (nextEtag) etagRef.current = nextEtag;
        setError('');
        setData(res.data);
      })
      .catch(() => {
        const cached = loadOfflineGatePass(token);
        if (cached?.booking) {
          setError('');
          setData({
            booking: cached.booking,
            queue: { aheadCount: 0, estimatedWaitMinutes: 0, currentlyProcessing: null },
            estimatedPaymentDate: cached.booking.estimatedPaymentDate || null,
            offlineSnapshot: true,
          });
        } else {
          setError(t('trackBooking.error.notFound'));
        }
      });
  }, [token, t]);

  useEffect(() => {
    etagRef.current = null;
    load({ force: true });
    const tick = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      load();
    };
    const interval = setInterval(tick, 10000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') load();
    };
    const onOnline = () => load();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
    };
  }, [load]);

  useEffect(() => {
    if (!data || data.booking.queueStatus !== 'waiting' || data.booking.procurementStage !== 'booked') {
      setBetterSlot(null);
      return;
    }
    api
      .get('/slots', { params: { centreId: data.booking.centre._id, date: data.booking.date } })
      .then(({ data: slotData }) => {
        const current = slotData.slots.find((s) => s._id === data.booking.slot);
        const currentCount = current ? current.bookedCount : Infinity;
        const better = slotData.slots
          .filter((s) => s._id !== data.booking.slot && s.status === 'available' && s.bookedCount < currentCount)
          .sort((a, b) => a.bookedCount - b.bookedCount)[0];
        setBetterSlot(better || null);
      })
      .catch(() => setBetterSlot(null));
  }, [data]);

  async function handleReschedule() {
    if (!betterSlot) return;
    setRescheduling(true);
    try {
      await api.put(`/bookings/${data.booking._id}/reschedule`, { slotId: betterSlot._id });
      load();
    } catch (err) {
      setError(err.response?.data?.message || t('trackBooking.error.rescheduleFailed'));
    } finally {
      setRescheduling(false);
    }
  }

  async function handleCancel() {
    if (!window.confirm(t('trackBooking.cancelConfirm'))) return;
    setCancelling(true);
    try {
      await api.delete(`/bookings/${data.booking._id}/cancel`);
      load();
    } catch (err) {
      setError(err.response?.data?.message || t('trackBooking.error.cancelFailed'));
    } finally {
      setCancelling(false);
    }
  }

  if (error) {
    return (
      <div className="mx-auto max-w-4xl px-5 py-10">
        <div className="card border-danger bg-danger-light text-p2 font-semibold text-danger">{tx(error)}</div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-5 py-10">
        <SkeletonCard lines={4} />
        <SkeletonCard lines={3} />
      </div>
    );
  }

  const { booking, queue, estimatedPaymentDate } = data;
  const stageIndex = PIPELINE.indexOf(booking.procurementStage);

  return (
    <div className="mx-auto max-w-5xl px-5 py-8 md:py-10">

      {/* Tactile Option A Header Card */}
      <MotionDiv className="overflow-hidden rounded-lg border border-border-strong bg-surface shadow-card" {...sectionMotion}>
        <div className="flex flex-wrap items-center justify-between gap-3 bg-primary px-6 py-4 text-white">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-accent-light">{tx("Live Procurement Token")}</p>
            <h1 className="mt-0.5 font-mono text-[22px] font-bold tracking-wide text-white sm:text-[26px]">
              {booking.token}
            </h1>
          </div>
          <StatusBadge status={booking.queueStatus} booking={booking} />
        </div>

        <div className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <div>
              <p className="text-p1-strong text-ink">{tx(booking.centre?.name)}</p>
              <p className="font-mono text-small text-muted">
                {booking.date} · {booking.startTime}–{booking.endTime}
              </p>
            </div>
            <MapButton centre={booking.centre} label={t('common.viewOnMap')} />
          </div>

          {/* Live Queue Position Spotlight */}
          {booking.queueStatus === 'waiting' && !data.offlineSnapshot && (
            <div className="mt-5 space-y-3" aria-live="polite">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{tx("Live Queue Status")}</p>
                <SpeakButton
                  ownerId={`queue-${booking._id || booking.token}`}
                  text={buildQueueSpeech(booking, queue, { lang, tr: tx })}
                  label={tx('Listen')}
                  compact
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-border bg-primary-light/70 p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-primary">{tx("Farmers Ahead")}</p>
                <p className="mt-1 font-mono text-[28px] font-bold leading-none text-primary">
                  {queue.aheadCount}
                </p>
                <p className="mt-1 text-small text-ink">
                  {queue.aheadCount === 1 ? t('trackBooking.farmerAhead') : t('trackBooking.farmersAhead')}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-accent-light/70 p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-accent">{tx("Estimated Wait")}</p>
                <p className="mt-1 font-mono text-[28px] font-bold leading-none text-accent">
                  ~{queue.estimatedWaitMinutes}m
                </p>
                <p className="mt-1 text-small text-ink">{t('common.minutes')}</p>
              </div>
              <div className="rounded-lg border border-border bg-paper p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{tx("Now Serving")}</p>
                <p className="mt-1 truncate font-mono text-[15px] font-bold text-ink">
                  {queue.currentlyProcessing || tx("Starting soon")}
                </p>
                <p className="mt-1 text-small text-muted">{tx("Auto-refreshes every 10s")}</p>
              </div>
              </div>
            </div>
          )}

          {/* Switch to Shorter Queue Alert */}
          {betterSlot && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-accent-bright bg-accent-light p-4">
              <div className="flex items-start gap-2.5">
                <ArrowRightLeft className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
                <p className="text-p2 font-medium text-ink">
                  {t('trackBooking.betterSlotFound', {
                    start: betterSlot.startTime,
                    end: betterSlot.endTime,
                    count: betterSlot.bookedCount,
                  })}
                </p>
              </div>
              <button
                type="button"
                onClick={handleReschedule}
                disabled={rescheduling || !online}
                title={!online ? t('pwa.needsInternet') : undefined}
                className="btn-accent shrink-0 px-4 py-2 text-small disabled:opacity-60"
              >
                {!online ? t('pwa.needsInternet') : rescheduling ? t('trackBooking.switching') : t('trackBooking.switch')}
              </button>
            </div>
          )}

          {callsOn && online && ['waiting', 'processing'].includes(booking.queueStatus) && (
            <div className="mt-4 flex justify-end">
              <button type="button" disabled={Boolean(activeId)} onClick={() => startCall(booking._id, booking.centre?.name)} className="btn-outline inline-flex items-center gap-1.5 text-small disabled:opacity-60">
                <Phone className="h-4 w-4" aria-hidden="true" />
                <span>{tx('Call centre')}</span>
              </button>
            </div>
          )}

          {booking.queueStatus === 'waiting' && booking.procurementStage === 'booked' && (
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                disabled={cancelling || !online}
                title={!online ? t('pwa.needsInternet') : undefined}
                onClick={handleCancel}
                className="inline-flex items-center gap-1.5 rounded border-[1.5px] border-danger/40 bg-surface px-3.5 py-2 text-small font-bold text-danger transition-colors hover:bg-danger-light disabled:opacity-60"
              >
                <XCircle className="h-4 w-4" aria-hidden="true" />
                <span>{!online ? t('pwa.needsInternet') : cancelling ? t('trackBooking.cancelling') : t('trackBooking.cancelBooking')}</span>
              </button>
            </div>
          )}
        </div>
      </MotionDiv>

      {/* 2-Column Body: Timeline + Value/Payment Cards */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        {/* Left: Procurement Stage Stepper */}
        <div className="card">
          <h2 className="text-h3">{t('trackBooking.progressHeading')}</h2>
          <ol className="mt-5 space-y-1">
            {PIPELINE.map((stage, i) => {
              const Icon = STAGE_ICONS[stage] || Clock;
              const isDone = i < stageIndex;
              const isCurrent = i === stageIndex;
              return (
                <li key={stage} className="flex items-start gap-3.5">
                  <div className="flex flex-col items-center">
                    <span
                      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 transition-colors ${
                        isDone
                          ? 'border-primary bg-primary text-white'
                          : isCurrent
                          ? 'border-accent bg-accent-light text-accent'
                          : 'border-border-strong bg-paper text-muted'
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    {i < PIPELINE.length - 1 && (
                      <span className={`my-1 h-5 w-0.5 ${i < stageIndex ? 'bg-primary' : 'bg-border-strong'}`} />
                    )}
                  </div>
                  <div className="pt-1.5">
                    <p
                      className={`text-p2 ${
                        isCurrent
                          ? 'font-bold text-accent'
                          : isDone
                          ? 'font-semibold text-ink'
                          : 'text-muted'
                      }`}
                    >
                      {t(STAGE_KEYS[stage])}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        {/* Right: Crop Value + Payment Status */}
        <div className="space-y-5">
          {booking.crop && (
            <div className="card">
              <h2 className="text-small-strong uppercase tracking-wider text-muted">{t('trackBooking.valueHeading')}</h2>
              <p className="mt-2 text-p2 text-ink">
                <strong>{booking.quantity ?? booking.plannedQuantity ?? '—'} {booking.unit || ''}{(booking.quantity ?? booking.plannedQuantity) === 1 ? '' : 's'}</strong>{' '}
                {t('common.of')} <strong>{tx(booking.crop)}</strong> ×{' '}
                <span className="font-mono">₹{booking.officialRatePerUnit ?? '—'}/{booking.unit || t('qrGatePass.unitFallback')}</span>
              </p>
              <p className="mt-2 font-mono text-[28px] font-bold leading-none text-primary">
                {booking.estimatedValue ? `₹${Number(booking.estimatedValue).toLocaleString('en-IN')}` : t('trackBooking.pendingCheck')}
              </p>
              <p className="mt-2 text-small text-muted">{t('trackBooking.finalPaymentNote')}</p>
            </div>
          )}

          <div className="card">
            <h2 className="text-small-strong uppercase tracking-wider text-muted">{t('trackBooking.paymentHeading')}</h2>
            <div className="mt-3 flex items-center justify-between gap-2">
              <StatusBadge status={booking.paymentStatus} />
              {booking.paidAmount != null && (
                <span className="font-mono text-[22px] font-bold text-primary">
                  ₹{Number(booking.paidAmount).toLocaleString('en-IN')}
                </span>
              )}
            </div>
            {booking.paymentStatus !== 'completed' && estimatedPaymentDate && (
              <p className="mt-3 rounded border border-border bg-paper px-3 py-2 text-small font-medium text-muted">
                {t('paymentStatus.estimatedDate')}: <strong className="font-mono text-ink">{estimatedPaymentDate}</strong>
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Tactile Option A QR Gate Pass */}
      <div className="mt-6">
        <QRGatePass booking={booking} offlineSnapshot={Boolean(data.offlineSnapshot || !online)} />
      </div>
    </div>
  );
}
