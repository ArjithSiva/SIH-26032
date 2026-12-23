import { useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import api from '../../api/api.js';
import ThemedDatePicker from '../../components/ThemedDatePicker.jsx';
import { DownloadButton, Empty, localISO } from '../../components/panel/ui.jsx';
import { tx } from '../../i18n/runtime.js';
import { useLanguage } from '../../context/LanguageContext.jsx';

export default function DaySheet({ t }) {
  useLanguage();
  const [date, setDate] = useState(localISO());
  const [sheet, setSheet] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!date) return;
    setSheet(null);
    setError('');
    api.get('/officer/day-sheet', { params: { date } }).then(({ data }) => setSheet(data)).catch(() => setError(t('panel.loadFailed')));
  }, [date, t]);

  return (
    <div>
      <div className="no-print flex flex-wrap items-start gap-2">
        <ThemedDatePicker value={date} onChange={setDate} className="w-52" />
        <button type="button" className="btn-outline min-h-[44px]" onClick={() => window.print()} disabled={!sheet?.bookings.length}>
          <Printer className="h-4 w-4" aria-hidden="true" />
          {t('daySheet.print')}
        </button>
        <DownloadButton path="/officer/day-sheet" params={{ date, format: 'csv' }} filename={`harvq-day-sheet-${date}.csv`} label={t('panel.downloadCsv')} />
      </div>

      {error && <p className="mt-3 text-p2 text-danger">{tx(error)}</p>}
      {sheet && (
        <div id="day-sheet" className="mt-4">
          <p className="text-p2-strong">{tx(sheet.centre.name)} ({sheet.centre.codePrefix}) · {sheet.date}</p>
          <p className="text-small text-muted">{sheet.bookings.length} {t('daySheet.farmers')}</p>
          {sheet.bookings.length === 0 ? (
            <div className="mt-3"><Empty>{t('officerDashboard.noBookings')}</Empty></div>
          ) : (
            <ul className="mt-3 overflow-hidden rounded border border-border-strong bg-surface">
              {sheet.bookings.map((b) => (
                <li key={b._id} className="flex break-inside-avoid gap-3 border-b border-border px-3 py-2 last:border-0">
                  <span className="w-7 shrink-0 font-mono text-p2-strong">{b.dailyQueueNumber}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-p2-medium">{b.farmer?.name} · {b.farmer?.mobileNumber}</span>
                    <span className="block break-all font-mono text-small text-muted">{b.token}</span>
                  </span>
                  <span className="shrink-0 text-right text-small">
                    <span className="block">{b.startTime}–{b.endTime}</span>
                    <span className="block text-muted">{b.quantity ?? b.plannedQuantity ?? '—'} · {t(`status.${b.queueStatus}`)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
