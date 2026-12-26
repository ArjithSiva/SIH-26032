import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Check, Eye, Globe2, MapPin, RefreshCw, Save, Volume2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLanguage, SUPPORTED_LANGS } from '../../context/LanguageContext.jsx';
import { useA11y } from '../../context/A11yContext.jsx';
import { usePWA } from '../../context/PWAContext.jsx';
import api from '../../api/api.js';
import ThemedSelect from '../../components/ThemedSelect.jsx';
import CentreMultiSelect from '../../components/CentreMultiSelect.jsx';
import ToggleSwitch from '../../components/ToggleSwitch.jsx';
import { tx } from '../../i18n/runtime.js';
import { tapHaptic } from '../../utils/haptics.js';
import { loadUserPrefs, markSetupDone, saveUserPrefs } from '../../utils/preferences.js';
import { enablePush, disablePush, isPushOn, pushSupported } from '../../utils/push.js';
import { readAloud } from '../../utils/readAloud.js';

const TEXT_OPTIONS = [
  { id: 'normal', label: 'Normal' },
  { id: 'large', label: 'Large' },
  { id: 'xlarge', label: 'Extra Large' },
];
const SPEED_OPTIONS = [
  { value: '0.8', label: 'Slow (0.8x)' },
  { value: '1', label: 'Normal (1.0x)' },
  { value: '1.2', label: 'Fast (1.2x)' },
  { value: '1.4', label: 'Faster (1.4x)' },
];
const VOICE_OPTIONS = [
  { value: 'default', label: 'Automatic (Server + Device fallback)' },
  { value: 'server', label: 'Bhashini Server Voice' },
  { value: 'device', label: 'Device Speech Engine' },
];
const REMINDER_OPTIONS = [
  { value: '1', label: '1 hour before slot' },
  { value: '2', label: '2 hours before slot' },
  { value: '4', label: '4 hours before slot' },
  { value: '12', label: '12 hours before slot' },
  { value: '24', label: '24 hours before slot' },
];

export function SettingsPanel({ embedded = false }) {
  const { session, updateProfile } = useAuth();
  const { lang, setLang } = useLanguage();
  const { prefs, setPrefs } = useA11y();
  const { needRefresh, checkingUpdate, checkForUpdates, reloadAppToUpdate } = usePWA();
  const farmerId = session?.profile?._id;

  const [userPrefs, setUserPrefs] = useState(loadUserPrefs);
  const [allCentres, setAllCentres] = useState([]);
  const [preferredIds, setPreferredIds] = useState(() =>
    (session?.profile?.preferredCentres || []).map((c) => (typeof c === 'object' ? c._id : c))
  );
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [updateMsg, setUpdateMsg] = useState('');
  const [pushOn, setPushOn] = useState(false);
  const [pushMsg, setPushMsg] = useState('');

  useEffect(() => { isPushOn().then(setPushOn).catch(() => {}); }, []);

  useEffect(() => {
    api.get('/centres').then(({ data }) => setAllCentres(data)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!farmerId) return;
    api
      .get(`/farmers/${farmerId}`)
      .then(({ data }) => {
        const ids = (data.preferredCentres || []).map((c) => (typeof c === 'object' ? c._id : c));
        setPreferredIds(ids);
      })
      .catch(() => {});
  }, [farmerId]);

  const langOptions = SUPPORTED_LANGS.map((l) => ({ value: l.code, label: l.label, noTranslate: true }));

  async function saveAll() {
    setSaving(true);
    setNotice('');
    setError('');
    try {
      const clean = saveUserPrefs(userPrefs);
      markSetupDone();
      if (farmerId) {
        const { data } = await api.put(`/farmers/${farmerId}/preferences`, {
          preferredLanguage: lang,
          preferences: {
            textSize: prefs.textSize,
            highContrast: prefs.highContrast,
            readableSpacing: prefs.readableSpacing,
            reduceMotion: prefs.reduceMotion,
            ...clean,
          },
        });
        updateProfile({ preferredLanguage: data.preferredLanguage, preferences: data.preferences });
      }
      tapHaptic(12);
      setNotice(tx('Settings saved.'));
      setTimeout(() => setNotice(''), 3000);
    } catch (err) {
      setError(err.response?.data?.message || tx('Could not save settings.'));
    } finally {
      setSaving(false);
    }
  }

  async function savePreferred(centreIds) {
    setPreferredIds(centreIds);
    if (!farmerId) return;
    try {
      const { data } = await api.put(`/farmers/${farmerId}/preferred-centres`, { centreIds });
      updateProfile({ preferredCentres: data.preferredCentres });
      tapHaptic(8);
    } catch (err) {
      setError(err.response?.data?.message || tx('Could not update preferred centres.'));
    }
  }

  async function togglePush() {
    setPushMsg('');
    try {
      if (pushOn) {
        await disablePush();
        setPushOn(false);
        return;
      }
      const problem = await enablePush();
      if (problem) setPushMsg(problem);
      else setPushOn(true);
    } catch {
      setPushMsg('Could not change phone notifications. Please try again.');
    }
  }

  function testVoice() {
    tapHaptic(6);
    readAloud(tx('HarvQ voice playback is working.'), lang, () => {}, {
      rate: userPrefs.speechRate,
      voicePreference: userPrefs.voicePreference,
    });
  }

  async function handleCheckUpdates() {
    setUpdateMsg('');
    const result = await checkForUpdates();
    if (result === 'update-available') {
      setUpdateMsg(tx('A new version is ready. Tap "Reload app" to update.'));
    } else if (result === 'up-to-date') {
      setUpdateMsg(tx('You are running the latest version.'));
    } else if (result === 'offline') {
      setUpdateMsg(tx('Connect to the internet to check for updates.'));
    } else {
      setUpdateMsg(tx('Could not check right now. Try reloading the app.'));
    }
  }

  return (
    <div className={embedded ? '' : 'mx-auto max-w-4xl px-4 py-6 sm:px-5 md:py-10'}>
      {!embedded && (
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-h2 text-ink">{tx('Settings')}</h1>
            <p className="mt-1 text-p2 text-muted">
              {tx('Manage language, display accessibility, voice readout, alerts, and preferred centres.')}
            </p>
          </div>
          <Link to="/farmer/profile" className="btn-outline min-h-[44px] px-4 py-2 text-small no-underline">
            {tx('Open Profile')}
          </Link>
        </div>
      )}

      {notice && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-primary bg-primary-light px-4 py-2.5 text-p2 font-semibold text-primary">
          <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="mb-4 rounded-lg border border-danger bg-danger-light px-4 py-2.5 text-p2 font-semibold text-danger">
          {tx(error)}
        </div>
      )}

      <div className="space-y-5">
        {/* 1. Language */}
        <section className="card border border-border-strong">
          <CardHead icon={Globe2} title={tx('Language')} subtitle={tx('Choose from English and 22 Indian languages.')} />
          <div className="mt-4 max-w-sm">
            <label className="field-label">{tx('App Language')}</label>
            <ThemedSelect value={lang} onChange={setLang} options={langOptions} noTranslate placeholder={tx('Select language')} />
          </div>
        </section>

        {/* 2. Accessibility */}
        <section className="card border border-border-strong">
          <CardHead icon={Eye} title={tx('Accessibility')} subtitle={tx('Improve readability in bright outdoor light.')} />
          <div className="mt-4 space-y-4">
            <div>
              <p className="field-label">{tx('Text Size')}</p>
              <div className="grid grid-cols-3 gap-2">
                {TEXT_OPTIONS.map((opt) => {
                  const active = prefs.textSize === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setPrefs((p) => ({ ...p, textSize: opt.id }));
                        tapHaptic(6);
                      }}
                      className={`min-h-[44px] min-w-0 rounded border px-2 py-2 text-center text-small-strong break-words ${
                        active ? 'border-primary bg-primary text-white' : 'border-border-strong bg-paper text-ink hover:bg-primary-light'
                      }`}
                    >
                      {tx(opt.label)}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <SwitchItem
                label={tx('High Contrast')}
                checked={Boolean(prefs.highContrast)}
                onToggle={() => setPrefs((p) => ({ ...p, highContrast: !p.highContrast }))}
              />
              <SwitchItem
                label={tx('Readable Spacing')}
                checked={Boolean(prefs.readableSpacing)}
                onToggle={() => setPrefs((p) => ({ ...p, readableSpacing: !p.readableSpacing }))}
              />
              <SwitchItem
                label={tx('Reduce Motion')}
                checked={Boolean(prefs.reduceMotion)}
                onToggle={() => setPrefs((p) => ({ ...p, reduceMotion: !p.reduceMotion }))}
              />
            </div>
          </div>
        </section>

        {/* 3. Audio & TTS */}
        <section className="card border border-border-strong">
          <CardHead icon={Volume2} title={tx('Audio & Voice Readout')} subtitle={tx('Control how Agri AI replies are read aloud.')} />
          <div className="mt-4 space-y-4">
            <SwitchItem
              label={tx('Auto-read AI replies')}
              checked={userPrefs.autoReadAi}
              onToggle={() => setUserPrefs((p) => ({ ...p, autoReadAi: !p.autoReadAi }))}
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="field-label">{tx('Speech Speed')}</label>
                <ThemedSelect
                  value={String(userPrefs.speechRate)}
                  onChange={(v) => setUserPrefs((p) => ({ ...p, speechRate: Number(v) }))}
                  options={SPEED_OPTIONS.map((o) => ({ value: o.value, label: tx(o.label) }))}
                />
              </div>
              <div>
                <label className="field-label">{tx('Voice Source')}</label>
                <ThemedSelect
                  value={userPrefs.voicePreference}
                  onChange={(v) => setUserPrefs((p) => ({ ...p, voicePreference: v }))}
                  options={VOICE_OPTIONS.map((o) => ({ value: o.value, label: tx(o.label) }))}
                />
              </div>
            </div>
            <button type="button" onClick={testVoice} className="btn-outline min-h-[44px] px-4 py-2 text-small">
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              <span>{tx('Test Voice')}</span>
            </button>
          </div>
        </section>

        {/* 4. Notifications */}
        <section className="card border border-border-strong">
          <CardHead icon={Bell} title={tx('Notifications')} subtitle={tx('Choose how queue and slot reminders reach you.')} />
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <SwitchItem
                label={tx('SMS Alerts')}
                checked={userPrefs.notifySms}
                onToggle={() => setUserPrefs((p) => ({ ...p, notifySms: !p.notifySms }))}
              />
              <SwitchItem
                label={tx('WhatsApp Alerts')}
                checked={userPrefs.notifyWhatsapp}
                onToggle={() => setUserPrefs((p) => ({ ...p, notifyWhatsapp: !p.notifyWhatsapp }))}
              />
              <SwitchItem
                label={tx('Email Alerts')}
                checked={userPrefs.notifyEmail}
                onToggle={() => setUserPrefs((p) => ({ ...p, notifyEmail: !p.notifyEmail }))}
              />
            </div>
            {pushSupported() && (
              <div>
                <SwitchItem label={tx('Phone notifications')} checked={pushOn} onToggle={togglePush} />
                <p className="mt-1 text-small text-muted">{tx('Turn alerts and reminders on this device, even when the app is closed.')}</p>
                {pushMsg && <p className="mt-1 text-small text-danger">{tx(pushMsg)}</p>}
              </div>
            )}
            <div className="max-w-sm">
              <label className="field-label">{tx('Reminder Timing')}</label>
              <ThemedSelect
                value={String(userPrefs.reminderHoursBefore)}
                onChange={(v) => setUserPrefs((p) => ({ ...p, reminderHoursBefore: Number(v) }))}
                options={REMINDER_OPTIONS.map((o) => ({ value: o.value, label: tx(o.label) }))}
              />
              <p className="mt-1 text-small text-muted">{tx('Reminders appear in the app, and as phone notifications if switched on. Email reminders are sent the evening before.')}</p>
            </div>
          </div>
        </section>

        {/* 5. Preferred Centres */}
        <section className="card border border-border-strong">
          <CardHead icon={MapPin} title={tx('Preferred Centres')} subtitle={tx('These DPCs appear first when booking a slot.')} />
          <div className="mt-4">
            <CentreMultiSelect
              optional
              showNearby
              pincode={session?.profile?.pincode || ''}
              district={session?.profile?.district || ''}
              centres={allCentres}
              selectedIds={preferredIds}
              onChange={savePreferred}
            />
          </div>
        </section>

        {/* 6. App Updates */}
        <section className="card border border-border-strong">
          <CardHead
            icon={RefreshCw}
            title={tx('App Updates')}
            subtitle={tx('Check for the latest HarvQ release and refresh cached app files.')}
          />
          <div className="mt-4 space-y-3">
            {updateMsg && (
              <p role="status" className="rounded-lg border border-border bg-paper px-3 py-2 text-small text-ink">
                {updateMsg}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCheckUpdates}
                disabled={checkingUpdate}
                className="btn-outline min-h-[44px] flex-1 px-4 text-small sm:flex-initial"
              >
                <RefreshCw className={`h-4 w-4 ${checkingUpdate ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>{checkingUpdate ? tx('Checking...') : tx('Check for updates')}</span>
              </button>
              <button
                type="button"
                onClick={reloadAppToUpdate}
                className={`min-h-[44px] flex-1 px-4 text-small sm:flex-initial ${needRefresh ? 'btn-primary' : 'btn-outline'}`}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>{tx('Reload app to update')}</span>
              </button>
            </div>
          </div>
        </section>

        <div className="flex justify-end">
          <button type="button" onClick={saveAll} disabled={saving} className="btn-primary min-h-[48px] w-full sm:w-auto sm:min-w-[180px]">
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>{saving ? tx('Saving...') : tx('Save Settings')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default function FarmerSettings() {
  return <SettingsPanel />;
}

function CardHead({ icon: Icon, title, subtitle }) {
  return (
    <div className="flex items-start gap-2.5 border-b border-border pb-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-light">
        <Icon className="h-4 w-4 text-primary" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <h2 className="text-h3 text-ink">{title}</h2>
        <p className="text-small text-muted">{subtitle}</p>
      </div>
    </div>
  );
}

function SwitchItem({ label, checked, onToggle }) {
  return <ToggleSwitch compact label={label} checked={checked} onToggle={onToggle} />;
}
