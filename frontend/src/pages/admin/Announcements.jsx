import { useEffect, useState } from 'react';
import api from '../../api/api.js';
import SearchableSelect from '../../components/SearchableSelect.jsx';
import ThemedSelect from '../../components/ThemedSelect.jsx';
import ThemedDatePicker from '../../components/ThemedDatePicker.jsx';
import { Empty, localISO } from '../../components/panel/ui.jsx';
import { tx } from '../../i18n/runtime.js';
import { useLanguage } from '../../context/LanguageContext.jsx';
import AppInput from '../../components/AppInput.jsx';

export default function Announcements({ t }) {
  useLanguage();
  const blank = { title: '', body: '', audience: 'all', district: '', lastDay: localISO() };
  const [form, setForm] = useState(blank);
  const [items, setItems] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [error, setError] = useState('');
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const load = () => api.get('/announcements').then(({ data }) => setItems(data)).catch(() => setError(t('panel.loadFailed')));
  useEffect(() => {
    load();
    api.get('/centres/districts').then(({ data }) => setDistricts(data)).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function send(e) {
    e.preventDefault();
    setError('');
    try {
      await api.post('/announcements', form);
      setForm(blank);
      load();
    } catch (err) {
      setError(err.response?.data?.message || t('panel.saveFailed'));
    }
  }

  async function remove(id) {
    await api.delete(`/announcements/${id}`).catch(() => setError(t('panel.saveFailed')));
    load();
  }

  const audiences = ['all', 'farmer', 'officer'].map((v) => ({ value: v, label: t(`announce.audience.${v}`) }));
  const everywhere = t('announce.wholeState');

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <form onSubmit={send} className="card space-y-3 self-start">
        <AppInput required maxLength={120} className="field-input" placeholder={t('announce.title')} value={form.title} onChange={(e) => set('title')(e.target.value)} />
        <textarea rows={3} maxLength={500} className="field-input" placeholder={t('announce.body')} value={form.body} onChange={(e) => set('body')(e.target.value)} />
        <div>
          <label className="field-label">{t('announce.showTo')}</label>
          <ThemedSelect ariaLabel={t('announce.showTo')} options={audiences} value={form.audience} onChange={set('audience')} />
        </div>
        <SearchableSelect label={t('register.location.district')} options={[everywhere, ...districts]} value={form.district || everywhere} onChange={(v) => set('district')(v === everywhere ? '' : v)} />
        <div>
          <label className="field-label">{t('announce.lastDay')}</label>
          <ThemedDatePicker value={form.lastDay} min={localISO()} onChange={set('lastDay')} />
        </div>
        {error && <p className="text-p2 text-danger">{tx(error)}</p>}
        <button type="submit" className="btn-primary w-full">{t('announce.send')}</button>
      </form>

      <div className="space-y-3">
        {items.length === 0 && <Empty>{t('announce.none')}</Empty>}
        {items.map((a) => (
          <div key={a._id} className="card">
            <p className="font-semibold">{tx(a.title)}</p>
            {a.body && <p className="mt-1 text-p2">{tx(a.body)}</p>}
            <p className="mt-1 text-small text-muted">
              {t(`announce.audience.${a.audience}`)} · {tx(a.district) || everywhere} · {a.lastDay < localISO() ? t('announce.ended') : `${t('announce.until')} ${a.lastDay}`}
            </p>
            <button type="button" onClick={() => remove(a._id)} className="btn-outline mt-2 text-small text-danger">{t('panel.remove')}</button>
          </div>
        ))}
      </div>
    </div>
  );
}
