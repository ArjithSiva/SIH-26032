/**
 * Pincode → (lat, lng) resolver + Haversine distance utility for Tamil Nadu.
 * Uses exact coordinates for key urban/semi-urban pincodes (including 600100
 * Medavakkam/Pallikaranai in Chennai) with a 3-digit postal-prefix fallback
 * covering all Tamil Nadu districts so any valid 6-digit pincode resolves
 * reliably without requiring paid geocoding APIs.
 */

const EXACT_PINCODES = {
  // Chennai & South Chennai suburbs
  '600001': { lat: 13.0927, lng: 80.2877, district: 'Chennai', area: 'George Town' },
  '600014': { lat: 13.0499, lng: 80.2647, district: 'Chennai', area: 'Royapettah' },
  '600017': { lat: 13.0418, lng: 80.2341, district: 'Chennai', area: 'T. Nagar' },
  '600020': { lat: 13.0067, lng: 80.2574, district: 'Chennai', area: 'Adyar' },
  '600032': { lat: 13.0068, lng: 80.2206, district: 'Chennai', area: 'Guindy' },
  '600042': { lat: 12.9815, lng: 80.2180, district: 'Chennai', area: 'Velachery' },
  '600045': { lat: 12.9249, lng: 80.1000, district: 'Chengalpattu', area: 'Tambaram' },
  '600052': { lat: 13.1945, lng: 80.1846, district: 'Tiruvallur', area: 'Red Hills' },
  '600053': { lat: 13.1143, lng: 80.1548, district: 'Chennai', area: 'Ambattur' },
  '600054': { lat: 13.1067, lng: 80.0970, district: 'Tiruvallur', area: 'Avadi' },
  '600056': { lat: 13.0473, lng: 80.0945, district: 'Tiruvallur', area: 'Poonamallee' },
  '600063': { lat: 12.9001, lng: 80.0882, district: 'Chengalpattu', area: 'Vandalur' },
  '600073': { lat: 12.9102, lng: 80.1583, district: 'Chengalpattu', area: 'Selaiyur' },
  '600091': { lat: 12.9629, lng: 80.1946, district: 'Chennai', area: 'Madipakkam' },
  '600096': { lat: 12.9654, lng: 80.2461, district: 'Chennai', area: 'Perungudi' },
  '600097': { lat: 12.9369, lng: 80.2384, district: 'Chennai', area: 'Thoraipakkam' },
  '600100': { lat: 12.9171, lng: 80.1923, district: 'Chennai', area: 'Medavakkam / Pallikaranai' },
  '600116': { lat: 13.0382, lng: 80.1565, district: 'Chennai', area: 'Porur' },
  '600119': { lat: 12.9010, lng: 80.2279, district: 'Chennai', area: 'Sholinganallur' },
  '600126': { lat: 12.9154, lng: 80.1456, district: 'Chengalpattu', area: 'Madambakkam' },
  '600127': { lat: 12.8749, lng: 80.1940, district: 'Chengalpattu', area: 'Sithalapakkam' },
  '600130': { lat: 12.8231, lng: 80.2197, district: 'Chengalpattu', area: 'Navalur / Siruseri' },
  // Key Tamil Nadu district hubs
  '602001': { lat: 13.1439, lng: 79.9089, district: 'Tiruvallur', area: 'Tiruvallur' },
  '603001': { lat: 12.6918, lng: 79.9767, district: 'Chengalpattu', area: 'Chengalpattu' },
  '603103': { lat: 12.7897, lng: 80.2212, district: 'Chengalpattu', area: 'Kelambakkam' },
  '605602': { lat: 11.9401, lng: 79.4861, district: 'Villupuram', area: 'Villupuram' },
  '607001': { lat: 11.7480, lng: 79.7714, district: 'Cuddalore', area: 'Cuddalore' },
  '610001': { lat: 10.7661, lng: 79.6344, district: 'Tiruvarur', area: 'Tiruvarur' },
  '611001': { lat: 10.7672, lng: 79.8449, district: 'Nagapattinam', area: 'Nagapattinam' },
  '613001': { lat: 10.7870, lng: 79.1378, district: 'Thanjavur', area: 'Thanjavur' },
  '620001': { lat: 10.7905, lng: 78.7047, district: 'Tiruchirappalli', area: 'Tiruchirappalli' },
  '624001': { lat: 10.3673, lng: 77.9803, district: 'Dindigul', area: 'Dindigul' },
  '625001': { lat: 9.9252, lng: 78.1198, district: 'Madurai', area: 'Madurai' },
  '626001': { lat: 9.5680, lng: 77.9624, district: 'Virudhunagar', area: 'Virudhunagar' },
  '627001': { lat: 8.7139, lng: 77.7567, district: 'Tirunelveli', area: 'Tirunelveli' },
  '631501': { lat: 12.8342, lng: 79.7036, district: 'Kancheepuram', area: 'Kancheepuram' },
  '632001': { lat: 12.9165, lng: 79.1325, district: 'Vellore', area: 'Vellore' },
  '635001': { lat: 12.5186, lng: 78.2137, district: 'Krishnagiri', area: 'Krishnagiri' },
  '636001': { lat: 11.6643, lng: 78.1460, district: 'Salem', area: 'Salem' },
  '636701': { lat: 12.1211, lng: 78.1582, district: 'Dharmapuri', area: 'Dharmapuri' },
  '638001': { lat: 11.3410, lng: 77.7172, district: 'Erode', area: 'Erode' },
  '641001': { lat: 11.0168, lng: 76.9558, district: 'Coimbatore', area: 'Coimbatore' },
};

const PREFIX_3_FALLBACK = {
  '600': { lat: 13.0200, lng: 80.2200, district: 'Chennai', area: 'Chennai Metro' },
  '601': { lat: 13.2000, lng: 80.1200, district: 'Tiruvallur', area: 'Tiruvallur North' },
  '602': { lat: 13.1400, lng: 79.9100, district: 'Tiruvallur', area: 'Tiruvallur' },
  '603': { lat: 12.7500, lng: 80.0200, district: 'Chengalpattu', area: 'Chengalpattu' },
  '604': { lat: 12.2300, lng: 79.6500, district: 'Villupuram', area: 'Tindivanam' },
  '605': { lat: 11.9400, lng: 79.4900, district: 'Villupuram', area: 'Villupuram' },
  '606': { lat: 12.2253, lng: 79.0747, district: 'Tiruvannamalai', area: 'Tiruvannamalai' },
  '607': { lat: 11.7500, lng: 79.7700, district: 'Cuddalore', area: 'Cuddalore' },
  '608': { lat: 11.3992, lng: 79.6935, district: 'Cuddalore', area: 'Chidambaram' },
  '609': { lat: 11.0996, lng: 79.6550, district: 'Mayiladuthurai', area: 'Mayiladuthurai' },
  '610': { lat: 10.7661, lng: 79.6344, district: 'Tiruvarur', area: 'Tiruvarur' },
  '611': { lat: 10.7672, lng: 79.8449, district: 'Nagapattinam', area: 'Nagapattinam' },
  '612': { lat: 10.9601, lng: 79.3845, district: 'Thanjavur', area: 'Kumbakonam' },
  '613': { lat: 10.7870, lng: 79.1378, district: 'Thanjavur', area: 'Thanjavur' },
  '614': { lat: 10.4270, lng: 79.3190, district: 'Thanjavur', area: 'Pattukkottai' },
  '620': { lat: 10.7905, lng: 78.7047, district: 'Tiruchirappalli', area: 'Tiruchirappalli' },
  '621': { lat: 11.1400, lng: 78.8800, district: 'Ariyalur', area: 'Ariyalur' },
  '622': { lat: 10.3833, lng: 78.8001, district: 'Pudukkottai', area: 'Pudukkottai' },
  '623': { lat: 9.3639, lng: 78.8395, district: 'Ramanathapuram', area: 'Ramanathapuram' },
  '624': { lat: 10.3673, lng: 77.9803, district: 'Dindigul', area: 'Dindigul' },
  '625': { lat: 9.9252, lng: 78.1198, district: 'Madurai', area: 'Madurai' },
  '626': { lat: 9.5680, lng: 77.9624, district: 'Virudhunagar', area: 'Virudhunagar' },
  '627': { lat: 8.7139, lng: 77.7567, district: 'Tirunelveli', area: 'Tirunelveli' },
  '628': { lat: 8.7642, lng: 78.1348, district: 'Thoothukudi', area: 'Thoothukudi' },
  '629': { lat: 8.1833, lng: 77.4119, district: 'Kanniyakumari', area: 'Nagercoil' },
  '630': { lat: 9.8433, lng: 78.4809, district: 'Sivaganga', area: 'Sivaganga' },
  '631': { lat: 12.8342, lng: 79.7036, district: 'Kancheepuram', area: 'Kancheepuram' },
  '632': { lat: 12.9165, lng: 79.1325, district: 'Vellore', area: 'Vellore' },
  '635': { lat: 12.5186, lng: 78.2137, district: 'Krishnagiri', area: 'Krishnagiri' },
  '636': { lat: 11.6643, lng: 78.1460, district: 'Salem', area: 'Salem' },
  '637': { lat: 11.2189, lng: 78.1674, district: 'Namakkal', area: 'Namakkal' },
  '638': { lat: 11.3410, lng: 77.7172, district: 'Erode', area: 'Erode' },
  '639': { lat: 10.9601, lng: 78.0766, district: 'Karur', area: 'Karur' },
  '641': { lat: 11.0168, lng: 76.9558, district: 'Coimbatore', area: 'Coimbatore' },
  '642': { lat: 10.6609, lng: 77.0048, district: 'Coimbatore', area: 'Pollachi' },
  '643': { lat: 11.4102, lng: 76.6950, district: 'Nilgiris', area: 'Ooty' },
};

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Great-circle Haversine distance in kilometers, rounded to 1 decimal place.
 */
function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(1));
}

function normalizePincode(pincode) {
  const clean = String(pincode || '').replace(/\D/g, '');
  return clean.length === 6 ? clean : null;
}

const TN_PINCODE_TABLE = require('../data/tnPincodes.json');

function averageCoords(prefix) {
  let n = 0;
  let lat = 0;
  let lng = 0;
  for (const pin of Object.keys(TN_PINCODE_TABLE)) {
    if (pin.startsWith(prefix)) {
      lat += TN_PINCODE_TABLE[pin][0];
      lng += TN_PINCODE_TABLE[pin][1];
      n += 1;
    }
  }
  return n ? { lat: Number((lat / n).toFixed(4)), lng: Number((lng / n).toFixed(4)), n } : null;
}

/**
 * Resolution order (most to least precise):
 *  1. curated exact table (key urban pincodes)
 *  2. bundled Tamil Nadu pincode table (~730 post offices, GeoNames-derived)
 *  3. centroid of known pincodes sharing the first 5 digits, then 4, then 3
 *  4. 3-digit prefix district centre
 */
function resolvePincodeCoords(pincode) {
  const pin = normalizePincode(pincode);
  if (!pin) return null;
  if (EXACT_PINCODES[pin]) {
    return { pincode: pin, ...EXACT_PINCODES[pin], precision: 'exact' };
  }
  const row = TN_PINCODE_TABLE[pin];
  const prefixCentre = PREFIX_3_FALLBACK[pin.slice(0, 3)];
  // GeoNames rows are approximate; ignore any that sit implausibly far from
  // their postal prefix's district centre (data-entry outliers).
  const rowPlausible =
    row && (!prefixCentre || haversineKm(prefixCentre.lat, prefixCentre.lng, row[0], row[1]) <= 70);
  if (rowPlausible) {
    return {
      pincode: pin,
      lat: row[0],
      lng: row[1],
      district: PREFIX_3_FALLBACK[pin.slice(0, 3)]?.district || null,
      area: row[2],
      precision: 'exact',
    };
  }
  for (const len of [5, 4, 3]) {
    const avg = averageCoords(pin.slice(0, len));
    if (avg) {
      return {
        pincode: pin,
        lat: avg.lat,
        lng: avg.lng,
        district: PREFIX_3_FALLBACK[pin.slice(0, 3)]?.district || null,
        area: PREFIX_3_FALLBACK[pin.slice(0, 3)]?.area || null,
        precision: len >= 4 ? 'area' : 'prefix',
      };
    }
  }
  const p3 = pin.slice(0, 3);
  if (PREFIX_3_FALLBACK[p3]) {
    return { pincode: pin, ...PREFIX_3_FALLBACK[p3], precision: 'prefix' };
  }
  return null;
}

module.exports = {
  EXACT_PINCODES,
  PREFIX_3_FALLBACK,
  normalizePincode,
  resolvePincodeCoords,
  haversineKm,
};
