import { useEffect, useState } from 'react';
import api from '../../api/api.js';
import ThemedNumberInput from '../../components/ThemedNumberInput.jsx';
import { Empty, StatTile } from '../../components/panel/ui.jsx';
import { tx } from '../../i18n/runtime.js';
import { useLanguage } from '../../context/LanguageContext.jsx';

export default function Today({ t, onOpen }) {
  useLanguage();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = () => {
      if (document.hidden) return;
      api.get('/officer/today')
        .then((res) => { if (active) { setData(res.data); setError(''); } })
        .catch(() => active && setError(t('panel.loadFailed')));
    };
    load();
    const timer = setInterval(load, 15000);
    return () => { active = false; clearInterval(timer); };
  }, [t]);

  const [stock, setStock] = useState(null);
  const [bags, setBags] = useState('');
  const [stockError, setStockError] = useState('');

  useEffect(() => {
    api.get('/officer/stock').then((res) => setStock(res.data)).catch(() => {});
  }, [data?.counts?.booked]);

  async function dispatch(e) {
    e.preventDefault();
    setStockError('');
    try {
      const res = await api.post('/officer/stock/dispatch', { bags: Number(bags) });
      setStock(res.data);
      setBags('');
    } catch (err) {
      setStockError(err.response?.data?.message || t('panel.saveFailed'));
    }
  }

  if (!data) return <Empty>{tx(error) || t('common.loading')}</Empty>;

  return (
    <div className="space-y-4">
      {error && <p className="text-p2 text-danger">{tx(error)}</p>}
      {data.closed && <p className="rounded border border-border-strong bg-accent-light px-4 py-3 text-p2-strong text-accent-dark">{t('today.closed')}</p>}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {['booked', 'arrived', 'waiting', 'done', 'absent'].map((k) => (
          <StatTile key={k} label={t(`today.count.${k}`)} value={data.counts[k]} onClick={() => onOpen('queue')} />
        ))}
      </div>

      {stock && (
        <div className="card">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-p1-strong">{t('stock.heading')}</h2>
            <span className="font-mono text-p2-strong">{stock.used} / {stock.capacity} {t('stock.bags')}</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-alt">
            <div className={`h-full ${stock.free === 0 ? 'bg-danger' : 'bg-primary'}`} style={{ width: `${Math.min(100, stock.capacity ? (stock.used / stock.capacity) * 100 : 100)}%` }} />
          </div>
          <p className="mt-1 text-small text-muted">{stock.free === 0 ? t('stock.full') : t('stock.free', { n: stock.free })}</p>
          <form onSubmit={dispatch} className="mt-3 flex flex-wrap items-end gap-2">
            <ThemedNumberInput label={t('stock.dispatchLabel')} min={1} max={stock.used || 1} step={10} value={bags} onChange={setBags} />
            <button type="submit" className="btn-outline" disabled={!Number(bags) || !stock.used}>{t('stock.dispatch')}</button>
          </form>
          {stockError && <p className="mt-2 text-small text-danger">{stockError}</p>}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="card">
          <h2 className="text-p1-strong">{t('today.nextUp')}</h2>
          {data.nextUp.length === 0 && <p className="mt-2 text-p2 text-muted">{t('today.nobodyWaiting')}</p>}
          <ol className="mt-2">
            {data.nextUp.map((b, i) => (
              <li key={b.token} className="flex items-baseline gap-3 border-b border-border py-2 last:border-0">
                <span className="font-mono text-p2-strong text-primary">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-p2-medium">{b.farmer}</span>
                  <span className="block break-all font-mono text-small text-muted">{b.token}</span>
                </span>
                <span className="text-small text-muted">{b.startTime}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="card">
          <h2 className="text-p1-strong">{t('today.slots')}</h2>
          {data.slots.length === 0 && <p className="mt-2 text-p2 text-muted">{t('today.noSlots')}</p>}
          <ul className="mt-2 space-y-2">
            {data.slots.map((s) => (
              <li key={s._id} className={`flex items-center gap-3 ${s.endTime <= data.now ? 'opacity-50' : ''}`}>
                <span className="w-24 shrink-0 font-mono text-small">{s.startTime}–{s.endTime}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-alt">
                  <span className="block h-full bg-primary" style={{ width: `${Math.min(100, (s.bookedCount / s.capacity) * 100)}%` }} />
                </span>
                <span className="w-12 shrink-0 text-right font-mono text-small">{s.bookedCount}/{s.capacity}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {data.latestNote && (
        <button type="button" onClick={() => onOpen('handover')} className="card block w-full text-left hover:border-primary">
          <p className="text-small-strong text-muted">{t('today.lastNote')} · {new Date(data.latestNote.createdAt).toLocaleString()}</p>
          <p className="mt-1 whitespace-pre-wrap text-p2">{data.latestNote.text}</p>
        </button>
      )}
    </div>
  );
}
