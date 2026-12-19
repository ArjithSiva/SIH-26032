const express = require('express');
const {
  listCentres,
  getCentre,
  createCentre,
  updateCentre,
  setOfficerPassword,
  listStates,
  listDistricts,
  listTaluks,
  listVillages,
  getNearestCentres,
  getRecommendations,
} = require('../controllers/centreController');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { centreUpdateBody, setOfficerPasswordBody } = require('../validators/schemas');

const router = express.Router();

// Specific routes before /:id so these aren't parsed as an id.
router.get('/states', listStates);
router.get('/districts', listDistricts);
router.get('/taluks', listTaluks);
router.get('/villages', listVillages);
router.get('/nearest', getNearestCentres);
router.get('/recommendations', getRecommendations);
router.get('/', listCentres);
router.get('/:id', getCentre);
router.put('/:id', requireAuth(['admin', 'officer']), validate({ body: centreUpdateBody }), updateCentre);
router.put('/:id/password', requireAuth(['admin', 'officer']), validate({ body: setOfficerPasswordBody }), setOfficerPassword);
router.post('/', requireAuth(['admin']), createCentre);

module.exports = router;
