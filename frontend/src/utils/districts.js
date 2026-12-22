// Single source of truth for Tamil Nadu district names on the frontend.
// Spellings MUST match backend/utils/tnGeo.js (TN_DISTRICTS) and the TNCSC
// DPC dataset so plain string equality works for centre/district lookups.
export const TN_DISTRICTS = [
  'Ariyalur', 'Chengalpattu', 'Chennai', 'Coimbatore', 'Cuddalore', 'Dharmapuri',
  'Dindigul', 'Erode', 'Kallakurichi', 'Kancheepuram', 'Kanyakumari', 'Karur',
  'Krishnagiri', 'Madurai', 'Mayiladuthurai', 'Nagapattinam', 'Namakkal', 'Nilgiris',
  'Perambalur', 'Pudukkottai', 'Ramanathapuram', 'Ranipet', 'Salem', 'Sivagangai',
  'Tenkasi', 'Thanjavur', 'Theni', 'Thiruchirappalli', 'Thirunelveli', 'Thiruvallore',
  'Thiruvanamalai', 'Thiruvarur', 'Thoothukudi', 'Tirupattur', 'Tiruppur', 'Vellore',
  'Villupuram', 'Virudhunagar',
];

// Alternate spellings people (and other datasets) use -> canonical spelling above.
const ALIASES = {
  tiruchirappalli: 'Thiruchirappalli', trichy: 'Thiruchirappalli', tiruchi: 'Thiruchirappalli',
  tirunelveli: 'Thirunelveli', kanchipuram: 'Kancheepuram', kancheepuram: 'Kancheepuram',
  sivaganga: 'Sivagangai', tiruvallur: 'Thiruvallore', thiruvallur: 'Thiruvallore',
  tiruvannamalai: 'Thiruvanamalai', thiruvannamalai: 'Thiruvanamalai',
  kanniyakumari: 'Kanyakumari', 'kanyakumari district': 'Kanyakumari',
  tirupathur: 'Tirupattur', tirupur: 'Tiruppur', tuticorin: 'Thoothukudi',
  'the nilgiris': 'Nilgiris', nilgiri: 'Nilgiris', viluppuram: 'Villupuram',
  thiruvaur: 'Thiruvarur', tiruvarur: 'Thiruvarur', tanjore: 'Thanjavur',
  madras: 'Chennai', pudukottai: 'Pudukkottai', ramnad: 'Ramanathapuram',
};

const CANONICAL_BY_LOWER = Object.fromEntries(TN_DISTRICTS.map((d) => [d.toLowerCase(), d]));

/** Returns the canonical district spelling, or '' when unrecognised. */
export function normalizeDistrict(name) {
  const key = String(name || '').trim().toLowerCase().replace(/\s+district$/, '');
  if (!key) return '';
  return CANONICAL_BY_LOWER[key] || ALIASES[key] || '';
}

/** Best-known district for a farmer profile (residence first, then land). */
export function districtFromProfile(profile) {
  return normalizeDistrict(profile?.district) || normalizeDistrict(profile?.landDistrict) || '';
}
