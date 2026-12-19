# HarvQ — Project Handoff & Deployment Runbook (SIH PS 26032)

> **Status:** **Phases 0–7 merged into `main`** · **`phase-8-final-polish`** ready for final review & merge.  
> **Design:** Option A · Earthy Modern Civic-Agri (`#FAF8F3`, `#14532D`, `#B45309`/`#D97706`), zero emojis in `frontend/src/`, zero native `<select>` JSX elements, GPU-safe Framer Motion respecting `prefers-reduced-motion` + Reduce Motion setting.

## Environment Variables (Names Only — Never Commit Values)
- **Backend (`backend/.env` / Vercel `harvq-backend`):**
  `MONGODB_URI`, `MONGO_DB_NAME` (`harvq`), `JWT_SECRET` (≥ 32 chars in prod), `JWT_EXPIRES_IN`, `CORS_ORIGIN`, `CORS_PREVIEW_ORIGIN_REGEX`, `SIMULATE_OTP`, `SIMULATE_NOTIFICATIONS`, `DEFAULT_OFFICER_PASSWORD`, `BHASHINI_USER_ID`, `BHASHINI_API_KEY`, `BHASHINI_PIPELINE_ID`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `AI_DAILY_QUOTA`.
- **Frontend (`frontend/.env` / Vercel `harvq-frontend`):**
  `VITE_API_URL` (defaults to `/api` via Vercel same-origin rewrite), `VITE_DEMO_MODE` (`true` enables the bottom-left SIH Judge Quick-Switch bar; keep `false` for standard prod).

## Deploy & `db:init` Checklist
1. **MongoDB Atlas:** Ensure `harvq` DB user has `readWrite` on `harvq` only. Run `cd backend && npm run db:init -- --confirm` once (idempotent — loads **873 unique active TNCSC DPC centres**, official MSP rates, `admin` account, demo farmer `9876543210` incomplete, and `9876543211` complete with 1 sample booking).
2. **Backend Vercel Project (`backend/`, region `bom1`):** Set backend env vars above and deploy (`backend/api/index.js` + `backend/vercel.json`). Confirm `GET /api/health` returns `{ status: "ok" }`.
3. **Frontend Vercel Project (`frontend/`, region `bom1`):** Update `frontend/vercel.json` `/api/:path*` rewrite destination to your backend Vercel URL, set `VITE_DEMO_MODE` as desired, and deploy.
4. **Post-Deploy Smoke Check:** Confirm `GET /api/centres` returns `873`, `GET /api/queue/kiosk/ARY-001` returns `200` (zero PII) + `304` on matching `If-None-Match`, and `GET /api/ai/models` requires JWT (`401` unauthenticated).

## 2-Minute SIH Live Judge Demo Flow
1. **Hero & Install (`/welcome`):** Show Option A photo-rich hero, live 873-centre / MSP counters, and click **Install App** (shows cross-platform PWA modal).
2. **22-Language Switch:** Open the top Utility Bar language selector and switch to Tamil (`தமிழ்`) — Navbar, Hero, Dashboard, and Agri AI switch live from Bhashini-translated JSON (`709/709` keys).
3. **Crop-First Booking & Offline QR (`/farmer/book` → `/farmer/track/:token`):** Book a slot using the calendar-only 30-day picker + bank details at booking, view the receipt-style **QR Gate Pass** (`Saved offline copy` badge offline), and hit **Share on WhatsApp**.
4. **Officer QR Scan (`/officer/login` → Dashboard):** Click **Scan QR** (`Html5Qrcode` headless camera + manual token fallback + cross-page backend token lookup) for 1-tap check-in.
5. **Yard Live Token Kiosk (`/kiosk/ARY-001`):** Open the public, non-PII TV board (**Now Serving**, **Next Up**, fullscreen toggle, live clock).
6. **Statewide DPC Map (`/centres/map`):** Filter all 873 centres on the Leaflet Canvas layer by District & Crop and click any marker popup.
7. **Agri AI Suite (`/farmer/ai`):** Show Crop Recommender (TNAU + Open-Meteo), 16-day Rain Risk, **Photo Check** (live Groq `qwen/qwen3.8-27b` vision JSON failover), and Voice Assistant.
8. **IVR Simulator (`/ivr`):** Dial in with a registered number to show zero-exclusion keypad booking.
9. **Admin Analytics (`/staff/login` → Analytics tab):** Show Recharts district bar chart + complaint/payment pie charts.

## Phase Log (Cumulative)
- **Audit, Lint & Optimize (`chore/audit-lint-optimize`, pending review/merge):**
  - **Group A:** Added `MediaRecorder` / media stream track unmount cleanup in `AgriAI.jsx`; added Vitest 2.x unit suite (`frontend/tests/core.test.js`, `12/12` passing in 14–24 ms) covering `zod` validators, token helpers, TNAU crop scoring, i18n interpolation (`i18nInterpolate.js`), and offline cache isolation.
  - **Group B:** Optimized all 6 JPEGs in `frontend/public/images/` in-place via `sharp` (`1,893.9 KB → 1,167.0 KB`, `-38.4%`); uninstalled unused `socket.io-client` and `sharp`; added flat ESLint config (`frontend/eslint.config.js`, `npm run lint` → `0 errors`, `9 warnings`); removed unused `eslint-disable` in `IVRSimulator.jsx`.
  - **Group C:** Lazy-loaded 22 non-English locales into `locale-<code>-*.js` chunks with Workbox `CacheFirst` runtime caching (keeping `en.json` eager); code-split 9 heavy secondary routes in `App.jsx` (`index-*.js` dropped `2,314.8 KB → 501.28 KB` / `155.44 KB` gzip, `-78.3%`; Workbox precache `4,483 KiB → 2,116.69 KiB`, `-52.8%`); added `sendWithETag` on `GET /api/bookings/token/:token` and `If-None-Match` + visibility/offline pause on `KioskDisplay.jsx` and `TrackBooking.jsx`; added compound MongoDB indexes on `Notification.js`, `Booking.js`, and `Complaint.js`.
- **Phase 8 (`phase-8-final-polish`, pending merge):** Replaced leftover `1800-XXX-XXXX` / `support@example.gov.in` placeholders in `Footer.jsx` with honest SIH 26032 prototype attribution; added `aria-live="polite"` on `KioskDisplay.jsx`; verified `Esc` handlers on `OfficerQRScanner`, `Install` modal, `DemoQuickSwitch`, `AccessibilityMenu`, and mobile drawer; rewrote `README.md` and `HANDOFF.md` top sections.
- **Phase 7 (`phase-7-sih-extras`, merged into `main`):** WhatsApp share on `QRGatePass.jsx`, headless `Html5Qrcode` `OfficerQRScanner.jsx` (with backend token fallback + `Esc`), Leaflet Canvas `CentreMap.jsx` (873 centres), public non-PII `KioskDisplay.jsx` + stable ETag `GET /api/queue/kiosk/:centreCode`, Recharts `AdminAnalytics.jsx`, env-gated `DemoQuickSwitch.jsx` (non-overlapping with SW toast), Workbox `globIgnores` trimming precache by ~780 KiB (`5263 → 4483 KiB`), and 14 new keys translated across all 22 locales (`709/709 OK`).
- **Phase 5 (`phase-5-ai`, merged into `main`):** Hybrid AI layer (`backend/services/ai/{gemini,groq,router,weatherService}.js`, `AiQuota.js`, `aiRoutes.js`) with live dynamic model discovery (zero hardcoded model IDs), TNAU `tnCrops.json`, Open-Meteo 16-day forecast, `AgriAI.jsx` (5 tabs), and live-verified **Groq `qwen/qwen3.8-27b` Vision + JSON failover** (Gemini key currently returns `HTTP 403` free-tier unavailable on that project; swapping to a free-tier-eligible key upgrades primary automatically). All 10 `agriAi.*` keys translated across 22 locales.
- **Phase 4 (`phase-4-i18n`, merged into `main`):** All 22 Eighth Schedule locales translated live via Bhashini (`kok` mapped to `gom`), per-language circuit breaker & retry/backoff in `bhashiniClient.js` / `scripts/generateTranslations.js`, all 66 `{param}` placeholder tokens repaired (`placeholderMismatches=0`), `UIContext.jsx` drawer/bell overlap fix + `Notifications` drawer item, and auto-open Install HarvQ modal (7-day snooze).
- **Phase 3 (`phase-3-pwa`, merged into `main`):** `vite-plugin-pwa` (`generateSW`, `registerType: 'prompt'`), `PWAContext.jsx`, `PwaManager.jsx`, offline QR Gate Pass snapshots, strict `NetworkFirst`/`NetworkOnly` rules, cache purge on logout/user switch, PNG icons + maskable icon, and `vercel.json` headers.
- **Phase 2 (`phase-2-design-renders`, merged into `main`):** Option A design system (`tokens.css`), HarvQ logo/favicon, Framer Motion `reactbits/` primitives, `ThemedSelect`, calendar-only `ThemedDatePicker`, photo-rich `Landing.jsx`, `About.jsx`, `farmer/Home.jsx`, `farmer/Dashboard.jsx`, `farmer/PaymentStatus.jsx`, `farmer/BookSlot.jsx`, `farmer/TrackBooking.jsx`, `IVRSimulator.jsx`, `CentreSchedules.jsx`, `AccessibilityMenu.jsx`, swipeable mobile drawer, zero emojis, zero native `<select>`.
- **Phase 1 (`phase-1-vercel`, merged into `main`):** Serverless `backend/app.js` + `backend/api/index.js`, `globalThis`-cached Mongo (`lib/mongo.js`), ETag/304 realtime polling (`lib/realtime.js`, `useLiveQueue`, `useLiveNotifications`), Cloudinary `FileStore` with magic-byte validation (≤ 4 MB), short-lived `ivr_session` JWT, and `vercel.json` configs.
- **Phase 0 (`phase-0-isolation`, merged into `main`):** Explicit `MONGO_DB_NAME=harvq`, idempotent `npm run db:init -- --confirm`, `helmet`/`zod`/`express-rate-limit` v8/strict CORS, booking & officer ownership checks, and live Atlas + Bhashini verification.

## Known Honest Limitations
- Gemini `generateContent` returns `HTTP 403` on the current Google project (`free tier not available`) — swap `GEMINI_API_KEY` to a free-tier-eligible AI Studio project to make Gemini primary; Groq `qwen/qwen3.8-27b` handles Chat, JSON, Tamil, and Vision seamlessly via automatic failover today.
- OTP, DBT payments, and IVR telephony remain simulated by design for SIH demo.
- `AdminAnalytics` and `OfficerQRScanner` are intentionally excluded from Workbox precache (`globIgnores`) to keep farmer mobile installs lighter (~4.48 MB vs 5.26 MB).
