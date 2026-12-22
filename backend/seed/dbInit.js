require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const connectDB = require('../config/db');
const CropRate = require('../models/CropRate');
const Staff = require('../models/Staff');
const Farmer = require('../models/Farmer');
const Centre = require('../models/Centre');
const Booking = require('../models/Booking');
const { ensureSlotsForDate } = require('../utils/slotGenerator');
const { buildToken } = require('../utils/tokenGenerator');
const { loadDpcCentres } = require('../utils/loadDpcCentres');
const { randomPassword } = require('../utils/passwords');
const { ensureCentreDefaults, DEFAULT_OFFICER_PASSWORD } = require('../utils/ensureCentreDefaults');
const { ensureCropRateDefaults } = require('../utils/ensureCropRateDefaults');
const { CROP_CATALOG } = require('../data/cropCatalog');
const { PROCUREMENT_HUBS } = require('./data/procurementHubs');

const ADMIN_PASSWORD = process.env.ADMIN_INITIAL_PASSWORD || randomPassword();

function parseArgs(argv) {
  return {
    confirm: argv.includes('--confirm'),
    forceCentres: argv.includes('--force-centres'),
  };
}

function futureDateISO(daysAhead = 1) {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return d.toISOString().slice(0, 10);
}

async function ensureDemoBooking(farmer) {
  const existingCount = await Booking.countDocuments({ farmer: farmer._id });
  if (existingCount > 0) {
    console.log(`[db:init] Demo farmer already has ${existingCount} booking(s) — skipping sample booking.`);
    return;
  }

  const centre =
    (await Centre.findOne({ district: /thanjavur/i, isActive: true }).sort({ codePrefix: 1 })) ||
    (await Centre.findOne({ isActive: true }).sort({ codePrefix: 1 }));

  if (!centre) {
    console.warn('[db:init] No active centre found — skipping sample booking.');
    return;
  }

  const date = futureDateISO(1);
  const slots = await ensureSlotsForDate(centre, date);
  const slot = slots.find((s) => !s.isClosed && s.bookedCount < s.capacity);
  if (!slot) {
    console.warn('[db:init] No available slot found — skipping sample booking.');
    return;
  }

  const crop = 'Paddy';
  const rate = await CropRate.findOne({ crop });
  const plannedQuantity = 20;
  const officialRatePerUnit = rate ? rate.ratePerUnit : 1075;
  const unit = rate ? rate.unit : 'bag';
  const estimatedValue = Number((plannedQuantity * officialRatePerUnit).toFixed(2));

  const priorToday = await Booking.countDocuments({ centre: centre._id, date });
  const dailyQueueNumber = priorToday + 1;
  const token = await buildToken({
    centre,
    date,
    crop,
    slotId: slot._id,
    dailyQueueNumber,
  });

  slot.bookedCount += 1;
  await slot.save();

  await Booking.create({
    token,
    farmer: farmer._id,
    centre: centre._id,
    slot: slot._id,
    date,
    startTime: slot.startTime,
    endTime: slot.endTime,
    channel: 'web',
    crop,
    unit,
    plannedQuantity,
    officialRatePerUnit,
    estimatedValue,
    dailyQueueNumber,
    paymentStatus: 'pending',
    queueStatus: 'waiting',
    procurementStage: 'booked',
  });

  console.log(`[db:init] Seeded sample booking ${token} for demo farmer ${farmer.mobileNumber} at ${centre.name} (${date}).`);
}

async function main() {
  const { confirm, forceCentres } = parseArgs(process.argv.slice(2));
  const dbName = connectDB.getDbName();

  if (!confirm) {
    console.error('[db:init] Refusing to run without --confirm.');
    console.error('  Usage: npm run db:init -- --confirm [--force-centres]');
    process.exit(1);
  }

  if (!dbName.startsWith('harvq')) {
    console.error(`[db:init] Refusing to run against database "${dbName}". MONGO_DB_NAME must start with "harvq".`);
    process.exit(1);
  }

  await connectDB();

  // 1. Official crop rates (12 crops, idempotent upsert)
  await Promise.all(
    CROP_CATALOG.map((r) =>
      CropRate.findOneAndUpdate(
        { crop: r.crop },
        {
          $setOnInsert: {
            crop: r.crop,
            ratePerUnit: r.ratePerUnit,
            unit: r.unit,
            unitWeightKg: r.unitWeightKg,
          },
          $set: {
            cropCode: r.cropCode,
            maxMoisturePct: r.maxMoisturePct,
            baggingRule: r.baggingRule,
          },
        },
        { upsert: true }
      )
    )
  );
  await ensureCropRateDefaults();

  // 2. 873 TNCSC DPC centres + 20 diverse multi-crop procurement hubs (idempotent)
  await loadDpcCentres({ force: forceCentres });
  const defaultOfficerHash = await bcrypt.hash(DEFAULT_OFFICER_PASSWORD, 10);
  await Promise.all(
    PROCUREMENT_HUBS.map((hub) =>
      Centre.findOneAndUpdate(
        { codePrefix: hub.codePrefix },
        {
          $set: {
            name: hub.name,
            state: 'Tamil Nadu',
            district: hub.district,
            taluk: hub.taluk,
            village: hub.village,
            pincode: hub.pincode,
            address: hub.address,
            location: hub.location,
            openingTime: hub.openingTime,
            closingTime: hub.closingTime,
            capacityPerSlot: hub.capacityPerSlot,
            crops: hub.crops,
            dpcStatus: 'Open',
            isActive: true,
          },
          $setOnInsert: {
            codePrefix: hub.codePrefix,
            slotDurationMinutes: 60,
            officerPasswordHash: defaultOfficerHash,
            mustChangeOfficerPassword: true,
          },
        },
        { upsert: true }
      )
    )
  );
  await ensureCentreDefaults();

  // 3. State admin account (never overwrites an existing password)
  const adminExisted = await Staff.exists({ username: 'admin' });
  const adminPasswordHash = await bcrypt.hash(ADMIN_PASSWORD, 10);
  await Staff.findOneAndUpdate(
    { username: 'admin' },
    {
      $setOnInsert: {
        name: 'State Admin',
        username: 'admin',
        passwordHash: adminPasswordHash,
        role: 'admin',
        centre: null,
      },
    },
    { upsert: true }
  );

  // 4. Demo farmers:
  //    - 9876543210: kept intentionally incomplete (matches README) so logging
  //      in resumes the registration wizard for testing.
  //    - 9876543211: complete farmer profile with a sample booking for testing
  //      dashboard, tracking, QR gate pass, and IVR status flows.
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
    { upsert: true, new: true }
  );

  const demoCentre =
    (await Centre.findOne({ district: /thanjavur/i, isActive: true }).sort({ codePrefix: 1 })) ||
    (await Centre.findOne({ isActive: true }).sort({ codePrefix: 1 }));

  const bookedDemoFarmer = await Farmer.findOneAndUpdate(
    { mobileNumber: '9876543211' },
    {
      $setOnInsert: {
        name: 'Kavitha R',
        mobileNumber: '9876543211',
        preferredLanguage: 'ta',
        gender: 'female',
        state: 'Tamil Nadu',
        district: 'Thanjavur',
        taluk: 'Thanjavur',
        village: 'Thanjavur',
        pincode: '613001',
        aadharVerified: true,
        landDistrict: 'Thanjavur',
        landTaluk: 'Thanjavur',
        landVillage: 'Thanjavur',
        landTenure: 'owned',
        pattaNumber: 'TN-DEMO-1001',
        chittaNumber: 'CH-DEMO-2001',
        policyAccepted: true,
        policyAcceptedAt: new Date(),
        preferredCentres: demoCentre ? [demoCentre._id] : [],
        registeredAt: 'Thanjavur CSC',
        registeredVia: 'web',
      },
    },
    { upsert: true, new: true }
  );
  await ensureDemoBooking(bookedDemoFarmer);

  const centreCount = await Centre.countDocuments({ isActive: true });
  const cropCount = await CropRate.countDocuments();
  console.log(`[db:init] Complete on database "${dbName}". Active centres: ${centreCount}, crop rates: ${cropCount}.`);
  console.log(
    adminExisted
      ? '  Admin login         -> existing account kept, password unchanged'
      : `  Admin login         -> username: admin  one-time password: ${ADMIN_PASSWORD}`
  );
  console.log('  Demo farmer (wizard)-> mobile: 9876543210 (OTP login, incomplete profile)');
  console.log('  Demo farmer (booked)-> mobile: 9876543211 (OTP login, complete profile + sample booking)');
}

main()
  .catch((err) => {
    console.error('[db:init] Failed:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });
