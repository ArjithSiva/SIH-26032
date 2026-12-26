import { useEffect, useMemo, useState } from 'react';
import { Check, LocateFixed, Plus, X } from 'lucide-react';
import api from '../api/api.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import MapButton from './MapButton.jsx';
import { tx } from '../i18n/runtime.js';
import AppInput from './AppInput.jsx';

/**
 * `centres` - full list of candidate centres ({_id, name, district, taluk, village, pincode, crops}).
 * `selectedIds` - array of centre _ids currently chosen.
 * `onChange(nextIds)` - called with the updated array whenever a centre is added/removed.
 * `showNearby` - enables pincode/district/GPS "Check by location" sorting via /api/centres/nearest.
 */
export default function CentreMultiSelect({
  centres,
  selectedIds,
  onChange,
  optional = false,
  pincode = '',
  district = '',
  showNearby = false,
}) {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const [gpsCoords, setGpsCoords] = useState(null);
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState('');
  const [nearbyCentres, setNearbyCentres] = useState([]);
  const [nearbyOrigin, setNearbyOrigin] = useState(null);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedCentres = useMemo(
    () =>
      selectedIds
        .map((id) => centres.find((c) => c._id === id) || nearbyCentres.find((c) => c._id === id))
        .filter(Boolean),
    [selectedIds, centres, nearbyCentres]
  );

  // Fetch nearest centres automatically when pincode, district, or live GPS changes.
  useEffect(() => {
    if (!showNearby) return undefined;
    const pin = String(pincode || '').replace(/\D/g, '');
    const validPin = pin.length === 6 ? pin : '';
    if (!gpsCoords && !validPin && !district) {
      setNearbyCentres([]);
      setNearbyOrigin(null);
      return undefined;
    }
    let active = true;
    api
      .get('/centres/nearest', {
        params: {
          lat: gpsCoords?.lat,
          lng: gpsCoords?.lng,
          pincode: validPin || undefined,
          district: !gpsCoords && !validPin ? district : undefined,
          limit: 12,
        },
      })
      .then(({ data }) => {
        if (!active) return;
        setNearbyCentres(Array.isArray(data?.centres) ? data.centres : []);
        setNearbyOrigin(data?.origin || null);
        setLocateError('');
      })
      .catch(() => {
        if (!active) return;
        setNearbyCentres([]);
      });
    return () => {
      active = false;
    };
  }, [showNearby, gpsCoords, pincode, district]);

  function checkByLocation() {
    if (!navigator.geolocation) {
      setLocateError(tx('This device cannot share its location. Search by district or pincode instead.'));
      return;
    }
    setLocating(true);
    setLocateError('');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setGpsCoords({ lat: coords.latitude, lng: coords.longitude });
        setLocating(false);
      },
      () => {
        setLocateError(tx('Location permission was denied or unavailable. Showing centres by district/pincode instead.'));
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    // When searching manually, search across all centres.
    if (q) {
      return centres
        .filter((c) => {
          const haystack = [c.name, c.district, c.taluk, c.village, c.pincode]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          return haystack.includes(q);
        })
        .slice(0, 10);
    }
    // Without a search query, prioritize nearby sorted centres when available.
    if (showNearby && nearbyCentres.length > 0) {
      return nearbyCentres.slice(0, 10);
    }
    return centres.filter((c) => !selectedSet.has(c._id)).slice(0, 8);
  }, [centres, nearbyCentres, selectedSet, query, showNearby]);

  function toggle(centre) {
    if (selectedSet.has(centre._id)) {
      onChange(selectedIds.filter((x) => x !== centre._id));
    } else {
      onChange([...selectedIds, centre._id]);
    }
  }

  function remove(id) {
    onChange(selectedIds.filter((x) => x !== id));
  }

  const formatCrops = (c) => {
    const list = (c.crops || []).map((cr) => cr?.name || cr?.crop || (typeof cr === 'string' ? cr : '')).filter(Boolean);
    return list.length ? list.slice(0, 4).map((x) => tx(x)).join(', ') : '';
  };

  return (
    <div className="space-y-3">
      {selectedCentres.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selectedCentres.map((c) => (
            <span
              key={c._id}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-primary/30 bg-primary-light px-3 py-1 text-small-strong text-primary-dark"
            >
              <span className="truncate max-w-[14rem]">{tx(c.name)}</span>
              <button
                type="button"
                onClick={() => remove(c._id)}
                aria-label={`${t('common.centreMultiSelect.remove')} ${c.name}`}
                className="grid h-6 w-6 place-items-center rounded-full text-primary-dark hover:bg-danger-light hover:text-danger"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <AppInput
          type="text"
          className="field-input flex-1"
          placeholder={t('common.centreMultiSelect.searchPlaceholder')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {showNearby && (
          <button
            type="button"
            onClick={checkByLocation}
            disabled={locating}
            className="btn-outline min-h-[44px] shrink-0 px-3.5 py-2 text-small disabled:opacity-60"
          >
            <LocateFixed className={`h-4 w-4 shrink-0 ${locating ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{locating ? tx('Locating...') : tx('Check by location')}</span>
          </button>
        )}
      </div>

      {locateError && (
        <p className="rounded border border-accent/40 bg-accent-light px-3 py-2 text-small text-ink">{locateError}</p>
      )}

      {showNearby && !query && nearbyOrigin && nearbyCentres.length > 0 && (
        <p className="text-small text-muted">
          {nearbyOrigin.source === 'gps'
            ? tx('Showing centres nearest to your live location.')
            : nearbyOrigin.source === 'pincode'
            ? tx('Showing centres nearest to pincode {p0}.', { p0: nearbyOrigin.pincode })
            : tx('Showing centres in {p0} first.', { p0: tx(nearbyOrigin.district) })}
        </p>
      )}

      {(query || results.length > 0) && (
        <ul className="max-h-72 divide-y divide-border overflow-y-auto rounded-lg border border-border-strong bg-surface">
          {results.length === 0 && (
            <li className="px-3 py-3 text-p2 text-muted">{t('common.centreMultiSelect.noMatches')}</li>
          )}
          {results.map((c) => {
            const isSelected = selectedSet.has(c._id);
            const cropText = formatCrops(c);
            return (
              <li
                key={c._id}
                className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 transition-colors ${
                  isSelected ? 'bg-primary-light/50' : 'hover:bg-surface-alt'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-p2-strong text-ink">{tx(c.name)}</p>
                  <p className="text-small text-muted">
                    {[c.village, c.district].filter(Boolean).map((x) => tx(x)).join(', ')}
                    {c.pincode ? ` · ${c.pincode}` : ''}
                    {Number.isFinite(c.distanceKm) ? (
                      <span className="font-mono font-semibold text-primary"> · {c.distanceKm.toFixed(1)} km</span>
                    ) : ''}
                  </p>
                  {cropText && (
                    <p className="mt-0.5 text-[11px] text-muted">{tx('Crops:')} {cropText}</p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <MapButton centre={c} label={t('common.viewOnMap')} className="hidden sm:inline-flex" />
                  <button
                    type="button"
                    onClick={() => toggle(c)}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 text-small-strong transition-colors ${
                      isSelected
                        ? 'border-primary bg-primary-light text-primary hover:border-danger hover:bg-danger-light hover:text-danger'
                        : 'border-border-strong bg-paper text-ink hover:border-primary hover:bg-primary-light hover:text-primary'
                    }`}
                  >
                    {isSelected ? (
                      <>
                        <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{tx('Remove')}</span>
                      </>
                    ) : (
                      <>
                        <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{tx('Add')}</span>
                      </>
                    )}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {!optional && selectedCentres.length === 0 && (
        <p className="text-small text-danger">{t('common.centreMultiSelect.chooseAtLeastOne')}</p>
      )}
    </div>
  );
}
