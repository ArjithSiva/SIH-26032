import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin } from 'lucide-react';
import api from '../api/api.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import BackToHomeButton from '../components/BackToHomeButton.jsx';
import ThemedSelect from '../components/ThemedSelect.jsx';

export default function CentreMap() {
  const { t } = useLanguage();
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
      return Number.isFinite(Number(c.lat)) && Number.isFinite(Number(c.lng));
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
      const lat = Number(c.lat);
      const lng = Number(c.lng);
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

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-5 md:py-10">
      <BackToHomeButton to="/centres/schedules" label={t('nav.centres')} />

      <div className="flex flex-col justify-between gap-4 border-b border-border pb-5 md:flex-row md:items-end">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-wider text-accent">
            OpenStreetMap · Canvas Layer
          </p>
          <h1 className="mt-1 text-h1">{t('centreMap.title')}</h1>
          <p className="mt-1 text-p2 text-muted">{t('centreMap.subtitle')}</p>
        </div>
        <span className="badge inline-flex items-center gap-1.5 bg-primary-light px-3 py-1.5 font-mono text-small-strong text-primary">
          <MapPin className="h-4 w-4" aria-hidden="true" />
          <span>{loading ? '...' : `${filtered.length} centres mapped`}</span>
        </span>
      </div>

      <div className="card mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-small-strong text-muted">District</label>
          <ThemedSelect
            value={district}
            onChange={setDistrict}
            options={districts.map((d) => ({ value: d, label: d === 'ALL' ? 'All Districts' : d }))}
          />
        </div>
        <div>
          <label className="mb-1 block text-small-strong text-muted">Crop Accepted</label>
          <ThemedSelect
            value={crop}
            onChange={setCrop}
            options={crops.map((cr) => ({ value: cr, label: cr === 'ALL' ? 'All Crops' : cr }))}
          />
        </div>
      </div>

      <div className="relative z-0 isolate mt-5 overflow-hidden rounded-lg border border-border-strong bg-surface shadow-card">
        <div ref={mapElRef} className="h-[520px] w-full" aria-label="Statewide TNCSC DPC centres map" />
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
