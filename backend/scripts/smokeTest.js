// Post-deploy / local live Atlas smoke test for HarvQ (SIH PS 26032).
// Usage (from backend/): node scripts/smokeTest.js
//
// Starts a temporary local server on PORT (default 5098), exercises
// registration + OTP, multipart lease PDF upload, booking, cross-farmer 403s,
// cancel capacity release, check-in order, cross-centre officer 403s, absent
// capacity release, and IVR channel-lock + sanitized GET responses, then
// deletes every temporary record and file it created.
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { v2: cloudinary } = require('cloudinary');

const BACKEND_DIR = path.resolve(__dirname, '..');
const PORT = Number(process.env.SMOKE_PORT || 5098);
const BASE = `http://127.0.0.1:${PORT}/api`;

require('dotenv').config({ path: path.join(BACKEND_DIR, '.env') });
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Centre = require('../models/Centre');
const Farmer = require('../models/Farmer');
const Booking = require('../models/Booking');
const Slot = require('../models/Slot');
const OTP = require('../models/OTP');
const Notification = require('../models/Notification');

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
  console.log(`  PASS: ${msg}`);
}

async function waitForHealth(timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE}/health`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('Server did not become healthy in time');
}

async function jsonReq(url, opts = {}) {
  const res = await fetch(url, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  let body = null;
  try {
    body = await res.json();
  } catch {}
  return { status: res.status, body };
}

async function registerAndLogin(name, mobileNumber) {
  const reg = await jsonReq(`${BASE}/auth/farmer/register`, {
    method: 'POST',
    body: JSON.stringify({ name, mobileNumber, preferredLanguage: 'en' }),
  });
  assert(reg.status === 200 || reg.status === 201, `register ${mobileNumber} (${reg.status})`);

  const otpReq = await jsonReq(`${BASE}/auth/farmer/request-otp`, {
    method: 'POST',
    body: JSON.stringify({ mobileNumber }),
  });
  assert(otpReq.status === 200 && otpReq.body?.devCode, `request-otp ${mobileNumber} returned devCode`);

  const verify = await jsonReq(`${BASE}/auth/farmer/verify-otp`, {
    method: 'POST',
    body: JSON.stringify({ mobileNumber, code: otpReq.body.devCode }),
  });
  assert(verify.status === 200 && verify.body?.token, `verify-otp ${mobileNumber} returned JWT`);

  return { token: verify.body.token, farmer: verify.body.farmer || verify.body.profile || reg.body };
}

async function main() {
  const server = spawn('node', ['server.js'], {
    cwd: BACKEND_DIR,
    env: { ...process.env, PORT: String(PORT), SIMULATE_OTP: 'true' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let serverDbReady = false;
  server.stdout.on('data', (d) => {
    const s = d.toString().trim();
    if (s.includes('[db] Connected to')) serverDbReady = true;
    if (s) console.log('[server]', s);
  });
  server.stderr.on('data', (d) => {
    const s = d.toString().trim();
    if (s) console.error('[server stderr]', s);
  });

  const testDate = '2026-12-28';
  let createdFarmerIds = [];
  let createdSlotIds = [];
  let uploadedFilePath = null;
  let uploadedCloudinaryUrl = null;

  try {
    await waitForHealth(25000);
    const dbStart = Date.now();
    while (!serverDbReady && Date.now() - dbStart < 15000) {
      await new Promise((r) => setTimeout(r, 200));
    }
    if (!serverDbReady) throw new Error('Spawned server failed to connect to MongoDB Atlas');
    console.log('Server ready on', BASE);

    await connectDB();
    await Farmer.deleteMany({ mobileNumber: { $in: ['9000000001', '9000000002'] } });
    await OTP.deleteMany({ mobileNumber: { $in: ['9000000001', '9000000002'] } });

    const centres = await Centre.find({ isActive: true }).sort({ codePrefix: 1 }).limit(2);
    assert(centres.length === 2, 'found 2 active centres for smoke test');
    const [centre1, centre2] = centres;

    console.log('\n[1] Registration & OTP');
    const a = await registerAndLogin('Smoke Test Farmer A', '9000000001');
    const b = await registerAndLogin('Smoke Test Farmer B', '9000000002');
    const authA = { Authorization: `Bearer ${a.token}` };
    const authB = { Authorization: `Bearer ${b.token}` };
    const farmerAId = a.farmer._id || a.farmer.id;
    const farmerBId = b.farmer._id || b.farmer.id;
    createdFarmerIds.push(farmerAId, farmerBId);

    console.log('\n[2] Land Records + Magic-Bytes Check + Lease PDF Upload');
    // Fake PDF (plain text disguised as application/pdf) must be rejected by magic bytes.
    const fakeForm = new FormData();
    fakeForm.append('landDistrict', 'Thanjavur');
    fakeForm.append('landTaluk', 'Thanjavur');
    fakeForm.append('landVillage', 'Thanjavur');
    fakeForm.append('pattaNumber', 'SMOKE-PATTA-FAKE');
    fakeForm.append('chittaNumber', 'SMOKE-CHITTA-FAKE');
    fakeForm.append('landTenure', 'leased');
    fakeForm.append(
      'leaseDocument',
      new Blob([Buffer.from('not a real pdf')], { type: 'application/pdf' }),
      'fake.pdf'
    );
    const fakeRes = await fetch(`${BASE}/farmers/${farmerAId}/land-records`, {
      method: 'PUT',
      headers: authA,
      body: fakeForm,
    });
    assert(fakeRes.status === 400, `fake PDF rejected by magic-bytes check (${fakeRes.status})`);

    const form = new FormData();
    form.append('landDistrict', 'Thanjavur');
    form.append('landTaluk', 'Thanjavur');
    form.append('landVillage', 'Thanjavur');
    form.append('pattaNumber', 'SMOKE-PATTA-1');
    form.append('chittaNumber', 'SMOKE-CHITTA-1');
    form.append('landTenure', 'leased');
    // Minimal valid 1-page PDF (with Catalog/Pages/Page/xref/trailer) so Cloudinary accepts it.
    const pdfBytes = Buffer.from(
      '%PDF-1.4\n' +
        '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n' +
        '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n' +
        '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >> endobj\n' +
        'xref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n' +
        'trailer << /Size 4 /Root 1 0 R >>\nstartxref\n182\n%%EOF\n'
    );
    form.append('leaseDocument', new Blob([pdfBytes], { type: 'application/pdf' }), 'smoke-lease.pdf');
    const landRes = await fetch(`${BASE}/farmers/${farmerAId}/land-records`, {
      method: 'PUT',
      headers: authA,
      body: form,
    });
    const landBody = await landRes.json();
    assert(landRes.status === 200, `land-records upload status=${landRes.status}`);
    assert(Boolean(landBody.leaseDocumentPath), `leaseDocumentPath saved: ${landBody.leaseDocumentPath}`);
    if (landBody.leaseDocumentPath.startsWith('/uploads/')) {
      uploadedFilePath = path.join(BACKEND_DIR, landBody.leaseDocumentPath.replace(/^\//, ''));
    } else if (/^https:\/\/res\.cloudinary\.com\//i.test(landBody.leaseDocumentPath)) {
      uploadedCloudinaryUrl = landBody.leaseDocumentPath;
      const headRes = await fetch(uploadedCloudinaryUrl, { method: 'HEAD' });
      assert(headRes.status === 200, `Cloudinary PDF URL is reachable (${headRes.status})`);
    }

    const slotsRes = await jsonReq(`${BASE}/slots?centreId=${centre1._id}&date=${testDate}`);
    assert(slotsRes.status === 200 && slotsRes.body.slots.length > 0, `loaded slots for ${testDate}`);
    const slot = slotsRes.body.slots[0];
    createdSlotIds = slotsRes.body.slots.map((s) => s._id);

    console.log('\n[3] Booking + Cross-Farmer Ownership 403s');
    const bookA1 = await jsonReq(`${BASE}/bookings`, {
      method: 'POST',
      headers: authA,
      body: JSON.stringify({
        farmerId: farmerAId,
        slotId: slot._id,
        crop: 'Paddy',
        plannedQuantity: 10,
      }),
    });
    assert(bookA1.status === 201, `Farmer A booking created (${bookA1.body?.token})`);

    const crossCreate = await jsonReq(`${BASE}/bookings`, {
      method: 'POST',
      headers: authB,
      body: JSON.stringify({ farmerId: farmerAId, slotId: slot._id, crop: 'Paddy' }),
    });
    assert(crossCreate.status === 403, 'Farmer B create for A blocked (403)');

    const crossList = await jsonReq(`${BASE}/bookings/farmer/${farmerAId}`, { headers: authB });
    assert(crossList.status === 403, "Farmer B list A's bookings blocked (403)");

    const crossToken = await jsonReq(`${BASE}/bookings/token/${bookA1.body.token}`, { headers: authB });
    assert(crossToken.status === 403, "Farmer B read A's token blocked (403)");

    const crossCancel = await jsonReq(`${BASE}/bookings/${bookA1.body._id}/cancel`, {
      method: 'DELETE',
      headers: authB,
    });
    assert(crossCancel.status === 403, "Farmer B cancel A's booking blocked (403)");

    console.log('\n[4] Cancel Capacity Release');
    const beforeCancel = await Slot.findById(slot._id);
    const cancelRes = await jsonReq(`${BASE}/bookings/${bookA1.body._id}/cancel`, {
      method: 'DELETE',
      headers: authA,
    });
    assert(cancelRes.status === 200 && cancelRes.body.queueStatus === 'cancelled', 'Farmer A cancelled booking');
    const afterCancel = await Slot.findById(slot._id);
    assert(
      afterCancel.bookedCount === beforeCancel.bookedCount - 1,
      `slot bookedCount released on cancel (${beforeCancel.bookedCount} -> ${afterCancel.bookedCount})`
    );

    console.log('\n[5] Check-In Order + Cross-Centre Ownership 403');
    const off1 = await jsonReq(`${BASE}/auth/officer/login`, {
      method: 'POST',
      body: JSON.stringify({
        centreId: String(centre1._id),
        password: process.env.DEFAULT_OFFICER_PASSWORD || 'centre123',
      }),
    });
    const off2 = await jsonReq(`${BASE}/auth/officer/login`, {
      method: 'POST',
      body: JSON.stringify({
        centreId: String(centre2._id),
        password: process.env.DEFAULT_OFFICER_PASSWORD || 'centre123',
      }),
    });
    assert(off1.status === 200 && off2.status === 200, 'Officer 1 and Officer 2 logged in');
    const authOff1 = { Authorization: `Bearer ${off1.body.token}` };
    const authOff2 = { Authorization: `Bearer ${off2.body.token}` };

    const bookB = await jsonReq(`${BASE}/bookings`, {
      method: 'POST',
      headers: authB,
      body: JSON.stringify({ farmerId: farmerBId, slotId: slot._id, crop: 'Paddy', plannedQuantity: 5 }),
    });
    const bookA2 = await jsonReq(`${BASE}/bookings`, {
      method: 'POST',
      headers: authA,
      body: JSON.stringify({ farmerId: farmerAId, slotId: slot._id, crop: 'Paddy', plannedQuantity: 8 }),
    });
    assert(bookB.status === 201 && bookA2.status === 201, 'booked B first, then A second');

    await jsonReq(`${BASE}/queue/${bookA2.body._id}/check-in`, { method: 'POST', headers: authOff1 });
    await new Promise((r) => setTimeout(r, 50));
    await jsonReq(`${BASE}/queue/${bookB.body._id}/check-in`, { method: 'POST', headers: authOff1 });

    const detA = await jsonReq(`${BASE}/bookings/token/${bookA2.body.token}`, { headers: authOff1 });
    const detB = await jsonReq(`${BASE}/bookings/token/${bookB.body.token}`, { headers: authOff1 });
    assert(detA.body.queue.aheadCount === 0, `A (checked in 1st) aheadCount === 0 (got ${detA.body.queue.aheadCount})`);
    assert(detB.body.queue.aheadCount === 1, `B (checked in 2nd) aheadCount === 1 (got ${detB.body.queue.aheadCount})`);

    const crossCentreCheckIn = await jsonReq(`${BASE}/queue/${bookB.body._id}/check-in`, {
      method: 'POST',
      headers: authOff2,
    });
    assert(crossCentreCheckIn.status === 403, 'Officer 2 check-in on Centre 1 booking blocked (403)');
    const crossCentreToken = await jsonReq(`${BASE}/bookings/token/${bookB.body.token}`, { headers: authOff2 });
    assert(crossCentreToken.status === 403, 'Officer 2 read Centre 1 token blocked (403)');

    console.log('\n[6] Absent Capacity Release');
    const beforeAbsent = await Slot.findById(slot._id);
    const absRes = await jsonReq(`${BASE}/queue/${bookB.body._id}/mark-absent`, {
      method: 'POST',
      headers: authOff1,
    });
    assert(absRes.status === 200 && absRes.body.queueStatus === 'absent', 'Officer 1 marked B absent');
    const afterAbsent = await Slot.findById(slot._id);
    assert(
      afterAbsent.bookedCount === beforeAbsent.bookedCount - 1,
      `slot bookedCount released on absent (${beforeAbsent.bookedCount} -> ${afterAbsent.bookedCount})`
    );

    console.log('\n[6b] ETag / 304 Not Modified Live Queue Polling');
    const live1 = await fetch(`${BASE}/queue/centre/${centre1._id}/live?date=${testDate}`, {
      headers: authOff1,
    });
    const etag = live1.headers.get('etag');
    assert(live1.status === 200 && Boolean(etag), `live queue returned 200 with ETag (${etag})`);
    const live2 = await fetch(`${BASE}/queue/centre/${centre1._id}/live?date=${testDate}`, {
      headers: { ...authOff1, 'If-None-Match': etag },
    });
    assert(live2.status === 304, `live queue with matching If-None-Match returned 304`);

    console.log('\n[7] IVR Session Token + Non-Spoofable Channel + Sanitized GETs');
    const ivrNoToken = await jsonReq(`${BASE}/ivr/bookings/farmer/${farmerAId}`);
    assert(ivrNoToken.status === 401, 'unauthenticated IVR bookings list blocked (401)');

    const lookupA = await jsonReq(`${BASE}/auth/farmer/lookup?mobileNumber=9000000001`);
    assert(lookupA.status === 200 && Boolean(lookupA.body?.ivrToken), 'IVR lookup issued 10-min ivrToken');
    const authIvrA = { Authorization: `Bearer ${lookupA.body.ivrToken}` };

    const ivrCrossFarmer = await jsonReq(`${BASE}/ivr/bookings/farmer/${farmerBId}`, { headers: authIvrA });
    assert(ivrCrossFarmer.status === 403, 'IVR token for A reading B bookings blocked (403)');

    const ivrBook = await jsonReq(`${BASE}/ivr/bookings`, {
      method: 'POST',
      headers: authIvrA,
      body: JSON.stringify({
        farmerId: farmerAId,
        slotId: slot._id,
        crop: 'Paddy',
        channel: 'web',
        bankDetails: { accountNumber: '123456789012', ifscCode: 'SBIN0000123' },
      }),
    });
    assert(ivrBook.status === 201, `IVR booking created (${ivrBook.body?.token})`);
    assert(ivrBook.body.channel === 'ivr', `channel forced to 'ivr' server-side (got '${ivrBook.body.channel}')`);
    const freshFarmerA = await Farmer.findById(farmerAId);
    assert(!freshFarmerA.bankDetails?.accountNumber, 'IVR booking did NOT write bankDetails to farmer profile');

    const ivrList = await jsonReq(`${BASE}/ivr/bookings/farmer/${farmerAId}`, { headers: authIvrA });
    assert(ivrList.status === 200 && !('bankSnapshot' in ivrList.body[0]), 'IVR list omits bankSnapshot');

    const ivrToken = await jsonReq(`${BASE}/ivr/bookings/token/${ivrBook.body.token}`, { headers: authIvrA });
    assert(
      ivrToken.status === 200 &&
        !('bankSnapshot' in ivrToken.body.booking) &&
        !('mobileNumber' in (ivrToken.body.booking.farmer || {})) &&
        !('aadharNumber' in ivrToken.body.booking) &&
        !('pattaNumber' in ivrToken.body.booking),
      'IVR token omits bankSnapshot, mobileNumber, aadharNumber, and pattaNumber'
    );

    console.log('\nALL LIVE SMOKE TESTS PASSED!');
  } finally {
    console.log('\n[Cleanup] Removing temporary smoke-test records...');
    try {
      if (mongoose.connection.readyState === 1) {
        if (createdFarmerIds.length) {
          await Booking.deleteMany({ farmer: { $in: createdFarmerIds } });
          await Notification.deleteMany({ farmer: { $in: createdFarmerIds } });
          await OTP.deleteMany({ mobileNumber: { $in: ['9000000001', '9000000002'] } });
          await Farmer.deleteMany({ _id: { $in: createdFarmerIds } });
        }
        if (createdSlotIds.length) {
          await Slot.deleteMany({ _id: { $in: createdSlotIds } });
        }
        await mongoose.disconnect();
      }
      if (uploadedFilePath && fs.existsSync(uploadedFilePath)) {
        fs.unlinkSync(uploadedFilePath);
      }
      if (
        uploadedCloudinaryUrl &&
        process.env.CLOUDINARY_CLOUD_NAME &&
        process.env.CLOUDINARY_API_KEY &&
        process.env.CLOUDINARY_API_SECRET
      ) {
        cloudinary.config({
          cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
          api_key: process.env.CLOUDINARY_API_KEY,
          api_secret: process.env.CLOUDINARY_API_SECRET,
          secure: true,
        });
        // Extract public_id (with folder) from https://res.cloudinary.com/<cloud>/<type>/upload/v<ver>/<public_id>.<ext>
        const m = uploadedCloudinaryUrl.match(/\/(image|raw|video)\/upload\/(?:v\d+\/)?(.+?)(?:\.[^./]+)?$/);
        if (m) {
          const [, resourceType, publicId] = m;
          // Try matching resourceType; for raw PDFs keep extension if needed.
          const destroyRes = await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
          console.log(`  Cloudinary cleanup (${resourceType}:${publicId}): ${destroyRes.result}`);
          if (destroyRes.result === 'not found' && resourceType === 'image') {
            const mRaw = uploadedCloudinaryUrl.match(/\/raw\/upload\/(?:v\d+\/)?(.+)$/);
            if (mRaw) {
              const rawRes = await cloudinary.uploader.destroy(mRaw[1], { resource_type: 'raw' });
              console.log(`  Cloudinary cleanup (raw:${mRaw[1]}): ${rawRes.result}`);
            }
          }
        }
      }
    } catch (cleanErr) {
      console.error('  Cleanup warning:', cleanErr.message);
    }
    server.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error('\nSMOKE TEST FAILED:', err.message);
  process.exit(1);
});
