import useAppMode from '../../hooks/useAppMode.js';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import AnnouncementBanner from '../../components/AnnouncementBanner.jsx';
import NotificationCentre from '../../components/NotificationCentre.jsx';
import SpeakButton from '../../components/SpeakButton.jsx';
import { SkeletonGrid, SkeletonCard } from '../../components/Skeleton.jsx';
import { AnimatedContent, CountUp } from '../../components/reactbits/index.js';
import { buildBookingSpeech } from '../../utils/speechText.js';
import { tx } from '../../i18n/runtime.js';

const ACTIVE_STATUSES = ['waiting', 'processing'];

function ActionIcon({ name }) {
  const cls = 'h-5 w-5 text-primary';
  if (name === 'calendar') {
    return (
      <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18" />
      </svg>
    );
  }
  if (name === 'ticket') {
    return (
      <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
        <path d="M13 5v2M13 17v2M13 11v2" />
      </svg>
    );
  }
  if (name === 'wallet') {
    return (
      <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M20 7H4a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2Z" />
        <path d="M16 13h2" />
      </svg>
    );
  }
  if (name === 'map') {
    return (
      <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
        <circle cx="12" cy="10" r="3" />
      </svg>
    );
  }
  if (name === 'alert') {
    return (
      <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
        <path d="M12 9v4M12 17h.01" />
      </svg>
    );
  }
  return (
    <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M20 21a8 8 0 0 0-16 0" />
    </svg>
  );
}

const QUICK_ACTIONS = [
  { to: '/farmer/payments', title: 'Payments', subtitle: 'MSP payment status', icon: 'wallet' },
  { to: '/centres/map', title: 'DPC Map', subtitle: 'All centres, nearest first', icon: 'map' },
  { to: '/farmer/book', title: 'Book Slot', subtitle: 'Reserve next 30-day window', icon: 'calendar' },
  { to: '/farmer/bookings', title: 'My Bookings', subtitle: 'Tokens & live queue', icon: 'ticket' },
  { to: '/farmer/ai', title: 'Kisan AI & Voice', subtitle: 'MSP, moisture & voice help', icon: 'map' },
  { to: '/centres/schedules', title: 'DPC Schedules', subtitle: 'Pincode nearest & crop filter', icon: 'wallet' },
];

// Phones: DPC map and My bookings live inside Book slot.
const PHONE_ACTIONS = [
  { to: '/farmer/book', title: 'Book Slot', icon: 'calendar' },
  { to: '/farmer/payments', title: 'Payments', icon: 'wallet' },
  { to: '/farmer/ai', title: 'Kisan AI', icon: 'map' },
  { to: '/centres/schedules', title: 'Centres', icon: 'ticket' },
  { to: '/farmer/complaint', title: 'Report Issue', icon: 'alert' },
  { to: '/farmer/profile', title: 'Profile', icon: 'profile' },
];

export default function FarmerHome() {
  const { session } = useAuth();
  const { t, lang } = useLanguage();
  const appMode = useAppMode();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const farmerId = session?.profile?._id;

  useEffect(() => {
    if (!farmerId) {
      setLoading(false);
      return;
    }
    let active = true;
    api
      .get(`/bookings/farmer/${farmerId}`)
      .then(({ data }) => {
        if (active && Array.isArray(data)) setBookings(data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [farmerId]);

  const { activeBookings, nextBooking, pendingMspValue, totalPaid } = useMemo(() => {
    const activeList = bookings.filter((b) => ACTIVE_STATUSES.includes(b.queueStatus));
    const sortedNext = [...activeList].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const pendingVal = bookings
      .filter((b) => b.paymentStatus !== 'completed' && !['cancelled', 'absent'].includes(b.queueStatus))
      .reduce((sum, b) => sum + (Number(b.estimatedValue) || 0), 0);
    const paid = bookings
      .filter((b) => b.paymentStatus === 'completed')
      .reduce((sum, b) => sum + (Number(b.paidAmount || b.estimatedValue) || 0), 0);
    return {
      activeBookings: activeList,
      nextBooking: sortedNext[0] || null,
      pendingMspValue: pendingVal,
      totalPaid: paid,
    };
  }, [bookings]);

  const preferredCount = session?.profile?.preferredCentres?.length || 0;
  const locationText = [session?.profile?.village, session?.profile?.district].filter(Boolean).map((x) => tx(x)).join(', ');

  const gatePass = (
    loading ? (
            <SkeletonCard lines={4} />
          ) : nextBooking ? (
            <AnimatedContent>
              <div className="overflow-hidden rounded-lg border border-border-strong bg-surface shadow-card">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-primary px-5 py-3 text-white">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-accent-light">
                      {t('farmerHome.activePass')}
                    </p>
                    <p className="break-words text-p2-strong text-white">{tx(nextBooking.centre?.name) || tx("TNCSC DPC")}</p>
                  </div>
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <SpeakButton
                      ownerId={`home-pass-${nextBooking._id}`}
                      text={buildBookingSpeech(nextBooking, { lang, tr: tx })}
                      variant="onPrimary"
                      compact
                    />
                    <StatusBadge status={nextBooking.queueStatus} booking={nextBooking} />
                  </div>
                </div>
                <div className="p-5">
                  <div className="break-all rounded border border-border-strong bg-paper px-3 py-2.5 text-center font-mono text-[14px] font-semibold text-primary sm:break-normal sm:px-3.5 sm:text-[17px]">
                    {nextBooking.token}
                  </div>
                  <div className="my-4 -mx-5 border-t-2 border-dashed border-border-strong" />
                  <dl className="grid grid-cols-2 gap-y-2.5 text-p2 sm:grid-cols-3">
                    <div>
                      <dt className="text-small text-muted">{tx("Date & Slot")}</dt>
                      <dd className="font-mono font-semibold text-ink">
                        {nextBooking.date} · {nextBooking.startTime}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-small text-muted">{tx("Crop & Qty")}</dt>
                      <dd className="font-semibold text-ink">
                        {tx(nextBooking.crop) || '—'} ({nextBooking.plannedQuantity ?? '—'} {nextBooking.unit || tx("bags")})
                      </dd>
                    </div>
                    <div>
                      <dt className="text-small text-muted">{tx("Est. MSP")}</dt>
                      <dd className="font-mono font-bold text-primary">
                        {nextBooking.estimatedValue ? `₹${Number(nextBooking.estimatedValue).toLocaleString('en-IN')}` : '—'}
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-5 flex flex-wrap gap-2.5">
                    <Link to={`/farmer/track/${nextBooking.token}`} className="btn-primary">
                      {t('farmerHome.trackLive')} →
                    </Link>
                    <Link to="/farmer/bookings" className="btn-outline">
                      {t('farmerHome.viewAll')}
                    </Link>
                  </div>
                </div>
              </div>
            </AnimatedContent>
          ) : (
            <div className="card flex flex-col items-start justify-between gap-4 border-2 border-dashed border-border-strong bg-surface-alt/40 p-7 sm:flex-row sm:items-center">
              <div>
                <p className="text-[12px] font-bold uppercase tracking-wider text-accent">{tx("No Active Token")}</p>
                <h2 className="mt-1 text-h3">{tx("Ready to schedule your next harvest delivery?")}</h2>
                <p className="mt-1 text-p2 text-muted">
                  {tx("Pick a date up to 30 days ahead, see live official MSP rates, and get your QR gate pass instantly.")}
                </p>
              </div>
              <Link to="/farmer/book" className="btn-primary shrink-0">
                {tx("Book Your First Slot")}
              </Link>
            </div>
          )
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-5 md:py-10">
      <AnnouncementBanner audience="farmer" district={session?.profile?.district} />
      {/* Header Band */}
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-4 sm:flex-row sm:items-end md:pb-6">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-wider text-accent">
            {t('farmerHome.kicker')}{locationText ? ` · ${locationText}` : ''}
          </p>
          <h1 className="mt-1 text-h1">
            {t('farmerHome.welcome', { name: session?.profile?.name || '' })}
          </h1>
          <p className="mt-1 hidden text-p2 text-muted md:block">
            {tx("Manage your procurement slots, live queue tokens, and MSP payments in one place.")}
          </p>
        </div>
        <div className="hidden flex-wrap gap-2.5 md:flex">
          <Link to="/farmer/book" className="btn-primary">
            + {t('farmerHome.bookSlot')}
          </Link>
          {!appMode && (
            <Link to="/ivr" className="btn-outline">
              {t('nav.ivrDemo')}
            </Link>
          )}
        </div>
      </div>

      <div className="mt-4 md:hidden">{gatePass}</div>

      {/* Live 4-Column KPI Strip */}
      <section className="mt-4 md:mt-6" aria-label={tx("Account summary metrics")}>
        {loading ? (
          <SkeletonGrid count={4} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" />
        ) : (
          <div className="grid grid-cols-2 gap-2.5 md:gap-4 lg:grid-cols-4">
            <AnimatedContent delay={0} className="min-w-0">
              <div className="card h-full min-w-0 !p-3 md:!p-5">
                <p className="text-small-strong uppercase tracking-wide text-muted">{t('farmerHome.activeBookings')}</p>
                <p className="mt-2 font-mono text-[24px] font-bold leading-tight tabular-nums text-primary sm:text-[26px]">
                  <CountUp to={activeBookings.length} />
                </p>
                <p className="mt-1.5 text-small text-muted">{tx("{p0} total recorded", { p0: bookings.length })}</p>
              </div>
            </AnimatedContent>

            <AnimatedContent delay={0.05} className="min-w-0">
              <div className="card h-full min-w-0 !p-3 md:!p-5">
                <p className="text-small-strong uppercase tracking-wide text-muted">{tx("Next Slot")}</p>
                <p className="mt-2 break-words font-mono text-[17px] font-bold leading-tight tabular-nums text-ink sm:text-[18px]">
                  {nextBooking ? nextBooking.date : tx("None scheduled")}
                </p>
                <p className="mt-1.5 text-small text-muted">
                  {nextBooking ? `${nextBooking.startTime}–${nextBooking.endTime}` : tx("Book up to 30 days ahead")}
                </p>
              </div>
            </AnimatedContent>

            <AnimatedContent delay={0.1} className="min-w-0">
              <div className="card h-full min-w-0 !p-3 md:!p-5">
                <p className="text-small-strong uppercase tracking-wide text-muted">{t('farmerHome.estMsp')}</p>
                <p className="mt-2 break-words font-mono text-[20px] font-bold leading-tight tabular-nums text-primary sm:text-[22px]">
                  <CountUp to={pendingMspValue} prefix="₹" />
                </p>
                <p className="mt-1.5 text-small text-muted">{tx("₹{p0} paid to date", { p0: totalPaid.toLocaleString('en-IN') })}</p>
              </div>
            </AnimatedContent>

            <AnimatedContent delay={0.15} className="min-w-0">
              <div className="card h-full min-w-0 !p-3 md:!p-5">
                <p className="text-small-strong uppercase tracking-wide text-muted">{tx("Preferred Centres")}</p>
                <p className="mt-2 font-mono text-[24px] font-bold leading-tight tabular-nums text-ink sm:text-[26px]">
                  <CountUp to={preferredCount} />
                </p>
                <Link to="/centres/schedules" className="mt-1.5 inline-block text-small-strong text-primary no-underline transition-colors hover:text-primary-dark">
                  {tx("Browse schedules →")}
                </Link>
              </div>
            </AnimatedContent>
          </div>
        )}
      </section>

      {/* Main 2-Column Workspace */}
      <div className="mt-7 grid grid-cols-1 gap-6 lg:grid-cols-[1.35fr_0.95fr]">
        {/* Left: Active Gate Pass Spotlight + Recent Bookings */}
        <div className="min-w-0 space-y-6">
          <div className="hidden md:block">{gatePass}</div>

          {/* Recent Bookings Table */}
          {bookings.some((b) => b.queueStatus !== 'absent') && (
            <div className="card overflow-hidden p-0">
              <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
                <h2 className="text-p1-strong text-ink">{t('farmerHome.recentBookings')}</h2>
                <Link to="/farmer/bookings" className="text-small-strong text-primary font-semibold no-underline hover:opacity-80">
                  {t('farmerHome.viewAll')} →
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[460px] text-left text-p2">
                  <thead>
                    <tr className="border-b border-border bg-surface-alt/70 text-[12px] font-bold text-muted">
                      <th className="px-4 py-2.5">{tx("Token")}</th>
                      <th className="px-4 py-2.5">{tx("Centre")}</th>
                      <th className="px-4 py-2.5">{tx("Date")}</th>
                      <th className="px-4 py-2.5 text-right">{tx("Status")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {bookings.filter((b) => b.queueStatus !== 'absent').slice(0, 4).map((b) => (
                      <tr key={b._id} className="transition-colors hover:bg-paper">
                        <td className="px-4 py-3 font-mono text-small-strong text-primary">
                          <Link to={`/farmer/track/${b.token}`} className="hover:opacity-80">
                            {b.token}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-ink">{tx(b.centre?.name) || '—'}</td>
                        <td className="px-4 py-3 font-mono text-small text-muted">{b.date}</td>
                        <td className="px-4 py-3 text-right">
                          <StatusBadge status={b.queueStatus} booking={b} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Right: 2x2 Quick Actions + Support Links */}
        <div className="space-y-5">
          <div className="md:hidden">
            <h2 className="mb-2 text-p2-strong uppercase tracking-wider text-muted">{t('farmerHome.quickActions')}</h2>
            <div className="grid grid-cols-3 gap-2">
              {PHONE_ACTIONS.map((action) => (
                <Link key={action.to} to={action.to} className="card card-hover flex min-h-[76px] min-w-0 flex-col items-center justify-center gap-1.5 !p-2 text-center no-underline">
                  <ActionIcon name={action.icon} />
                  <span className="max-w-full break-words text-[12px] font-bold leading-tight text-ink">{t(`tabs.${action.title}`)}</span>
                </Link>
              ))}
            </div>
          </div>

          <div className="hidden md:block">
            <h2 className="mb-3 text-p2-strong uppercase tracking-wider text-muted">{t('farmerHome.quickActions')}</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {QUICK_ACTIONS.map((action) => (
                <Link
                  key={action.to}
                  to={action.to}
                  className="card card-hover flex flex-col gap-2.5 p-4"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-light">
                    <ActionIcon name={action.icon} />
                  </div>
                  <div>
                    <p className="text-p2-strong text-ink">{tx(action.title)}</p>
                    <p className="text-small text-muted">{tx(action.subtitle)}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          <div className="hidden gap-3 sm:grid-cols-2 md:grid">
            <Link to="/farmer/complaint" className="card card-hover flex items-center gap-3 p-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-light">
                <ActionIcon name="alert" />
              </div>
              <div>
                <p className="text-p2-strong text-ink">{tx("Report Issue")}</p>
                <p className="text-[11px] text-muted">{tx("File a complaint with photo")}</p>
              </div>
            </Link>
            <Link to="/farmer/profile" className="card card-hover flex items-center gap-3 p-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-light">
                <ActionIcon name="profile" />
              </div>
              <div>
                <p className="text-p2-strong text-ink">{tx("My Profile")}</p>
                <p className="text-[11px] text-muted">{tx("Personal, land & bank details")}</p>
              </div>
            </Link>
          </div>

          <NotificationCentre
            fetchUrl={`/notifications/farmer/${farmerId}`}
            clearUrl={`/notifications/farmer/${farmerId}`}
            showSpeak
          />
        </div>
      </div>
    </div>
  );
}
