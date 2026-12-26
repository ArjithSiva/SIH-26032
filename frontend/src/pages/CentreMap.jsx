import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Check, LocateFixed, MapPin, Navigation, Plus, X } from 'lucide-react';
import api from '../api/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import { centreMapUrl } from '../utils/centreMap.js';
import ThemedSelect from '../components/ThemedSelect.jsx';
import { tx } from '../i18n/runtime.js';
import AppInput from '../components/AppInput.jsx';

export default function CentreMap({ embedded = false }) {
  const { t } = useLanguage();
  const { session, updateProfile } = useAuth();
  const isFarmer = session?.role === 'farmer';
  const farmerId = isFarmer ? (session?.profile?._id || session?.profile?.id) : null;

  const preferredIds = useMemo(
    () => (session?.profile?.preferredCentres || []).map((c) => (typeof c === 'object' ? c._id : c)).filter(Boolean),
    [session?.profile?.preferredCentres]
  );
  const preferredSet = useMemo(() => new Set(preferredIds), [preferredIds]);

  const [prefBusyId, setPrefBusyId] = useState(null);
  const [prefNotice, setPrefNotice] = useState('');
  const [selectedCentre, setSelectedCentre] = useState(null);

  const togglePreferred = useCallback(async (centreId) => {
    if (!farmerId || !centreId) return;
    setPrefBusyId(centreId);
    setPrefNotice('');
    const nextIds = preferredSet.has(centreId)
      ? preferredIds.filter((id) => id !== centreId)
      : [...preferredIds, centreId];
    const added = !preferredSet.has(centreId);
    try {
      const { data } = await api.put(`/farmers/${farmerId}/preferred-centres`, { centreIds: nextIds });
      updateProfile({ preferredCentres: data.preferredCentres });
      setPrefNotice(added ? tx('Added to My Preferred Centres.') : tx('Removed from My Preferred Centres.'));
      setTimeout(() => setPrefNotice(''), 2600);
    } catch (err) {
      setPrefNotice(err.response?.data?.message || tx('Could not update preferred centres.'));
    } finally {
      setPrefBusyId(null);
    }
  }, [farmerId, preferredIds, preferredSet, updateProfile]);

  const togglePreferredRef = useRef(togglePreferred);
  useEffect(() => { togglePreferredRef.current = togglePreferred; }, [togglePreferred]);
  const preferredSetRef = useRef(preferredSet);
  useEffect(() => { preferredSetRef.current = preferredSet; }, [preferredSet]);

  const [pincode, setPincode] = useState(session?.profile?.pincode || '');
  const [coords, setCoords] = useState(null); // GPS, when allowed
  const [near, setNear] = useState(null); // { origin, centres }
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState('');
  const mapElRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);

  const [centres, setCentres] = useState([]);
  const [district, setDistrict] = useState('ALL');
  const [crop, setCrop] = useState('ALL');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .get('/centres')
      .then(({ data }) => {
        if (active && Array.isArray(data)) setCentres(data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Closest centres: GPS, else pincode, else the farmer's district.
  const profileDistrict = session?.profile?.district || '';
  useEffect(() => {
    const pin = pincode.length === 6 ? pincode : '';
    if (!coords && !pin && !profileDistrict) {
      setNear(null);
      return undefined;
    }
    let active = true;
    api
      .get('/centres/nearest', {
        params: {
          lat: coords?.lat,
          lng: coords?.lng,
          pincode: pin || undefined,
          district: !coords && !pin ? profileDistrict : undefined,
          crop: crop === 'ALL' ? undefined : crop,
          limit: 5,
        },
      })
      .then(({ data }) => {
        if (!active) return;
        setNear(data);
        setLocateError('');
      })
      .catch((err) => {
        if (!active) return;
        setNear(null);
        setLocateError(err.response?.data?.message || 'Could not find nearby centres');
      });
    return () => {
      active = false;
    };
  }, [coords, pincode, crop, profileDistrict]);

  function useMyLocation() {
    if (!navigator.geolocation) {
      setLocateError('This device cannot share its location. Enter your pincode instead.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => {
        setCoords({ lat: c.latitude, lng: c.longitude });
        setLocating(false);
      },
      () => {
        setLocateError('Location not shared. Enter your pincode instead.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  const districts = useMemo(() => {
    const set = new Set(centres.map((c) => c.district).filter(Boolean));
    return ['ALL', ...Array.from(set).sort()];
  }, [centres]);

  const crops = useMemo(() => {
    const set = new Set();
    centres.forEach((c) => {
      (c.crops || []).forEach((cr) => {
        const name = cr?.name || cr?.crop || (typeof cr === 'string' ? cr : '');
        if (name) set.add(name);
      });
    });
    return ['ALL', ...Array.from(set).sort()];
  }, [centres]);

  const filtered = useMemo(() => {
    return centres.filter((c) => {
      if (district !== 'ALL' && c.district !== district) return false;
      if (crop !== 'ALL') {
        const hasCrop = (c.crops || []).some(
          (cr) => (cr?.name || cr?.crop || cr) === crop
        );
        if (!hasCrop) return false;
      }
      return Number.isFinite(c.location?.latitude) && Number.isFinite(c.location?.longitude);
    });
  }, [centres, district, crop]);

  // Initialize Leaflet map once with Canvas renderer for smooth 873-marker rendering.
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return undefined;

    const map = L.map(mapElRef.current, {
      center: [10.85, 78.7],
      zoom: 7,
      preferCanvas: true,
      renderer: L.canvas({ padding: 0.5 }),
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Re-render markers whenever filter changes.
  useEffect(() => {
    const group = layerGroupRef.current;
    const map = mapRef.current;
    if (!group || !map) return;

    group.clearLayers();
    const bounds = [];

    filtered.forEach((c) => {
      const lat = c.location?.latitude;
      const lng = c.location?.longitude;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      bounds.push([lat, lng]);

      const cropList = (c.crops || []).map((cr) => cr?.name || cr?.crop || cr).filter(Boolean).join(', ') || '—';
      const gmUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

      const isPref = preferredSet.has(c._id);
      const marker = L.circleMarker([lat, lng], {
        radius: isPref ? 8 : 6,
        fillColor: isPref ? '#B45309' : '#14532D',
        color: '#FAF8F3',
        weight: isPref ? 2.5 : 1.5,
        opacity: 1,
        fillOpacity: 0.92,
      });

      marker.on('click', () => setSelectedCentre(c));

      const prefBtnHtml = isFarmer
        ? `<button type="button" data-pref-id="${c._id}" style="margin-top:8px;width:100%;min-height:36px;border-radius:6px;border:1px solid #14532D;background:${isPref ? '#E8F3EC' : '#FAF8F3'};color:#14532D;padding:6px 10px;font-size:12px;font-weight:700;cursor:pointer;">${isPref ? 'Preferred ✓ — Remove' : '+ Add to preferred'}</button>`
        : '';

      marker.bindPopup(
        `<div style="font-family:inherit;min-width:210px;color:#1C1917;">
          <div style="font-weight:700;color:#14532D;font-size:14px;">${c.name || 'TNCSC DPC'}</div>
          <div style="font-family:monospace;font-size:11px;color:#B45309;font-weight:700;">${c.codePrefix || ''}</div>
          <div style="font-size:12px;color:#57534E;margin-top:4px;">${c.village || ''}, ${c.taluk || ''}, ${c.district || ''}</div>
          <div style="font-size:12px;margin-top:6px;"><strong>Hours:</strong> ${c.openingTime || '09:00'}–${c.closingTime || '17:00'}</div>
          <div style="font-size:12px;"><strong>Crops:</strong> ${cropList}</div>
          ${prefBtnHtml}
          <div style="display:flex;gap:8px;margin-top:8px;">
            <a href="/farmer/book" style="background:#14532D;color:#fff;padding:6px 10px;border-radius:4px;font-size:11px;font-weight:700;text-decoration:none;">Book Slot</a>
            <a href="${gmUrl}" target="_blank" rel="noreferrer" style="border:1px solid #14532D;color:#14532D;padding:6px 10px;border-radius:4px;font-size:11px;font-weight:700;text-decoration:none;">Directions</a>
          </div>
        </div>`
      );
      marker.on('popupopen', (ev) => {
        const el = ev.popup?.getElement?.()?.querySelector(`[data-pref-id="${c._id}"]`);
        if (!el) return;
        el.onclick = () => {
          togglePreferredRef.current(c._id);
          map.closePopup();
        };
      });
      marker.addTo(group);
    });

    if (bounds.length > 0 && district !== 'ALL') {
      map.fitBounds(bounds, { padding: [30, 30], maxZoom: 12 });
    }
  }, [filtered, district, isFarmer, preferredSet]);

  // Highlight the closest centre and frame it with the user's position.
  useEffect(() => {
    const map = mapRef.current;
    const best = near?.centres?.[0];
    if (!map || !Number.isFinite(best?.location?.latitude)) return undefined;
    const at = [best.location.latitude, best.location.longitude];
    const ring = L.circleMarker(at, { radius: 13, color: '#D97706', weight: 4, fillOpacity: 0 }).addTo(map);
    const layers = [ring];
    if (near.origin?.lat) {
      const me = [near.origin.lat, near.origin.lng];
      layers.push(L.circleMarker(me, { radius: 7, color: '#fff', weight: 2, fillColor: '#2563EB', fillOpacity: 1 }).addTo(map));
      map.fitBounds([me, at], { padding: [60, 60], maxZoom: 13 });
    }
    return () => layers.forEach((layer) => layer.remove());
  }, [near]);

  return (
    <div className={`mx-auto max-w-6xl px-4 sm:px-5 ${embedded ? 'py-4' : 'py-8 md:py-10'}`}>

      <div className="flex flex-col justify-between gap-4 border-b border-border pb-5 md:flex-row md:items-end">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-wider text-accent">
            {tx("OpenStreetMap · Canvas Layer")}
          </p>
          <h1 className="mt-1 text-h1">{t('centreMap.title')}</h1>
          <p className="mt-1 text-p2 text-muted">{t('centreMap.subtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isFarmer && (
            <span className="badge inline-flex items-center gap-1.5 bg-accent-light px-3 py-1.5 font-mono text-small-strong text-accent">
              <span>{tx('{p0} preferred', { p0: preferredIds.length })}</span>
            </span>
          )}
          <span className="badge inline-flex items-center gap-1.5 bg-primary-light px-3 py-1.5 font-mono text-small-strong text-primary">
            <MapPin className="h-4 w-4" aria-hidden="true" />
            <span>{loading ? '...' : tx("{p0} centres mapped", { p0: filtered.length })}</span>
          </span>
        </div>
      </div>

      {prefNotice && (
        <div role="status" aria-live="polite" className="mt-4 rounded-lg border border-primary bg-primary-light px-4 py-2.5 text-p2 font-semibold text-primary">
          {prefNotice}
        </div>
      )}

      <div className="card mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-small-strong text-muted">{tx("District")}</label>
          <ThemedSelect
            value={district}
            onChange={setDistrict}
            options={districts.map((d) => ({ value: d, label: d === 'ALL' ? 'All Districts' : d }))}
          />
        </div>
        <div>
          <label className="mb-1 block text-small-strong text-muted">{tx("Crop Accepted")}</label>
          <ThemedSelect
            value={crop}
            onChange={setCrop}
            options={crops.map((cr) => ({ value: cr, label: cr === 'ALL' ? 'All Crops' : cr }))}
          />
        </div>
      </div>

      <div className="card mt-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[9rem] flex-1">
            <label className="field-label" htmlFor="map-pincode">{tx("Your pincode")}</label>
            <AppInput
              id="map-pincode"
              inputMode="numeric"
              maxLength={6}
              className="field-input font-mono"
              value={pincode}
              onChange={(e) => {
                setCoords(null);
                setPincode(e.target.value.replace(/\D/g, ''));
              }}
            />
          </div>
          <button type="button" onClick={useMyLocation} disabled={locating} className="btn-primary">
            <LocateFixed className="h-4 w-4" aria-hidden="true" />
            <span>{locating ? tx("Locating...") : tx("Use my location")}</span>
          </button>
        </div>
        {locateError && <p className="mt-2 text-p2 text-danger">{locateError}</p>}
        {near?.centres?.length > 0 && (
          <ol className="mt-3 divide-y divide-border">
            {near.centres.map((c, i) => {
              const isPref = preferredSet.has(c._id);
              const busy = prefBusyId === c._id;
              return (
                <li key={c._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <button
                    type="button"
                    onClick={() => setSelectedCentre(c)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-p2-strong text-ink">
                      {i === 0 && <span className="badge mr-2 bg-accent-light text-accent">{tx("Closest")}</span>}
                      {tx(c.name)}
                    </p>
                    <p className="truncate text-small text-muted">
                      {tx(c.village)}, {tx(c.district)}
                      {Number.isFinite(c.distanceKm) ? tx(" · {p0} km", { p0: c.distanceKm.toFixed(1) }) : ''}
                    </p>
                  </button>
                  <div className="flex shrink-0 items-center gap-2">
                    {isFarmer && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => togglePreferred(c._id)}
                        className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 text-small-strong transition-colors disabled:opacity-60 ${
                          isPref
                            ? 'border-primary bg-primary-light text-primary hover:bg-danger-light hover:border-danger hover:text-danger'
                            : 'border-border-strong bg-paper text-ink hover:border-primary hover:bg-primary-light hover:text-primary'
                        }`}
                      >
                        {isPref ? (
                          <>
                            <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>{tx('Preferred')}</span>
                          </>
                        ) : (
                          <>
                            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>{tx('Add')}</span>
                          </>
                        )}
                      </button>
                    )}
                    <a
                      href={centreMapUrl(c)}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-outline min-h-[44px] min-w-[44px] shrink-0 px-3 py-1.5 text-small"
                      aria-label={tx("Directions to {p0}", { p0: tx(c.name) })}
                    >
                      <Navigation className="h-4 w-4" aria-hidden="true" />
                    </a>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        {near?.origin && near.origin.precision !== 'exact' && (
          <p className="mt-2 text-small text-muted">{tx("Distances are approximate. Use your location for accurate ones.")}</p>
        )}
      </div>

      {selectedCentre && (
        <div className="card mt-4 border border-border-strong bg-surface">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-h3 text-primary">{tx(selectedCentre.name)}</h2>
                {selectedCentre.codePrefix && (
                  <span className="badge bg-accent-light font-mono text-[11px] text-accent">{selectedCentre.codePrefix}</span>
                )}
              </div>
              <p className="mt-1 text-small text-muted">
                {[selectedCentre.village, selectedCentre.taluk, selectedCentre.district].filter(Boolean).map((x) => tx(x)).join(', ')}
                {selectedCentre.pincode ? ` · ${selectedCentre.pincode}` : ''}
              </p>
              <p className="mt-1 text-small text-ink">
                <strong>{tx('Hours:')}</strong> {selectedCentre.openingTime || '09:00'}–{selectedCentre.closingTime || '17:00'}
                {' · '}
                <strong>{tx('Crops:')}</strong>{' '}
                {(selectedCentre.crops || []).map((cr) => tx(cr?.name || cr?.crop || cr)).filter(Boolean).join(', ') || '—'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedCentre(null)}
              aria-label={t('panel.close')}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-border bg-paper text-muted hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {isFarmer && (
              <button
                type="button"
                disabled={prefBusyId === selectedCentre._id}
                onClick={() => togglePreferred(selectedCentre._id)}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-4 text-small-strong transition-colors disabled:opacity-60 ${
                  preferredSet.has(selectedCentre._id)
                    ? 'border-primary bg-primary-light text-primary hover:border-danger hover:bg-danger-light hover:text-danger'
                    : 'border-primary bg-primary text-white hover:bg-primary-dark'
                }`}
              >
                {preferredSet.has(selectedCentre._id) ? (
                  <>
                    <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{tx('Preferred ✓ — Remove')}</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{tx('Add to preferred')}</span>
                  </>
                )}
              </button>
            )}
            <a href={centreMapUrl(selectedCentre)} target="_blank" rel="noreferrer" className="btn-outline min-h-[44px] px-4 text-small no-underline">
              <Navigation className="h-4 w-4" aria-hidden="true" />
              <span>{tx('Directions')}</span>
            </a>
            {!embedded && (
              <Link to="/farmer/book" className="btn-primary min-h-[44px] px-4 text-small no-underline">
                {t('nav.bookSlot')}
              </Link>
            )}
          </div>
        </div>
      )}

      <div className="relative z-0 isolate mt-5 overflow-hidden rounded-lg border border-border-strong bg-surface shadow-card">
        <div ref={mapElRef} className={`${embedded ? 'h-[400px]' : 'h-[520px]'} w-full`} aria-label={tx("Statewide TNCSC DPC centres map")} />
      </div>

      {!embedded && (
        <div className="mt-4 flex flex-wrap gap-3">
          <Link to="/centres/schedules" className="btn-outline">
            {t('nav.centres')}
          </Link>
          <Link to="/farmer/book" className="btn-primary">
            {t('nav.bookSlot')}
          </Link>
        </div>
      )}
    </div>
  );
}
