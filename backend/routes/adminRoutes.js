const express = require('express');
const {
  listCropRates,
  upsertCropRate,
  updateCropRate,
  createStaff,
  listStaff,
  getStatsOverview,
} = require('../controllers/adminController');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { cropRateUpsertBody, cropRateUpdateBody, createStaffBody } = require('../validators/schemas');

const router = express.Router();

router.get('/crop-rates', listCropRates);
router.post('/crop-rates', requireAuth(['admin']), validate({ body: cropRateUpsertBody }), upsertCropRate);
router.put('/crop-rates/:id', requireAuth(['admin']), validate({ body: cropRateUpdateBody }), updateCropRate);
router.post('/staff', requireAuth(['admin']), validate({ body: createStaffBody }), createStaff);
router.get('/staff', requireAuth(['admin']), listStaff);
router.get('/stats-overview', requireAuth(['admin']), getStatsOverview);

module.exports = router;
