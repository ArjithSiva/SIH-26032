require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const { loadDpcCentres } = require('../utils/loadDpcCentres');

// Thin CLI wrapper around utils/loadDpcCentres.js for refreshing the real
// centre list by hand (e.g. right after npm run scrape:dpc pulls a new
// snapshot). For full initialization, use: npm run db:init -- --confirm
async function run() {
  await connectDB();
  await loadDpcCentres({ force: true });
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('Loading DPC data failed:', err.message);
  process.exit(1);
});
