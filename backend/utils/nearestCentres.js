const Centre = require('../models/Centre');
const { resolvePincodeCoords, haversineKm, PREFIX_3_FALLBACK } = require('./pincodeGeo');

function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Rough bounding box of Tamil Nadu (+ margin) so a spoofed/wrong GPS fix from
// another state doesn't silently rank everything by distance from far away.
function insideTamilNadu(lat, lng) {
  return lat >= 7.8 && lat <= 13.9 && lng >= 76.0 && lng <= 80.6;
}

/**
 * Single source of truth for "closest DPC to me". Origin priority:
 *   1. GPS (lat,lng)            -> source 'gps'
 *   2. pincode                  -> source 'pincode' (precision exact|area|prefix)
 *   3. district name only       -> source 'district' (no distance, same-district first)
 * Centres are filtered by `crop` when given, sorted nearest-first, and each row
 * carries `distanceKm` (null when unknown) and `sameDistrict`.
 *
 * Returns { origin, centres, total } - origin is null when nothing resolved.
 */
async function findNearestCentres({ lat, lng, pincode, district, crop, limit = 24 } = {}) {
  const filter = { isActive: true };
  const cleanCrop = String(crop || '').trim();
  if (cleanCrop) filter['crops.name'] = new RegExp(`^${escapeRegex(cleanCrop)}$`, 'i');

  const docs = await Centre.find(filter);
  const rows = docs.map((c) => (typeof c.toObject === 'function' ? c.toObject({ virtuals: true }) : { ...c }));

  let origin = null;
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (Number.isFinite(nLat) && Number.isFinite(nLng) && insideTamilNadu(nLat, nLng)) {
    origin = { source: 'gps', lat: nLat, lng: nLng, precision: 'exact' };
  } else {
    const resolved = resolvePincodeCoords(pincode);
    if (resolved) {
      origin = {
        source: 'pincode',
        lat: resolved.lat,
        lng: resolved.lng,
        pincode: resolved.pincode,
        district: resolved.district || null,
        area: resolved.area || null,
        precision: resolved.precision,
      };
    }
  }

  const hasCoords = (c) => Number.isFinite(c.location?.latitude) && Number.isFinite(c.location?.longitude);

  if (origin) {
    for (const c of rows) {
      c.distanceKm = hasCoords(c) ? haversineKm(origin.lat, origin.lng, c.location.latitude, c.location.longitude) : null;
    }
    if (!origin.district) {
      // Derive the district of a GPS fix from its single nearest centre.
      const nearest = rows.filter((c) => c.distanceKm != null).sort((a, b) => a.distanceKm - b.distanceKm)[0];
      origin.district = nearest?.district || null;
    }
  } else if (district) {
    const key = String(district).trim().toLowerCase();
    origin = { source: 'district', district: String(district).trim(), lat: null, lng: null, precision: 'district' };
    for (const c of rows) c.distanceKm = null;
    void key;
  } else {
    return { origin: null, centres: [], total: 0 };
  }

  const wantDistrict = String(district || origin.district || '').trim().toLowerCase();
  for (const c of rows) c.sameDistrict = Boolean(wantDistrict) && String(c.district || '').toLowerCase() === wantDistrict;

  rows.sort((a, b) => {
    if (a.distanceKm == null && b.distanceKm == null) {
      if (a.sameDistrict !== b.sameDistrict) return a.sameDistrict ? -1 : 1;
      return String(a.village || a.name).localeCompare(String(b.village || b.name));
    }
    if (a.distanceKm == null) return 1;
    if (b.distanceKm == null) return -1;
    return a.distanceKm - b.distanceKm;
  });

  const max = Math.min(Math.max(Number(limit) || 24, 1), 100);
  return { origin, centres: rows.slice(0, max), total: rows.length };
}

module.exports = { findNearestCentres, insideTamilNadu, PREFIX_3_FALLBACK };
