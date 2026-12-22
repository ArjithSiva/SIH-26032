const axios = require('axios');

const CACHE_MS = 30 * 60 * 1000; // 30 minutes
const cache = new Map();

// Representative centroid coordinates for Tamil Nadu districts (Open-Meteo requires lat/lng).
const DISTRICT_COORDS = {
  Thanjavur: { lat: 10.787, lng: 79.1378 },
  Thiruvarur: { lat: 10.7726, lng: 79.6368 },
  Nagapattinam: { lat: 10.7672, lng: 79.8449 },
  Mayiladuthurai: { lat: 11.1018, lng: 79.6523 },
  Cuddalore: { lat: 11.748, lng: 79.7714 },
  Villupuram: { lat: 11.9401, lng: 79.4861 },
  Kallakurichi: { lat: 11.7384, lng: 78.9639 },
  Tiruchirappalli: { lat: 10.7905, lng: 78.7047 },
  Pudukkottai: { lat: 10.3797, lng: 78.8208 },
  Ariyalur: { lat: 11.1401, lng: 79.0786 },
  Perambalur: { lat: 11.2342, lng: 78.8807 },
  Karur: { lat: 10.9601, lng: 78.0766 },
  Madurai: { lat: 9.9252, lng: 78.1198 },
  Dindigul: { lat: 10.3673, lng: 77.9803 },
  Theni: { lat: 10.0104, lng: 77.4777 },
  Sivaganga: { lat: 9.8433, lng: 78.4809 },
  Ramanathapuram: { lat: 9.3639, lng: 78.8395 },
  Virudhunagar: { lat: 9.568, lng: 77.9624 },
  Thoothukudi: { lat: 8.7642, lng: 78.1348 },
  Tirunelveli: { lat: 8.7139, lng: 77.7567 },
  Tenkasi: { lat: 8.9594, lng: 77.3151 },
  Kanyakumari: { lat: 8.0883, lng: 77.5385 },
  Coimbatore: { lat: 11.0168, lng: 76.9558 },
  Erode: { lat: 11.341, lng: 77.7172 },
  Tiruppur: { lat: 11.1085, lng: 77.3411 },
  Salem: { lat: 11.6643, lng: 78.146 },
  Namakkal: { lat: 11.2189, lng: 78.1674 },
  Dharmapuri: { lat: 12.1211, lng: 78.1582 },
  Krishnagiri: { lat: 12.5186, lng: 78.2137 },
  Vellore: { lat: 12.9165, lng: 79.1325 },
  Ranipet: { lat: 12.927, lng: 79.333 },
  Tirupattur: { lat: 12.495, lng: 78.5678 },
  Tiruvannamalai: { lat: 12.2253, lng: 79.0747 },
  Kanchipuram: { lat: 12.8342, lng: 79.7036 },
  Chengalpattu: { lat: 12.6921, lng: 79.9756 },
  Tiruvallur: { lat: 13.1438, lng: 79.9089 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Nilgiris: { lat: 11.4102, lng: 76.695 },
};

// The centre dataset spells a few districts differently from the table above.
const DISTRICT_ALIASES = {
  thiruchirappalli: 'Tiruchirappalli',
  thirunelveli: 'Tirunelveli',
  kancheepuram: 'Kanchipuram',
  sivagangai: 'Sivaganga',
  thiruvallore: 'Tiruvallur',
  thiruvanamalai: 'Tiruvannamalai',
};

function resolveCoords(input) {
  if (!input) return { district: 'Thanjavur', ...DISTRICT_COORDS.Thanjavur };
  const district = DISTRICT_ALIASES[String(input).trim().toLowerCase()] || input;
  const exact = Object.keys(DISTRICT_COORDS).find(
    (k) => k.toLowerCase() === String(district).trim().toLowerCase()
  );
  if (exact) return { district: exact, ...DISTRICT_COORDS[exact] };
  return { district: String(district), ...DISTRICT_COORDS.Thanjavur };
}

function classifyRainRisk(mm, prob) {
  if (mm >= 15 || prob >= 75) return 'high';
  if (mm >= 5 || prob >= 45) return 'moderate';
  return 'low';
}

async function getForecast16Days(district) {
  const target = resolveCoords(district);
  const key = target.district.toLowerCase();
  const cached = cache.get(key);
  if (cached && Date.now() - cached.fetchedAt < CACHE_MS) {
    return cached.data;
  }

  const { data } = await axios.get('https://api.open-meteo.com/v1/forecast', {
    params: {
      latitude: target.lat,
      longitude: target.lng,
      daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max',
      timezone: 'Asia/Kolkata',
      forecast_days: 16,
    },
    timeout: 12000,
  });

  const daily = data?.daily || {};
  const dates = Array.isArray(daily.time) ? daily.time : [];
  const days = dates.map((date, i) => {
    const rainMm = Number(daily.precipitation_sum?.[i] ?? 0);
    const rainProb = Number(daily.precipitation_probability_max?.[i] ?? 0);
    const tempMax = Number(daily.temperature_2m_max?.[i] ?? 0);
    const tempMin = Number(daily.temperature_2m_min?.[i] ?? 0);
    return {
      date,
      tempMax,
      tempMin,
      rainMm,
      rainProb,
      risk: classifyRainRisk(rainMm, rainProb),
    };
  });

  const result = {
    source: 'open-meteo',
    district: target.district,
    latitude: target.lat,
    longitude: target.lng,
    fetchedAt: new Date().toISOString(),
    days,
  };

  cache.set(key, { fetchedAt: Date.now(), data: result });
  return result;
}

module.exports = {
  DISTRICT_COORDS,
  getForecast16Days,
};
