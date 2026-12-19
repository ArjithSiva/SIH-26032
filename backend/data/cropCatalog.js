/**
 * Canonical Tamil Nadu procurement crop catalog used by dbInit seed,
 * migration defaults, and fallback rate lookups.
 * Rates are quoted per standard 50 kg bag (MSP-aligned reference values).
 */
const CROP_CATALOG = [
  {
    crop: 'Paddy',
    cropCode: 'PAD',
    unit: 'bag',
    unitWeightKg: 50,
    ratePerUnit: 1075,
    maxMoisturePct: 17,
    baggingRule: 'Clean gunny/HDPE bags, 50 kg net weight',
  },
  {
    crop: 'Groundnut',
    cropCode: 'GND',
    unit: 'bag',
    unitWeightKg: 50,
    ratePerUnit: 2910,
    maxMoisturePct: 8,
    baggingRule: 'Dry pods free from mud/stones, 50 kg bag',
  },
  {
    crop: 'Maize',
    cropCode: 'MZE',
    unit: 'bag',
    unitWeightKg: 50,
    ratePerUnit: 985,
    maxMoisturePct: 14,
    baggingRule: 'Shelled dry grain, max 2% damaged kernels',
  },
  {
    crop: 'Ragi',
    cropCode: 'RAG',
    unit: 'bag',
    unitWeightKg: 50,
    ratePerUnit: 2145,
    maxMoisturePct: 12,
    baggingRule: 'Winnowed finger millet, clean 50 kg bag',
  },
  {
    crop: 'Bajra',
    cropCode: 'BAJ',
    unit: 'bag',
    unitWeightKg: 50,
    ratePerUnit: 1310,
    maxMoisturePct: 12,
    baggingRule: 'Sound pearl millet grain, 50 kg bag',
  },
  {
    crop: 'Cholam',
    cropCode: 'CHL',
    unit: 'bag',
    unitWeightKg: 50,
    ratePerUnit: 1685,
    maxMoisturePct: 12,
    baggingRule: 'Dry sorghum grain, max 1% foreign matter',
  },
  {
    crop: 'Black Gram',
    cropCode: 'BLK',
    unit: 'bag',
    unitWeightKg: 50,
    ratePerUnit: 3700,
    maxMoisturePct: 12,
    baggingRule: 'FAQ whole urad dal, clean 50 kg bag',
  },
  {
    crop: 'Green Gram',
    cropCode: 'GRN',
    unit: 'bag',
    unitWeightKg: 50,
    ratePerUnit: 4340,
    maxMoisturePct: 12,
    baggingRule: 'FAQ whole moong dal, clean 50 kg bag',
  },
  {
    crop: 'Red Gram',
    cropCode: 'RED',
    unit: 'bag',
    unitWeightKg: 50,
    ratePerUnit: 3775,
    maxMoisturePct: 12,
    baggingRule: 'FAQ whole tur/arhar, clean 50 kg bag',
  },
  {
    crop: 'Cotton',
    cropCode: 'COT',
    unit: 'bag',
    unitWeightKg: 50,
    ratePerUnit: 3560,
    maxMoisturePct: 12,
    baggingRule: 'Clean medium-staple kapas, lint-free bag',
  },
  {
    crop: 'Sesame',
    cropCode: 'SES',
    unit: 'bag',
    unitWeightKg: 50,
    ratePerUnit: 4634,
    maxMoisturePct: 8,
    baggingRule: 'Dry gingelly seeds, max 2% admixture',
  },
  {
    crop: 'Sunflower',
    cropCode: 'SUN',
    unit: 'bag',
    unitWeightKg: 50,
    ratePerUnit: 3640,
    maxMoisturePct: 9,
    baggingRule: 'Well-dried sunflower seed, 50 kg bag',
  },
];

const KNOWN_DEFAULTS = Object.fromEntries(
  CROP_CATALOG.map((c) => [
    c.crop,
    {
      cropCode: c.cropCode,
      unit: c.unit,
      unitWeightKg: c.unitWeightKg,
      ratePerUnit: c.ratePerUnit,
      maxMoisturePct: c.maxMoisturePct,
      baggingRule: c.baggingRule,
    },
  ])
);

module.exports = { CROP_CATALOG, KNOWN_DEFAULTS };
