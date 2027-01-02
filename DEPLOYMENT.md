# Deployment Guide — HarvQ Procurement Queue System

## Native Flutter Android App (v2.0.0 — Release Ready on `feature/flutter-app`)
- Package ID: `com.harvq.tndpc`, version `2.0.0` (`versionCode 20000`), `minSdk 24`.
- **Signed Release CI:** `.github/workflows/flutter-release.yml` (replaces removed Bubblewrap `android-release.yml`). Uses existing GitHub Secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` (plus optional `GOOGLE_SERVICES_JSON_BASE64` and `KIOSK_EXIT_PIN`).
- **Cutover steps (run only after signed APK is tested & approved):**
  1. Merge `feature/flutter-app` → `main`
  2. `git tag v2.0.0 && git push origin v2.0.0` (publishes signed APK + SHA-256 + `HarvQ-latest.apk`)
  3. Remove old TWA release(s): `gh release delete v1.0.0 --repo ArjithSiva/SIH-26032 --yes` (and any other `v1.0.x` releases)
- **Upgrading from v1.0.x TWA:** Browser/TWA logins and offline passes do not carry over into the native app; first launch prompts users to sign in once.
- **Release signing (strict):** Gradle fails if `mobile/android/key.properties` or env vars `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` are missing (never falls back to debug signing).
- **FCM Push (Phase 6, ready & safe-disabled until configured):** App builds and runs cleanly with push disabled until Firebase secrets are added. Never commit `google-services.json` or Firebase service account JSON.
  - **Vercel Backend (`harvq-backend`):** Add `FIREBASE_SERVICE_ACCOUNT_JSON` (single-line JSON of the Firebase service account from Firebase Console → Project Settings → Service Accounts → Generate new private key).
  - **GitHub Actions Secret:** Encode `google-services.json` (register both `com.harvq.tndpc` and `com.harvq.tndpc.debug` in the same Firebase project) via PowerShell:
    `[Convert]::ToBase64String([IO.File]::ReadAllBytes("google-services.json")) | gh secret set GOOGLE_SERVICES_JSON_BASE64 --repo ArjithSiva/SIH-26032`
  - **Web Push (PWA):** Completely untouched; existing `VAPID_*` env vars keep working as before.
- **Android runtime permissions (Phase 3):** `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, and `CAMERA` are declared in `mobile/android/app/src/main/AndroidManifest.xml` and requested only when the user invokes GPS nearest-centre search, camera complaints, or AI photo check. No backend env changes were needed for Phase 3.

## Deploying the 2026-12-30 update (Farmer Read-Aloud)
No new environment variables, no database migration, and **no Bubblewrap APK rebuild** are needed (TWA `com.harvq.tndpc` loads `https://harvq.vercel.app` directly via Custom Tabs with no extra permissions required).
- Ensure `BHASHINI_USER_ID` and `BHASHINI_API_KEY` remain set on the backend project for server-side Tamil/regional TTS; otherwise clients automatically fall back to browser `speechSynthesis` (and show a plain message if unavailable).
- TTS audio caching is **client-side only** (in-memory + bounded IndexedDB, 24h TTL); Upstash Redis is not used for WAV audio storage.
- Pre-deploy verification complete: backend `npm test` (43/43), frontend `npm test` (27/27), frontend `npm run build` (PWA precache 75 entries, 2355.52 KiB).
- Redeploy both `backend/` and `frontend/`. On Android/PWA, pull to refresh once to load the updated bundle.

## Deploying the 2026-12-26 update
1. **Set `DEMO_OTP_NUMBERS` in the backend project first** (e.g. your two demo mobiles, comma-separated). Without it nobody can get an OTP, so farmers cannot sign in or register, and the IVR simulator cannot look anyone up.
2. Voice calls: add `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` to the backend project.
3. Phone notifications: run `npx web-push generate-vapid-keys`, then add `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT=mailto:<your address>`. Changing the keys later drops every subscription.
4. Reminders: in GitHub, Settings → Secrets and variables → Actions, add `APP_URL` (the frontend address, no trailing slash) and `CRON_SECRET` (same value as the backend). GitHub may run scheduled jobs late, and pauses them on a repository with no activity for 60 days.
5. Redeploy backend and frontend. Then refresh AI models once: `curl -H "Authorization: Bearer $CRON_SECRET" <backend>/api/cron/ai-models`.
6. Check the CI "database" job is green before relying on the booking limits.

## Deploying the 2026-12-24 update
Push and redeploy **both** Vercel projects. No new environment variables and no database script:
old no-show bookings are marked when next loaded, and by the existing daily storage-purge cron.
On phones, open the installed app, pull to refresh once, and check a text field and a password field.

This walks through taking the project from your machine to a live URL you can
hand to judges: **MongoDB Atlas** (database) → **Render** (backend API +
polling) → **Vercel** (frontend). Follow the sections in order — each one
depends on something from the previous step.

Budget about 45–60 minutes the first time through.

---

## Phase 1 Vercel Architecture (Recommended — Zero Spin-Down)

HarvQ deploys as **two Vercel Hobby projects** in Mumbai (`bom1`, matching MongoDB Atlas `ap-south-1`):
1. **Backend project (`harvq-backend`):** Root directory `backend/`. Uses `backend/api/index.js` + `backend/vercel.json` (`regions: ["bom1"]`, `maxDuration: 60`).
2. **Frontend project (`harvq-frontend`):** Root directory `frontend/`. Uses `frontend/vercel.json` to rewrite `/api/:path*` → backend URL **before** the SPA fallback, so the browser talks same-origin (`/api`) in production.

### Exact Deploy Order
1. **Deploy backend first** (`harvq-backend`) with Root Directory = `backend/`. Set env vars:
   - `MONGODB_URI`, `MONGO_DB_NAME=harvq`
   - `JWT_SECRET` (32+ random chars), `JWT_EXPIRES_IN=7d`
   - `CORS_ORIGIN` (exact frontend origin, e.g. `https://harvq-frontend.vercel.app`)
   - `CORS_PREVIEW_ORIGIN_REGEX` (optional, e.g. `^https://harvq(-[a-z0-9-]+)?\.vercel\.app$`)
   - `SIMULATE_OTP=true`, `SIMULATE_NOTIFICATIONS=true`, `CRON_SECRET`
   - `BHASHINI_USER_ID`, `BHASHINI_API_KEY`
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
2. **Verify backend health:** open `https://<your-backend>.vercel.app/api/health`.
3. **Update `frontend/vercel.json`:** replace `REPLACE_WITH_BACKEND_VERCEL_URL` with your actual backend Vercel hostname (no trailing slash).
4. **Deploy frontend** (`harvq-frontend`) with Root Directory = `frontend/`. Leave `VITE_API_BASE_URL` unset so `api.js` defaults to same-origin `/api` in production.

> **Note:** Local dev still works with `npm run dev` in `backend/` and `frontend/` (defaults to `http://localhost:5000/api`). Uploads fall back to `backend/uploads/` when Cloudinary env vars are unset.

---

## 0. Prerequisites

- A GitHub account (all three platforms deploy from a Git repo)
- Node.js installed locally (only needed to run the seed script once against
  your live database — you already have this since you built the project here)
- Free accounts on: [MongoDB Atlas](https://www.mongodb.com/cloud/atlas/register),
  [Render](https://render.com), [Vercel](https://vercel.com) — GitHub sign-in
  works for all three and is the fastest path

---

## 1. Push the code to GitHub

```bash
cd procurement-system
git init
git add .
git commit -m "Initial commit - SIH 26032 procurement queue system"
```

Create a new **empty** repository on GitHub (no README/license, so there's no
merge conflict), then:

```bash
git remote add origin https://github.com/<your-username>/<repo-name>.git
git branch -M main
git push -u origin main
```

The `backend/` and `frontend/` `.gitignore` files already exclude
`node_modules/` and `.env`, so secrets won't be pushed.

---

## 2. MongoDB Atlas — create the database

1. Sign in to Atlas → **Build a Database** → choose the **M0 Free** tier →
   pick any region close to India (e.g. Mumbai, `ap-south-1`) → **Create**.
2. **Database user**: when prompted, create a username/password (autogenerate
   the password and save it somewhere safe — you'll need it in step 3).
3. **Network access**: add `0.0.0.0/0` ("Allow access from anywhere"). This is
   what makes Render able to reach it. For a real government deployment later
   you'd restrict this to Render's static IPs, but for a hackathon prototype
   this is the standard approach.
4. Once the cluster is up, click **Connect → Drivers**, copy the connection
   string. It looks like:
   ```
   mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority
   ```
5. Set `MONGO_DB_NAME=harvq` in your environment variables (recommended over
   relying on a database name in the URI path). Your `MONGODB_URI` can stay:
   ```
   mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority
   ```
   The backend explicitly passes `{ dbName: MONGO_DB_NAME || 'harvq' }` to
   Mongoose and logs `host/dbName` on connect. Save this connection string as
   `MONGODB_URI`.

---

## 3. Render — deploy the backend

1. Render dashboard → **New → Web Service** → connect your GitHub repo.
2. Configure:
   - **Name**: `procurement-queue-backend` (or anything)
   - **Root directory**: `backend`
   - **Runtime**: Node
   - **Build command**: `npm install`
   - **Start command**: `npm start`
   - **Instance type**: Free
3. **Environment variables** (Render dashboard → Environment tab) — add each
   one from `backend/.env.example`:
   | Key | Value |
   |---|---|
   | `MONGODB_URI` | the Atlas connection string from step 2 |
   | `JWT_SECRET` | any long random string (e.g. generate with `openssl rand -hex 32`) |
   | `JWT_EXPIRES_IN` | `7d` |
   | `CORS_ORIGIN` | leave as `*` for now — you'll tighten this in step 5 |
   | `SIMULATE_OTP` | `true` |
   | `SIMULATE_NOTIFICATIONS` | `true` |
   | `CRON_SECRET` | random string; lets Vercel Cron run the daily model refresh and 30-day storage purge |
   | `GOOGLE_TRANSLATE_API_KEY` | optional - enables live translation of IVR prompts into languages beyond EN/TA/HI/TE |

   Do **not** set `PORT` — Render sets this automatically and your `server.js`
   already reads `process.env.PORT`.
4. Click **Create Web Service**. First deploy takes a few minutes. When it's
   live, Render gives you a URL like `https://procurement-queue-backend.onrender.com`.
5. Verify it: open `https://<your-backend>.onrender.com/health` in a browser —
   you should see `{"status":"ok","service":"procurement-queue-backend"}`.

---

## 4. Seed the live database

Run this **from your own machine**, pointed at the Atlas database (Render's
free tier doesn't give you a shell to run it remotely):

```bash
cd backend
cp .env.example .env
# edit .env and paste your real MONGODB_URI, MONGO_DB_NAME=harvq, and JWT_SECRET
npm install
npm run db:init -- --confirm
```

This idempotent, guarded command seeds the 874 open TNCSC DPC centres, ensures
schema defaults, upserts official crop rates (Paddy, Maize, Groundnut), creates
the `admin` staff account (only if missing), and seeds the demo farmer
(`9876543210`) with a sample booking if none exist. It refuses to run without
`--confirm` or if `MONGO_DB_NAME` does not start with `harvq`.

---

## 5. Vercel — deploy the frontend

1. Vercel dashboard → **Add New → Project** → import the same GitHub repo.
2. Configure:
   - **Root directory**: `frontend`
   - **Framework preset**: Vite (Vercel usually auto-detects this)
   - **Build command**: `npm run build` (default)
   - **Output directory**: `dist` (default)
3. **Environment variable**:
   | Key | Value |
   |---|---|
   | `VITE_API_BASE_URL` | `https://<your-backend>.onrender.com/api` |
4. Click **Deploy**. You'll get a URL like `https://harvq.vercel.app`.

---

## 6. Lock down CORS

Now that you have your real Vercel URL, go back to Render → your backend
service → Environment → update:

| Key | Value |
|---|---|
| `CORS_ORIGIN` | `https://harvq.vercel.app` (your actual Vercel URL, no trailing slash) |

Saving this triggers an automatic redeploy. This closes the API back down so
only your frontend can call it — leaving it on `*` works for a demo but isn't
something to ship even as a prototype if it's going in front of judges as a
"real" system.

---

## 7. The Render free-tier idle problem — and the keep-alive ping

**What's happening:** Render's free web services spin down after ~15 minutes
of no incoming traffic, and the next request pays a 30–50 second cold-start
penalty while it spins back up. If a judge opens your link cold, the first
load will hang and look broken.

**My honest take on the ping-bot fix:** it's the right call for keeping a
*demo* responsive, but it's a workaround for a free-tier limitation, not a
production fix — worth knowing the difference so you don't carry it forward
into an actual deployment:

- It works because the spin-down timer resets on *any* request — so a ping
  every 5–10 minutes (comfortably under Render's ~15 minute threshold) keeps
  the instance warm indefinitely.
- Render's free tier gives 750 instance-hours/month. Keeping one service
  always-on uses ~744 hours in a 31-day month, so you're fine running exactly
  one free service this way — just don't add a second free service that also
  needs to stay warm, or you'll exceed the cap.
- It does **not** need to touch MongoDB Atlas — the M0 free cluster doesn't
  idle/spin down, only the Render web service does. Ping the backend only.
- For the actual SIH submission/judging round, this is a reasonable,
  transparent mitigation. If this ever becomes a real deployment serving
  actual farmers, the honest fix is a paid Render instance (or equivalent) —
  a government procurement service can't be depending on a ping bot to stay up.

**Setup (using [cron-job.org](https://cron-job.org), free, no card required):**

1. Create a free account.
2. **Create cronjob** →
   - **URL**: `https://<your-backend>.onrender.com/health`
   - **Schedule**: every 10 minutes
   - **Request method**: GET
3. Save and enable it. That's it — no code changes needed, since `/health`
   already exists in `server.js` and does no database work, so the ping itself
   costs nothing meaningful even while the DB might be reconnecting.

(UptimeRobot is an equally good free alternative — its free plan pings every
5 minutes and also gives you uptime alerts by email, which is a nice bonus if
you want to know if the service goes down before a judge does.)

---

## 8. Post-deployment checklist

Run through each of these on the **live** Vercel URL, not localhost:

- [ ] `/` loads and shows the role cards
- [ ] Farmer → Register a new farmer (name, mobile, gender, DOB) → note the
      dev OTP shown on screen → log in with it → complete location, Aadhar
      (its own page + mock OTP), Patta/Chitta (its own page) + policy, and
      preferred centres (recommended ones pre-selected) → lands on the
      farmer home page with Slot Booking / History / Payments / Report links
- [ ] Farmer → Book a slot → pick a date (or a custom one further out) →
      pick a crop from the list → confirm the recommended centre/slot is
      highlighted → complete a booking with bank details → token page shows
      queue position and a QR gate pass
- [ ] Notification simulator panel (bottom-right) shows the booking-confirmed
      SMS/WhatsApp messages appearing live
- [ ] Procurement centre login (`/officer/login`) → pick any real centre from
      the search list → if you don't know its password, log into the admin
      panel and reset it from the Centres tab first → see today's queue for
      that centre → check in the farmer you just booked → call next →
      advance through weighing/quality/procurement → record quantity → process
      and complete payment
- [ ] Centre settings tab → adjust slot timings/queue limit within the bounds
      shown, change the centre's own password → save
- [ ] Farmer's token page (open in another tab/device) reflects each stage
      change within ~10 seconds (it polls) without a manual refresh
- [ ] Sign in as the admin and set a new password when asked
      from the Staff tab → Overview tab shows all centres with live stats,
      filter by district → Centres tab: add a centre (note the one-time
      starting password shown), edit an existing one's policy limits → Crop
      rates tab: add a crop with its unit (e.g. bag) and rate → Complaints
      tab: file a test complaint as a farmer, confirm it shows up here and
      can be marked resolved
- [ ] Centre schedules page (`/centres/schedules`) → logged out, shows a
      filterable list; logged in as the farmer, shows their own centres first
- [ ] IVR demo → call in with the seeded farmer's number (`9876543210`) →
      step through language select → book a slot → hear/see the token read out
- [ ] Reload the Vercel URL after ~20 minutes of inactivity (or just trust the
      keep-alive ping) to confirm there's no cold-start delay during judging

---

## 9. What changes for a real (non-hackathon) rollout

Worth having ready if asked in judging: this architecture is deliberately
built so each of these swaps is additive, not a rewrite —

- `backend/utils/otpSimulator.js` → call a real SMS provider (e.g. MSG91,
  Twilio) instead of returning `devCode`
- `backend/utils/notificationSimulator.js` → send via real SMS/WhatsApp
  Business API providers in addition to (or instead of) `Notification.create`
- A real IVR/telephony provider (e.g. Exotel, Knowlarity) replaces the browser
  keypad — it would call the *same* `/api/bookings`, `/api/centres`,
  `/api/slots` endpoints the web app and simulator already use
- Render free tier → a paid instance (removes idling, no ping bot needed)
- Atlas M0 → a paid tier once real farmer data and load are involved, plus
  tightening network access from `0.0.0.0/0` to specific IPs

## Upgrading to the 2026-12-22 build

1. Backend project env: add `CRON_SECRET` (any long random string). `DEFAULT_OFFICER_PASSWORD` is no longer needed; delete it.
2. The first 01:30 UTC run after deploying deletes every Cloudinary file under `harvq/` older than 30 days, including lease and complaint uploads. Back up anything you need first, or remove the `storage-purge` cron from `backend/vercel.json`.
3. Deploy backend, then frontend.
4. From `backend/` with the production `MONGODB_URI`: `npm run officers:credentials -- --confirm`. Hand out the CSV from `backend/credentials-export/`, then delete it.
5. Refresh the AI model list once: `curl -H "Authorization: Bearer $CRON_SECRET" https://backend-pink-delta-50.vercel.app/api/cron/ai-models`
6. To see the new app icon on a phone, remove the installed app and install it again.

## Upgrading to the 2026-12-23 build

1. Backend project env: check `BHASHINI_USER_ID` and `BHASHINI_API_KEY` are set. On-screen translation uses them; without them new text stays in English.
2. Deploy the backend first (new `/api/i18n/translate`), then the frontend.
3. Existing centres get capacity 5000 and minimum 1000 automatically. Change them in the admin System and Centre screens.
4. Optional, to bake new interface text into the locale files: `npm run generate:translations` from `backend/`, then redeploy the frontend.
5. Icons: remove and reinstall the installed app to see the plough logo.


## Deploying the 2026-12-25 update

1. Run `npm install` in `backend/` (Socket.IO was removed).
2. Redeploy the backend and the frontend. No database script is needed.
3. In the backend project, check Settings → Cron Jobs lists `/api/cron/reminders` (12:30 UTC, 6 PM India). Vercel may run it any time within that hour.
4. Reminder emails need `CRON_SECRET`, `MAIL_PROVIDER=resend`, `MAIL_API_KEY` and `MAIL_FROM`.
