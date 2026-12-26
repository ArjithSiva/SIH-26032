import { useEffect, useState } from 'react';
import api from '../../api/api.js';
import ThemedSelect from '../../components/ThemedSelect.jsx';
import ThemedDatePicker from '../../components/ThemedDatePicker.jsx';
import { DownloadButton, Empty } from '../../components/panel/ui.jsx';
import { tx } from '../../i18n/runtime.js';
import { useLanguage } from '../../context/LanguageContext.jsx';
import AppInput from '../../components/AppInput.jsx';

const AREAS = ['auth', 'queue', 'procurement', 'payment', 'complaint', 'centre', 'rate', 'staff', 'announcement', 'export', 'system'];

export default function AuditLog({ t }) {
  useLanguage();
  const [filters, setFilters] = useState({ area: '', role: '', q: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], total: 0, pages: 1 });
  const [error, setError] = useState('');
  const set = (k) => (v) => {
    setFilters((f) => ({ ...f, [k]: v }));
    setPage(1);
  };
  const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
  const query = JSON.stringify(params);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      api.get('/audit', { params: { ...JSON.parse(query), page } })
        .then((res) => { if (active) { setData(res.data); setError(''); } })
        .catch(() => active && setError(t('panel.loadFailed')));
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [query, page, t]);

  const areaOptions = [{ value: '', label: t('audit.allActions') }, ...AREAS.map((a) => ({ value: a, label: t(`audit.area.${a}`) }))];
  const roleOptions = [
    { value: '', label: t('audit.everyone') },
    { value: 'admin', label: t('audit.role.admin') },
    { value: 'officer', label: t('audit.role.officer') },
  ];

  return (
    <div>
      <div className="card grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <ThemedSelect ariaLabel={t('audit.allActions')} options={areaOptions} value={filters.area} onChange={set('area')} />
        <ThemedSelect ariaLabel={t('audit.everyone')} options={roleOptions} value={filters.role} onChange={set('role')} />
        <AppInput className="field-input" placeholder={t('audit.search')} value={filters.q} onChange={(e) => set('q')(e.target.value)} />
        <ThemedDatePicker ariaLabel={t('panel.from')} placeholder={t('panel.from')} value={filters.from} onChange={set('from')} />
        <ThemedDatePicker ariaLabel={t('panel.to')} placeholder={t('panel.to')} value={filters.to} onChange={set('to')} />
        <DownloadButton path="/audit/export" params={params} filename="harvq-audit-log.csv" label={t('panel.downloadCsv')} />
      </div>

      {error && <p className="mt-3 text-p2 text-danger">{tx(error)}</p>}
      <p className="mt-3 text-small text-muted">{data.total} {t('audit.entries')}</p>

      <ul className="mt-2 space-y-2">
        {data.items.length === 0 && <li><Empty>{t('audit.none')}</Empty></li>}
        {data.items.map((e) => (
          <li key={e._id} className="card !p-4">
            <p className={`text-p2-medium ${e.action === 'auth.login_failed' ? 'text-danger' : ''}`}>{e.summary || e.action}</p>
            <p className="mt-0.5 break-words text-small text-muted">
              {new Date(e.createdAt).toLocaleString()} · {e.actorName} ({t(`audit.role.${e.actorRole}`)})
            </p>
          </li>
        ))}
      </ul>

      {data.pages > 1 && (
        <div className="mt-4 flex items-center justify-between gap-3">
          <button type="button" className="btn-outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t('panel.previous')}</button>
          <span className="text-small text-muted">{page} / {data.pages}</span>
          <button type="button" className="btn-outline" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>{t('panel.next')}</button>
        </div>
      )}
    </div>
  );
}
