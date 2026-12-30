import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import BookTabs from '../../components/BookTabs.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import SpeakButton from '../../components/SpeakButton.jsx';
import { SkeletonGrid, SkeletonCard } from '../../components/Skeleton.jsx';
import { CountUp } from '../../components/reactbits/index.js';
import { buildBookingSpeech } from '../../utils/speechText.js';
import { tx } from '../../i18n/runtime.js';

const ACTIVE_STATUSES = ['waiting', 'processing'];

export default function MyBookings() {
  const { session } = useAuth();
  const { t } = useLanguage();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .get(`/bookings/farmer/${session.profile._id}`)
      .then(({ data }) => {
        if (active && Array.isArray(data)) setBookings(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [session.profile._id]);

  const { active, past, completedCount, totalEstValue } = useMemo(() => {
    const activeList = bookings.filter((b) => ACTIVE_STATUSES.includes(b.queueStatus));
    const pastList = bookings.filter((b) => !ACTIVE_STATUSES.includes(b.queueStatus));
    const completed = bookings.filter((b) => b.queueStatus === 'completed').length;
    const est = bookings
      .filter((b) => !['cancelled', 'absent'].includes(b.queueStatus))
      .reduce((sum, b) => sum + (Number(b.estimatedValue) || 0), 0);
    return { active: activeList, past: pastList, completedCount: completed, totalEstValue: est };
  }, [bookings]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-5 sm:px-5 md:py-10">
      <BookTabs />
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-wider text-accent">{tx("Procurement Queue")}</p>
          <h1 className="mt-1 text-h1">{t('farmerDashboard.title')}</h1>
        </div>
        <Link to="/farmer/book" className="btn-primary">{t('farmerDashboard.newBooking')}</Link>
      </div>

      {/* KPI Strip */}
      <div className="mt-6">
        {loading ? (
          <SkeletonGrid count={3} className="grid grid-cols-1 gap-4 sm:grid-cols-3" />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="card min-w-0">
              <p className="text-small-strong uppercase text-muted">{tx("Active Tokens")}</p>
              <p className="mt-1.5 font-mono text-[24px] font-bold tabular-nums text-primary sm:text-[26px]"><CountUp to={active.length} /></p>
            </div>
            <div className="card min-w-0">
              <p className="text-small-strong uppercase text-muted">{tx("Completed Deliveries")}</p>
              <p className="mt-1.5 font-mono text-[24px] font-bold tabular-nums text-ink sm:text-[26px]"><CountUp to={completedCount} /></p>
            </div>
            <div className="card min-w-0">
              <p className="text-small-strong uppercase text-muted">{tx("Total Est. Value")}</p>
              <p className="mt-1.5 break-words font-mono text-[20px] font-bold tabular-nums text-primary sm:text-[22px]"><CountUp to={totalEstValue} prefix="₹" /></p>
            </div>
          </div>
        )}
      </div>

      {loading && (
        <div className="mt-6 space-y-3">
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </div>
      )}

      {!loading && bookings.length === 0 && (
        <div className="card mt-6 border-2 border-dashed border-border-strong bg-surface-alt/40 p-8 text-center">
          <p className="text-p1-strong text-ink">{t('farmerDashboard.empty')}</p>
          <Link to="/farmer/book" className="btn-primary mt-4 inline-flex">{t('farmerDashboard.newBooking')}</Link>
        </div>
      )}

      {!loading && active.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-p2-strong uppercase tracking-wider text-muted">{t('myBookings.currentHeading')}</h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {active.map((b) => <BookingCard key={b._id} booking={b} />)}
          </div>
        </section>
      )}

      {!loading && past.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-p2-strong uppercase tracking-wider text-muted">{t('myBookings.historyHeading')}</h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {past.map((b) => <BookingCard key={b._id} booking={b} />)}
          </div>
        </section>
      )}
    </div>
  );
}

function BookingCard({ booking: b }) {
  const { lang } = useLanguage();
  return (
    <Link
      to={`/farmer/track/${b.token}`}
      className="card card-hover block min-w-0"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate font-mono text-p2-strong text-primary">{b.token}</p>
          <p className="mt-1 break-words text-p2 font-semibold text-ink">{tx(b.centre?.name) || tx("TNCSC DPC")}</p>
          <p className="mt-0.5 font-mono text-small text-muted">
            {b.date} · {b.startTime}–{b.endTime}
          </p>
          {b.crop && (
            <p className="mt-2 inline-block rounded bg-surface-alt px-2 py-0.5 text-[12px] font-semibold text-ink">
              {tx(b.crop)} · {b.quantity ?? b.plannedQuantity ?? '—'} {b.unit || tx("bag")}
              {(b.quantity ?? b.plannedQuantity) === 1 ? '' : 's'}
              {b.estimatedValue ? ` · ₹${Number(b.estimatedValue).toLocaleString('en-IN')}` : ''}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <StatusBadge status={b.queueStatus} booking={b} />
          <StatusBadge status={b.paymentStatus} />
        </div>
      </div>
      <div className="mt-3 flex min-w-0 justify-end border-t border-border pt-2.5">
        <SpeakButton
          ownerId={`booking-${b._id}`}
          text={buildBookingSpeech(b, { lang, tr: tx })}
          compact
          preventLink
        />
      </div>
    </Link>
  );
}
