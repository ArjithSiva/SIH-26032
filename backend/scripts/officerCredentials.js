/**
 * Gives every centre still on a starter password its own random one and writes
 * them to a CSV (once). Officers must change it at first login.
 *   npm run officers:credentials -- --confirm
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const Centre = require('../models/Centre');
const { connectMongo } = require('../lib/mongo');
const { randomPassword } = require('../utils/passwords');

const cell = (v) => `"${String(v ?? '').replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;

async function main() {
  if (!process.argv.includes('--confirm')) {
    console.error('This resets officer passwords. Re-run with --confirm.');
    process.exit(1);
  }
  await connectMongo();
  const centres = await Centre.find({ mustChangeOfficerPassword: true }).sort({ district: 1, village: 1 });
  if (!centres.length) {
    console.log('No centre is on a starter password.');
    return mongoose.disconnect();
  }

  const dir = path.join(__dirname, '..', 'credentials-export');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `officers-${new Date().toISOString().replace(/[:.]/g, '-')}.csv`);
  fs.writeFileSync(file, 'code,centre,village,district,temporary_password\n', { mode: 0o600 });

  for (const centre of centres) {
    const password = randomPassword();
    const officerPasswordHash = await bcrypt.hash(password, 10);
    // Write the row first so a crash never leaves an unknown password behind.
    fs.appendFileSync(file, [centre.codePrefix, centre.name, centre.village, centre.district, password].map(cell).join(',') + '\n');
    await Centre.updateOne({ _id: centre._id }, { $set: { officerPasswordHash } });
  }
  console.log(`${centres.length} passwords written to ${file}. Hand them out, then delete the file.`);
  return mongoose.disconnect();
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
