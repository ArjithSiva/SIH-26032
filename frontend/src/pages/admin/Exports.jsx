import { useEffect, useState } from 'react';
import api from '../../api/api.js';
import SearchableSelect from '../../components/SearchableSelect.jsx';
import ThemedDatePicker from '../../components/ThemedDatePicker.jsx';
import { DownloadButton } from '../../components/panel/ui.jsx';

export default function Exports({ t }) {
  const [districts, setDistricts] = useState([]);
  const [filters, setFilters] = useState({ district: '', from: '', to: '' });
  const set = (k) => (v) => setFilters((f) => ({ ...f, [k]: v }));
  useEffect(() => { api.get('/centres/districts').then(({ data }) => setDistricts(data)).catch(() => {}); }, []);

  const all = t('centreSchedules.allDistricts');
  const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));

  return (
    <div className="card max-w-xl space-y-4">
      <p className="text-p2 text-muted">{t('exports.note')}</p>
      <SearchableSelect label={t('register.location.district')} options={[all, ...districts]} value={filters.district || all} onChange={(v) => set('district')(v === all ? '' : v)} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="field-label">{t('panel.from')}</label>
          <ThemedDatePicker value={filters.from} onChange={set('from')} />
        </div>
        <div>
          <label className="field-label">{t('panel.to')}</label>
          <ThemedDatePicker value={filters.to} onChange={set('to')} />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {['bookings', 'payments', 'complaints'].map((type) => (
          <DownloadButton key={type} path={`/admin/export/${type}`} params={params} filename={`harvq-${type}.csv`} label={t(`exports.${type}`)} />
        ))}
      </div>
    </div>
  );
}
