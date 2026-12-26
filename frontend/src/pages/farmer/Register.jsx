import { Fragment, useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../../api/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import SearchableSelect from '../../components/SearchableSelect.jsx';
import CentreMultiSelect from '../../components/CentreMultiSelect.jsx';
import { sortByProximity, recommendedCentreIds } from '../../utils/centreProximity.js';
import { MotionDiv, sectionMotion } from '../../components/motion.js';
import StepIndicator from '../../components/StepIndicator.jsx';
import ThemedSelect from '../../components/ThemedSelect.jsx';
import StateSelect from '../../components/StateSelect.jsx';
import ThemedDatePicker from '../../components/ThemedDatePicker.jsx';
import logo from '../../assets/harvq-logo.png';
import { tx } from '../../i18n/runtime.js';
import AppInput from '../../components/AppInput.jsx';

const STEP_KEYS = [
  'register.step.mobile',
  'register.step.verify',
  'register.step.location',
  'register.step.aadhar',
  'register.step.landRecords',
  'register.step.centres',
];

// Maps our internal step keys onto the numbered progress bar above the form.
const STEP_INDEX = {
  basic: 0,
  otp: 1,
  location: 2,
  aadhar_form: 3,
  aadhar_otp: 3,
  land: 4,
  policy: 4,
  centres: 5,
};

function StepHeader({ step, t }) {
  const index = STEP_INDEX[step] ?? 0;
  return <StepIndicator steps={STEP_KEYS.map((k) => t(k))} currentStep={index} />;
}

export default function FarmerRegister() {
  const navigate = useNavigate();
  const { session, login } = useAuth();
  const { t } = useLanguage();

  const [step, setStep] = useState('basic'); // basic | otp | location | aadhar_form | aadhar_otp | land | policy | centres
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // --- Step 1: name + mobile + gender + DOB ---
  const [name, setName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [gender, setGender] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');

  // --- Step 2: mobile OTP ---
  const [devCode, setDevCode] = useState(null);
  const [noSms, setNoSms] = useState(false);
  const [otp, setOtp] = useState('');

  // farmer id/profile once created; token is stored via AuthContext once verified
  const [farmerId, setFarmerId] = useState(null);

  // --- Step 3: location ---
  const [stateName, setStateName] = useState('Tamil Nadu');
  const [districts, setDistricts] = useState([]);
  const [district, setDistrict] = useState('');
  const [taluks, setTaluks] = useState([]);
  const [taluk, setTaluk] = useState('');
  const [villages, setVillages] = useState([]);
  const [village, setVillage] = useState('');
  const [pincode, setPincode] = useState('');

  // --- Step 4: Aadhar (its own page) ---
  const [aadharNumber, setAadharNumber] = useState('');
  const [aadharOtp, setAadharOtp] = useState('');
  const [aadharDevCode, setAadharDevCode] = useState(null);

  // --- Step 5: Land records (its own page) + policy ---
  // The land's own District/Taluk/Village - separate from the farmer's
  // residence address above, since the land may be elsewhere.
  const [landDistrict, setLandDistrict] = useState('');
  const [landTaluks, setLandTaluks] = useState([]);
  const [landTaluk, setLandTaluk] = useState('');
  const [landVillages, setLandVillages] = useState([]);
  const [landVillage, setLandVillage] = useState('');
  const [pattaNumber, setPattaNumber] = useState('');
  const [chittaNumber, setChittaNumber] = useState('');
  const [landTenure, setLandTenure] = useState('owned'); // owned | leased | rented
  const [leaseDocument, setLeaseDocument] = useState(null); // File, only for leased/rented
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrNote, setOcrNote] = useState('');
  const [policyChecked, setPolicyChecked] = useState(false);

  async function handleOcrExtract(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setOcrBusy(true);
    setOcrNote('');
    try {
      const form = new FormData();
      form.append('document', file);
      const { data } = await api.post('/ai/land-record-extract', form);
      if (data?.district) setLandDistrict(data.district);
      if (data?.taluk) setLandTaluk(data.taluk);
      if (data?.village) setLandVillage(data.village);
      if (data?.surveyNumber) setChittaNumber(data.surveyNumber);
      setOcrNote('Fields auto-filled from Patta/Chitta. Please verify before continuing.');
    } catch (err) {
      setOcrNote(err.response?.data?.message || 'Could not auto-fill from document. You can type details manually.');
    } finally {
      setOcrBusy(false);
      e.target.value = '';
    }
  }

  // --- Step 6: preferred centres ---
  const [allCentres, setAllCentres] = useState([]);
  const [selectedCentreIds, setSelectedCentreIds] = useState([]);

  useEffect(() => {
    api.get('/geo/districts').then(({ data }) => setDistricts(data)).catch(() => setError(t('register.error.districtsFailed')));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Resume an already-logged-in-but-incomplete registration (e.g. the
  // farmer closed the tab partway through) at the right step instead of
  // restarting from the mobile number.
  useEffect(() => {
    if (!session || session.role !== 'farmer') return;
    const profile = session.profile;
    setFarmerId(profile._id);

    if (!profile.district || !profile.taluk || !profile.village || !profile.pincode) {
      setStep('location');
      return;
    }
    setDistrict(profile.district);
    setTaluk(profile.taluk);
    setVillage(profile.village);
    setPincode(profile.pincode || '');

    if (!profile.aadharVerified) {
      setAadharNumber(profile.aadharNumber || '');
      setStep('aadhar_form');
      return;
    }
    if (!profile.landDistrict || !profile.landTaluk || !profile.landVillage || !profile.pattaNumber || !profile.chittaNumber || !profile.policyAccepted) {
      setLandDistrict(profile.landDistrict || '');
      setLandTaluk(profile.landTaluk || '');
      setLandVillage(profile.landVillage || '');
      setPattaNumber(profile.pattaNumber || '');
      setChittaNumber(profile.chittaNumber || '');
      setLandTenure(profile.landTenure || 'owned');
      setStep('land');
      return;
    }
    if (!profile.preferredCentres || profile.preferredCentres.length === 0) {
      api.get('/centres', { params: { pincode: profile.pincode } }).then(({ data }) => {
        const sorted = sortByProximity(data, profile);
        setAllCentres(sorted);
        setSelectedCentreIds(recommendedCentreIds(sorted, profile));
      });
      setStep('centres');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!district) { setTaluks([]); return; }
    api.get('/geo/taluks', { params: { district } }).then(({ data }) => setTaluks(data)).catch(() => setTaluks([]));
  }, [district]);

  useEffect(() => {
    if (!district || !taluk) { setVillages([]); return; }
    api.get('/geo/villages', { params: { district, taluk } }).then(({ data }) => setVillages(data)).catch(() => setVillages([]));
  }, [district, taluk]);

  // Same district -> taluk -> village cascade as the residence fields
  // above, but independent - the land can be in a different area.
  useEffect(() => {
    if (!landDistrict) { setLandTaluks([]); return; }
    api.get('/geo/taluks', { params: { district: landDistrict } }).then(({ data }) => setLandTaluks(data)).catch(() => setLandTaluks([]));
  }, [landDistrict]);

  useEffect(() => {
    if (!landDistrict || !landTaluk) { setLandVillages([]); return; }
    api.get('/geo/villages', { params: { district: landDistrict, taluk: landTaluk } }).then(({ data }) => setLandVillages(data)).catch(() => setLandVillages([]));
  }, [landDistrict, landTaluk]);

  // --- Step 1 -> 2: register + send mobile OTP ---
  async function handleBasicSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const { data } = await api.post('/auth/farmer/register', { name, mobileNumber, gender: gender || undefined, dateOfBirth: dateOfBirth || undefined });
      setFarmerId(data.farmerId);
      setDevCode(data.devCode || null);
      setNoSms(Boolean(data.smsUnavailable));
      setStep('otp');
    } catch (err) {
      setError(err.response?.data?.message || t('register.error.registrationFailed'));
    } finally {
      setSubmitting(false);
    }
  }

  // --- Step 2: verify mobile OTP, log in, move to location step ---
  async function handleVerifyOtp(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const { data } = await api.post('/auth/farmer/verify-otp', { mobileNumber, code: otp });
      login(data.token, data.farmer, 'farmer');
      setStep('location');
    } catch (err) {
      setError(err.response?.data?.message || t('register.error.invalidOtp'));
    } finally {
      setSubmitting(false);
    }
  }

  // --- Step 3: save location ---
  async function handleLocationSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await api.put(`/farmers/${farmerId}/location`, { state: stateName, district, taluk, village, pincode });
      setStep('aadhar_form');
    } catch (err) {
      setError(err.response?.data?.message || t('register.error.locationFailed'));
    } finally {
      setSubmitting(false);
    }
  }

  // --- Step 4a: save Aadhar number, request OTP ---
  async function handleAadharFormSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await api.put(`/farmers/${farmerId}/aadhar`, { aadharNumber });
      const { data } = await api.post(`/farmers/${farmerId}/kyc/request-otp`);
      setAadharDevCode(data.devCode || null);
      setStep('aadhar_otp');
    } catch (err) {
      setError(err.response?.data?.message || t('register.error.aadharFailed'));
    } finally {
      setSubmitting(false);
    }
  }

  // --- Step 4b: verify Aadhar OTP, move to land records page ---
  async function handleAadharOtpSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await api.post(`/farmers/${farmerId}/kyc/verify-otp`, { code: aadharOtp });
      setStep('land');
    } catch (err) {
      setError(err.response?.data?.message || t('register.error.invalidOtp'));
    } finally {
      setSubmitting(false);
    }
  }

  // --- Step 5: save land district/taluk/village, Patta/Chitta and tenure, move to policy ---
  async function handleLandRecordsSubmit(e) {
    e.preventDefault();
    setError('');
    if (landTenure !== 'owned' && !leaseDocument) {
      setError(t('register.error.leaseDocumentRequired'));
      return;
    }
    setSubmitting(true);
    try {
      const form = new FormData();
      form.append('landDistrict', landDistrict);
      form.append('landTaluk', landTaluk);
      form.append('landVillage', landVillage);
      form.append('pattaNumber', pattaNumber);
      form.append('chittaNumber', chittaNumber);
      form.append('landTenure', landTenure);
      if (leaseDocument) form.append('leaseDocument', leaseDocument);

      await api.put(`/farmers/${farmerId}/land-records`, form);
      setStep('policy');
    } catch (err) {
      setError(err.response?.data?.message || t('register.error.landRecordsFailed'));
    } finally {
      setSubmitting(false);
    }
  }

  // --- Step 5b: accept policy, load centres for step 6 ---
  async function handlePolicyAccept() {
    setError('');
    setSubmitting(true);
    try {
      await api.put(`/farmers/${farmerId}/policy`, { accepted: true });
      const { data } = await api.get('/centres', { params: { pincode } });
      const location = { district, taluk, village };
      const sorted = sortByProximity(data, location);
      setAllCentres(sorted);
      setSelectedCentreIds(recommendedCentreIds(sorted, location));
      setStep('centres');
    } catch (err) {
      setError(err.response?.data?.message || t('register.error.policyFailed'));
    } finally {
      setSubmitting(false);
    }
  }

  // --- Step 6: save preferred centres, done ---
  async function handleCentresSubmit() {
    setError('');
    setSubmitting(true);
    try {
      await api.put(`/farmers/${farmerId}/preferred-centres`, { centreIds: selectedCentreIds });
      navigate('/farmer/home');
    } catch (err) {
      setError(err.response?.data?.message || t('register.error.centresFailed'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-[calc(100vh-142px)] w-full bg-paper">
      <div className="mx-auto max-w-2xl px-5 py-10 animate-fade-in">
        <div className="mb-2 flex items-center gap-3">
          <img src={logo} alt="HarvQ" className="h-10 w-10" />
          <div>
            <h1 className="text-h1 text-ink">{t('register.title')}</h1>
            <p className="text-p2 text-muted">{t('register.subtitle')}</p>
          </div>
        </div>

        <MotionDiv className="card mt-6" {...sectionMotion}>
          <StepHeader step={step} t={t} />
          {error && <p className="mb-3 text-p2 text-danger animate-shake">{tx(error)}</p>}

          {step === 'basic' && (
          <form onSubmit={handleBasicSubmit} className="animate-slide-up space-y-4">
            <div>
              <label className="field-label">{t('register.basic.fullName')}</label>
              <AppInput required className="field-input" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <label className="field-label">{t('register.basic.mobileNumber')}</label>
              <AppInput
                required
                pattern="[0-9]{10}"
                inputMode="numeric"
                className="field-input"
                value={mobileNumber}
                onChange={(e) => setMobileNumber(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="field-label">{t('register.basic.gender')}</label>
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
              </div>
              <div>
                <label className="field-label">{t('register.basic.dob')}</label>
                <ThemedDatePicker
                  value={dateOfBirth}
                  onChange={setDateOfBirth}
                  max={new Date().toISOString().slice(0, 10)}
                  placeholder={tx("Select DOB")}
                />
              </div>
            </div>
            <button type="submit" disabled={submitting} className="btn-primary w-full">
              {submitting ? t('register.basic.sendingOtp') : t('common.continue')}
            </button>
          </form>
        )}

        {step === 'otp' && (
          <form onSubmit={handleVerifyOtp} className="animate-slide-up space-y-4">
            {noSms && (
              <p className="text-p2 text-danger">{tx('SMS is not connected yet, so only demo numbers can sign in.')}</p>
            )}
            {devCode && (
              <p className="rounded bg-accent-light px-3 py-2 text-p2 text-accent-dark">
                {t('register.otp.demoModeNotice')} <strong>{devCode}</strong>.
              </p>
            )}
            <div>
              <label className="field-label">{t('register.otp.label')} {mobileNumber}</label>
              <AppInput required inputMode="numeric" className="field-input" value={otp} onChange={(e) => setOtp(e.target.value)} />
            </div>
            <button type="submit" disabled={submitting} className="btn-primary w-full">
              {submitting ? t('register.otp.verifying') : t('register.otp.verifyAndContinue')}
            </button>
          </form>
        )}

        {step === 'location' && (
          <form onSubmit={handleLocationSubmit} className="animate-slide-up space-y-4">
            <StateSelect value={stateName} onChange={setStateName} />
            <SearchableSelect
              label={t('register.location.district')}
              options={districts}
              value={district}
              onChange={(v) => { setDistrict(v); setTaluk(''); setVillage(''); }}
              placeholder={t('register.location.districtPlaceholder')}
            />
            <SearchableSelect
              label={t('register.location.taluk')}
              options={taluks}
              value={taluk}
              onChange={(v) => { setTaluk(v); setVillage(''); }}
              placeholder={!district ? t('register.location.selectDistrictFirst') : t('register.location.talukPlaceholder')}
              disabled={!district}
              allowCustom
            />
            <SearchableSelect
              label={t('register.location.village')}
              options={villages}
              value={village}
              onChange={setVillage}
              placeholder={!taluk ? t('register.location.selectTalukFirst') : t('register.location.villagePlaceholder')}
              disabled={!taluk}
              allowCustom
            />
            <div>
              <label className="field-label">{t('register.location.pincode')}</label>
              <AppInput
                required
                pattern="[0-9]{6}"
                inputMode="numeric"
                maxLength={6}
                className="field-input"
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
              />
            </div>
            <button type="submit" disabled={submitting || !district || !taluk || !village || !pincode} className="btn-primary w-full">
              {submitting ? t('common.saving') : t('common.continue')}
            </button>
          </form>
        )}

        {step === 'aadhar_form' && (
          <form onSubmit={handleAadharFormSubmit} className="animate-slide-up space-y-4">
            <div>
              <label className="field-label">{t('register.aadhar.numberLabel')}</label>
              <AppInput
                required
                pattern="[0-9]{12}"
                inputMode="numeric"
                maxLength={12}
                className="field-input"
                value={aadharNumber}
                onChange={(e) => setAadharNumber(e.target.value)}
              />
            </div>
            <p className="text-small text-muted">{t('register.aadhar.verificationNote')}</p>
            <button type="submit" disabled={submitting} className="btn-primary w-full">
              {submitting ? t('common.saving') : t('register.aadhar.sendCode')}
            </button>
          </form>
        )}

        {step === 'aadhar_otp' && (
          <form onSubmit={handleAadharOtpSubmit} className="animate-slide-up space-y-4">
            {aadharDevCode && (
              <p className="rounded bg-accent-light px-3 py-2 text-p2 text-accent-dark">
                {t('register.aadhar.demoModeNotice')} <strong>{aadharDevCode}</strong>.
              </p>
            )}
            <div>
              <label className="field-label">{t('register.aadhar.enterCode')}</label>
              <AppInput required inputMode="numeric" className="field-input" value={aadharOtp} onChange={(e) => setAadharOtp(e.target.value)} />
            </div>
            <button type="submit" disabled={submitting} className="btn-primary w-full">
              {submitting ? t('register.otp.verifying') : t('register.aadhar.verify')}
            </button>
          </form>
        )}

        {step === 'land' && (
          <form onSubmit={handleLandRecordsSubmit} className="animate-slide-up space-y-4">
            <p className="text-small text-muted">{t('register.land.intro')}</p>
            <div className="rounded-lg border border-border bg-paper p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-small-strong text-ink">{tx("Auto-fill from Patta/Chitta (Optional)")}</p>
                  <p className="text-[11px] text-muted">{tx("Extracts survey number & land location only — never reads Aadhaar digits.")}</p>
                </div>
                <label className={`btn-outline cursor-pointer px-3 py-1.5 text-[12px] ${ocrBusy ? 'pointer-events-none opacity-60' : ''}`}>
                  <span>{ocrBusy ? tx("Reading...") : tx("Upload & Auto-fill")}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    disabled={ocrBusy}
                    onChange={handleOcrExtract}
                  />
                </label>
              </div>
              {ocrNote && <p className="mt-2 text-[11px] font-semibold text-primary">{ocrNote}</p>}
            </div>
            <SearchableSelect
              label={t('register.land.district')}
              options={districts}
              value={landDistrict}
              onChange={(v) => { setLandDistrict(v); setLandTaluk(''); setLandVillage(''); }}
              placeholder={t('register.land.districtPlaceholder')}
            />
            <SearchableSelect
              label={t('register.land.taluk')}
              options={landTaluks}
              value={landTaluk}
              onChange={(v) => { setLandTaluk(v); setLandVillage(''); }}
              placeholder={!landDistrict ? t('register.location.selectDistrictFirst') : t('register.land.talukPlaceholder')}
              disabled={!landDistrict}
              allowCustom
            />
            <SearchableSelect
              label={t('register.land.village')}
              options={landVillages}
              value={landVillage}
              onChange={setLandVillage}
              placeholder={!landTaluk ? t('register.location.selectTalukFirst') : t('register.land.villagePlaceholder')}
              disabled={!landTaluk}
              allowCustom
            />
            <div>
              <label className="field-label">{t('register.land.patta')}</label>
              <AppInput required className="field-input" value={pattaNumber} onChange={(e) => setPattaNumber(e.target.value)} />
            </div>
            <div>
              <label className="field-label">{t('register.land.surveyChitta')}</label>
              <AppInput required className="field-input" value={chittaNumber} onChange={(e) => setChittaNumber(e.target.value)} />
            </div>
            <p className="text-small text-muted">{t('register.land.verificationNote')}</p>

            <div>
              <label className="field-label">{t('register.land.tenureQuestion')}</label>
              <ThemedSelect
                value={landTenure}
                onChange={(val) => { setLandTenure(val); setLeaseDocument(null); }}
                options={[
                  { value: 'owned', label: t('register.land.owned') },
                  { value: 'leased', label: t('register.land.leased') },
                  { value: 'rented', label: t('register.land.rented') },
                ]}
              />
            </div>
            {landTenure !== 'owned' && (
              <div className="animate-slide-up">
                <label className="field-label">{t('register.land.uploadLease')}</label>
                <input
                  required
                  type="file"
                  accept="application/pdf,image/jpeg,image/png"
                  className="field-input"
                  onChange={(e) => setLeaseDocument(e.target.files?.[0] || null)}
                />
                <p className="mt-1 text-small text-muted">{t('register.land.uploadHint')}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !landDistrict || !landTaluk || !landVillage}
              className="btn-primary w-full"
            >
              {submitting ? t('common.saving') : t('common.continue')}
            </button>
          </form>
        )}

        {step === 'policy' && (
          <div className="animate-slide-up space-y-4">
            <div className="max-h-48 overflow-y-auto rounded border border-border bg-paper p-3 text-small text-muted">
              {t('register.policy.text')}
            </div>
            <label className="flex items-start gap-2 text-p2">
              <input type="checkbox" className="mt-1" checked={policyChecked} onChange={(e) => setPolicyChecked(e.target.checked)} />
              {t('register.policy.agree')}
            </label>
            <button type="button" disabled={submitting || !policyChecked} onClick={handlePolicyAccept} className="btn-primary w-full">
              {submitting ? t('register.policy.continuing') : t('common.continue')}
            </button>
          </div>
        )}

        {step === 'centres' && (
          <div className="animate-slide-up space-y-4">
            <p className="text-p2 text-muted">{t('register.centres.intro')}</p>
            <CentreMultiSelect
              showNearby
              pincode={pincode}
              district={district}
              centres={allCentres}
              selectedIds={selectedCentreIds}
              onChange={setSelectedCentreIds}
            />
            <button
              type="button"
              disabled={submitting || selectedCentreIds.length === 0}
              onClick={handleCentresSubmit}
              className="btn-primary w-full"
            >
              {submitting ? t('register.centres.finishingUp') : t('register.centres.finish')}
            </button>
          </div>
        )}
        </MotionDiv>

        {step === 'basic' && (
          <p className="mt-5 text-center text-p2 text-ink">
            {t('register.alreadyRegistered')}{' '}
            <Link to="/farmer/login" className="font-bold text-primary font-semibold no-underline hover:opacity-80 hover:text-primary-dark">
              {t('register.loginHere')}
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}
