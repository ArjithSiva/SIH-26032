# HarvQ — Smart Procurement Queue Management System (SIH PS 26032)

Dual-channel procurement queue platform connecting Tamil Nadu farmers with **873 unique active TNCSC Direct Procurement Centres (DPCs)** — built with **Option A · Earthy Modern Civic-Agri** design, offline-ready PWA support, **22 Eighth Schedule languages via Bhashini**, and a **Hybrid Gemini + Groq AI suite**.

> **Honest Demo Note:** OTP verification, DBT payments, and IVR telephony are intentionally simulated for SIH/hackathon evaluation (no paid telecom/payment gateway required).

## Latest update (2027-01-02 — Native Flutter Android App, Phase 2)
- Completed **Phase 2 (Farmer Core & Offline QR Gate Pass)** in `mobile/` on branch `feature/flutter-app`: 5-tab Farmer shell, offline banner, Home (announcements, active pass, quick actions, notifications preview), Book Slot (crop-first 30-day calendar sheet, MSP estimator, recommendations, bank details), My Bookings (with Missed / Late arrival filters), Track Booking with **offline `qr_flutter` Gate Pass** + live ETag queue + cancel + `share_plus` share, inline `SpeakButton` (Bhashini `/api/voice/tts` + 24h client cache + `flutter_tts` fallback + PII filter), Payments, Profile, Settings, and Notifications sheet.
- Phase 1–2 tests: `flutter analyze` 0 issues, `flutter test` 10/10 passing. Debug APK (`HarvQ Dev`, `com.harvq.tndpc.debug`) built automatically via `.github/workflows/flutter-debug.yml`.
- Started native Flutter Android app in `mobile/` (`com.harvq.tndpc`, `2.0.0+20000`, `minSdk 24`) on branch `feature/flutter-app` to replace the Bubblewrap TWA (`android-twa/` kept until Flutter APK builds and runs).
- Option A theme (`HarvqTokens`), `google_fonts` (`Noto Sans` + `IBM Plex Mono`), `lucide_icons_flutter`, plough-Q logo, 23 synced locale files + `/api/i18n/translate` fallback, `flutter_secure_storage` JWT auth, `EtagPoller`, `SpeechSanitizer` PII filter + tests, and native Farmer / Officer / Staff login + Change Password screens.
- Release builds fail loudly if signing credentials (`key.properties` or `ANDROID_KEYSTORE_*` env vars) are missing — never falls back to debug signing. IVR simulator remains web-only.
- See [`mobile/PARITY.md`](./mobile/PARITY.md) for the full screen/API parity checklist.

## Latest update (2026-12-30 — Farmer Read-Aloud)
- Inline **Listen / Stop / Repeat** speaker controls (`SpeakButton.jsx`) added on farmer screens only: announcements, notifications (in Home and `NotificationBell`), active gate pass card on Home, booking cards in My Bookings, QR Gate Pass (replacing the old English-only readout), and live queue status on Track Booking.
- Uses the user's chosen app language via existing Bhashini TTS (`POST /api/voice/tts`) with **client-side caching** (in-memory + bounded IndexedDB, 24h TTL — no WAV audio in Redis), browser `speechSynthesis` fallback, and a plain message if voice playback is unavailable.
- Client and server PII sanitization strips Aadhaar (12-digit / masked), bank account/IFSC, and Patta/Chitta/land details (English + Tamil labels) before TTS while preserving booking tokens, dates, times, and queue numbers. The Speak button hides completely if no safe text remains.
- Verified: backend tests **43/43**, frontend tests **27/27** (new `backend/tests/voice.test.js` & `frontend/tests/readAloud.test.js`), frontend production build passing (PWA precache 75 entries), and `android-twa/twa-manifest.json` checked (no extra permissions or APK rebuild needed).

## Latest update (2026-12-26)
- **Security fixes (deploy soon):** a crafted farmer-lookup URL could return another farmer's sign-in token; officers could read and edit any farmer; some notification, translation and speech routes were too open; OTP codes are now shown only for listed demo numbers.
- **Voice call** between a farmer and the centre (LiveKit): "Call centre" on the token page, "Join call" on the officer's queue card.
- **Phone notifications** (web push) and a **"your turn is near"** alert when 2 or fewer farmers are ahead.
- **Reminders every 15 minutes** through GitHub Actions (`.github/workflows/reminders.yml`).
- AI: Groq and Gemini each get a default model that has passed a real test call.
- Password fields use the phone's normal password keyboard again.
- Offline gate pass no longer shows made-up queue numbers.
- Upgraded React Router, Vite, Vitest and the MongoDB driver.
- Removed `design-previews/`, `CHANGES.md` and `LOCAL_DEMO.md`.

## Previous update (2026-12-24)
- Notifications button for farmers, officers and admin: in the header on phones and tablets, bottom-right with a label on desktop. Opens a panel (bottom sheet on phones) with an unread count.
- A booking whose day ends without a check-in is shown as **Missed**: it leaves the recent list, frees its space and drops the pending payment. After the slot ends on the same day it shows **Late arrival**.
- Show / hide button on every password field.
- Installed Android app: text fields and password fields avoid Chrome's password / card / address keyboard bar; zoom and long-press menus are off. The mobile website keeps both.
- Fixed: Chat / History corners, the duplicate Settings gear, the refresh spinner sticking on repeated pulls, and the admin analytics payments chart (it called a route that did not exist).
- Dependency security fixes that needed no breaking upgrades.
- Rules tightened: no booking a slot that has ended; a centre only accepts its own crops and per-farmer limit; check-in only on the booked date; processing stages only move forward and lock once payment is requested. Dates use India time.
- Changing a centre's hours or capacity now updates slots that were already generated.
- Reminders work: an in-app reminder at the chosen hours (when the app is open) and an email the evening before (new daily cron `/api/cron/reminders`, needs `CRON_SECRET` and mail settings). SMS / WhatsApp switches control which simulated messages are recorded; nothing is sent to a phone.
- Security: removed the public notification feed, which exposed farmer names, mobile numbers and payment messages.
- Removed Socket.IO (the app polls); six more screens load on demand.

## Latest update (2026-12-23)

- New logo (wooden plough forming the Q), one-line desktop nav, "DPC Smart Procurement Queue System".
- Whole app translatable, including centre, district and crop names: locale files first, then Bhashini through `POST /api/i18n/translate`, cached in MongoDB. Needs `BHASHINI_USER_ID` and `BHASHINI_API_KEY` on the backend.
- Admin and centre panels: audit log, announcements, CSV exports, system health, AI models, storage cleanup, complaint ageing, today's summary, walk-in token, closed dates, bulk no-show, day sheet, handover notes.
- Centre storage limit in bags (default 5000, admin minimum 1000); bookings need at least 1 bag.
- Phone: My bookings and DPC map inside Book Slot, Payments tab, log out in Profile.
- AI replies are formatted and can be paused and translated. Installed apps reload to new versions.

## Previous update (2026-12-22)

- AI: models are discovered from your keys and stored in MongoDB; retired ones are removed. Extra keys: comma-separated or `GROQ_API_KEY_2`, `GEMINI_API_KEY_2`, ...
- Daily crons: model refresh, and deletion of Cloudinary files older than 30 days (set `CRON_SECRET`).
- No default passwords. `npm run officers:credentials -- --confirm` issues per-centre ones; staff change them at first login.
- DPC map: all centres, five closest by GPS, pincode or district.
- Installed phone app skips Overview, About and IVR. No hamburger menu.
- Tests: `npm test` in `backend/` and `frontend/`; CI in `.github/workflows/ci.yml`.

## Key Features
- **Farmer Web App:** 6-step resumable registration (with separate residence vs. land location + Cloudinary lease PDF upload), crop-first 30-day calendar booking, live MSP calculator, bank details at booking, offline-capable QR Gate Pass (`window.print()` + WhatsApp share), live queue tracking, shorter-queue switch alerts, cancellation capacity release, and camera-enabled complaints.
- **Keypad IVR Simulator (`/ivr`):** Browser-based feature-phone simulator in Tamil, English, Hindi, and Telugu hitting the exact same booking APIs with Bhashini TTS + `speechSynthesis` fallback.
- **Officer Portal (`/officer/login`):** Per-centre passwords, policy-clamped Centre Settings, **Camera QR Scanner** (`Html5Qrcode` + manual fallback + cross-page token resolution), live ETag-polled queue management, and 1-tap **Yard Kiosk** link.
- **State Admin Portal (`/staff/login`):** Overview, Centres (add/edit/policy clamping/password reset), Crop MSP rates, Complaints filters, Staff management, Payment requests, and **Recharts Analytics** tab.
- **Installable Cross-Platform PWA:** `vite-plugin-pwa` (Workbox `generateSW`, `registerType: 'autoUpdate'`), offline QR Gate Pass snapshots (`Saved offline copy`), read-only cache isolation cleared on logout/user switch, slim offline banner, and user-initiated **Install HarvQ** modal (shown strictly when not already installed, never auto-opened).
- **22-Language Bhashini i18n:** Locale files for English + all 22 Eighth Schedule languages (`as`, `bn`, `brx`, `doi`, `gu`, `hi`, `kn`, `kok`→`gom`, `ks`, `mai`, `ml`, `mni`, `mr`, `ne`, `or`, `pa`, `sa`, `sat`, `sd`, `ta`, `te`, `ur`).
- **Hybrid AI Suite (`/farmer/ai`):** Dynamic model discovery (`GET /api/ai/models`, zero hardcoded model IDs) with Gemini ↔ Groq automatic failover, TNAU crop/season dataset + live Open-Meteo 16-day rain risk, **Photo Check** (Groq `qwen/qwen3.8-27b` vision JSON failover / Gemini primary), voice assistant (`MediaRecorder` → Groq Whisper), and Wait/MSP insights.
- **Interactive Statewide DPC Map (`/centres/map`):** Leaflet + OpenStreetMap Canvas layer plotting all 873 centres with District/Crop filters.
- **Public Yard Live Token TV / Kiosk (`/kiosk/:centreCode`):** Non-PII ETag-polled display showing **Now Serving** and **Next Up** with fullscreen toggle.

## Download Android App (APK)

Install **HarvQ** directly on Android (Android 5.0+) from the latest GitHub Release:

- **[Direct download: HarvQ-latest.apk](https://github.com/ArjithSiva/SIH-26032/releases/latest/download/HarvQ-latest.apk)** (permanent link)
- **[All releases & checksums](https://github.com/ArjithSiva/SIH-26032/releases/latest)**

### Install steps
1. Open the link above on your Android phone and download `HarvQ-<version>.apk`.
2. Tap the downloaded file and allow installation from your browser/file manager if prompted (**Settings → Install unknown apps**).
3. Tap **Install** and launch **HarvQ** from your home screen.

Maintainers: see [`docs/ANDROID_RELEASE.md`](./docs/ANDROID_RELEASE.md) to generate the signing keystore, update `assetlinks.json`, and publish a new release tag.

## Project Structure
```text
SIH-26032-main/
├── backend/       Node.js + Express + Mongoose (Vercel Functions ready + local dev)
├── frontend/      React + Vite + Tailwind CSS + PWA (CSS + IntersectionObserver motion)
├── scripts/       Bhashini translation generator (`generateTranslations.js`) & test
├── HARVQ_PLAN.md  Audit, locked decisions & phase plan
└── HANDOFF.md     Current status, env var checklist, deploy runbook & demo script
```

## Running Locally
**Backend:**
```bash
cd backend
cp .env.example .env           # set MONGODB_URI, MONGO_DB_NAME=harvq, JWT_SECRET, etc.
npm install
npm run db:init -- --confirm   # idempotent: 873 unique DPCs, MSP rates, admin, demo farmers
npm run dev                    # http://localhost:5000
```

**Frontend (second terminal):**
```bash
cd frontend
cp .env.example .env           # optional: VITE_API_URL
npm install
npm run dev                    # http://localhost:5173
```

## Demo Accounts (after `db:init`)
- **State Admin:** username `admin`. The password is set with `ADMIN_INITIAL_PASSWORD`, or generated and printed once by `db:init`.
- **Procurement Centre (Officer):** pick a centre at `/officer/login`. Issue per-centre passwords with `npm run officers:credentials -- --confirm` (in `backend/`). Staff must change them at first login.
- **Demo Farmer (incomplete wizard):** mobile `9876543210` (simulated OTP shown on screen locally; when deployed, the number must be in `DEMO_OTP_NUMBERS`).
- **Demo Farmer (complete + sample booking):** mobile `9876543211`.

## Environment Variable Names
- **Backend (`backend/.env` / Vercel backend project):** `MONGODB_URI`, `MONGO_DB_NAME`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CORS_ORIGIN`, `CORS_PREVIEW_ORIGIN_REGEX`, `SIMULATE_OTP`, `SIMULATE_NOTIFICATIONS`, `DEMO_OTP_NUMBERS`, `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CRON_SECRET`, `BHASHINI_USER_ID`, `BHASHINI_API_KEY`, `BHASHINI_PIPELINE_ID`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `AI_DAILY_QUOTA`.
- **Frontend (`frontend/.env` / Vercel frontend project):** `VITE_API_URL`.

## Translation & Verification Commands
```bash
cd backend && npm run test:bhashini
cd backend && npm run generate:translations -- --failed-only
cd frontend && npm run build
cd backend && npm test
# Throwaway MongoDB replica set only: the test drops the harvq_test database.
cd backend && MONGODB_TEST_URI="mongodb://127.0.0.1:27017/?directConnection=true" npm run test:db
```
Running the frontend tests needs Node 22.12 or newer. Browser checks (mocked API) are in `e2e/`; see the top of `e2e/ui.js`.

See [`DEPLOYMENT.md`](./DEPLOYMENT.md) for Vercel deployment instructions and [`HANDOFF.md`](./HANDOFF.md) for the full phase log and 2-minute SIH judge demo flow.
