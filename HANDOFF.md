# Project handoff: HarvQ — Smart Procurement Queue Management System (SIH PS 26032)

I'm continuing work on this project from previous conversations. Attach the
latest `procurement-system-updated.zip` and continue from here.

## Stack
- Backend: Node.js + Express + MongoDB (Mongoose) + Socket.IO, deployed on
  Render (free tier)
- Frontend: React + Vite + Tailwind CSS, deployed on Vercel
- Browser-based IVR simulator (keypad + real Bhashini TTS with browser
  speechSynthesis fallback) and a live notification simulator (fake
  SMS/WhatsApp/push via Socket.IO)
- Bhashini ("Udyat" onboarding dashboard) for translation + TTS, replacing
  the Google Translate/TTS this app originally shipped with

For running this locally instead of the hosted Render/Vercel setup
(e.g. a hackathon demo on venue wifi, MongoDB Atlas still used as the
database) - see `LOCAL_DEMO.md`.

## What's built (high level, cumulative across all sessions)
- **Farmer flow**: multi-step registration (name/mobile/gender/DOB → OTP →
  State/District/Taluk/Village/**Pincode** → Aadhar+OTP on its own page →
  Land records on its own page → policy consent → preferred centres →
  slot booking → bank details → confirm → token + QR gate pass) → booking
  history, payment status, report/complaint page, and a **farmer profile
  page** (view/edit personal details, address, bank details; land records
  shown read-only).
  - Land records step now asks for the **land's own District/Taluk/Village
    first** (separate from residence — land can be elsewhere), then
    Patta number and Survey/Chitta number, then **Owned/Leased/Rented**,
    with a required lease/rental agreement upload (PDF/JPEG/PNG, 5MB) for
    Leased/Rented.
- **Procurement centre (officer) login**: per-centre password
  (`centre123` default via `DEFAULT_OFFICER_PASSWORD` env var), dashboard
  scoped to their own centre, Centre Settings tab bounded by admin-set
  policy limits. **When admin tightens a centre's policy limits, that
  centre's own settings are force-clamped to the new bounds immediately**
  so it stays operational without a manual follow-up.
- **State/Master admin login**: Overview, Centres (add/edit/reset
  password), Crop rates (with a real inline **Edit** button now, not just
  the old retype-to-upsert trick), Complaints (now with Status/Category/
  Centre filters), Staff.
- **Public pages**: centre schedules, IVR demo (now linked from the
  homepage).
- **Homepage**: rewritten to lead with farmer-facing features only. An IVR
  demo link and separate Procurement-centre-staff / State-admin login
  links live here specifically — **not** in the main nav shown on every
  other page (that nav is farmer-only by design: home, book slot, my
  bookings, payments, report issue, profile).
- **Site-wide translation**: custom i18n system (`LanguageContext.jsx` +
  per-language JSON files in `frontend/src/locales/`, generated via
  `npm run generate:translations`, which calls Bhashini). Covers **22
  languages of the Eighth Schedule** plus English. **Only a handful of
  strings (Navbar + homepage) are actually migrated to use `t('key')` so
  far** — everything else on every other page still renders in English
  regardless of the selected language. This is the single biggest
  remaining piece of unfinished work.
- **IVR**: deliberately kept to its own separate, smaller, hand-verified
  language set (en/ta/hi/te only — not the 22-language site list). Now
  actually speaks out dynamic option lists (centre names, dates, slot
  times) via Bhashini TTS with a small localized connector-phrase
  dictionary — it never did this before, a real gap found and fixed this
  session.
- **Removed entirely, per explicit instruction**: the on-page "read this
  page aloud" button (`VoiceOverButton`) that used to appear on every
  farmer-facing page. IVR's own TTS is unaffected.
- **Token format**: `<centre-code>-<date>-<crop>-S<slot-no>-Q<daily-queue-no>`,
  daily queue number 1-based per centre per day, survives same-day
  reschedule.
- **Data**: real 874 currently-Open TNCSC DPC centres, now loaded
  **automatically on every server startup** (see Critical fixes below) —
  no manual seed script needed for a normal deploy.

## Critical fixes made across recent sessions (read this carefully)

1. **"Only 3 centres show up" — root cause and fix**: the real 874-centre
   dataset was only ever loaded by a manual script (`npm run seed:dpc`)
   that most likely was never run against the live database — only a
   3-fake-centre baseline seed ran automatically on deploy. Fixed by
   moving the load into `backend/utils/loadDpcCentres.js`, which now runs
   automatically every time the server starts. **You should not need to
   touch your Render Build Command for this** — it happens at process
   startup, not build time.
2. **Startup-blocking risk found and fixed**: that same automatic load
   used to run *before* `server.listen()`, and its very first run ever
   does hundreds of DB writes — slow enough on a free Render + free Atlas
   combo to risk failing Render's health check before the port opens.
   Fixed: the server now listens immediately, migrations run in the
   background afterward, and the centre load itself was rewritten to use
   one `bulkWrite` instead of ~1,700 sequential queries.
3. **NaN minimum support price — root cause and fix**: `upsertCropRate`
   only checked `ratePerUnit == null`, which lets `NaN` silently through
   (`NaN == null` is `false`). A stray non-numeric value once got saved as
   a literal `NaN`. Fixed the validation and added a startup migration
   (`ensureCropRateDefaults.js`) that repairs any rate already broken this
   way, restoring known defaults for Paddy/Maize/Groundnut.
4. **Registration silently rejecting every land-record submission — root
   cause and fix**: `Register.jsx`'s land-records step explicitly set
   `Content-Type: multipart/form-data` on the axios request carrying a
   `FormData` body. That strips the boundary the browser would otherwise
   attach automatically, so the server couldn't parse *any* field out of
   the request — not just Patta/Chitta, everything came through empty,
   which is why "pattaNumber and chittaNumber are required" persisted no
   matter what was typed. Fixed by not setting that header manually.
5. **`generate:translations` silently translating 0/29 keys for every
   language — root cause and fix**: the script wrote a
   `.en.snapshot.json` cache file unconditionally, even on a run with no
   Bhashini keys configured (which just copies English text into every
   locale file as a placeholder so the app builds). The next run — even
   once real keys were added — saw that placeholder English text already
   sitting in `ta.json`/`hi.json`/etc., compared it against the snapshot,
   found no difference, and concluded nothing needed translating.
   **Fixed properly** (the snapshot is now only written after a run that
   actually had working keys) — deleting `.en.snapshot.json` by hand is
   no longer necessary going forward, though it's a harmless no-op if you
   still do it out of habit.
6. Officer/centre passwords: per-centre (not shared), `centre123` default
   via `DEFAULT_OFFICER_PASSWORD`, with `mustChangeOfficerPassword` set on
   any auto-created centre.
7. **Queue-tracking gaps and two authorization bugs, found and fixed**:
   booking cancellation didn't exist at all (the schema had a `cancelled`
   status, nothing ever set it); marking a farmer absent never freed
   their slot's capacity; the "farmers ahead of you" count used booking
   time instead of check-in time; the `queue:update` Socket.IO event was
   emitted on every queue change but had zero listeners anywhere in the
   frontend (compounded by the socket never rejoining its room after a
   page refresh); and any farmer/officer could act on another farmer's
   booking or another centre's queue just by knowing its id, since the
   auth middleware only checked *role*, never *ownership*. Full detail
   in `CHANGES.md`, "Latest session, part 3". **Live-test this whole
   area first** — cancel a booking, check in two farmers and confirm
   call order matches check-in time, and open the officer dashboard in
   two tabs to confirm one's actions now appear live in the other.

## Bhashini integration status

- Dashboard used is the **"Udyat" onboarding portal** (a newer, differently
  -branded Bhashini dashboard than the classic ULCA "My Profile" page most
  tutorials describe) — confirmed against Bhashini's own GitBook docs that
  the underlying API is still the same ULCA Pipeline-Config → Pipeline-
  Compute flow.
- **Env var mapping**: `BHASHINI_USER_ID` = the long ID shown under your
  app's name on that dashboard ("harvq"); `BHASHINI_API_KEY` = the
  "UDYAT KEY" value shown there. The "INFERENCE" key on that same
  dashboard is **not** needed in `.env` — the app fetches the equivalent
  value itself at runtime via the Pipeline Config call.
- **As of the last check, your key's "Manager's Approval" was still
  Pending** (CEO approval was done) on the Key Request Details panel —
  this is almost certainly why translate/TTS calls were failing,
  independent of any .env correctness. Run `node scripts/testBhashini.js`
  (from the project root, `cd backend && npm install` first if needed) to
  hit the API directly and see the real HTTP status — a 401/403 there
  points at the approval status, not a config mistake.
- Once approved and confirmed working via that test script, run
  `npm run generate:translations` (from `backend/`) to produce real
  translations for all 22 languages (currently English-placeholder text
  in every locale file other than `en.json`).

## Known limitations / judgment calls to be aware of

- **No live database testing was possible** in the sandbox any of this was
  built in (no `mongod` binary, network-restricted). Verified via: syntax
  checks, loading every backend module standalone, a full `npm run build`
  of the frontend (clean, no errors both times), and a real invocation of
  `server.js` with no DB configured (confirmed it now listens immediately
  and migrations degrade gracefully) — but nothing has been exercised
  against a real MongoDB end-to-end, and Bhashini calls have not been
  exercised against a real approved key. **Test the full flow live after
  deploying, and re-test Bhashini once Manager's Approval clears.**
- **File uploads (lease/rental agreements) are stored on local disk**
  under `backend/uploads/`. Render's default web service disk is
  **ephemeral** — uploaded documents will not survive a redeploy/restart
  unless you add a persistent disk (Render's paid add-on) or switch to
  object storage (S3, Cloudinary, etc.). The app only ever deals with the
  relative path `middleware/upload.js` returns, so swapping the storage
  backend later is a one-file change.
- **Site-wide translation coverage is partial**: the i18n pattern
  (`LanguageContext` + `t('key')`) is proven and wired into Navbar +
  homepage, but migrating every string on every other page into the
  dictionary is a large, mechanical task not yet done. Anything not using
  `t('key')` renders in English regardless of selected language.
- **Farmer profile page doesn't support editing land tenure** (would
  require re-uploading the lease document, a bigger form than the other
  profile sections) — shown read-only there for now; re-run the
  registration land step to change it.
- GIGW guidelines applied as a pragmatic subset (skip link, page titles,
  footer, basic landmarks, a government identity strip above the nav with
  **placeholder department name/details** — still needs real department
  info before go-live) — not a full audit; color contrast, security
  headers (helmet/CSP), sitemap, and a full ARIA/keyboard-nav pass haven't
  been done.
- Complete official Tamil Nadu taluk list (~310) couldn't be sourced
  reliably in an earlier session — kept the 209 real, verified taluks from
  the uploaded TNCSC file plus free-text fallback everywhere.
- OTP, payments, and IVR telephony are all simulated (no real SMS gateway,
  payment gateway, or telecom/IVR provider wired in) — by design, per the
  original brief.
- No automated test suite exists — verification has been manual/code-
  review + build-check based throughout.

## Files/structure
Backend: `backend/{models,controllers,routes,middleware,utils,seed,scripts}`.
Frontend: `frontend/src/{pages,components,context,utils,hooks,api,locales}`.
Key files worth knowing about:
- `backend/utils/loadDpcCentres.js` — auto-runs at startup, loads the real
  874 centres via a single bulk write.
- `backend/utils/ensureCentreDefaults.js` / `ensureCropRateDefaults.js` —
  other self-healing startup migrations.
- `backend/utils/bhashiniClient.js` — the Bhashini/ULCA client (pipeline
  config → compute, translate + TTS).
- `backend/middleware/upload.js` — multer config for the lease-document
  upload (see the ephemeral-disk caveat above).
- `frontend/src/context/LanguageContext.jsx` — site-wide i18n, auto-
  discovers every file in `frontend/src/locales/`.
- `scripts/generateTranslations.js` — run via `npm run generate:translations`
  (from `backend/`) to (re)generate the 22 locale files via Bhashini.
- `scripts/testBhashini.js` — run via `npm run test:bhashini` (from
  `backend/`) to directly test the Bhashini connection and print the raw
  error.
- `CHANGES.md` (root) — full session-by-session changelog, more detail
  than this handoff doc.

## Phase 7 progress (branch `phase-7-sih-extras`, pending merge)
- **All 6 SIH High-Impact Extras Built (100% free-tier, Option A styled, zero emojis, zero native `<select>`):**
  1. **WhatsApp-Shareable Gate Pass (`frontend/src/components/QRGatePass.jsx`):** Added Option A **Share on WhatsApp** button (`https://wa.me/?text=...` with token, centre, date, slot, crop, est. MSP) beside `window.print()`.
  2. **Officer Camera QR Scanner (`frontend/src/components/OfficerQRScanner.jsx`, lazy-loaded in `officer/Dashboard.jsx`):** Headless `Html5Qrcode` scanner with clean teardown (`stop()` + `clear()`), camera error handling, manual token fallback, and 1-tap check-in wired to `/api/queue/:bookingId/check-in`.
  3. **Interactive Statewide DPC Map (`frontend/src/pages/CentreMap.jsx`, route `/centres/map`, lazy-loaded):** Leaflet + OpenStreetMap with **Canvas `L.circleMarker`** for smooth 873-centre rendering, District/Crop `ThemedSelect` filters, popups (hours, crops, directions, Book Slot), plus **View Statewide Map** in `CentreSchedules.jsx` and mobile drawer **DPC Map**.
  4. **DPC Yard Live Token TV / Kiosk (`frontend/src/pages/KioskDisplay.jsx`, route `/kiosk/:centreCode`, lazy-loaded):** Public, strictly non-PII `GET /api/queue/kiosk/:centreCode` endpoint (`backend/controllers/queueController.js`, `backend/routes/queueRoutes.js`) with ETag polling, fullscreen toggle, clock, **Now Serving**, and **Next Up**. Linked via **Yard Kiosk** on `officer/Dashboard.jsx`.
  5. **Admin Analytics Charts (`frontend/src/components/AdminAnalytics.jsx`, lazy-loaded in `admin/Dashboard.jsx`):** Recharts **Analytics** tab (top districts bar chart, complaint categories pie, payment status pie) in Option A palette.
  6. **Env-Gated SIH Judge Demo Quick-Switch Bar (`frontend/src/components/DemoQuickSwitch.jsx`):** Rendered strictly when `VITE_DEMO_MODE === 'true'` (documented in `frontend/.env.example`), hidden while mobile drawer is open (`UIContext`).
- **22-Language Delta Pass & Lazy Build Verification:**
  - All 14 new Phase 7 keys translated across all 22 locales in **56s** (`709/709 OK`, `missing=0`, `placeholderMismatches=0`).
  - Verified `emojis=0`, `0` real native `<select>`, `node --check` on touched backend files, and `cd frontend && npm run build` passed in `7.32s`:
    - `KioskDisplay`: `6.19 kB` (`1.93 kB` gz)
    - `CentreMap`: `154.51 kB` (`45.36 kB` gz) + `15.04 kB` CSS
    - `OfficerQRScanner`: `339.16 kB` (`101.67 kB` gz)
    - `AdminAnalytics`: `459.44 kB` (`131.96 kB` gz)
    - `index`: `1,635.76 kB` (`537.33 kB` gz)

## Phase 5 progress (branch `phase-5-ai`, merged into `main`)
- **Hybrid AI Backend (`backend/services/ai/`, `backend/routes/aiRoutes.js`, `backend/models/AiQuota.js`):**
  - Dynamic runtime model discovery (`GET /api/ai/models`, 1h cache, capability tags: `chat`, `json`, `vision`, `stt`) — zero hardcoded model IDs, zero faked responses.
  - Task routing & automatic failover: `chat` → Groq primary / Gemini fallback; `json`, `vision`, `tamil` → Gemini primary / Groq fallback; `stt` → Groq Whisper primary.
  - Updated `backend/services/ai/groq.js` to dynamically tag multimodal vision models (`vision|\bvl\b|qwen3\.8|muse-spark|llama-4-scout|llama-4-maverick|llava`) and pass `reasoning_format: 'hidden'` on reasoning-capable models in `jsonMode`.
  - Mongo-backed per-user daily quota (`AiQuota`, default `AI_DAILY_QUOTA=50/day`), `zod` input validation, `requireAuth`, `aiLimiter` (20 req/min/user), and env vars documented in `backend/.env.example`.
- **TNAU Dataset & Live Open-Meteo (`backend/data/tnCrops.json`, `backend/services/ai/weatherService.js`):**
  - Added Tamil Nadu seasons (*Kuruvai*, *Samba*, *Thaladi*, *Navarai*, *Summer*) with varieties, soils, water needs, avg bags/acre, and moisture % targets.
  - Integrated live Open-Meteo 16-day forecast (30-min cache, district centroids) with low/moderate/high rain-risk classification mapped to HarvQ's 30-day calendar.
- **Farmer AI Suite UI (`frontend/src/pages/AgriAI.jsx`, route `/farmer/ai`):**
  - Built in Option A styling (zero emojis, zero native `<select>`, `ThemedSelect`, `BackToHomeButton`, `MotionConfig`-aware transitions, AI disclaimer banner on every tab).
  - 5 tabs: Crop & Variety Recommender, Rain Risk & Yield/Bag Estimator, Crop Disease & Grain-Quality Photo Check (client-side ≤ 1 MB JPEG compression), Voice-First Regional Agri Assistant (`MediaRecorder` → `/api/ai/stt`), and Wait-Time & Official MSP Insights.
  - Added `Agri AI` to farmer-only nav (desktop + right-side swipeable mobile drawer) and translated all 10 new `agriAi.*` / `nav.agriAi` keys across all 22 locales (`695/695 OK`, `missing=0`, `placeholderMismatches=0`).
- **Live Verification Results:**
  - Gemini discovery: `ok: true` (`35` models). Note: `generateContent` returned `HTTP 403` (*"Gemini API free tier is not available for this project"*), and the router automatically failed over to Groq! Swapping in a free-tier-eligible `GEMINI_API_KEY` later upgrades Vision/JSON primary automatically with zero code changes.
  - Groq discovery: `ok: true` (`6` models: `whisper-large-v3-turbo`, `openai/gpt-oss-120b`, `qwen/qwen3.8-27b` [vision+chat+json], `openai/gpt-oss-20b`, `whisper-large-v3`, `allam-2-7b`).
  - Live Chat (`qwen/qwen3.8-27b`), JSON failover (`qwen/qwen3.8-27b`), **Live Vision Photo Check failover (`qwen/qwen3.8-27b`, real `harvest-grains.jpg` → valid structured JSON in 10s)**, Tamil failover (`openai/gpt-oss-120b`), forced failover, and Open-Meteo 16-day Thanjavur forecast all **PASSED**.
  - Verified `emojis=0`, `0` real native `<select>`, `node --check` on all backend files, and `cd frontend && npm run build` passed in `4.10s` (`29 entries, 4280.07 KiB`).

## Phase 4 progress (branch `phase-4-i18n`, merged into `main`)
- **All 22 Eighth Schedule Locales Translated Live via Bhashini:** `en.json` grew from 586 to **685 keys** (removed stray phone emoji from `home.cta.installApp.label` and added keys for `Navbar`, `PwaManager`, `AccessibilityMenu`, `BackToHomeButton`, `Landing`, `About`, `farmer/Home`, `farmer/Dashboard`, `farmer/PaymentStatus`, `QRGatePass`, `TrackBooking`, and `BookSlot`). All 22 target locales (`as`, `bn`, `brx`, `doi`, `gu`, `hi`, `kn`, `kok`, `ks`, `mai`, `ml`, `mni`, `mr`, `ne`, `or`, `pa`, `sa`, `sat`, `sd`, `ta`, `te`, `ur`) are now **685/685 OK, `missing=0`, `pending=0`, `failed=0`** in `frontend/src/locales/.meta/report.json`.
- **Konkani (`kok` → `gom`) Fix & Circuit Breaker (`backend/utils/bhashiniClient.js`, `scripts/generateTranslations.js`):** Live probe confirmed `ai4bharat/indictrans-v2-all-gpu--t4` rejects `kok` (`DHRUVA-101` HTTP 500) and accepts `gom` (Goan Konkani). Mapped local locale `kok` → `gom` inside `bhashiniClient.js` while saving to `frontend/src/locales/kok.json`. Added retry/backoff with jitter, recursive chunk-halving fallback, per-language circuit breaker, `translatedKeySet` deduplicated counting (fixing the `725/685` log quirk on `or`), `--langs=` / `--failed-only` / `--placeholder` CLI flags, and automatic `{param}` `placeholderWarnings` reporting.
- **Interpolated `{param}` Repair:** Repaired all 66 Bhashini-transliterated placeholder tokens across all 22 locales (`farmerHome.welcome` → `{name}`, `register.stepOf` → `{current}`/`{total}` preserving Kashmiri `ks` order vs. the other 21 languages, `trackBooking.betterSlotFound` → `{start}`/`{end}`/`{count}`). Verified `placeholderMismatches=0`.
- **Mobile Drawer & PWA Install UX:** Added shared `UIContext.jsx` so opening the mobile right-side drawer hides the floating bottom-right notification bell (leaving Profile + `Log out` 100% unobstructed) and added a `Notifications` item with unread badge inside **Explore & Tools**. Added auto-opening non-blocking **Install HarvQ** modal (1.8s delay, 7-day `localStorage` snooze, hidden in standalone mode).
- **Verification & Workbox Limit:** Verified `emojis=0` (including inside `locales/*.json`), `0` real native `<select>` JSX elements, `missing=0`, `placeholderMismatches=0`. Raised `workbox.maximumFileSizeToCacheInBytes` to `4 MiB` in `frontend/vite.config.js` so the eagerly-bundled 22-locale app shell (`2.29 MB`) precaches cleanly (`npm run build` passed in `3.97s`, `29 entries (4230.68 KiB)`).

## Phase 3 progress (branch `phase-3-pwa`)
- **PWA Setup (`vite-plugin-pwa`, Workbox `generateSW`, `registerType: 'prompt'`):** Configured in `frontend/vite.config.js` with `name: "HarvQ"`, `theme_color: "#14532D"`, `background_color: "#FAF8F3"`, `display: "standalone"`, separate `any` and `maskable` icons, and shortcuts (*Book Slot*, *My Bookings*, *Centre Schedules*, *IVR Demo*). Generated `favicon-32.png`, `apple-touch-icon-180.png`, `icon-192.png`, `icon-512.png`, and `icon-maskable-512.png` from `frontend/public/favicon.svg`.
- **Cross-Platform `PWAContext` & Install Modal:** Added `frontend/src/context/PWAContext.jsx` (tracks `online`, `isStandalone`, platform detection for Android/iOS/Desktop, `beforeinstallprompt`, `appinstalled`, and `useRegisterSW()`). Refactored `PwaManager.jsx` with a cross-platform install modal (native prompt + iOS Safari *Share → Add to Home Screen* + Android/Desktop steps), slim offline banner, and non-overlapping bottom-left SW update toast (`right-20` on mobile so it stays clear of the notification bell).
- **Strict Caching & User Isolation:** Precaches app shell + all local images (`29 entries, 3209.81 KiB`). `NetworkFirst` (4s timeout) for read-only `/api/bookings/farmer/*`, `/api/bookings/token/*`, `/api/centres*`, `/api/admin/crop-rates`. `NetworkOnly` for `/api/auth/*`, `/api/ai/*`, and all mutations. `frontend/src/utils/offlineCache.js` purges all saved offline Gate Passes and `harvq-api-read-only` cache on logout and user switch (`AuthContext.jsx`).
- **Offline QR Gate Pass & Mutation Guards:** `QRGatePass.jsx` saves rendered QR data URLs offline per token and shows a `"Saved offline copy"` badge when rendering an offline snapshot; `TrackBooking.jsx` falls back seamlessly to the saved offline snapshot and disables Switch/Cancel offline with `"Needs internet"`; `BookSlot.jsx` disables Confirm Booking offline with `"Needs internet"`.
- **Mobile UI Fixes:**
  - `AccessibilityMenu.jsx`: viewport-safe mobile popover (`fixed inset-x-3 top-12 max-w-[calc(100vw-1.5rem)]`, `sm:absolute sm:right-0 sm:left-auto sm:w-80`).
  - `NotificationSimulatorPanel.jsx`: compact Bell icon-only trigger with unread count badge on mobile (`< sm`), safe-area positioned, plus individual `X` dismiss buttons persisted in `localStorage` alongside local Clear.
  - `NotificationCentre.jsx`: added individual `X` dismiss buttons persisted in `localStorage` (never deletes from MongoDB).
  - `Landing.jsx`: Hero CTA updated to drop `Farmer Login`, keep `Register as Farmer`, `Try IVR Demo`, and `Centre schedules (no login required)`, and add `Install App` wired to `PWAContext`.
  - `Navbar.jsx`: right-side swipeable mobile drawer pins header/footer cleanly inside `h-[100dvh]` with safe-area padding, groups logged-in farmer links under **Account / Workspace** starting with **`Dashboard`**, adds **Explore & Tools** + always-visible **`Install App`**, and keeps the unified Profile + `Log out` control pinned at the bottom (no bottom tab bar).
- **Vercel Cache Headers:** Added `Cache-Control: public, max-age=0, must-revalidate` for `/sw.js` and `/manifest.webmanifest` in `frontend/vercel.json`, keeping `/api/:path*` rewrite before the SPA fallback.

## Phase 2 progress (branch `phase-2-design-renders`, merged into `main`)
- **Approved Design Direction:** **Option A · Earthy Modern Civic-Agri** (`#FAF8F3` rice-paper base, `#14532D` deep paddy green, `#B45309` / `#D97706` harvest turmeric/terracotta, `#1C1917` dark ink, `#57534E` muted stone, `#DDD5C7` warm border). Tokens locked in `frontend/src/styles/tokens.css` and `frontend/tailwind.config.js`.
- **New HarvQ Logo & Favicon:** Replaced old CROPSYNC mark with an original geometric paddy-grain `Q` emblem (`#14532D` + `#D97706`) in `frontend/src/assets/harvq-logo.svg` and `frontend/public/favicon.svg`; added `theme-color="#14532D"` in `frontend/index.html`.
- **React Bits-Style Motion (zero AI slop):** Added GPU-composited Framer Motion primitives (`AnimatedContent`, `FadeContent`, `CountUp`, `SplitText`) in `frontend/src/components/reactbits/`, `Skeleton.jsx`, and `AnimatePresence` route transitions in `App.jsx` — all respecting `prefers-reduced-motion`.
- **Option A Themed Controls:** Added `ThemedSelect.jsx` (searchable combobox + free-text fallback), `ThemedDatePicker.jsx` (calendar-only, ≤30 days for booking, DOB support, no 7-day quick buttons), `StepIndicator.jsx` (centered 6-step registration stepper), and `BackToHomeButton.jsx`.
- **Expanded Photo-Rich Hero & Navigation:** Saved 3 verified local Wikimedia Commons Indian agriculture images in `frontend/public/images/` (`hero-paddy-field.jpg`, `harvest-grains.jpg`, `mandi-sacks.jpg`). Rebuilt `Landing.jsx` for both `/` and `/welcome` (live MongoDB counts via `CountUp`, MSP ticker, 4-step flow, dual-channel Web + IVR spotlight, composite token anatomy, Need Help section). Added `← Back to Home` on Farmer Login, Registration, Officer Login, and State Admin Login. Kept main navbar strictly farmer-only; subtle Officer/Admin links live in `Footer.jsx` only.
- **Tactile Receipt QR Gate Pass & Post-Login Dashboards:** Restyled `QRGatePass.jsx` with perforated tear line, `#14532D` header strip, monospace token, and print-safe styles. Rebuilt `farmer/Home.jsx` into a full Option A Farmer Command Dashboard (4-col live KPI strip, active Gate Pass spotlight, Recent Bookings table, 2×2 SVG Quick Actions, Notification Centre). Upgraded `farmer/Dashboard.jsx` (My Bookings) and `farmer/PaymentStatus.jsx` with KPI strips, skeleton loaders, and aligned tables.
- **Post-Screenshot Polish Wave 2 (Zero Emojis / Zero Native `<select>`):** Installed `lucide-react`; replaced every emoji across `frontend/src/` with crisp Lucide SVG icons (`emojis=0`). Replaced every native `<select>` JSX element with `ThemedSelect` (`real_native_selects=0`). Added reusable `MapButton.jsx` (no underlines, no emojis) everywhere `View on Map` appears and styled Hero's `Centre schedules (no login required)` as a clean button pill. Made `About.jsx` banner full-bleed with a lighter gradient scrim and **3 distinct local Wikimedia Commons photos** (`about-banner.jpg`, `about-ground-reality.jpg`, `about-procurement.jpg`). Rebuilt `CentreSchedules.jsx`, `farmer/Profile.jsx`, `farmer/ReportComplaint.jsx`, `IVRSimulator.jsx` (tactile 2-column handset studio), `farmer/TrackBooking.jsx` (live queue spotlight + Lucide stage stepper + tactile `QRGatePass`), and `farmer/BookSlot.jsx` (crop-first 5-step flow with sticky live MSP payout summary). Combined `My profile` + user name into one cohesive profile chip in `Navbar.jsx`, fixed `NotificationSimulatorPanel.jsx` bottom-right alignment + Bell icon + browser-persistent `Clear`, and added `AccessibilityMenu.jsx` (`A/A+/A++`, High Contrast, Readable Spacing, Reduce Motion, Reset All) in `UtilityBar.jsx`.

## Phase 1 progress (branch `phase-1-vercel`, merged into `main`)
- **Serverless Express split:** `backend/app.js` exports the Express app (`app.set('trust proxy', 1)`, `exposedHeaders: ['ETag']`, cached DB middleware skipping `/api/health`); `backend/api/index.js` is the Vercel entrypoint; `backend/server.js` is now a thin local-dev wrapper (Socket.IO local only).
- **Cached Mongo (`backend/lib/mongo.js`):** `globalThis` connection cache, `bufferCommands: false`, `maxPoolSize: 5`, `serverSelectionTimeoutMS: 15000`, explicit `dbName: MONGO_DB_NAME || 'harvq'`.
- **Zero-infra realtime (`backend/lib/realtime.js`):** replaced Socket.IO dependency on serverless with ETag / `304 Not Modified` polling endpoints (`GET /api/queue/centre/:centreId/live`, `GET /api/notifications/live`, ETag on `/api/notifications/feed`). Added `useLiveQueue.js` and `useLiveNotifications.js` hooks (6s poll, `304` accepted in Axios `validateStatus`, paused when hidden or offline) and wired into `SocketContext.jsx`, `NotificationCentre.jsx`, and `officer/Dashboard.jsx`.
- **Persistent cloud uploads (`backend/lib/fileStore.js`):** Cloudinary (`resource_type: 'auto'`) behind a `FileStore` adapter with local disk fallback for dev. Enforced MIME + magic-bytes validation and ≤ 4 MB total size (`backend/middleware/upload.js`). Added `frontend/src/utils/fileUrl.js` (`resolveFileUrl`) across `admin/Dashboard.jsx`, `farmer/Profile.jsx`, and `farmer/ReportComplaint.jsx`.
- **Short-lived IVR session token:** `GET /api/auth/farmer/lookup` now issues a 10-min `role: 'ivr_session'` JWT; `/api/ivr/bookings*` requires it and enforces matching `farmerId` / booking owner. Updated `IVRSimulator.jsx` and `api.js` (per-request `Authorization` header respected, defaults to `/api` in production).
- **Vercel configs:** added `backend/vercel.json` (`regions: ["bom1"]`, `maxDuration: 60`) and `frontend/vercel.json` (same-origin `/api/:path*` rewrite placeholder before SPA fallback). Deploy order documented in `DEPLOYMENT.md`.

## Phase 0 progress (branch `phase-0-isolation`, merged into `main`)
- **DB isolation (`backend/config/db.js`, `backend/.env.example`)**: explicit `MONGO_DB_NAME` (default `harvq`), passed as `{ dbName }` to Mongoose, logs `host/dbName`, throws on missing `MONGODB_URI` instead of `process.exit(1)`.
- **Guarded `db:init` CLI (`backend/seed/dbInit.js`, `npm run db:init -- --confirm`)**: idempotent init for 874 DPC centres, schema defaults, crop rates, `admin` staff, demo farmer + sample booking. Refuses to run without `--confirm` or on any DB whose name does not start with `harvq`. Removed background startup migrations from `backend/server.js`.
- **Booking auth & IVR isolation**: `POST /api/bookings`, `GET /api/bookings/farmer/:farmerId`, and `GET /api/bookings/token/:token` now require JWT auth (`requireAuth`) with ownership checks (farmer = own bookings; officer = own centre; admin = all). `IVRSimulator.jsx` now calls `/api/ivr/bookings*`, which delegates server-side to the same `bookingController` handlers, forces `channel: 'ivr'` server-side, strips `bankDetails` on write, and omits `bankSnapshot` / `mobileNumber` from unauthenticated IVR responses.
- **Demo farmer consistency (`backend/seed/dbInit.js`)**: kept `9876543210` intentionally incomplete (matches README registration wizard test) and added a separate complete demo farmer `9876543211` (matching `Farmer.js` schema + virtual `registrationComplete`) with the sample booking.
- **Security hardening**: added `helmet`, `zod` validation middleware (`backend/middleware/validate.js`, `backend/validators/schemas.js`), `express-rate-limit` v8 limiters using `ipKeyGenerator` (`backend/middleware/rateLimit.js`), `JWT_SECRET` boot check, `express.json({ limit: '1mb' })`, and strict CORS (exact `CORS_ORIGIN` list + optional `CORS_PREVIEW_ORIGIN_REGEX`, no wildcard `*` or blanket `*.vercel.app`).
- **Phase 1 follow-up notes**:
  - Add `app.set('trust proxy', 1)` in `backend/app.js` when deploying behind Vercel so `express-rate-limit` keys on the real client IP instead of lumping proxied users together.
  - Consider adding a short-lived IVR session token (issued after mobile lookup) to further harden `/api/ivr/bookings*` in Phase 1.
- **Live verification (0.4 — PASSED):**
  - `backend/.env` confirmed ignored by `.gitignore:9:backend/.env` (never staged or committed).
  - `npm run db:init -- --confirm` connected to `ac-cr27c1t-shard-00-00.pxev4ix.mongodb.net/harvq` and is idempotent (run 2: `created 0, updated 874`, 1 sample booking unchanged).
  - Source data note: `dpc-open-full.json` has 874 rows containing 1 exact duplicate (`Thanjavur|Thiruvidaimaruthur|Sathanur`, identical lat/lng), so `harvq.centres` holds **873 unique active DPC centres** with zero duplicates.
  - Demo farmers verified: `9876543210` (`Murugan S`, `registrationComplete: false`), `9876543211` (`Kavitha R`, `registrationComplete: true`, 1 sample booking).
  - `npm run test:bhashini`: **SUCCESS** — Pipeline Config active (`ai4bharat/indictrans-v2-all-gpu--t4` translation + `ai4bharat/indic-tts-coqui-indo_aryan-gpu--t4` TTS).
  - Live Atlas smoke tests: **all passed** (registration/OTP, multipart lease PDF upload, booking, cross-farmer 403s, cancel capacity release, check-in order matching `checkedInAt`, cross-centre officer 403s, absent capacity release, non-spoofable IVR `channel: 'ivr'` + sanitized GET responses). All temporary test records and PDF were deleted afterward.
  - Frontend build (`npm run build`): passed (`vite build` in 3.98s).

## Next steps (pick up here)
- Confirm Bhashini Manager's Approval has cleared; run
  `npm run test:bhashini`, then `npm run generate:translations` once it
  passes.
- Deploy and smoke-test the full live flow end-to-end (registration →
  land records with a real lease-document upload → booking → officer
  processing → payment) against a real MongoDB Atlas instance.
- Decide on and set up persistent file storage for lease documents before
  relying on real farmer uploads (see the ephemeral-disk caveat).
- Continue migrating page strings into the `t('key')` i18n dictionary —
  right now only Navbar and the homepage use it; every other farmer page
  still renders in English regardless of selected language.
- Get real department name/details for the government identity strip
  (currently a placeholder) and the footer (flagged since an earlier
  session).
- [Add anything else you want changed here before I start — as before,
  I'll list out what I understand and what I'm going to change before
  touching code, so you can confirm first.]
