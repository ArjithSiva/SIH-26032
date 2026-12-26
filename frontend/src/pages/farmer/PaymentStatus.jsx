import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import { SkeletonGrid, SkeletonCard } from '../../components/Skeleton.jsx';
import { CountUp } from '../../components/reactbits/index.js';
import { tx } from '../../i18n/runtime.js';

export default function PaymentStatus() {
  const { session } = useAuth();
  const { t } = useLanguage();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .get(`/bookings/farmer/${session.profile._id}`)
      .then(({ data }) => {
        if (active && Array.isArray(data)) {
          setBookings(data.filter((b) => b.paymentStatus && b.paymentStatus !== 'not_applicable'));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [session.profile._id]);

  const pending = bookings.filter((b) => b.paymentStatus !== 'completed' && !['absent', 'cancelled'].includes(b.queueStatus));
  const completed = bookings.filter((b) => b.paymentStatus === 'completed');
  const pendingAmt = pending.reduce((sum, b) => sum + (Number(b.estimatedValue) || 0), 0);
  const paidAmt = completed.reduce((sum, b) => sum + (Number(b.paidAmount || b.estimatedValue) || 0), 0);

  return (
    <div className="mx-auto max-w-5xl px-5 py-8 md:py-10">
      <div className="border-b border-border pb-5">
        <p className="text-[12px] font-bold uppercase tracking-wider text-accent">{tx("DBT Settlements")}</p>
        <h1 className="mt-1 text-h1">{t('paymentStatus.title')}</h1>
        <p className="mt-1 text-p2 text-muted">{t('paymentStatus.subtitle')}</p>
      </div>

      {/* KPI Strip */}
      <div className="mt-6">
        {loading ? (
          <SkeletonGrid count={3} className="grid grid-cols-1 gap-4 sm:grid-cols-3" />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="card min-w-0">
              <p className="text-small-strong uppercase text-muted">{t('paymentStatus.totalPending')}</p>
              <p className="mt-1.5 break-words font-mono text-[20px] font-bold tabular-nums text-accent sm:text-[22px]"><CountUp to={pendingAmt} prefix="₹" /></p>
              <p className="mt-1 text-small text-muted">{tx("{p0} booking(s)", { p0: pending.length })}</p>
            </div>
            <div className="card min-w-0">
              <p className="text-small-strong uppercase text-muted">{t('paymentStatus.totalPaid')}</p>
              <p className="mt-1.5 break-words font-mono text-[20px] font-bold tabular-nums text-primary sm:text-[22px]"><CountUp to={paidAmt} prefix="₹" /></p>
              <p className="mt-1 text-small text-muted">{tx("{p0} booking(s)", { p0: completed.length })}</p>
            </div>
            <div className="card min-w-0">
              <p className="text-small-strong uppercase text-muted">{tx("Total Records")}</p>
              <p className="mt-1.5 font-mono text-[24px] font-bold tabular-nums text-ink sm:text-[26px]"><CountUp to={bookings.length} /></p>
            </div>
          </div>
        )}
      </div>

      {loading && (
        <div className="mt-6 space-y-3">
          <SkeletonCard lines={2} />
        </div>
      )}

      {!loading && bookings.length === 0 && (
        <div className="card mt-6 border-2 border-dashed border-border-strong bg-surface-alt/40 p-8 text-center">
          <p className="text-p1-strong text-ink">{t('paymentStatus.empty')}</p>
        </div>
      )}

      {!loading && pending.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-p2-strong uppercase tracking-wider text-muted">{t('paymentStatus.pendingHeading')}</h2>
          <div className="card overflow-hidden p-0">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-p2">
                <thead>
                  <tr className="border-b border-border bg-surface-alt/70 text-[12px] font-bold text-muted">
                    <th className="px-4 py-2.5">{tx("Token")}</th>
                    <th className="px-4 py-2.5">{tx("Centre & Crop")}</th>
                    <th className="px-4 py-2.5">{tx("Est. Date")}</th>
                    <th className="px-4 py-2.5 text-right">{tx("Est. Amount")}</th>
                    <th className="px-4 py-2.5 text-right">{tx("Status")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {pending.map((b) => (
                    <tr key={b._id} className="hover:bg-paper">
                      <td className="px-4 py-3 font-mono text-small-strong text-primary">
                        <Link to={`/farmer/track/${b.token}`} className="hover:opacity-80">{b.token}</Link>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-ink">{tx(b.centre?.name)}</div>
                        <div className="text-small text-muted">{tx(b.crop) || '—'}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-small text-muted">{b.estimatedPaymentDate || '—'}</td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-ink">
                        {b.estimatedValue ? `₹${Number(b.estimatedValue).toLocaleString('en-IN')}` : '—'}
                      </td>
                      <td className="px-4 py-3 text-right"><StatusBadge status={b.paymentStatus} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {!loading && completed.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-p2-strong uppercase tracking-wider text-muted">{t('paymentStatus.historyHeading')}</h2>
          <div className="card overflow-hidden p-0">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-p2">
                <thead>
                  <tr className="border-b border-border bg-surface-alt/70 text-[12px] font-bold text-muted">
                    <th className="px-4 py-2.5">{tx("Token")}</th>
                    <th className="px-4 py-2.5">{tx("Centre & Crop")}</th>
                    <th className="px-4 py-2.5">{tx("Paid On")}</th>
                    <th className="px-4 py-2.5 text-right">{tx("Amount Paid")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {completed.map((b) => (
                    <tr key={b._id} className="hover:bg-paper">
                      <td className="px-4 py-3 font-mono text-small-strong text-primary">
                        <Link to={`/farmer/track/${b.token}`} className="hover:opacity-80">{b.token}</Link>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-ink">{tx(b.centre?.name)}</div>
                        <div className="text-small text-muted">{tx(b.crop) || '—'}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-small text-muted">
                        {b.paidAt ? new Date(b.paidAt).toLocaleDateString('en-IN') : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-primary">
                        ₹{Number(b.paidAmount || b.estimatedValue || 0).toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
