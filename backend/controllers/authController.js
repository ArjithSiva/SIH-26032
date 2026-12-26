const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const Farmer = require('../models/Farmer');
const Staff = require('../models/Staff');
const Centre = require('../models/Centre');
const { logAudit } = require('../utils/audit');
const { passwordProblem } = require('../utils/passwords');
const { issueOTP, verifyOTP } = require('../utils/otpSimulator');
const { isDemoNumber } = require('../utils/demoAccess');

function signToken(payload) {
  return jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

// --- Farmer: register (step 1 of the wizard - just name + mobile + gender/DOB).
// Location, KYC and preferred centres are filled in afterwards via the
// authenticated /api/farmers/:id/* endpoints once the mobile OTP below is
// verified, so an incomplete wizard still leaves a valid, resumable account. ---
async function registerFarmer(req, res) {
  try {
    const { name, mobileNumber, gender, dateOfBirth, preferredLanguage } = req.body;
    if (!name || !mobileNumber) {
      return res.status(400).json({ message: 'name and mobileNumber are required' });
    }

    const existing = await Farmer.findOne({ mobileNumber });
    if (existing) {
      return res.status(409).json({ message: 'A farmer with this mobile number already exists' });
    }

    const farmer = await Farmer.create({
      name,
      mobileNumber,
      gender: gender || null,
      dateOfBirth: dateOfBirth || null,
      preferredLanguage: preferredLanguage || 'ta',
      registeredVia: 'web',
    });

    const otp = await issueOTP(mobileNumber, 'register');
    res.status(201).json({
      message: 'Farmer registered. Verify mobile number with the OTP to continue.',
      farmerId: farmer._id,
      ...otp,
    });
  } catch (err) {
    res.status(500).json({ message: 'Registration failed', error: err.message });
  }
}

// --- Farmer: request an OTP for login (also used by the IVR simulator) ---
async function requestOTP(req, res) {
  try {
    const { mobileNumber } = req.body;
    if (!mobileNumber) return res.status(400).json({ message: 'mobileNumber is required' });

    const farmer = await Farmer.findOne({ mobileNumber });
    if (!farmer) return res.status(404).json({ message: 'No farmer registered with this number' });

    const otp = await issueOTP(mobileNumber, 'login');
    res.json({ message: 'OTP issued', ...otp });
  } catch (err) {
    res.status(500).json({ message: 'Could not issue OTP', error: err.message });
  }
}

// --- Farmer: verify OTP and receive a session token ---
async function verifyFarmerOTP(req, res) {
  try {
    const { mobileNumber, code } = req.body;
    if (!mobileNumber || !code) {
      return res.status(400).json({ message: 'mobileNumber and code are required' });
    }

    const result = await verifyOTP(mobileNumber, code);
    if (!result.valid) return res.status(401).json({ message: result.reason });

    const farmer = await Farmer.findOne({ mobileNumber }).populate('preferredCentres', 'name district taluk village codePrefix');
    if (!farmer) return res.status(404).json({ message: 'Farmer not found' });

    const token = signToken({ id: farmer._id, role: 'farmer', mobileNumber });
    res.json({ token, farmer });
  } catch (err) {
    res.status(500).json({ message: 'OTP verification failed', error: err.message });
  }
}

// --- Staff (officer/admin): username + password login ---
async function staffLogin(req, res) {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ message: 'username and password are required' });
    }

    const staff = await Staff.findOne({ username, isActive: true }).select('+passwordHash');
    if (!staff) return res.status(401).json({ message: 'Invalid credentials' });

    const match = await bcrypt.compare(password, staff.passwordHash);
    const actor = { id: staff._id, role: staff.role, name: staff.name, centre: staff.centre };
    if (!match) {
      await logAudit(req, { actor, action: 'auth.login_failed', summary: `Wrong password for ${staff.username}` });
      return res.status(401).json({ message: 'Invalid credentials' });
    }
    await logAudit(req, { actor, action: 'auth.login', summary: `${staff.name} signed in` });

    const token = signToken({
      id: staff._id,
      role: staff.role,
      centre: staff.centre,
      name: staff.name,
      ...(staff.mustChangePassword ? { mcp: true } : {}),
    });

    res.json({
      token,
      staff: { id: staff._id, name: staff.name, role: staff.role, centre: staff.centre, mustChangePassword: staff.mustChangePassword },
    });
  } catch (err) {
    res.status(500).json({ message: 'Login failed', error: err.message });
  }
}

// --- Officer or admin changes their own password; returns a fresh token. ---
async function changePassword(req, res) {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: 'currentPassword and newPassword are required' });
    }
    const problem = passwordProblem(newPassword, currentPassword);
    if (problem) return res.status(400).json({ message: problem });

    const isOfficer = req.user.role === 'officer';
    const account = isOfficer
      ? await Centre.findById(req.user.centre).select('+officerPasswordHash')
      : await Staff.findById(req.user.id).select('+passwordHash');
    if (!account) return res.status(404).json({ message: 'Account not found' });

    const hashField = isOfficer ? 'officerPasswordHash' : 'passwordHash';
    const match = await bcrypt.compare(currentPassword, account[hashField] || '');
    if (!match) return res.status(401).json({ message: 'Current password is incorrect' });

    account[hashField] = await bcrypt.hash(newPassword, 10);
    account[isOfficer ? 'mustChangeOfficerPassword' : 'mustChangePassword'] = false;
    await account.save();

    const { id, role, centre, name } = req.user;
    await logAudit(req, { action: 'auth.password_changed', summary: `${name} changed their password` });
    res.json({ message: 'Password updated', token: signToken({ id, role, centre, name }), mustChangePassword: false });
  } catch (err) {
    res.status(500).json({ message: 'Could not change password', error: err.message });
  }
}

// --- Officer: log in by picking their centre from a search list, plus that
// centre's own password (see Centre.officerPasswordHash) - no per-officer
// Staff account is needed, the centre itself is the identity. ---
async function officerLogin(req, res) {
  try {
    const { centreId, password } = req.body;
    if (!centreId || !password) {
      return res.status(400).json({ message: 'centreId and password are required' });
    }

    const centre = await Centre.findById(centreId).select('+officerPasswordHash');
    if (!centre || !centre.isActive) {
      return res.status(404).json({ message: 'Centre not found' });
    }
    if (!centre.officerPasswordHash) {
      return res.status(500).json({ message: 'This centre has no password set yet - contact the state admin' });
    }

    const match = await bcrypt.compare(password, centre.officerPasswordHash);
    const actor = { id: centre._id, role: 'officer', name: centre.name, centre: centre._id };
    if (!match) {
      await logAudit(req, { actor, action: 'auth.login_failed', summary: `Wrong password at ${centre.name}` });
      return res.status(401).json({ message: 'Invalid credentials' });
    }
    await logAudit(req, { actor, action: 'auth.login', summary: `${centre.name} signed in` });

    const token = signToken({
      id: centre._id,
      role: 'officer',
      centre: centre._id,
      name: centre.name,
      ...(centre.mustChangeOfficerPassword ? { mcp: true } : {}),
    });
    res.json({
      token,
      staff: {
        id: centre._id,
        name: centre.officerName || centre.name,
        role: 'officer',
        centre: centre._id,
        centreName: centre.name,
        mustChangePassword: centre.mustChangeOfficerPassword,
      },
    });
  } catch (err) {
    res.status(500).json({ message: 'Login failed', error: err.message });
  }
}

// --- IVR: identify a farmer by their calling number and issue a 10-min scoped IVR session token ---
async function lookupFarmerByMobile(req, res) {
  try {
    const { mobileNumber } = req.query;
    if (typeof mobileNumber !== 'string' || !/^[0-9]{10}$/.test(mobileNumber)) {
      return res.status(400).json({ message: 'Enter a 10-digit mobile number' });
    }
    if (!isDemoNumber(mobileNumber)) {
      return res.status(403).json({ message: 'The phone menu demo works only for listed demo numbers' });
    }

    const farmer = await Farmer.findOne({ mobileNumber }).select('name mobileNumber preferredLanguage');
    if (!farmer) return res.status(404).json({ message: 'Number not registered' });

    const ivrToken = jwt.sign(
      { id: String(farmer._id), farmerId: String(farmer._id), role: 'ivr_session' },
      process.env.JWT_SECRET,
      { expiresIn: '10m' }
    );

    res.json({ ...farmer.toObject(), ivrToken });
  } catch (err) {
    res.status(500).json({ message: 'Lookup failed', error: err.message });
  }
}

module.exports = {
  registerFarmer,
  requestOTP,
  verifyFarmerOTP,
  staffLogin,
  changePassword,
  officerLogin,
  lookupFarmerByMobile,
};
