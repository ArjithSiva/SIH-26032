require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { randomPassword } = require('../utils/passwords');

const connectDB = require('../config/db');
const CropRate = require('../models/CropRate');
const Staff = require('../models/Staff');
const Farmer = require('../models/Farmer');

// IMPORTANT: this script is non-destructive (upsert-only). For a full fresh
// database initialization (874 DPC centres + defaults + crop rates + demo
// farmer + sample booking), prefer: npm run db:init -- --confirm
async function seed() {
  await connectDB();
  console.log('Connected. Ensuring baseline reference data exists (non-destructive)...');

  await Promise.all(
    [
      { crop: 'Paddy', unit: 'bag', unitWeightKg: 50, ratePerUnit: 1075 },
      { crop: 'Maize', unit: 'bag', unitWeightKg: 50, ratePerUnit: 985 },
      { crop: 'Groundnut', unit: 'bag', unitWeightKg: 50, ratePerUnit: 2910 },
    ].map((r) => CropRate.findOneAndUpdate({ crop: r.crop }, { $setOnInsert: r }, { upsert: true }))
  );

  const adminPassword = process.env.ADMIN_INITIAL_PASSWORD || randomPassword();
  const adminExisted = await Staff.exists({ username: 'admin' });
  const adminPasswordHash = await bcrypt.hash(adminPassword, 10);
  await Staff.findOneAndUpdate(
    { username: 'admin' },
    {
      $setOnInsert: {
        name: 'State Admin',
        username: 'admin',
        passwordHash: adminPasswordHash, // only set if the account doesn't already exist - an admin who
        role: 'admin',                   // changed their password later won't get reset on the next deploy
        centre: null,
      },
    },
    { upsert: true }
  );

  await Farmer.findOneAndUpdate(
    { mobileNumber: '9876543210' },
    {
      $setOnInsert: {
        name: 'Murugan S',
        mobileNumber: '9876543210',
        preferredLanguage: 'ta',
        registeredAt: 'Thanjavur CSC',
        registeredVia: 'centre_staff',
      },
    },
    { upsert: true }
  );

  console.log('Seed complete.');
  console.log(adminExisted ? '  Admin login    -> existing password unchanged' : `  Admin login    -> username: admin  one-time password: ${adminPassword}`);
  console.log('  Officer login  -> pick your centre from the search list at /officer/login (each centre has its own password now - see the admin panel\'s Centres tab)');
  console.log('  Demo farmer    -> mobile: 9876543210 (use OTP flow to log in; dev OTP is returned in the API response)');
  console.log('  Centres        -> run `npm run seed:dpc` to load the real 874 open DPC centres if not already loaded');

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seeding failed:', err);
  process.exit(1);
});
