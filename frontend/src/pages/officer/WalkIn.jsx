import { useEffect, useState } from 'react';
import api from '../../api/api.js';
import ThemedSelect from '../../components/ThemedSelect.jsx';
import ThemedNumberInput from '../../components/ThemedNumberInput.jsx';
import { Empty } from '../../components/panel/ui.jsx';
import { tx } from '../../i18n/runtime.js';
import { useLanguage } from '../../context/LanguageContext.jsx';
import AppInput from '../../components/AppInput.jsx';

export default function WalkIn({ t }) {
  useLanguage();
  const blank = { name: '', mobileNumber: '', crop: '', quantity: '', slotId: '' };
  const [form, setForm] = useState(blank);
  const [day, setDay] = useState(null);
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const load = () => api.get('/officer/today').then(({ data }) => setDay(data)).catch(() => setError(t('panel.loadFailed')));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!day) return <Empty>{tx(error) || t('common.loading')}</Empty>;
  const slots = day.slots.filter((s) => s.endTime > day.now && !s.isClosed && s.bookedCount < s.capacity);
  const ready = form.name.trim() && form.mobileNumber.length === 10 && form.crop && Number(form.quantity) > 0 && form.slotId;

  async function issue(e) {
    e.preventDefault();
    setError('');
    setToken('');
    setBusy(true);
    try {
      const { data } = await api.post('/officer/walk-in', { ...form, quantity: Number(form.quantity) });
      setToken(data.token);
      setForm(blank);
      load();
    } catch (err) {
      setError(err.response?.data?.message || t('panel.saveFailed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-xl space-y-4">
      {token && (
        <div className="card border-primary bg-primary-light" role="status">
          <p className="text-small-strong text-muted">{t('walkIn.issued')}</p>
          <p className="break-all font-mono text-h3 text-primary">{token}</p>
        </div>
      )}
      {slots.length === 0 ? (
        <Empty>{day.closed ? t('today.closed') : t('walkIn.noSlots')}</Empty>
      ) : (
        <form onSubmit={issue} className="card space-y-3">
          <p className="text-p2 text-muted">{t('walkIn.note')}</p>
          <AppInput required className="field-input" placeholder={t('walkIn.name')} value={form.name} onChange={(e) => set('name')(e.target.value)} />
          <AppInput required inputMode="numeric" className="field-input" placeholder={t('walkIn.mobile')} value={form.mobileNumber} onChange={(e) => set('mobileNumber')(e.target.value.replace(/\D/g, '').slice(0, 10))} />
          <ThemedSelect ariaLabel={t('officerDashboard.crop')} placeholder={t('walkIn.chooseCrop')} options={day.crops} value={form.crop} onChange={set('crop')} />
          <ThemedNumberInput value={form.quantity} onChange={set('quantity')} min={1} label={t('walkIn.bags')} />
          <ThemedSelect
            ariaLabel={t('common.slot')}
            placeholder={t('walkIn.chooseSlot')}
            options={slots.map((s) => ({ value: s._id, label: `${s.startTime}–${s.endTime} (${s.capacity - s.bookedCount} ${t('walkIn.free')})` }))}
            value={form.slotId}
            onChange={set('slotId')}
          />
          {error && <p className="text-p2 text-danger">{tx(error)}</p>}
          <button type="submit" disabled={!ready || busy} className="btn-primary w-full">{busy ? t('common.saving') : t('walkIn.issue')}</button>
        </form>
      )}
    </div>
  );
}
