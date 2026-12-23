import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed, MapPin, Navigation } from 'lucide-react';
import api from '../api/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import { centreMapUrl } from '../utils/centreMap.js';
import ThemedSelect from '../components/ThemedSelect.jsx';
import { tx } from '../i18n/runtime.js';

export default function CentreMap() {
  const { t } = useLanguage();
  const { session } = useAuth();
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

      const marker = L.circleMarker([lat, lng], {
        radius: 6,
        fillColor: '#14532D',
        color: '#FAF8F3',
        weight: 1.5,
        opacity: 1,
        fillOpacity: 0.9,
      });

      marker.bindPopup(
        `<div style="font-family:inherit;min-width:200px;color:#1C1917;">
          <div style="font-weight:700;color:#14532D;font-size:14px;">${c.name || 'TNCSC DPC'}</div>
          <div style="font-family:monospace;font-size:11px;color:#B45309;font-weight:700;">${c.codePrefix || ''}</div>
          <div style="font-size:12px;color:#57534E;margin-top:4px;">${c.village || ''}, ${c.taluk || ''}, ${c.district || ''}</div>
          <div style="font-size:12px;margin-top:6px;"><strong>Hours:</strong> ${c.openingTime || '09:00'}–${c.closingTime || '17:00'}</div>
          <div style="font-size:12px;"><strong>Crops:</strong> ${cropList}</div>
          <div style="display:flex;gap:8px;margin-top:8px;">
            <a href="/farmer/book" style="background:#14532D;color:#fff;padding:4px 8px;border-radius:4px;font-size:11px;font-weight:700;text-decoration:none;">Book Slot</a>
            <a href="${gmUrl}" target="_blank" rel="noreferrer" style="border:1px solid #14532D;color:#14532D;padding:4px 8px;border-radius:4px;font-size:11px;font-weight:700;text-decoration:none;">Directions</a>
          </div>
        </div>`
      );
      marker.addTo(group);
    });

    if (bounds.length > 0 && district !== 'ALL') {
      map.fitBounds(bounds, { padding: [30, 30], maxZoom: 12 });
    }
  }, [filtered, district]);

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
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-5 md:py-10">

      <div className="flex flex-col justify-between gap-4 border-b border-border pb-5 md:flex-row md:items-end">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-wider text-accent">
            {tx("OpenStreetMap · Canvas Layer")}
          </p>
          <h1 className="mt-1 text-h1">{t('centreMap.title')}</h1>
          <p className="mt-1 text-p2 text-muted">{t('centreMap.subtitle')}</p>
        </div>
        <span className="badge inline-flex items-center gap-1.5 bg-primary-light px-3 py-1.5 font-mono text-small-strong text-primary">
          <MapPin className="h-4 w-4" aria-hidden="true" />
          <span>{loading ? '...' : tx("{p0} centres mapped", { p0: filtered.length })}</span>
        </span>
      </div>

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
            <input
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
            {near.centres.map((c, i) => (
              <li key={c._id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-p2-strong text-ink">
                    {i === 0 && <span className="badge mr-2 bg-accent-light text-accent">{tx("Closest")}</span>}
                    {tx(c.name)}
                  </p>
                  <p className="truncate text-small text-muted">
                    {tx(c.village)}, {tx(c.district)}
                    {Number.isFinite(c.distanceKm) ? tx(" · {p0} km", { p0: c.distanceKm.toFixed(1) }) : ''}
                  </p>
                </div>
                <a href={centreMapUrl(c)} target="_blank" rel="noreferrer" className="btn-outline shrink-0 px-3 py-1.5 text-small" aria-label={tx("Directions to {p0}", { p0: tx(c.name) })}>
                  <Navigation className="h-4 w-4" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ol>
        )}
        {near?.origin && near.origin.precision !== 'exact' && (
          <p className="mt-2 text-small text-muted">{tx("Distances are approximate. Use your location for accurate ones.")}</p>
        )}
      </div>

      <div className="relative z-0 isolate mt-5 overflow-hidden rounded-lg border border-border-strong bg-surface shadow-card">
        <div ref={mapElRef} className="h-[520px] w-full" aria-label={tx("Statewide TNCSC DPC centres map")} />
      </div>

      <div className="mt-4 flex flex-wrap gap-3">
        <Link to="/centres/schedules" className="btn-outline">
          {t('nav.centres')}
        </Link>
        <Link to="/farmer/book" className="btn-primary">
          {t('nav.bookSlot')}
        </Link>
      </div>
    </div>
  );
}
