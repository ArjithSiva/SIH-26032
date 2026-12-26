import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Map as MapIcon, MapPin, Search, Wheat } from 'lucide-react';
import SearchableSelect from '../components/SearchableSelect.jsx';
import MapButton from '../components/MapButton.jsx';
import { SkeletonGrid } from '../components/Skeleton.jsx';
import api from '../api/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import { MotionDiv, cardMotion } from '../components/motion.js';
import { tx } from '../i18n/runtime.js';
import AppInput from '../components/AppInput.jsx';

const DAY_KEYS = {
  MO: 'day.mon', TU: 'day.tue', WE: 'day.wed', TH: 'day.thu',
  FR: 'day.fri', SA: 'day.sat', SU: 'day.sun',
};

function CentreCard({ c, t, preferred, onToggle }) {
  useLanguage();
  return (
    <MotionDiv className="card card-hover flex h-full flex-col justify-between gap-3" {...cardMotion}>
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-p1-strong text-ink">{tx(c.name)}</p>
            <div className="mt-0.5 flex flex-wrap items-center gap-2">
              <p className="font-mono text-[11px] font-semibold text-accent">{c.codePrefix}</p>
              {c.distanceKm != null && (
                <span className="inline-flex items-center gap-1 rounded bg-primary-light px-2 py-0.5 font-mono text-[11px] font-bold text-primary">
                  <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                  {c.distanceKm}{' '}{tx("km away")}
                </span>
              )}
            </div>
          </div>
          <MapButton centre={c} label={t('common.viewOnMap')} />
        </div>
        <p className="mt-1 text-p2 text-muted">
          {[c.village, c.taluk, c.district].filter(Boolean).map((x) => tx(x)).join(', ')}
          {c.pincode ? ` · ${c.pincode}` : ''}
        </p>

        <div className="mt-3 grid grid-cols-1 gap-2 rounded border border-border bg-paper p-2.5 text-center text-[12px] sm:grid-cols-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase text-muted">{t('centreSchedules.timings')}</p>
            <p className="mt-0.5 flex items-center justify-center gap-1 font-mono font-semibold text-ink">
              <Clock className="h-3 w-3 shrink-0 text-primary" aria-hidden="true" />
              {c.openingTime}–{c.closingTime}
            </p>
          </div>
          <div className="min-w-0 border-y border-border py-1.5 sm:border-x sm:border-y-0 sm:py-0">
            <p className="text-[10px] font-bold uppercase text-muted">{t('centreSchedules.slotLength')}</p>
            <p className="mt-0.5 font-mono font-semibold text-ink">{c.slotDurationMinutes} {t('common.min')}</p>
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase text-muted">{t('centreSchedules.queueLimit')}</p>
            <p className="mt-0.5 font-mono font-semibold text-primary">{c.capacityPerSlot}/{t('common.slot')}</p>
          </div>
        </div>
      </div>

      <div className="space-y-2 border-t border-border pt-2.5 text-small">
        {onToggle && (
          <button type="button" onClick={() => onToggle(c)} aria-pressed={preferred} className={`${preferred ? 'btn-outline' : 'btn-primary'} w-full py-2 text-small`}>
            {preferred ? t('preferred.remove') : t('preferred.add')}
          </button>
        )}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-semibold text-muted">{t('centreSchedules.workingDays')}:</span>
          {(c.workingDays || []).length > 0 ? (
            c.workingDays.map((d) => (
              <span key={d} className="rounded bg-surface-alt px-1.5 py-0.5 text-[11px] font-semibold text-ink">
                {t(DAY_KEYS[d])}
              </span>
            ))
          ) : (
            <span className="rounded bg-primary-light px-1.5 py-0.5 text-[11px] font-semibold text-primary">
              {t('centreSchedules.everyDay')}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Wheat className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
          <span className="font-semibold text-muted">{t('centreSchedules.cropsAccepted')}:</span>
          {c.crops?.length ? (
            c.crops.map((crop) => (
              <span key={crop.name} className="rounded bg-accent-light px-2 py-0.5 text-[11px] font-semibold text-accent">
                {tx(crop.name)}{crop.maxQuantity ? ` (${t('centreSchedules.max')} ${crop.maxQuantity})` : ''}
              </span>
            ))
          ) : (
            <span className="text-muted">—</span>
          )}
        </div>
      </div>
    </MotionDiv>
  );
}

export default function CentreSchedules() {
  const { session, updateProfile } = useAuth();
  const { t } = useLanguage();
  const isFarmer = session?.role === 'farmer';

  const [myCentres, setMyCentres] = useState([]);
  const [centres, setCentres] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [cropOptions, setCropOptions] = useState([]);
  const [district, setDistrict] = useState('');
  const [crop, setCrop] = useState('');
  const [pincode, setPincode] = useState(() => session?.profile?.pincode || '');
  const [originInfo, setOriginInfo] = useState(null);
  const [pincodeError, setPincodeError] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const validPincode = pincode.replace(/\D/g, '').length === 6 ? pincode.replace(/\D/g, '') : '';

  useEffect(() => {
    if (isFarmer) {
      const preferredIds = (session.profile.preferredCentres || []).map((c) => (typeof c === 'string' ? c : c._id));
      if (preferredIds.length) {
        api.get('/centres', { params: { ids: preferredIds.join(',') } }).then(({ data }) => setMyCentres(data));
      } else {
        setMyCentres([]);
      }
    }
  }, [isFarmer, session]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setPincodeError('');

    if (validPincode) {
      api
        .get('/centres/nearest', {
          params: {
            pincode: validPincode,
            crop: crop || undefined,
            limit: 60,
          },
        })
        .then(({ data }) => {
          if (!active) return;
          setCentres(Array.isArray(data?.centres) ? data.centres : []);
          setOriginInfo(data?.origin || null);
        })
        .catch((err) => {
          if (!active) return;
          setOriginInfo(null);
          setCentres([]);
          setPincodeError(err.response?.data?.message || 'Could not resolve pincode');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else {
      setOriginInfo(null);
      api
        .get('/centres', {
          params: {
            district: district || undefined,
            crop: crop || undefined,
          },
        })
        .then(({ data }) => {
          if (!active) return;
          setCentres(Array.isArray(data) ? data : []);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }

    return () => {
      active = false;
    };
  }, [district, crop, validPincode]);

  useEffect(() => {
    api.get('/centres/districts').then(({ data }) => setDistricts(data));
    api
      .get('/admin/crop-rates')
      .then(({ data }) => {
        if (Array.isArray(data)) {
          setCropOptions(data.map((r) => r.crop).filter(Boolean).sort());
        }
      })
      .catch(() => {});
  }, []);

  const [preferredError, setPreferredError] = useState('');

  async function togglePreferred(centre) {
    const ids = (session.profile.preferredCentres || []).map((c) => (typeof c === 'string' ? c : c._id));
    const next = ids.includes(centre._id) ? ids.filter((id) => id !== centre._id) : [...ids, centre._id];
    setPreferredError('');
    try {
      const { data } = await api.put(`/farmers/${session.profile._id}/preferred-centres`, { centreIds: next });
      updateProfile({ preferredCentres: data.preferredCentres });
    } catch (err) {
      setPreferredError(err.response?.data?.message || t('panel.saveFailed'));
    }
  }

  const myCentreIds = useMemo(() => new Set(myCentres.map((c) => c._id)), [myCentres]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const pool = centres.filter((c) => {
      if (!validPincode && myCentreIds.has(c._id)) return false;
      if (district && validPincode && c.district !== district) return false;
      if (!q) return true;
      return (
        c.name?.toLowerCase().includes(q) ||
        c.village?.toLowerCase().includes(q) ||
        c.district?.toLowerCase().includes(q) ||
        String(c.pincode || '').includes(q)
      );
    });
    return pool.slice(0, 60);
  }, [centres, search, myCentreIds, validPincode, district]);

  const allDistrictsLabel = t('centreSchedules.allDistricts');
  const allCropsLabel = 'All Crops';

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 md:py-10 animate-fade-in">

      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-wider text-accent">{tx("Direct Procurement Centres")}</p>
          <h1 className="mt-1 text-h1">{t('centreSchedules.title')}</h1>
          <p className="mt-1 text-p2 text-muted">{t('centreSchedules.subtitle')}</p>
        </div>
        <Link to="/centres/map" className="btn-primary inline-flex items-center gap-2 shrink-0">
          <MapIcon className="h-4 w-4" aria-hidden="true" />
          <span>{t('centreMap.viewButton')}</span>
        </Link>
      </div>

      {isFarmer && myCentres.length > 0 && (
        <section className="mt-7">
          <h2 className="mb-3 text-p2-strong uppercase tracking-wider text-muted">{t('centreSchedules.yourCentres')}</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {myCentres.map((c) => <CentreCard key={c._id} c={c} t={t} preferred onToggle={togglePreferred} />)}
          </div>
        </section>
      )}

      {preferredError && <p className="mt-4 text-p2 text-danger">{preferredError}</p>}

      <section className="mt-7">
        {isFarmer && myCentres.length > 0 && (
          <h2 className="mb-3 text-p2-strong uppercase tracking-wider text-muted">{t('centreSchedules.findAnother')}</h2>
        )}

        <div className="card grid grid-cols-1 gap-3 bg-surface-alt/40 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="min-w-0">
            <label className="field-label" htmlFor="centre-pincode-input">{tx("Pincode (Nearest First)")}</label>
            <AppInput
              id="centre-pincode-input"
              inputMode="numeric"
              maxLength={6}
              className="field-input font-mono"
              placeholder="e.g. 600100"
              value={pincode}
              onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            />
          </div>
          <div className="min-w-0">
            <SearchableSelect
              label={tx("Crop Accepted")}
              options={[allCropsLabel, ...cropOptions]}
              value={crop || allCropsLabel}
              onChange={(v) => setCrop(v === allCropsLabel ? '' : v)}
            />
          </div>
          <div className="min-w-0">
            <SearchableSelect
              label={t('centreSchedules.districtLabel')}
              options={[allDistrictsLabel, ...districts]}
              value={district || allDistrictsLabel}
              onChange={(v) => setDistrict(v === allDistrictsLabel ? '' : v)}
            />
          </div>
          <div className="min-w-0">
            <label className="field-label">{t('centreSchedules.searchLabel')}</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <AppInput
                className="field-input pl-9"
                placeholder={tx("Centre, village, or pincode...")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        </div>

        {pincodeError && (
          <p className="mt-2 rounded border border-danger/30 bg-danger-light px-3 py-2 text-small font-semibold text-danger">
            {pincodeError}
          </p>
        )}

        {originInfo && !pincodeError && (
          <p className="mt-3 inline-flex flex-wrap items-center gap-2 rounded border border-border bg-primary-light/60 px-3 py-1.5 text-small font-semibold text-primary">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {tx("Sorted nearest to")}{' '}<strong>{originInfo.pincode}</strong> ({originInfo.area}, {tx(originInfo.district)})
              {crop ? tx(" · Only centres accepting {p0}", { p0: tx(crop) }) : ''}
            </span>
          </p>
        )}

        <p className="mt-3 text-small font-semibold text-muted">
          {filtered.length} {t('centreSchedules.centresCount')}
          {crop ? tx(" accepting {p0}", { p0: tx(crop) }) : ''}
          {filtered.length < centres.length ? ` · ${t('centreSchedules.showingFirst')} ${filtered.length}` : ''}
        </p>

        {loading ? (
          <SkeletonGrid count={4} className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2" />
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            {filtered.map((c) => <CentreCard key={c._id} c={c} t={t} preferred={myCentreIds.has(c._id)} onToggle={isFarmer ? togglePreferred : undefined} />)}
            {filtered.length === 0 && (
              <div className="card col-span-full border-2 border-dashed border-border-strong bg-surface-alt/40 p-8 text-center text-p2 text-muted">
                {t('centreSchedules.noMatches')}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
