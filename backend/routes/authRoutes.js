const express = require('express');
const {
  registerFarmer,
  requestOTP,
  verifyFarmerOTP,
  staffLogin,
  changePassword,
  officerLogin,
  lookupFarmerByMobile,
} = require('../controllers/authController');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  registerFarmerBody,
  requestOtpBody,
  verifyOtpBody,
  staffLoginBody,
  changePasswordBody,
  officerLoginBody,
} = require('../validators/schemas');

const router = express.Router();

router.post('/farmer/register', validate({ body: registerFarmerBody }), registerFarmer);
router.post('/farmer/request-otp', validate({ body: requestOtpBody }), requestOTP);
router.post('/farmer/verify-otp', validate({ body: verifyOtpBody }), verifyFarmerOTP);
router.get('/farmer/lookup', lookupFarmerByMobile);
router.post('/staff/login', validate({ body: staffLoginBody }), staffLogin);
const changeOwn = [
  requireAuth(['admin', 'officer'], { allowPasswordChange: true }),
  validate({ body: changePasswordBody }),
  changePassword,
];
router.post('/change-password', ...changeOwn);
router.post('/staff/change-password', ...changeOwn);
router.post('/officer/login', validate({ body: officerLoginBody }), officerLogin);

module.exports = router;
