const express = require('express');
const {
  getFarmer,
  updateLocation,
  updatePersonalDetails,
  submitAadhar,
  submitLandRecords,
  requestAadharOtp,
  verifyAadharOtp,
  acceptPolicy,
  updatePreferredCentres,
  updateBankDetails,
  updatePreferences,
} = require('../controllers/farmerController');
const { requireAuth } = require('../middleware/auth');
const { officerScope } = require('../middleware/farmerAccess');
const { handleLeaseDocumentUpload } = require('../middleware/upload');

const router = express.Router();

const anyone = [requireAuth(['farmer', 'officer', 'admin']), officerScope];
// Officers can never change identity or bank details.
const noOfficer = requireAuth(['farmer', 'admin']);

router.get('/:id', anyone, getFarmer);
router.put('/:id/location', anyone, updateLocation);
router.put('/:id/personal', anyone, updatePersonalDetails);
router.put('/:id/aadhar', noOfficer, submitAadhar);
router.put('/:id/land-records', anyone, handleLeaseDocumentUpload, submitLandRecords);
router.post('/:id/kyc/request-otp', noOfficer, requestAadharOtp);
router.post('/:id/kyc/verify-otp', noOfficer, verifyAadharOtp);
router.put('/:id/policy', anyone, acceptPolicy);
router.put('/:id/preferred-centres', anyone, updatePreferredCentres);
router.put('/:id/bank-details', noOfficer, updateBankDetails);
router.put('/:id/preferences', requireAuth(['farmer']), updatePreferences);

module.exports = router;
