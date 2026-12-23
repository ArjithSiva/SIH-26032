import StateSelect from '../../components/StateSelect.jsx';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import useAppMode from '../../hooks/useAppMode.js';
import CentreMultiSelect from '../../components/CentreMultiSelect.jsx';
import { SettingsPanel } from './Settings.jsx';
import { CheckCircle2, FileText, Landmark, LogOut, MapPin, Settings, ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import api from '../../api/api.js';
import { resolveFileUrl } from '../../utils/fileUrl.js';
import SearchableSelect from '../../components/SearchableSelect.jsx';
import ThemedSelect from '../../components/ThemedSelect.jsx';
import ThemedDatePicker from '../../components/ThemedDatePicker.jsx';
import MapButton from '../../components/MapButton.jsx';
import { SkeletonGrid } from '../../components/Skeleton.jsx';
import { MotionDiv, sectionMotion } from '../../components/motion.js';
import { tx } from '../../i18n/runtime.js';

function Section({ title, icon: Icon, children, delayIndex = 0 }) {
  useLanguage();
  return (
    <MotionDiv
      className="card h-full"
      {...sectionMotion}
      transition={{ ...sectionMotion.transition, delay: delayIndex * 0.05 }}
    >
      <div className="flex items-center gap-2.5 border-b border-border pb-3">
        {Icon && (
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-light">
            <Icon className="h-4 w-4 text-primary" aria-hidden="true" />
          </span>
        )}
        <h2 className="text-h3">{tx(title)}</h2>
      </div>
      <div className="mt-4 space-y-3 text-p2">{children}</div>
    </MotionDiv>
  );
}

export default function FarmerProfile({ initialTab = 'profile' }) {
  const { session, logout, updateProfile } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const activeTab = tabParam === 'settings' || (!tabParam && initialTab === 'settings') ? 'settings' : 'profile';
  const switchTab = (next) => {
    setSearchParams(next === 'settings' ? { tab: 'settings' } : {}, { replace: true });
  };
  const appMode = useAppMode();
  const [allCentres, setAllCentres] = useState([]);
  const farmerId = session?.profile?._id;
  const [farmer, setFarmer] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (farmerId) api.get(`/farmers/${farmerId}`).then(({ data }) => setFarmer(data));
  }, [farmerId]);

  function flash(text, isError = false) {
    setMessage(isError ? '' : text);
    setError(isError ? text : '');
    setTimeout(() => { setMessage(''); setError(''); }, 3000);
  }

  useEffect(() => {
    api.get('/centres').then(({ data }) => setAllCentres(data)).catch(() => {});
  }, []);

  async function savePreferred(centreIds) {
    try {
      const { data } = await api.put(`/farmers/${farmerId}/preferred-centres`, { centreIds });
      setFarmer(data);
      updateProfile({ preferredCentres: data.preferredCentres });
    } catch (err) {
      flash(err.response?.data?.message || t('profile.error.saveFailed'), true);
    }
  }

  function logOut() {
    logout();
    navigate(appMode ? '/farmer/login' : '/');
  }

  async function reload() {
    const { data } = await api.get(`/farmers/${farmerId}`);
    setFarmer(data);
  }

  if (!farmer) {
    return (
      <div className="mx-auto max-w-5xl px-5 py-10">
        <SkeletonGrid count={4} className="grid grid-cols-1 gap-4 md:grid-cols-2" />
      </div>
    );
  }

  const preferredCentres = (farmer.preferredCentres || []).filter((c) => typeof c === 'object');

  return (
    <div className="mx-auto max-w-5xl px-5 py-8 md:py-10">

      {/* Profile Header Summary */}
      <div className="card mb-6 flex flex-wrap items-center justify-between gap-4 bg-surface">
        <div className="flex items-center gap-4">
          <div className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-primary text-[22px] font-bold text-white">
            {(farmer.name || 'F').slice(0, 1).toUpperCase()}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-h2 text-ink">{farmer.name}</h1>
              {farmer.aadharVerified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary-light px-2.5 py-0.5 text-[11px] font-bold text-primary">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {tx("Verified")}
                </span>
              )}
            </div>
            <p className="font-mono text-p2 text-muted">{farmer.mobileNumber}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="rounded-lg border border-border bg-paper px-3.5 py-2 text-center">
            <p className="text-[11px] font-bold uppercase text-muted">{tx("District")}</p>
            <p className="text-p2-strong text-ink">{farmer.district || '—'}</p>
          </div>
          <div className="rounded-lg border border-border bg-paper px-3.5 py-2 text-center">
            <p className="text-[11px] font-bold uppercase text-muted">{tx("Preferred DPCs")}</p>
            <p className="font-mono text-p2-strong text-primary">{(farmer.preferredCentres || []).length}</p>
          </div>
          {/* Compact 44x44 gear icon button on mobile */}
          <button
            type="button"
            onClick={() => switchTab(activeTab === 'settings' ? 'profile' : 'settings')}
            aria-label={activeTab === 'settings' ? tx('Profile') : tx('Settings')}
            aria-pressed={activeTab === 'settings'}
            className={`grid h-11 w-11 shrink-0 place-items-center rounded-lg border transition-colors md:hidden ${
              activeTab === 'settings'
                ? 'border-primary bg-primary text-white'
                : 'border-border-strong bg-paper text-ink hover:bg-primary-light hover:text-primary'
            }`}
          >
            <Settings className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Unified Profile | Settings Tabs */}
      <div className="mb-5 flex gap-2 border-b border-border pb-3" role="tablist" aria-label={tx('Account sections')}>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'profile'}
          onClick={() => switchTab('profile')}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-small-strong transition-colors ${
            activeTab === 'profile'
              ? 'border-primary bg-primary text-white'
              : 'border-border-strong bg-surface text-ink hover:bg-primary-light hover:text-primary'
          }`}
        >
          <User className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{tx('Profile')}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'settings'}
          onClick={() => switchTab('settings')}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-small-strong transition-colors ${
            activeTab === 'settings'
              ? 'border-primary bg-primary text-white'
              : 'border-border-strong bg-surface text-ink hover:bg-primary-light hover:text-primary'
          }`}
        >
          <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{tx('Settings')}</span>
        </button>
      </div>

      {activeTab === 'settings' ? (
        <SettingsPanel embedded />
      ) : (
        <>
          {message && (
            <div className="mb-4 rounded border border-primary bg-primary-light px-4 py-2.5 text-p2 font-semibold text-primary">
              {tx(message)}
            </div>
          )}
          {error && (
            <div className="mb-4 rounded border border-danger bg-danger-light px-4 py-2.5 text-p2 font-semibold text-danger">
              {tx(error)}
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <PersonalDetailsSection farmer={farmer} farmerId={farmerId} onSaved={reload} onFlash={flash} t={t} delayIndex={0} />
            <LocationSection farmer={farmer} farmerId={farmerId} onSaved={reload} onFlash={flash} t={t} delayIndex={1} />
            <LandDetailsSection farmer={farmer} t={t} delayIndex={2} />
            <BankDetailsSection farmer={farmer} farmerId={farmerId} onSaved={reload} onFlash={flash} t={t} delayIndex={3} />
          </div>

          <div className="card mt-6">
              <h2 className="text-h3">{t('preferred.heading')}</h2>
              <p className="mt-1 text-small text-muted">{t('preferred.note')}</p>
              <div className="mt-3">
                <CentreMultiSelect
                  optional
                  showNearby
                  pincode={farmer.pincode || ''}
                  district={farmer.district || ''}
                  centres={allCentres}
                  selectedIds={preferredCentres.map((c) => c._id)}
                  onChange={savePreferred}
                />
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {preferredCentres.map((c) => (
                  <div key={c._id} className="flex items-center justify-between gap-3 rounded border border-border bg-paper p-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">{tx(c.name)}</p>
                      <p className="truncate text-small text-muted">{tx(c.taluk)}, {tx(c.district)}</p>
                    </div>
                    <MapButton centre={c} label={t('common.viewOnMap')} />
                  </div>
                ))}
              </div>
          </div>
        </>
      )}

      <button type="button" onClick={logOut} className="btn-outline mt-6 w-full text-danger lg:hidden">
        <LogOut className="h-4 w-4" aria-hidden="true" />
        <span>{t('panel.logout')}</span>
      </button>
    </div>
  );
}

function PersonalDetailsSection({ farmer, farmerId, onSaved, onFlash, t, delayIndex }) {
  useLanguage();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(farmer.name || '');
  const [email, setEmail] = useState(farmer.email || '');
  const [gender, setGender] = useState(farmer.gender || '');
  const [dateOfBirth, setDateOfBirth] = useState(farmer.dateOfBirth ? farmer.dateOfBirth.slice(0, 10) : '');

  async function save(e) {
    e.preventDefault();
    try {
      await api.put(`/farmers/${farmerId}/personal`, { name, email, gender, dateOfBirth });
      setEditing(false);
      onSaved();
      onFlash(t('profile.personal.saved'));
    } catch (err) {
      onFlash(err.response?.data?.message || t('profile.error.saveFailed'), true);
    }
  }

  return (
    <Section title={t('profile.personal.heading')} icon={User} delayIndex={delayIndex}>
      {!editing ? (
        <>
          <dl className="space-y-2">
            <div className="flex justify-between gap-2"><dt className="text-muted">{t('profile.personal.name')}</dt><dd className="font-semibold text-ink">{farmer.name}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">{t('profile.personal.mobile')}</dt><dd className="font-mono font-semibold text-ink">{farmer.mobileNumber}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">{tx("Email (Receipts)")}</dt><dd className="truncate font-medium text-ink">{farmer.email || '—'}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">{t('profile.personal.gender')}</dt><dd className="capitalize text-ink">{tx(farmer.gender) || '—'}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">{t('profile.personal.dob')}</dt><dd className="font-mono text-ink">{farmer.dateOfBirth ? farmer.dateOfBirth.slice(0, 10) : '—'}</dd></div>
          </dl>
          <button type="button" onClick={() => setEditing(true)} className="btn-outline px-3.5 py-1.5 text-small">{t('common.edit')}</button>
        </>
      ) : (
        <form onSubmit={save} className="space-y-3">
          <input className="field-input" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('profile.personal.name')} required />
          <div>
            <label className="field-label text-small">{tx("Email for Receipts & Gate Pass (optional)")}</label>
            <input
              type="email"
              className="field-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={tx("farmer@example.com")}
            />
          </div>
          <ThemedSelect
            value={gender}
            onChange={setGender}
            placeholder={t('profile.personal.preferNotToSay')}
            options={[
              { value: '', label: t('profile.personal.preferNotToSay') },
              { value: 'male', label: t('profile.personal.male') },
              { value: 'female', label: t('profile.personal.female') },
              { value: 'other', label: t('profile.personal.otherGender') },
            ]}
          />
          <ThemedDatePicker
            value={dateOfBirth}
            onChange={setDateOfBirth}
            max={new Date().toISOString().slice(0, 10)}
            placeholder={tx("DD/MM/YYYY")}
          />
          <div className="flex gap-2">
            <button type="submit" className="btn-primary px-4 py-1.5 text-small">{t('common.save')}</button>
            <button type="button" onClick={() => setEditing(false)} className="btn-outline px-4 py-1.5 text-small">{t('common.cancel')}</button>
          </div>
        </form>
      )}
    </Section>
  );
}

function LocationSection({ farmer, farmerId, onSaved, onFlash, t, delayIndex }) {
  const [editing, setEditing] = useState(false);
  const [districts, setDistricts] = useState([]);
  const [taluks, setTaluks] = useState([]);
  const [villages, setVillages] = useState([]);
  const [stateName, setStateName] = useState('Tamil Nadu');
  const [district, setDistrict] = useState(farmer.district || '');
  const [taluk, setTaluk] = useState(farmer.taluk || '');
  const [village, setVillage] = useState(farmer.village || '');
  const [pincode, setPincode] = useState(farmer.pincode || '');

  useEffect(() => { if (editing) api.get('/geo/districts').then(({ data }) => setDistricts(data)); }, [editing]);
  useEffect(() => { if (district) api.get('/geo/taluks', { params: { district } }).then(({ data }) => setTaluks(data)); }, [district]);
  useEffect(() => { if (district && taluk) api.get('/geo/villages', { params: { district, taluk } }).then(({ data }) => setVillages(data)); }, [district, taluk]);

  async function save(e) {
    e.preventDefault();
    try {
      await api.put(`/farmers/${farmerId}/location`, { state: stateName, district, taluk, village, pincode });
      setEditing(false);
      onSaved();
      onFlash(t('profile.location.saved'));
    } catch (err) {
      onFlash(err.response?.data?.message || t('profile.error.saveFailed'), true);
    }
  }

  return (
    <Section title={t('profile.location.heading')} icon={MapPin} delayIndex={delayIndex}>
      {!editing ? (
        <>
          <p className="font-semibold text-ink">{[farmer.village, farmer.taluk, farmer.district].filter(Boolean).map((x) => tx(x)).join(', ') || t('profile.notSet')}</p>
          <p className="text-muted">{t('profile.location.pincode')}: <span className="font-mono font-semibold text-ink">{farmer.pincode || '—'}</span></p>
          <button type="button" onClick={() => setEditing(true)} className="btn-outline px-3.5 py-1.5 text-small">{t('common.edit')}</button>
        </>
      ) : (
        <form onSubmit={save} className="space-y-2.5">
          <StateSelect value={stateName} onChange={setStateName} />
          <SearchableSelect label={t('profile.location.district')} options={districts} value={district} onChange={(v) => { setDistrict(v); setTaluk(''); setVillage(''); }} />
          <SearchableSelect label={t('profile.location.taluk')} options={taluks} value={taluk} onChange={(v) => { setTaluk(v); setVillage(''); }} disabled={!district} allowCustom />
          <SearchableSelect label={t('profile.location.village')} options={villages} value={village} onChange={setVillage} disabled={!taluk} allowCustom />
          <input required pattern="[0-9]{6}" maxLength={6} className="field-input font-mono" placeholder={t('profile.location.pincode')} value={pincode} onChange={(e) => setPincode(e.target.value)} />
          <div className="flex gap-2">
            <button type="submit" className="btn-primary px-4 py-1.5 text-small">{t('common.save')}</button>
            <button type="button" onClick={() => setEditing(false)} className="btn-outline px-4 py-1.5 text-small">{t('common.cancel')}</button>
          </div>
        </form>
      )}
    </Section>
  );
}

function LandDetailsSection({ farmer, t, delayIndex }) {
  useLanguage();
  return (
    <Section title={t('profile.land.heading')} icon={ShieldCheck} delayIndex={delayIndex}>
      <p className="font-semibold text-ink">{[farmer.landVillage, farmer.landTaluk, farmer.landDistrict].filter(Boolean).map((x) => tx(x)).join(', ') || t('profile.notSet')}</p>
      <dl className="space-y-1.5">
        <div className="flex justify-between gap-2"><dt className="text-muted">{t('profile.land.patta')}</dt><dd className="font-mono text-ink">{farmer.pattaNumber || '—'}</dd></div>
        <div className="flex justify-between gap-2"><dt className="text-muted">{t('profile.land.surveyChitta')}</dt><dd className="font-mono text-ink">{farmer.chittaNumber || '—'}</dd></div>
        <div className="flex justify-between gap-2"><dt className="text-muted">{t('profile.land.tenure')}</dt><dd className="badge bg-accent-light capitalize text-accent">{farmer.landTenure || tx("owned")}</dd></div>
      </dl>
      {farmer.leaseDocumentPath && (
        <a
          href={resolveFileUrl(farmer.leaseDocumentPath)}
          target="_blank"
          rel="noreferrer"
          className="btn-outline mt-1 inline-flex px-3.5 py-1.5 text-small no-underline"
        >
          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t('profile.land.viewLeaseDocument')}</span>
        </a>
      )}
    </Section>
  );
}

function BankDetailsSection({ farmer, farmerId, onSaved, onFlash, t, delayIndex }) {
  const [editing, setEditing] = useState(false);
  const [accountHolderName, setAccountHolderName] = useState(farmer.bankDetails?.accountHolderName || '');
  const [bankName, setBankName] = useState(farmer.bankDetails?.bankName || '');
  const [accountNumber, setAccountNumber] = useState(farmer.bankDetails?.accountNumber || '');
  const [ifscCode, setIfscCode] = useState(farmer.bankDetails?.ifscCode || '');

  async function save(e) {
    e.preventDefault();
    try {
      await api.put(`/farmers/${farmerId}/bank-details`, { accountHolderName, bankName, accountNumber, ifscCode });
      setEditing(false);
      onSaved();
      onFlash(t('profile.bank.saved'));
    } catch (err) {
      onFlash(err.response?.data?.message || t('profile.error.saveFailed'), true);
    }
  }

  return (
    <Section title={t('profile.bank.heading')} icon={Landmark} delayIndex={delayIndex}>
      {!editing ? (
        <>
          <p className="font-semibold text-ink">{farmer.bankDetails?.accountHolderName || t('profile.notSet')}</p>
          <p className="text-muted">
            {farmer.bankDetails?.bankName || '—'}{' '}
            {farmer.bankDetails?.accountNumber ? (
              <span className="font-mono font-semibold text-ink">••••{String(farmer.bankDetails.accountNumber).slice(-4)}</span>
            ) : ''}
          </p>
          <button type="button" onClick={() => setEditing(true)} className="btn-outline px-3.5 py-1.5 text-small">{t('common.edit')}</button>
        </>
      ) : (
        <form onSubmit={save} className="space-y-2.5">
          <input required className="field-input" placeholder={t('profile.bank.accountHolderName')} value={accountHolderName} onChange={(e) => setAccountHolderName(e.target.value)} />
          <input required className="field-input" placeholder={t('profile.bank.bankName')} value={bankName} onChange={(e) => setBankName(e.target.value)} />
          <input required className="field-input font-mono" placeholder={t('profile.bank.accountNumber')} value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} />
          <input required className="field-input font-mono" placeholder={t('profile.bank.ifsc')} value={ifscCode} onChange={(e) => setIfscCode(e.target.value.toUpperCase())} />
          <div className="flex gap-2">
            <button type="submit" className="btn-primary px-4 py-1.5 text-small">{t('common.save')}</button>
            <button type="button" onClick={() => setEditing(false)} className="btn-outline px-4 py-1.5 text-small">{t('common.cancel')}</button>
          </div>
        </form>
      )}
    </Section>
  );
}
