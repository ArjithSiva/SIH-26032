const express = require('express');
const {
  getFarmerNotifications,
  clearFarmerNotifications,
  getCentreNotifications,
  clearCentreNotifications,
  getAdminNotifications,
  clearAdminNotifications,
  getLiveNotifications,
} = require('../controllers/notificationController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/live', requireAuth(['farmer', 'officer', 'admin']), getLiveNotifications);

router.get('/farmer/:farmerId', requireAuth(['farmer', 'officer', 'admin']), getFarmerNotifications);
router.delete('/farmer/:farmerId', requireAuth(['farmer', 'officer', 'admin']), clearFarmerNotifications);

router.get('/centre/:centreId', requireAuth(['officer', 'admin']), getCentreNotifications);
router.delete('/centre/:centreId', requireAuth(['officer', 'admin']), clearCentreNotifications);

router.get('/admin', requireAuth(['admin']), getAdminNotifications);
router.delete('/admin', requireAuth(['admin']), clearAdminNotifications);

module.exports = router;
