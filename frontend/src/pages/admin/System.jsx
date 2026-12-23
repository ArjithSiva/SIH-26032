import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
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
  const [expandedErrors, setExpandedErrors] = useState({});

  const failed = () => setError(t('panel.loadFailed'));
  const loadHealth = () => api.get('/system/health').then(({ data }) => setHealth(data)).catch(failed);
  const loadModels = () => api.get('/system/ai-models').then(({ data }) => setModels(data.models)).catch(failed);
  useEffect(() => {
    loadHealth();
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
  const testService = (name) => run(`test:${name}`, async () => {
    try {
      await api.post(`/system/health/test/${name}`);
    } finally {
      await loadHealth();
    }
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
          <ul className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {SERVICES.map((name) => {
              const up = isUp(name);
              const errInfo = health.errors?.[name];
              const activeError = Boolean(errInfo && !errInfo.resolved);
              const isBillingErr = activeError && /403|free tier|billing/i.test(String(errInfo.message || ''));
              const isExpanded = Boolean(expandedErrors[name]);
              const statusText = !up
                ? (name === 'cron' ? tx('Not set — set CRON_SECRET on backend') : t('system.missing'))
                : activeError
                  ? (isBillingErr ? tx('Billing required') : tx('Degraded'))
                  : t(name === 'database' ? 'system.connected' : 'system.configured');
              const Icon = !up ? XCircle : activeError ? AlertTriangle : CheckCircle2;
              const iconColor = !up ? 'text-danger' : activeError ? 'text-accent' : 'text-success';

              return (
                <li key={name} className="min-w-0 text-p2">
                  <div className="flex items-center gap-2">
                    <Icon className={`h-4 w-4 shrink-0 ${iconColor}`} aria-hidden="true" />
                    <span className="min-w-0 flex-1 break-words">{t(`system.service.${name}`)}</span>
                    <span className={`shrink-0 text-right text-small ${!up ? 'text-danger' : activeError ? 'font-semibold text-accent' : 'text-muted'}`}>
                      {statusText}
                    </span>
                    {(name === 'gemini' || name === 'groq') && up && (
                      <button
                        type="button"
                        disabled={busy === `test:${name}`}
                        onClick={() => testService(name)}
                        className="shrink-0 rounded border border-border-strong bg-paper px-2 py-0.5 text-[11px] font-bold text-primary hover:bg-primary-light disabled:opacity-60"
                      >
                        {busy === `test:${name}` ? t('common.loading') : tx('Re-check')}
                      </button>
                    )}
                  </div>
                  {errInfo && (
                    <div className="ml-6 mt-0.5 min-w-0">
                      <p className={`break-words text-small ${errInfo.resolved ? 'text-muted' : 'text-danger'} ${isExpanded ? '' : 'line-clamp-2'}`}>
                        {t(errInfo.resolved ? 'system.pastError' : 'system.lastError', { at: new Date(errInfo.at).toLocaleString() })} {errInfo.message}
                      </p>
                      {String(errInfo.message || '').length > 90 && (
                        <button
                          type="button"
                          onClick={() => setExpandedErrors((prev) => ({ ...prev, [name]: !prev[name] }))}
                          className="mt-0.5 text-[11px] font-bold text-primary"
                        >
                          {isExpanded ? tx('Hide details') : tx('Show details')}
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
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
        <ul className="mt-2 max-h-80 overflow-y-auto pr-4 sm:pr-5">
          {models.map((m) => (
            <li key={m._id} className="flex min-w-0 items-baseline justify-between gap-3 border-b border-border py-2 last:border-0">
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
