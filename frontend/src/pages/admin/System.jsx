import { useEffect, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import api from '../../api/api.js';
import ThemedNumberInput from '../../components/ThemedNumberInput.jsx';
import { tx } from '../../i18n/runtime.js';
import { useLanguage } from '../../context/LanguageContext.jsx';

const SERVICES = ['database', 'groq', 'gemini', 'cloudinary', 'redis', 'email', 'bhashini', 'cron'];

export default function System({ t }) {
  useLanguage();
  const [health, setHealth] = useState(null);
  const [models, setModels] = useState([]);
  const [storage, setStorage] = useState(null);
  const [busy, setBusy] = useState('');
  const [confirmPurge, setConfirmPurge] = useState(false);
  const [error, setError] = useState('');
  const [minimum, setMinimum] = useState('1000');
  const [minimumDone, setMinimumDone] = useState('');

  const failed = () => setError(t('panel.loadFailed'));
  const loadModels = () => api.get('/system/ai-models').then(({ data }) => setModels(data.models)).catch(failed);
  useEffect(() => {
    api.get('/system/health').then(({ data }) => setHealth(data)).catch(failed);
    loadModels();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function run(name, work) {
    setBusy(name);
    setError('');
    try {
      await work();
    } catch (err) {
      setError(err.response?.data?.message || t('panel.saveFailed'));
    } finally {
      setBusy('');
    }
  }

  const refresh = () => run('models', async () => {
    await api.post('/system/ai-models/refresh');
    await loadModels();
  });
  const checkStorage = () => run('storage', async () => setStorage((await api.get('/system/storage')).data));
  const purge = () => run('storage', async () => {
    setStorage((await api.post('/system/storage/purge')).data);
    setConfirmPurge(false);
  });

  const saveMinimum = () => run('minimum', async () => {
    const { data } = await api.put('/system/inventory-minimum', { minimum: Number(minimum) });
    setMinimumDone(t('system.minStockDone', { n: data.raised }));
  });

  const isUp = (name) => {
    if (!health) return false;
    return name === 'groq' || name === 'gemini' ? health.aiKeys[name] > 0 : health[name];
  };

  return (
    <div className="space-y-4">
      {error && <p className="text-p2 text-danger">{tx(error)}</p>}

      <div className="card">
        <h2 className="text-p1-strong">{t('system.services')}</h2>
        {!health ? (
          <p className="mt-2 text-p2 text-muted">{t('common.loading')}</p>
        ) : (
          <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {SERVICES.map((name) => (
              <li key={name} className="text-p2">
                <div className="flex items-center gap-2">
                {isUp(name) ? <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" /> : <XCircle className="h-4 w-4 shrink-0 text-danger" aria-hidden="true" />}
                <span className="min-w-0 flex-1">{t(`system.service.${name}`)}</span>
                <span className="text-small text-muted">{isUp(name) ? t(name === 'database' ? 'system.connected' : 'system.configured') : t('system.missing')}</span>
                </div>
                {health.errors?.[name] && (
                  <p className={`ml-6 break-words text-small ${health.errors[name].resolved ? 'text-muted' : 'text-danger'}`}>
                    {t(health.errors[name].resolved ? 'system.pastError' : 'system.lastError', { at: new Date(health.errors[name].at).toLocaleString() })} {tx(health.errors[name].message)}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-p1-strong">{t('system.models')} ({models.length})</h2>
          <button type="button" className="btn-outline" disabled={busy === 'models'} onClick={refresh}>
            {busy === 'models' ? t('common.loading') : t('system.refresh')}
          </button>
        </div>
        {models.length === 0 && <p className="mt-2 text-p2 text-muted">{t('system.noModels')}</p>}
        <ul className="mt-2 max-h-80 overflow-y-auto">
          {models.map((m) => (
            <li key={m._id} className="flex items-baseline justify-between gap-3 border-b border-border py-2 last:border-0">
              <span className="min-w-0 break-all font-mono text-small">{m.modelId || m.name}</span>
              <span className="shrink-0 text-small text-muted">{m.provider}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="card">
        <h2 className="text-p1-strong">{t('system.minStock')}</h2>
        <p className="mt-1 text-p2 text-muted">{t('system.minStockNote')}</p>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <ThemedNumberInput min={0} step={100} value={minimum} onChange={setMinimum} />
          <button type="button" className="btn-outline" disabled={busy === 'minimum' || !minimum} onClick={saveMinimum}>{t('common.save')}</button>
        </div>
        {minimumDone && <p className="mt-2 text-p2 text-success">{minimumDone}</p>}
      </div>

      <div className="card">
        <h2 className="text-p1-strong">{t('system.storage')}</h2>
        <p className="mt-1 text-p2 text-muted">{t('system.storageNote')}</p>
        {storage && (
          <p className="mt-2 text-p2">
            {!storage.configured
              ? t('system.storageOff')
              : storage.dryRun
                ? t('system.storageFound', { n: storage.expired, mb: (storage.bytes / 1048576).toFixed(1) })
                : t('system.storageDeleted', { n: storage.deleted })}
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="btn-outline" disabled={busy === 'storage'} onClick={checkStorage}>{t('system.check')}</button>
          {storage?.dryRun && storage.expired > 0 && !confirmPurge && (
            <button type="button" className="btn-outline text-danger" onClick={() => setConfirmPurge(true)}>{t('system.deleteOld')}</button>
          )}
          {confirmPurge && (
            <button type="button" className="btn bg-danger text-white" disabled={busy === 'storage'} onClick={purge}>{t('system.confirmDelete', { n: storage.expired })}</button>
          )}
        </div>
      </div>
    </div>
  );
}
