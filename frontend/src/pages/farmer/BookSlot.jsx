import BookTabs from '../../components/BookTabs.jsx';
import MapSheet from '../../components/MapSheet.jsx';
import ThemedNumberInput from '../../components/ThemedNumberInput.jsx';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from '../../components/motionShim.jsx';
import { CheckCircle2, Landmark, Map as MapIcon, Wheat } from 'lucide-react';
import api from '../../api/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { usePWA } from '../../context/PWAContext.jsx';
import CentreMultiSelect from '../../components/CentreMultiSelect.jsx';
import MapButton from '../../components/MapButton.jsx';
import CropQualityPreCheck from '../../components/CropQualityPreCheck.jsx';
import StepIndicator from '../../components/StepIndicator.jsx';
import ThemedDatePicker from '../../components/ThemedDatePicker.jsx';
import ThemedSelect from '../../components/ThemedSelect.jsx';
import { MotionDiv, sectionMotion } from '../../components/motion.js';
import { tx } from '../../i18n/runtime.js';
import { tapHaptic } from '../../utils/haptics.js';

const STAGES = ['crop', 'date', 'centre', 'bank', 'confirm'];
const STAGE_LABELS = ['Crop & Qty', 'Date', 'Centre & Slot', 'Bank Details', 'Confirm'];

function todayISO() { return new Date().toISOString().slice(0, 10); }
function maxDateISO() {
  const d = new Date();
  d.setDate(d.getDate() + 30);
  return d.toISOString().slice(0, 10);
}

/** Distance and remaining storage for one centre in the list. */
function CentreMeta({ item, distance, t }) {
  return (
    <p className="mt-0.5 flex flex-wrap gap-x-2 text-small">
      {distance != null && <span className="font-semibold text-primary">{t('bookSlot.kmAway', { n: distance })}</span>}
      {item.full
        ? <span className="font-semibold text-danger">{t('bookSlot.noSpace', { n: item.bagsFree })}</span>
        : item.bagsFree != null && <span className="text-muted">{t('stock.free', { n: item.bagsFree })}</span>}
    </p>
  );
}

export default function BookSlot() {
  const { session } = useAuth();
  const { t } = useLanguage();
  const { online } = usePWA();
  const navigate = useNavigate();
  const farmerId = session.profile._id;
  const preferredCentreIds = (session.profile.preferredCentres || []).map((c) => (typeof c === 'string' ? c : c._id));

  // Crop-first flow: crop -> date (<=30d calendar) -> centre & slot -> bank -> confirm
  const [stage, setStage] = useState('crop');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [date, setDate] = useState('');
  const [allCentres, setAllCentres] = useState([]);
  const [cropRates, setCropRates] = useState([]);
  const [crop, setCrop] = useState('');
  const [plannedQuantity, setPlannedQuantity] = useState('');
  const bags = Number(plannedQuantity);
  const validBags = Number.isInteger(bags) && bags >= 1;
  const [distances, setDistances] = useState({});
  const [mapOpen, setMapOpen] = useState(false);
  const closeMap = useCallback(() => setMapOpen(false), []);

  const [recommendation, setRecommendation] = useState(null);
  const [usedStatewideFallback, setUsedStatewideFallback] = useState(false);
  const [candidateCentreIds, setCandidateCentreIds] = useState(preferredCentreIds);
  const [showFindAnother, setShowFindAnother] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [loadingRecommendation, setLoadingRecommendation] = useState(false);

  const existingBank = session.profile.bankDetails || {};
  const hasSavedBank = Boolean(existingBank.accountNumber && existingBank.ifscCode);
  const [bankMode, setBankMode] = useState(hasSavedBank ? 'saved' : 'new'); // 'saved' | 'new'
  const [accountHolderName, setAccountHolderName] = useState(existingBank.accountHolderName || '');
  const [bankName, setBankName] = useState(existingBank.bankName || '');
  const [accountNumber, setAccountNumber] = useState('');
  const [confirmAccountNumber, setConfirmAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState(existingBank.ifscCode || '');

  useEffect(() => {
    api.get('/admin/crop-rates').then(({ data }) => setCropRates(data));
    api.get('/centres', { params: { pincode: session.profile.pincode || undefined } }).then(({ data }) => setAllCentres(data));
  }, []);

  const cropOptions = useMemo(() => cropRates.map((r) => r.crop), [cropRates]);
  const selectedCropRate = cropRates.find((r) => r.crop === crop);
  const unit = selectedCropRate?.unit || t('qrGatePass.unitFallback');
  const estimatedValue = selectedCropRate && plannedQuantity
    ? Number((Number(plannedQuantity) * selectedCropRate.ratePerUnit).toFixed(2))
    : null;

  async function loadRecommendations() {
    setError('');
    setLoadingRecommendation(true);
    setSelectedSlot(null);
    setUsedStatewideFallback(false);
    try {
      // The closest centres are offered alongside the preferred ones.
      const { pincode, district } = session.profile;
      let near = [];
      if (pincode || district) {
        const res = await api.get('/centres/nearest', { params: { pincode, district, crop, limit: 5 } }).catch(() => null);
        near = res?.data?.centres || [];
      }
      setDistances(Object.fromEntries(near.filter((c) => c.distanceKm != null).map((c) => [c._id, c.distanceKm])));
      const ids = [...new Set([...near.map((c) => c._id), ...candidateCentreIds])];

      let { data } = await api.get('/centres/recommendations', {
        params: { centreIds: ids.length ? ids.join(',') : undefined, date, crop, quantity: bags },
      });

      if (!data.recommended && (!data.alternatives || data.alternatives.length === 0)) {
        const fallback = await api.get('/centres/recommendations', { params: { date, crop, quantity: bags } });
        data = fallback.data;
        setUsedStatewideFallback(true);
      }

      setRecommendation(data);
      if (data.recommended?.bestSlot) {
        setSelectedSlot({
          centreId: data.recommended.centre._id,
          slotId: data.recommended.bestSlot._id,
          centreName: data.recommended.centre.name,
          slotTime: `${data.recommended.bestSlot.startTime}–${data.recommended.bestSlot.endTime}`,
        });
      }
    } catch (err) {
      setError(err.response?.data?.message || t('bookSlot.error.recommendationsFailed'));
    } finally {
      setLoadingRecommendation(false);
    }
  }

  function proceedToCentreStep() {
    setStage('centre');
    loadRecommendations();
  }

  function pickAlternative(alt) {
    if (!alt.bestSlot) return;
    setSelectedSlot({
      centreId: alt.centre._id,
      slotId: alt.bestSlot._id,
      centreName: alt.centre.name,
      slotTime: `${alt.bestSlot.startTime}–${alt.bestSlot.endTime}`,
    });
    tapHaptic(10);
  }

  async function handleConfirm() {
    setError('');
    setSubmitting(true);
    try {
      // When reusing saved bank details, omit bankDetails so the backend uses
      // farmer.bankDetails directly (never sends masked characters).
      const bankDetails =
        bankMode === 'new' && accountNumber
          ? { accountHolderName, bankName, accountNumber, ifscCode }
          : undefined;
      const { data: booking } = await api.post('/bookings', {
        farmerId,
        slotId: selectedSlot.slotId,
        crop,
        plannedQuantity: bags,
        bankDetails,
        channel: 'web',
      });
      tapHaptic(16);
      navigate(`/farmer/track/${booking.token}`);
    } catch (err) {
      setError(err.response?.data?.message || t('bookSlot.error.bookingFailed'));
    } finally {
      setSubmitting(false);
    }
  }

  const bankValid =
    bankMode === 'saved' && hasSavedBank
      ? true
      : Boolean(accountHolderName && bankName && ifscCode && accountNumber && accountNumber === confirmAccountNumber);

  const stageIndex = STAGES.indexOf(stage);

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-5 md:py-10 animate-fade-in">
      <BookTabs />
      {mapOpen && <MapSheet onClose={closeMap} />}

      <button type="button" onClick={() => setMapOpen(true)} className="btn-outline float-right ml-3 px-3 py-2 text-small md:hidden">
        <MapIcon className="h-4 w-4" aria-hidden="true" />
        <span>{t('centreMap.navLabel')}</span>
      </button>
      <div className="border-b border-border pb-5">
        <p className="text-[12px] font-bold uppercase tracking-wider text-accent">{tx("Slot Scheduling")}</p>
        <h1 className="mt-1 text-h1">{t('bookSlot.title')}</h1>
        <p className="mt-1 text-p2 text-muted">{tx("Choose your crop, pick a calendar date up to 30 days ahead, and reserve the shortest-wait slot.")}</p>
      </div>

      <div className="mt-6">
        <StepIndicator steps={STAGE_LABELS} currentStep={stageIndex} />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.85fr)]">
        {/* Left: Active Booking Step */}
        <MotionDiv className="card space-y-5" {...sectionMotion}>
          {error && <p className="rounded border border-danger bg-danger-light px-3 py-2 text-p2 font-medium text-danger">{tx(error)}</p>}

          {stage === 'crop' && (
            <div className="animate-slide-up space-y-4">
              <div className="flex items-center gap-2 border-b border-border pb-3">
                <Wheat className="h-5 w-5 text-primary" aria-hidden="true" />
                <h2 className="text-h3">{tx("Select Crop & Planned Quantity")}</h2>
              </div>
              <div>
                <label className="field-label">{t('bookSlot.crop.label')}</label>
                <ThemedSelect
                  value={crop}
                  onChange={setCrop}
                  searchable
                  placeholder={t('bookSlot.crop.selectPlaceholder')}
                  options={cropOptions}
                />
                {cropOptions.length === 0 && (
                  <p className="mt-1 text-small text-muted">{t('bookSlot.crop.noneConfigured')}</p>
                )}
              </div>
              <div>
                <label className="field-label">{t('bookSlot.crop.quantityLabel')} ({unit})</label>
                <ThemedNumberInput
                  aria-label={t('bookSlot.crop.quantityLabel')}
                  min={1}
                  placeholder="e.g. 20"
                  unit={unit}
                  value={plannedQuantity}
                  onChange={setPlannedQuantity}
                />
              </div>
              {!validBags && <p className="text-small text-muted">{t('bookSlot.minBags')}</p>}
              <button type="button" disabled={!crop || !validBags} onClick={() => setStage('date')} className="btn-primary w-full">{tx("{p0} to Date Selection", { p0: t('common.continue') })}</button>
            </div>
          )}

          {stage === 'date' && (
            <div className="animate-slide-up space-y-4">
              <div className="border-b border-border pb-3">
                <h2 className="text-h3">{tx("Choose Procurement Date")}</h2>
                <p className="text-small text-muted">{tx("Calendar-only picker — select any day from today up to 30 days ahead.")}</p>
              </div>
              <div>
                <label className="field-label">{t('bookSlot.date.label')}</label>
                <ThemedDatePicker
                  min={todayISO()}
                  max={maxDateISO()}
                  value={date}
                  onChange={setDate}
                  placeholder={tx("DD/MM/YYYY")}
                />
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => setStage('crop')} className="btn-outline flex-1">{t('common.back')}</button>
                <button type="button" disabled={!date} onClick={proceedToCentreStep} className="btn-primary flex-1">
                  {t('bookSlot.crop.findCentre')}
                </button>
              </div>
            </div>
          )}

          {stage === 'centre' && (
            <div className="animate-slide-up space-y-4">
              <div className="border-b border-border pb-3">
                <h2 className="text-h3">{tx("Pick Procurement Centre & Slot")}</h2>
                <p className="text-small text-muted">{tx("Showing open centres accepting")}{' '}<strong>{tx(crop)}</strong>{' '}{tx("on")}{' '}<span className="font-mono">{date}</span>.</p>
              </div>

              {loadingRecommendation && <p className="text-p2 text-muted">{t('bookSlot.centre.checking')} {tx(crop)}...</p>}

              {usedStatewideFallback && !loadingRecommendation && (
                <p className="rounded border border-accent bg-accent-light px-3 py-2 text-p2 font-medium text-accent">
                  {t('bookSlot.centre.statewideFallback')} {tx(crop)}.
                </p>
              )}

              {recommendation?.recommended && (
                <div
                  className={`rounded-lg border-2 p-4 transition-colors ${
                    selectedSlot?.slotId === recommendation.recommended.bestSlot?._id
                      ? 'border-primary bg-primary-light/70'
                      : 'border-border-strong bg-paper'
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="badge bg-primary text-white">{t('bookSlot.centre.recommended')}</span>
                    <MapButton centre={recommendation.recommended.centre} label={t('common.viewOnMap')} />
                  </div>
                  <p className="text-p1-strong text-ink">{tx(recommendation.recommended.centre.name)}</p>
                  <CentreMeta item={recommendation.recommended} distance={distances[recommendation.recommended.centre._id]} t={t} />
                  <p className="mt-1 font-mono text-small text-muted">
                    {recommendation.recommended.bestSlot
                      ? `${recommendation.recommended.bestSlot.startTime}–${recommendation.recommended.bestSlot.endTime} · ${recommendation.recommended.bestSlot.bookedCount} ${t('bookSlot.centre.alreadyInQueue')}`
                      : t('bookSlot.centre.noSlotAvailable')}
                  </p>
                  {recommendation.recommended.bestSlot && (
                    <button
                      type="button"
                      onClick={() => pickAlternative(recommendation.recommended)}
                      className="btn-primary mt-3 px-4 py-2 text-small"
                    >
                      {selectedSlot?.slotId === recommendation.recommended.bestSlot._id ? (
                        <><CheckCircle2 className="h-4 w-4" aria-hidden="true" /> {t('bookSlot.centre.selected')}</>
                      ) : (
                        t('bookSlot.centre.chooseThis')
                      )}
                    </button>
                  )}
                </div>
              )}

              {recommendation?.alternatives?.length > 0 && (
                <div className="space-y-2.5">
                  <p className="field-label">
                    {t('bookSlot.centre.otherCentres')}
                  </p>
                  {[...recommendation.alternatives].sort((a, b) => (distances[a.centre._id] ?? Infinity) - (distances[b.centre._id] ?? Infinity)).map((alt) => {
                    const isPicked = selectedSlot?.slotId === alt.bestSlot?._id;
                    return (
                      <div
                        key={alt.centre._id}
                        className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border-[1.5px] p-3.5 transition-colors ${
                          isPicked ? 'border-primary bg-primary-light/60' : 'border-border bg-surface hover:border-border-strong'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-p2-strong text-ink">{tx(alt.centre.name)}</p>
                            <MapButton centre={alt.centre} label={t('common.viewOnMap')} />
                          </div>
                          <CentreMeta item={alt} distance={distances[alt.centre._id]} t={t} />
                          <p className="mt-0.5 font-mono text-small text-muted">
                            {alt.bestSlot ? `${alt.bestSlot.startTime}–${alt.bestSlot.endTime} · ${alt.bestSlot.bookedCount} ${t('bookSlot.centre.inQueue')}` : t('bookSlot.centre.noSlotAvailable')}
                          </p>
                        </div>
                        {alt.bestSlot && (
                          <button
                            type="button"
                            onClick={() => pickAlternative(alt)}
                            className={isPicked ? 'btn-primary px-3.5 py-1.5 text-small' : 'btn-outline px-3.5 py-1.5 text-small'}
                          >
                            {isPicked ? t('bookSlot.centre.selected') : t('bookSlot.centre.choose')}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setMapOpen(true)} className="btn-outline px-3.5 py-2 text-small md:hidden">
                  <MapIcon className="h-4 w-4" aria-hidden="true" />
                  <span>{t('centreMap.navLabel')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowFindAnother((v) => !v)}
                  className="btn-outline px-3.5 py-2 text-small"
                >
                  {showFindAnother ? t('common.hide') : t('bookSlot.centre.findAnother')}
                </button>
              </div>

              {showFindAnother && (
                <div className="rounded-lg border border-border bg-paper p-3.5">
                  <CentreMultiSelect centres={allCentres} selectedIds={candidateCentreIds} onChange={setCandidateCentreIds} />
                  <button type="button" onClick={loadRecommendations} className="btn-outline mt-3 w-full text-small">
                    {t('bookSlot.centre.refresh')}
                  </button>
                </div>
              )}

              <div className="flex gap-2">
                <button type="button" onClick={() => setStage('date')} className="btn-outline flex-1">{t('common.back')}</button>
                <button type="button" disabled={!selectedSlot} onClick={() => setStage('bank')} className="btn-primary flex-1">
                  {t('common.continue')}
                </button>
              </div>
            </div>
          )}

          {stage === 'bank' && (
            <div className="animate-slide-up space-y-4">
              <div className="flex items-center gap-2 border-b border-border pb-3">
                <Landmark className="h-5 w-5 text-primary" aria-hidden="true" />
                <div>
                  <h2 className="text-h3">{t('bookSlot.bank.heading')}</h2>
                  <p className="text-small text-muted">{t('bookSlot.bank.subtitle')}</p>
                </div>
              </div>

              {hasSavedBank && (
                <div className="space-y-2.5" role="radiogroup" aria-label={tx("Bank account option")}>
                  <label
                    className={`flex cursor-pointer items-start gap-3 rounded-lg border-2 p-4 transition-colors ${
                      bankMode === 'saved'
                        ? 'border-primary bg-primary-light/60'
                        : 'border-border bg-paper hover:border-border-strong'
                    }`}
                  >
                    <input
                      type="radio"
                      name="bankMode"
                      value="saved"
                      checked={bankMode === 'saved'}
                      onChange={() => setBankMode('saved')}
                      className="mt-1 h-4 w-4 accent-[#14532D]"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-p2-strong text-ink">{tx("Use saved bank & payment details")}</p>
                      <dl className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1 text-small sm:grid-cols-2">
                        <div>
                          <dt className="text-muted">{tx("Account Holder")}</dt>
                          <dd className="font-semibold text-ink">{existingBank.accountHolderName || '—'}</dd>
                        </div>
                        <div>
                          <dt className="text-muted">{tx("Bank Name")}</dt>
                          <dd className="font-semibold text-ink">{existingBank.bankName || '—'}</dd>
                        </div>
                        <div>
                          <dt className="text-muted">{tx("Account Number")}</dt>
                          <dd className="font-mono font-semibold text-ink">
                            ••••{String(existingBank.accountNumber).slice(-4)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted">{tx("IFSC")}</dt>
                          <dd className="font-mono font-semibold text-ink">{existingBank.ifscCode || '—'}</dd>
                        </div>
                      </dl>
                    </div>
                  </label>

                  <label
                    className={`flex cursor-pointer items-center gap-3 rounded-lg border-2 p-3.5 transition-colors ${
                      bankMode === 'new'
                        ? 'border-primary bg-primary-light/40'
                        : 'border-border bg-surface hover:border-border-strong'
                    }`}
                  >
                    <input
                      type="radio"
                      name="bankMode"
                      value="new"
                      checked={bankMode === 'new'}
                      onChange={() => setBankMode('new')}
                      className="h-4 w-4 accent-[#14532D]"
                    />
                    <span className="text-p2-strong text-ink">{tx("Use different bank details")}</span>
                  </label>
                </div>
              )}

              <AnimatePresence initial={false}>
                {(!hasSavedBank || bankMode === 'new') && (
                  <motion.div
                    key="new-bank-form"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    className="space-y-4 overflow-hidden"
                  >
                    <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                      <div>
                        <label className="field-label">{t('bookSlot.bank.accountHolderName')}</label>
                        <input placeholder={t('bookSlot.bank.accountHolderPlaceholder')} className="field-input" value={accountHolderName} onChange={(e) => setAccountHolderName(e.target.value)} />
                      </div>
                      <div>
                        <label className="field-label">{t('bookSlot.bank.bankName')}</label>
                        <input placeholder={t('bookSlot.bank.bankNamePlaceholder')} className="field-input" value={bankName} onChange={(e) => setBankName(e.target.value)} />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="field-label">{t('bookSlot.bank.accountNumber')}</label>
                        <input inputMode="numeric" className="field-input font-mono" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} />
                      </div>
                      <div>
                        <label className="field-label">{t('bookSlot.bank.confirmAccountNumber')}</label>
                        <input inputMode="numeric" className="field-input font-mono" value={confirmAccountNumber} onChange={(e) => setConfirmAccountNumber(e.target.value)} />
                        {accountNumber && confirmAccountNumber && accountNumber !== confirmAccountNumber && (
                          <p className="mt-1 text-small font-medium text-danger">{t('bookSlot.bank.mismatch')}</p>
                        )}
                      </div>
                    </div>
                    <div>
                      <label className="field-label">{t('bookSlot.bank.ifsc')}</label>
                      <input placeholder={tx("e.g. SBIN0001234")} className="field-input font-mono uppercase" value={ifscCode} onChange={(e) => setIfscCode(e.target.value.toUpperCase())} />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="flex gap-2">
                <button type="button" onClick={() => setStage('centre')} className="btn-outline flex-1">{t('common.back')}</button>
                <button type="button" disabled={!bankValid} onClick={() => setStage('confirm')} className="btn-primary flex-1">
                  {t('common.continue')}
                </button>
              </div>
            </div>
          )}

          {stage === 'confirm' && selectedSlot && (
            <div className="animate-slide-up space-y-4">
              <div className="border-b border-border pb-3">
                <h2 className="text-h3">{tx("Review & Confirm Booking")}</h2>
                <p className="text-small text-muted">{t('bookSlot.confirm.pleaseConfirm')}</p>
              </div>
              <div className="rounded-lg border border-border-strong bg-paper p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-accent">{tx("Selected Centre")}</p>
                    <p className="text-p1-strong text-ink">{selectedSlot.centreName}</p>
                  </div>
                  <MapButton centre={allCentres.find((c) => c._id === selectedSlot.centreId)} label={t('common.viewOnMap')} />
                </div>
                <div className="my-3.5 border-t-2 border-dashed border-border-strong" />
                <dl className="grid grid-cols-2 gap-y-2 text-p2">
                  <dt className="text-muted">{tx("Date")}</dt>
                  <dd className="text-right font-mono font-semibold text-ink">{date}</dd>
                  <dt className="text-muted">{tx("Slot Time")}</dt>
                  <dd className="text-right font-mono font-semibold text-ink">{selectedSlot.slotTime || '—'}</dd>
                  <dt className="text-muted">{tx("Crop & Quantity")}</dt>
                  <dd className="text-right font-semibold text-ink">{tx(crop)} · {plannedQuantity || '—'} {unit}(s)</dd>
                  <dt className="text-muted">{tx("Est. MSP Payout")}</dt>
                  <dd className="text-right font-mono font-bold text-primary">
                    {estimatedValue != null ? `₹${estimatedValue.toLocaleString('en-IN')}` : '—'}
                  </dd>
                </dl>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => setStage('bank')} className="btn-outline flex-1">{t('common.back')}</button>
                <button
                  type="button"
                  disabled={submitting || !online}
                  title={!online ? t('pwa.needsInternet') : undefined}
                  onClick={handleConfirm}
                  className="btn-accent flex-1 disabled:opacity-60"
                >
                  {!online ? t('pwa.needsInternet') : submitting ? t('bookSlot.confirm.booking') : t('bookSlot.confirm.confirmBooking')}
                </button>
              </div>
            </div>
          )}
        </MotionDiv>

        {/* Right: Sticky Live MSP & Booking Summary Panel */}
        <aside className="card space-y-4 lg:sticky lg:top-24">
          <h2 className="text-small-strong uppercase tracking-wider text-accent">{tx("Live Booking Summary")}</h2>
          <dl className="space-y-2.5 text-p2">
            <div className="flex justify-between gap-2">
              <dt className="text-muted">{tx("Crop")}</dt>
              <dd className="font-semibold text-ink">{tx(crop) || tx("Not selected")}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted">{tx("Official MSP")}</dt>
              <dd className="font-mono font-semibold text-ink">
                {selectedCropRate ? `₹${selectedCropRate.ratePerUnit}/${unit}` : '—'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted">{tx("Quantity")}</dt>
              <dd className="font-mono font-semibold text-ink">
                {plannedQuantity ? `${plannedQuantity} ${unit}(s)` : '—'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted">{tx("Date")}</dt>
              <dd className="font-mono font-semibold text-ink">{date || '—'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted">{tx("Centre")}</dt>
              <dd className="text-right font-semibold text-ink">{selectedSlot?.centreName || '—'}</dd>
            </div>
          </dl>

          <div className="rounded-lg border border-border bg-primary-light p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-primary">{tx("Estimated MSP Payout")}</p>
            <p className="mt-1 font-mono text-[26px] font-bold leading-none text-primary">
              {estimatedValue != null ? `₹${estimatedValue.toLocaleString('en-IN')}` : '₹0'}
            </p>
            <p className="mt-1 text-[11px] text-muted">{tx("Final amount is confirmed after weighing & quality check.")}</p>
          </div>

          <CropQualityPreCheck crop={crop || 'Paddy'} online={online} />
        </aside>
      </div>
    </div>
  );
}
