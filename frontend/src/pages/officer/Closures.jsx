import { useEffect, useState } from 'react';
import api from '../../api/api.js';
import ThemedDatePicker from '../../components/ThemedDatePicker.jsx';
import { Empty, localISO } from '../../components/panel/ui.jsx';
import { tx } from '../../i18n/runtime.js';
import { useLanguage } from '../../context/LanguageContext.jsx';
import AppInput from '../../components/AppInput.jsx';

export default function Closures({ t }) {
  useLanguage();
  const [items, setItems] = useState([]);
  const [date, setDate] = useState('');
  const [reason, setReason] = useState('');
  const [affected, setAffected] = useState(0);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => api.get('/officer/closures').then(({ data }) => setItems(data)).catch(() => setError(t('panel.loadFailed')));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function close(confirm) {
    setError('');
    setMessage('');
    setBusy(true);
    try {
      const { data } = await api.post('/officer/closures', { date, reason, confirm });
      setMessage(t('closures.done', { n: data.cancelled }));
      setDate('');
      setReason('');
      setAffected(0);
      load();
    } catch (err) {
      const body = err.response?.data;
      if (body?.affected) setAffected(body.affected);
      else setError(body?.message || t('panel.saveFailed'));
    } finally {
      setBusy(false);
    }
  }

  async function reopen(day) {
    await api.delete(`/officer/closures/${day}`).catch(() => setError(t('panel.saveFailed')));
    load();
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <form className="card space-y-3 self-start" onSubmit={(e) => { e.preventDefault(); close(false); }}>
        <p className="text-p2 text-muted">{t('closures.note')}</p>
        <ThemedDatePicker value={date} min={localISO()} onChange={(v) => { setDate(v); setAffected(0); }} />
        <AppInput required maxLength={160} className="field-input" placeholder={t('closures.reason')} value={reason} onChange={(e) => setReason(e.target.value)} />
        {error && <p className="text-p2 text-danger">{tx(error)}</p>}
        {message && <p className="text-p2 text-primary" role="status">{tx(message)}</p>}
        {affected > 0 ? (
          <div className="space-y-2 rounded border border-border-strong bg-accent-light p-3" role="alert">
            <p className="text-p2-strong text-accent-dark">{t('closures.warn', { n: affected })}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} className="btn bg-danger text-white" onClick={() => close(true)}>{t('closures.confirm')}</button>
              <button type="button" className="btn-outline" onClick={() => setAffected(0)}>{t('common.cancel')}</button>
            </div>
          </div>
        ) : (
          <button type="submit" disabled={!date || !reason.trim() || busy} className="btn-primary w-full">{t('closures.mark')}</button>
        )}
      </form>

      <div className="space-y-2">
        {items.length === 0 && <Empty>{t('closures.none')}</Empty>}
        {items.map((c) => (
          <div key={c.date} className="card flex items-center justify-between gap-3 !p-4">
            <div className="min-w-0">
              <p className="font-mono text-p2-strong">{c.date}</p>
              <p className="text-small text-muted">{c.reason}</p>
            </div>
            <button type="button" className="btn-outline text-small" onClick={() => reopen(c.date)}>{t('closures.reopen')}</button>
          </div>
        ))}
      </div>
    </div>
  );
}
