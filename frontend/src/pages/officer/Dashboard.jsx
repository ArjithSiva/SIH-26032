import { todayIST } from '../../utils/bookingState.js';
import ThemedDatePicker from '../../components/ThemedDatePicker.jsx';
import { lazy, Suspense, useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Camera, CalendarOff, CalendarClock, ClipboardList, LayoutDashboard, ListOrdered, Map as MapIcon, Monitor, NotebookPen, Settings, User, UserPlus } from 'lucide-react';
import PanelShell, { usePanelSection } from '../../components/panel/PanelShell.jsx';
import StaffProfilePanel from '../../components/panel/StaffProfilePanel.jsx';
import { TimeSelect, localISO } from '../../components/panel/ui.jsx';
import ThemedNumberInput from '../../components/ThemedNumberInput.jsx';
import AnnouncementBanner from '../../components/AnnouncementBanner.jsx';
import Today from './Today.jsx';
import WalkIn from './WalkIn.jsx';
import DaySheet from './DaySheet.jsx';
import Closures from './Closures.jsx';
import Handover from './Handover.jsx';
import api from '../../api/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLiveQueue } from '../../hooks/useLiveQueue.js';
import { useCall } from '../../context/CallContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import NotificationCentre from '../../components/NotificationCentre.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import { MotionDiv, MotionForm, cardMotion, sectionMotion } from '../../components/motion.js';
import { tx } from '../../i18n/runtime.js';
import AppInput from '../../components/AppInput.jsx';
import PasswordInput from '../../components/PasswordInput.jsx';

const OfficerQRScanner = lazy(() => import('../../components/OfficerQRScanner.jsx'));

const NEXT_STAGE = {
  checked_in: 'weighing',
  weighing: 'quality_verification',
  quality_verification: 'procurement_completed',
};

const NEXT_STAGE_KEYS = {
  checked_in: 'officerDashboard.action.startWeighing',
  weighing: 'officerDashboard.action.markQualityVerified',
  quality_verification: 'officerDashboard.action.markProcurementCompleted',
};

const STAGE_KEYS = {
  booked: 'trackBooking.stage.booked',
  checked_in: 'trackBooking.stage.checkedIn',
  weighing: 'trackBooking.stage.weighing',
  quality_verification: 'trackBooking.stage.qualityVerification',
  procurement_completed: 'trackBooking.stage.procurementCompleted',
  payment_processing: 'trackBooking.stage.paymentProcessing',
  payment_completed: 'trackBooking.stage.paymentCompleted',
};

const SUMMARY_KEYS = {
  totalBooked: 'officerDashboard.summary.totalBooked',
  checkedIn: 'officerDashboard.summary.checkedIn',
  completed: 'officerDashboard.summary.completed',
  waiting: 'officerDashboard.summary.waiting',
  remainingToday: 'officerDashboard.summary.remainingToday',
};

function BookingRow({ booking, onRefresh, t }) {
  const [crop, setCrop] = useState(booking.crop || '');
  const [quantity, setQuantity] = useState(booking.quantity || '');
  const [busy, setBusy] = useState(false);
  const { enabled: callsOn, startCall, activeId } = useCall();
  // The farmer's request rings for ten minutes (the queue refreshes itself).
  const ringing = callsOn && booking.callRequestedAt && Date.now() - new Date(booking.callRequestedAt).getTime() < 10 * 60 * 1000;

  async function act(fn) {
    setBusy(true);
    try {
      await fn();
      onRefresh();
    } catch (err) {
      alert(err.response?.data?.message || t('officerDashboard.error.actionFailed'));
    } finally {
      setBusy(false);
    }
  }

  const checkIn = () => act(() => api.post(`/queue/${booking._id}/check-in`));
  const callNext = () => act(() => api.post(`/queue/${booking._id}/call-next`));
  const markAbsent = () => act(() => api.post(`/queue/${booking._id}/mark-absent`));
  const advanceStage = (stage) => act(() => api.post(`/procurement/${booking._id}/stage`, { stage }));
  const saveQuantity = () =>
    act(() => api.post(`/procurement/${booking._id}/quantity`, { crop, quantity: Number(quantity) }));
  // The centre's only payment action now - processing and completing the
  // payment moved to the admin (see paymentController.js). This just sends
  // it to admin's review queue.
  const requestPayment = () => act(() => api.post(`/payments/${booking._id}/request`));

  return (
    <MotionDiv className="card" {...cardMotion}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold text-primary">{booking.token} · {booking.startTime}–{booking.endTime}</p>
          <p className="text-p2 text-muted">{booking.farmer?.name} · {booking.farmer?.mobileNumber}</p>
        </div>
        <div className="flex gap-2">
          <StatusBadge status={booking.queueStatus} booking={booking} />
          {booking.lateArrival && <span className="badge bg-danger-light text-danger">{tx('Late arrival')}</span>}
          <StatusBadge status={booking.paymentStatus} />
        </div>
      </div>

      <p className="mt-2 text-small text-muted">{t('officerDashboard.stageLabel')}: {t(STAGE_KEYS[booking.procurementStage] || '') || booking.procurementStage.replace(/_/g, ' ')}</p>

      <div className="mt-3 flex flex-wrap gap-2">
        {ringing && ['waiting', 'processing'].includes(booking.queueStatus) && (
          <button type="button" disabled={Boolean(activeId)} onClick={() => startCall(booking._id, `${booking.token} · ${booking.farmer?.name || ''}`)} className="btn-accent text-p2">{tx('Join call')}</button>
        )}
        {booking.procurementStage === 'booked' && booking.queueStatus === 'waiting' && booking.date === todayIST() && (
          <button disabled={busy} onClick={checkIn} className="btn-outline text-p2">{t('officerDashboard.action.checkIn')}</button>
        )}

        {booking.procurementStage === 'checked_in' && booking.queueStatus === 'waiting' && (
          <>
            <button disabled={busy} onClick={callNext} className="btn-primary text-p2">{t('officerDashboard.action.callNext')}</button>
            <button disabled={busy} onClick={markAbsent} className="btn-outline text-p2">{t('officerDashboard.action.markAbsent')}</button>
          </>
        )}

        {/* Procurement paperwork (weighing/quality/completion) can - and
            often does - continue after the live queue has moved on to the
            next farmer (queueStatus flips to 'completed' the moment
            someone else in the same slot is called next). Gating this on
            queueStatus === 'processing' left a booking permanently stuck
            with no way forward the moment that happened - it's gated on
            procurementStage alone now, only excluding a booking that was
            actually marked absent or cancelled. */}
        {NEXT_STAGE[booking.procurementStage] && !['absent', 'cancelled'].includes(booking.queueStatus) && (
          <button
            disabled={busy}
            onClick={() => advanceStage(NEXT_STAGE[booking.procurementStage])}
            className="btn-primary text-p2"
          >
            {t(NEXT_STAGE_KEYS[booking.procurementStage])}
          </button>
        )}
      </div>

      {(booking.procurementStage === 'weighing' || booking.procurementStage === 'quality_verification') && (
        <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-border pt-3">
          <div>
            <label className="field-label">{t('officerDashboard.crop')}</label>
            <AppInput className="field-input w-32" value={crop} onChange={(e) => setCrop(e.target.value)} />
          </div>
          <div>
            <label className="field-label">{t('officerDashboard.quantity')} ({booking.unit || t('qrGatePass.unitFallback')}s)</label>
            <AppInput
              inputMode="numeric"
              className="field-input w-28"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value.replace(/[^\d.]/g, ''))}
            />
          </div>
          <button disabled={busy || !crop || !quantity} onClick={saveQuantity} className="btn-outline text-p2">
            {t('common.save')}
          </button>
        </div>
      )}

      {booking.procurementStage === 'procurement_completed' && booking.paymentStatus === 'pending' && (
        <div className="mt-3 border-t border-border pt-3">
          <button disabled={busy} onClick={requestPayment} className="btn-outline text-p2">
            {t('officerDashboard.action.requestPayment')}
          </button>
        </div>
      )}

      {booking.paymentStatus === 'requested' && (
        <p className="mt-3 border-t border-border pt-3 text-p2 text-muted">{t('officerDashboard.payment.awaitingAdmin')}</p>
      )}

      {booking.paymentStatus === 'processing' && (
        <p className="mt-3 border-t border-border pt-3 text-p2 text-muted">{t('officerDashboard.payment.beingProcessed')}</p>
      )}
    </MotionDiv>
  );
}

const DAY_KEYS = {
  MO: 'day.mon', TU: 'day.tue', WE: 'day.wed', TH: 'day.thu',
  FR: 'day.fri', SA: 'day.sat', SU: 'day.sun',
};
const ALL_DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

function CentreSettingsPanel({ centreId, t }) {
  useLanguage();
  const [centre, setCentre] = useState(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const [openingTime, setOpeningTime] = useState('');
  const [closingTime, setClosingTime] = useState('');
  const [slotDurationMinutes, setSlotDurationMinutes] = useState('');
  const [capacityPerSlot, setCapacityPerSlot] = useState('');
  const [workingDays, setWorkingDays] = useState([]);
  const [inventoryCapacity, setInventoryCapacity] = useState('');
  const [crops, setCrops] = useState([]); // [{name, maxQuantity}]

  useEffect(() => {
    api.get(`/centres/${centreId}`).then(({ data }) => {
      setCentre(data);
      setOpeningTime(data.openingTime);
      setClosingTime(data.closingTime);
      setSlotDurationMinutes(data.slotDurationMinutes);
      setCapacityPerSlot(data.capacityPerSlot);
      setWorkingDays(data.workingDays || []);
      setInventoryCapacity(String(data.inventoryCapacity ?? 5000));
      setCrops(data.crops?.length ? data.crops : [{ name: '', maxQuantity: '' }]);
    });
  }, [centreId]);

  function toggleDay(day) {
    setWorkingDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  }

  function updateCropRow(i, field, value) {
    setCrops((prev) => prev.map((c, idx) => (idx === i ? { ...c, [field]: value } : c)));
  }

  function addCropRow() {
    setCrops((prev) => [...prev, { name: '', maxQuantity: '' }]);
  }

  function removeCropRow(i) {
    setCrops((prev) => prev.filter((_, idx) => idx !== i));
  }

  async function handleSave(e) {
    e.preventDefault();
    setError('');
    setSaved(false);
    setSaving(true);
    try {
      const { data } = await api.put(`/centres/${centreId}`, {
        openingTime,
        closingTime,
        slotDurationMinutes: Number(slotDurationMinutes),
        capacityPerSlot: Number(capacityPerSlot),
        workingDays,
        inventoryCapacity: Number(inventoryCapacity),
        crops: crops
          .filter((c) => c.name.trim())
          .map((c) => ({ name: c.name.trim(), maxQuantity: c.maxQuantity ? Number(c.maxQuantity) : null })),
      });
      setCentre(data);
      setSaved(true);
    } catch (err) {
      setError(err.response?.data?.message || t('officerDashboard.settings.saveFailed'));
    } finally {
      setSaving(false);
    }
  }

  if (!centre) return <p className="mt-4 text-p2 text-muted">{t('officerDashboard.settings.loading')}</p>;

  const limits = centre.policyLimits || {};

  return (
    <form onSubmit={handleSave} className="mt-5 space-y-5">
      <p className="text-p2 text-muted">{t('officerDashboard.settings.boundsNote')}</p>
      {error && <p className="text-p2 text-danger">{tx(error)}</p>}
      {saved && <p className="text-p2 text-primary">{t('officerDashboard.settings.saved')}</p>}

      <div>
        <ThemedNumberInput label={t('stock.capacityLabel')} min={limits.minInventoryCapacity ?? 0} step={100} unit={t('stock.bags')} value={inventoryCapacity} onChange={setInventoryCapacity} />
        <p className="mt-1 text-small text-muted">{t('stock.capacityNote', { n: limits.minInventoryCapacity ?? 0 })}</p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="field-label">{t('officerDashboard.settings.openingTime')} <em className="text-muted">({t('officerDashboard.settings.from')} {limits.earliestOpeningTime})</em></label>
          <TimeSelect label={tx("openingTime")} value={openingTime} onChange={setOpeningTime} />
        </div>
        <div>
          <label className="field-label">{t('officerDashboard.settings.closingTime')} <em className="text-muted">({t('officerDashboard.settings.until')} {limits.latestClosingTime})</em></label>
          <TimeSelect label={tx("closingTime")} value={closingTime} onChange={setClosingTime} />
        </div>
        <div>
          <label className="field-label">
            {t('officerDashboard.settings.slotDuration')} <em className="text-muted">({limits.minSlotDurationMinutes}-{limits.maxSlotDurationMinutes})</em>
          </label>
          <ThemedNumberInput aria-label={tx("slotDurationMinutes")} min={limits.minSlotDurationMinutes} max={limits.maxSlotDurationMinutes} value={slotDurationMinutes} onChange={setSlotDurationMinutes} />
        </div>
        <div>
          <label className="field-label">
            {t('officerDashboard.settings.queueLimit')} <em className="text-muted">({limits.minCapacityPerSlot}-{limits.maxCapacityPerSlot})</em>
          </label>
          <ThemedNumberInput aria-label={tx("capacityPerSlot")} min={limits.minCapacityPerSlot} max={limits.maxCapacityPerSlot} value={capacityPerSlot} onChange={setCapacityPerSlot} />
        </div>
      </div>

      <div>
        <label className="field-label">{t('centreSchedules.workingDays')}</label>
        <div className="flex flex-wrap gap-2">
          {ALL_DAYS.map((d) => (
            <button
              type="button"
              key={d}
              onClick={() => toggleDay(d)}
              className={`rounded border px-3 py-1 text-p2 ${
                workingDays.includes(d) ? 'border-primary bg-primary-light text-primary-dark' : 'border-border text-muted'
              }`}
            >
              {t(DAY_KEYS[d])}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="field-label">{t('officerDashboard.settings.cropsHeading')}</label>
        <div className="space-y-2">
          {crops.map((c, i) => (
            <div key={i} className="flex gap-2">
              <AppInput
                className="field-input min-w-0 flex-1"
                placeholder={t('officerDashboard.settings.cropNamePlaceholder')}
                value={c.name}
                onChange={(e) => updateCropRow(i, 'name', e.target.value)}
              />
              <AppInput
                inputMode="numeric"
                className="field-input w-24"
                placeholder={t('officerDashboard.settings.maxQtyPlaceholder')}
                value={c.maxQuantity ?? ''}
                onChange={(e) => updateCropRow(i, 'maxQuantity', e.target.value.replace(/\D/g, ''))}
              />
              <button type="button" onClick={() => removeCropRow(i)} className="btn-outline px-3 text-danger">×</button>
            </div>
          ))}
        </div>
        <button type="button" onClick={addCropRow} className="mt-2 text-p2 text-primary font-semibold no-underline hover:opacity-80">+ {t('officerDashboard.settings.addCrop')}</button>
      </div>

      <button type="submit" disabled={saving} className="btn-primary w-full">
        {saving ? t('common.saving') : t('officerDashboard.settings.save')}
      </button>
    </form>
  );
}

function ChangeOfficerPasswordPanel({ centreId, t }) {
  useLanguage();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccess(false);
    if (newPassword !== confirmPassword) {
      setError(t('officerDashboard.password.mismatch'));
      return;
    }
    setSaving(true);
    try {
      await api.put(`/centres/${centreId}/password`, { currentPassword, newPassword });
      setSuccess(true);
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
    } catch (err) {
      setError(err.response?.data?.message || t('officerDashboard.password.changeFailed'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <MotionForm onSubmit={handleSubmit} className="card mt-5 space-y-3" {...sectionMotion}>
      <h2 className="text-p2 font-semibold text-muted">{t('officerDashboard.password.heading')}</h2>
      {error && <p className="text-p2 text-danger">{tx(error)}</p>}
      {success && <p className="text-p2 text-primary">{t('officerDashboard.password.updated')}</p>}
      <PasswordInput required placeholder={t('officerDashboard.password.current')} className="field-input" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
      <PasswordInput required minLength={6} placeholder={t('officerDashboard.password.new')} className="field-input" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
      <PasswordInput required placeholder={t('officerDashboard.password.confirmNew')} className="field-input" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
      <button type="submit" disabled={saving} className="btn-outline w-full">{saving ? t('common.saving') : t('officerDashboard.password.change')}</button>
    </MotionForm>
  );
}

function NoShowButton({ date, onDone, t }) {
  useLanguage();
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => { setAsking(false); setMessage(''); }, [date]);

  async function run() {
    setAsking(false);
    try {
      const { data } = await api.post('/officer/no-shows', { date });
      setMessage(t('noShow.done', { n: data.marked }));
      onDone();
    } catch (err) {
      setMessage(err.response?.data?.message || t('panel.saveFailed'));
    }
  }

  return (
    <div className="mt-4">
      {asking ? (
        <div className="space-y-2 rounded border border-border-strong bg-accent-light p-3" role="alert">
          <p className="text-p2 text-accent-dark">{t('noShow.confirm')}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary" onClick={run}>{t('noShow.yes')}</button>
            <button type="button" className="btn-outline" onClick={() => setAsking(false)}>{t('common.cancel')}</button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn-outline text-small" onClick={() => setAsking(true)}>{t('noShow.button')}</button>
      )}
      {message && <p className="mt-2 text-small text-muted" role="status">{tx(message)}</p>}
    </div>
  );
}

export default function OfficerDashboard() {
  const { session } = useAuth();
  const { t } = useLanguage();
  const centreId = session.profile.centre;
  const [date, setDate] = useState(localISO());
  const [scannerOpen, setScannerOpen] = useState(false);
  const [centre, setCentre] = useState(null);
  const section = (key, icon, label, extra = {}) => ({ key, icon, label: t(label), ...extra });
  const sections = [
    section('today', LayoutDashboard, 'today.heading'),
    section('queue', ListOrdered, 'officerDashboard.tab.queue', { short: t('panel.queue') }),
    section('walkin', UserPlus, 'walkIn.heading'),
    section('daysheet', ClipboardList, 'daySheet.heading'),
    section('closures', CalendarOff, 'closures.heading'),
    section('handover', NotebookPen, 'handover.heading'),
    section('settings', Settings, 'officerDashboard.tab.settings'),
    section('notifications', Bell, 'officerDashboard.tab.notifications'),
    { key: 'profile', icon: User, label: tx('Profile'), short: tx('Profile') },
  ];
  const [tab, select] = usePanelSection(sections);
  const onQueue = tab === 'queue';
  const {
    data: queueData,
    error: liveError,
    refresh: refreshLive,
  } = useLiveQueue(onQueue ? centreId : null, onQueue ? date : null);
  const load = useCallback(() => refreshLive(), [refreshLive]);

  useEffect(() => {
    api.get(`/centres/${centreId}`).then(({ data }) => setCentre(data)).catch(() => {});
  }, [centreId]);

  const kioskCode = centre?.codePrefix || '';
  const links = [
    ...(kioskCode ? [{ to: `/kiosk/${encodeURIComponent(kioskCode)}`, label: t('kiosk.openButton'), icon: Monitor }] : []),
    { to: '/centres/schedules', label: t('nav.centres'), icon: CalendarClock },
    { to: '/centres/map', label: t('panel.map'), icon: MapIcon },
  ];

  return (
    <PanelShell
      title={session.profile.centreName || session.profile.name}
      subtitle={kioskCode}
      translateTitle={Boolean(session.profile.centreName)}
      translateSubtitle={false}
      sections={sections}
      active={tab}
      onSelect={select}
      links={links}
      banner={centre && <AnnouncementBanner audience="officer" district={centre.district} className="no-print mb-4" />}
      actions={onQueue && (
        <>
          <button type="button" onClick={() => setScannerOpen(true)} className="btn-primary min-h-[44px] text-small">
            <Camera className="h-4 w-4" aria-hidden="true" />
            <span>{t('officerScanner.openButton')}</span>
          </button>
          <ThemedDatePicker value={date} onChange={setDate} className="w-44" />
        </>
      )}
    >
      {scannerOpen && (
        <Suspense fallback={null}>
          <OfficerQRScanner
            bookings={queueData?.bookings || []}
            onCheckInBooking={async (bookingId) => {
              await api.post(`/queue/${bookingId}/check-in`);
              refreshLive();
            }}
            onClose={() => setScannerOpen(false)}
          />
        </Suspense>
      )}

      {tab === 'today' && <Today t={t} onOpen={select} />}

      {onQueue && (
        <>
          {liveError && <p className="mb-3 text-p2 text-danger">{liveError}</p>}
          {queueData && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {Object.entries(queueData.summary).map(([key, value]) => (
                <div key={key} className="card !p-3 text-center">
                  <p className="font-mono text-h2 text-primary">{value}</p>
                  <p className="text-small capitalize text-muted">{SUMMARY_KEYS[key] ? t(SUMMARY_KEYS[key]) : key.replace(/([A-Z])/g, ' $1')}</p>
                </div>
              ))}
            </div>
          )}
          {date && date <= localISO() && <NoShowButton date={date} onDone={load} t={t} />}
          <div className="mt-4 space-y-3">
            {queueData?.bookings.length === 0 && (
              <p className="text-p2 text-muted">{t('officerDashboard.noBookings')}</p>
            )}
            {queueData?.bookings.map((b) => (
              <BookingRow key={b._id} booking={b} onRefresh={load} t={t} />
            ))}
          </div>
        </>
      )}

      {tab === 'walkin' && <WalkIn t={t} />}
      {tab === 'daysheet' && <DaySheet t={t} />}
      {tab === 'closures' && <Closures t={t} />}
      {tab === 'handover' && <Handover t={t} />}

      {tab === 'settings' && (
        <div className="max-w-xl">
          <CentreSettingsPanel centreId={centreId} t={t} />
          <ChangeOfficerPasswordPanel centreId={centreId} t={t} />
        </div>
      )}

      {tab === 'notifications' && (
        <NotificationCentre
          fetchUrl={`/notifications/centre/${centreId}`}
          clearUrl={`/notifications/centre/${centreId}`}
          titleKey="officerDashboard.tab.notifications"
        />
      )}

      {tab === 'profile' && <StaffProfilePanel centre={centre} />}
    </PanelShell>
  );
}
