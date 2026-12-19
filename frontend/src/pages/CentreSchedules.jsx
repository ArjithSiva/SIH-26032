import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Map as MapIcon, Search, Wheat } from 'lucide-react';
import SearchableSelect from '../components/SearchableSelect.jsx';
import BackToHomeButton from '../components/BackToHomeButton.jsx';
import MapButton from '../components/MapButton.jsx';
import { SkeletonGrid } from '../components/Skeleton.jsx';
import api from '../api/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import { MotionDiv, cardMotion } from '../components/motion.js';

const DAY_KEYS = {
  MO: 'day.mon', TU: 'day.tue', WE: 'day.wed', TH: 'day.thu',
  FR: 'day.fri', SA: 'day.sat', SU: 'day.sun',
};

function CentreCard({ c, t }) {
  return (
    <MotionDiv className="card card-hover flex h-full flex-col justify-between gap-3 border-l-4 border-l-primary" {...cardMotion}>
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-p1-strong text-ink">{c.name}</p>
            <p className="font-mono text-[11px] font-semibold text-accent">{c.codePrefix}</p>
          </div>
          <MapButton centre={c} label={t('common.viewOnMap')} />
        </div>
        <p className="mt-1 text-p2 text-muted">{c.village}, {c.taluk}, {c.district}</p>

        <div className="mt-3 grid grid-cols-3 gap-2 rounded border border-border bg-paper p-2.5 text-center text-[12px]">
          <div>
            <p className="text-[10px] font-bold uppercase text-muted">{t('centreSchedules.timings')}</p>
            <p className="mt-0.5 flex items-center justify-center gap-1 font-mono font-semibold text-ink">
              <Clock className="h-3 w-3 text-primary" aria-hidden="true" />
              {c.openingTime}–{c.closingTime}
            </p>
          </div>
          <div className="border-x border-border">
            <p className="text-[10px] font-bold uppercase text-muted">{t('centreSchedules.slotLength')}</p>
            <p className="mt-0.5 font-mono font-semibold text-ink">{c.slotDurationMinutes} {t('common.min')}</p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase text-muted">{t('centreSchedules.queueLimit')}</p>
            <p className="mt-0.5 font-mono font-semibold text-primary">{c.capacityPerSlot}/{t('common.slot')}</p>
          </div>
        </div>
      </div>

      <div className="space-y-2 border-t border-border pt-2.5 text-small">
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
                {crop.name}{crop.maxQuantity ? ` (${t('centreSchedules.max')} ${crop.maxQuantity})` : ''}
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
  const { session } = useAuth();
  const { t } = useLanguage();
  const isFarmer = session?.role === 'farmer';

  const [myCentres, setMyCentres] = useState([]);
  const [centres, setCentres] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [district, setDistrict] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isFarmer) {
      const preferredIds = (session.profile.preferredCentres || []).map((c) => (typeof c === 'string' ? c : c._id));
      if (preferredIds.length) {
        api.get('/centres', { params: { ids: preferredIds.join(',') } }).then(({ data }) => setMyCentres(data));
      }
    }
  }, [isFarmer, session]);

  useEffect(() => {
    setLoading(true);
    api
      .get('/centres', { params: { district: district || undefined } })
      .then(({ data }) => setCentres(data))
      .finally(() => setLoading(false));
  }, [district]);

  useEffect(() => {
    api.get('/centres/districts').then(({ data }) => setDistricts(data));
  }, []);

  const myCentreIds = useMemo(() => new Set(myCentres.map((c) => c._id)), [myCentres]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const pool = centres.filter((c) => !myCentreIds.has(c._id));
    if (!q) return pool.slice(0, 60);
    return pool.filter((c) => c.name.toLowerCase().includes(q) || c.village?.toLowerCase().includes(q)).slice(0, 60);
  }, [centres, search, myCentreIds]);

  const allDistrictsLabel = t('centreSchedules.allDistricts');

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 md:py-10 animate-fade-in">
      <BackToHomeButton to={isFarmer ? '/farmer/home' : '/welcome'} label={isFarmer ? t('nav.home') : 'Back to Home'} />

      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-wider text-accent">Direct Procurement Centres</p>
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
          <div className="grid gap-4 md:grid-cols-2">
            {myCentres.map((c) => <CentreCard key={c._id} c={c} t={t} />)}
          </div>
        </section>
      )}

      <section className="mt-7">
        {isFarmer && myCentres.length > 0 && (
          <h2 className="mb-3 text-p2-strong uppercase tracking-wider text-muted">{t('centreSchedules.findAnother')}</h2>
        )}

        <div className="card flex flex-wrap items-end gap-3 bg-surface-alt/40 p-4">
          <div className="w-full sm:w-64">
            <SearchableSelect
              label={t('centreSchedules.districtLabel')}
              options={[allDistrictsLabel, ...districts]}
              value={district || allDistrictsLabel}
              onChange={(v) => setDistrict(v === allDistrictsLabel ? '' : v)}
            />
          </div>
          <div className="min-w-[220px] flex-1">
            <label className="field-label">{t('centreSchedules.searchLabel')}</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <input
                className="field-input pl-9"
                placeholder="Search by centre or village name..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        </div>

        <p className="mt-3 text-small font-semibold text-muted">
          {centres.length} {t('centreSchedules.centresCount')}
          {filtered.length < centres.length ? ` · ${t('centreSchedules.showingFirst')} ${filtered.length}` : ''}
        </p>

        {loading ? (
          <SkeletonGrid count={4} className="mt-4 grid gap-4 md:grid-cols-2" />
        ) : (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {filtered.map((c) => <CentreCard key={c._id} c={c} t={t} />)}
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
