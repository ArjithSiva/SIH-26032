# HarvQ — Audit, Decisions & Implementation Plan (v1)

Written for the **Antigravity agent**. Source of truth for **HarvQ — Smart Procurement Queue Management System (SIH PS 26032)** (`frontend/` React + Vite + Tailwind CSS, `backend/` Node.js + Express + Mongoose, MongoDB Atlas, Bhashini, Gemini + Groq).

**Owner:** Arjith.  
**Usage:** Portfolio showcase + SIH/hackathon demo. Keep everything **100% free-tier friendly** (Vercel Hobby, MongoDB Atlas M0, Open-Meteo, Leaflet/OSM, Groq/Gemini free tiers, Bhashini, Cloudinary/Vercel Blob free tier). Simulated OTP, payment, and IVR telephony remain by design.

---

## 0. Agent Operating Rules (Read First, Obey Always)

1. **Findings first, code second.** Work **one phase at a time**. At the end of each phase, stop, summarise what changed, list files touched, state what was verified vs. not verified, and wait for the owner to say `"go"` before starting the next phase.
2. **Preserve all existing HarvQ flows ("as is").** Redesign the visual style, animations, and UX, and add new features — **never** remove, break, or simplify existing registration steps, 874 DPC centres, token format (`<centre>-<date>-<crop>-S<slot>-Q<daily>`), officer centre settings/policy clamping, admin tabs, IVR simulator, or notification simulator.
3. **Mandatory Design Render Gate (NO generic AI slop).** Before restyling any real page, Antigravity **MUST** generate **3 distinct, interactive HTML/CSS mockup renders** (in a temporary `design-previews/` folder) so the owner can preview all 3 and choose one.
   - **Banned AI-slop tropes:** neon purple/blue gradients, generic dark-mode glassmorphism cards, generic floating blobs, stock robot/sparkle icons, low-contrast pastel text.
   - **Required standard:** high-contrast outdoor-sunlight readability, authentic Indian civic/agricultural character, tactile receipt-style QR gate passes, GIGW-aligned clarity.
4. **Ask before guessing.** If anything is ambiguous, present 2–3 concrete options with a recommendation and wait for a choice.
5. **Follow locked decisions.** Section 2 lists all locked decisions from the owner. Do not contradict them without flagging it first.
6. **Docs on every change.** Keep `README.md`, `HANDOFF.md`, and `DEPLOYMENT.md` updated at the end of every phase.
7. **Verify, don't trust docs.** Anything AI-model-related (Groq, Gemini, Bhashini) is only "working" after a live API call succeeds. Never hardcode model IDs.
8. **No fake AI.** Canned/hardcoded text is never shown as an AI answer. If all AI providers fail, show an honest error with Retry. Every AI recommendation or photo diagnosis must carry a clear *"AI-assisted guidance — verify with your local agri officer / DPC"* label.
9. **One git branch per phase.** Commit after each task (`phase-0-isolation`, `phase-1-vercel`, etc.). Never push to `main` without owner approval.
10. **Never commit secrets.** Never touch any database on the shared Atlas cluster other than `harvq`.
11. **Definition of Done for every feature:** works at 320 px and by keyboard; loading / empty / error / offline states; `zod` validation on inputs; all new UI strings wrapped in `t('key')` for 22-language i18n; respects `prefers-reduced-motion`; docs updated.

---

## 1. Current State & Gaps (From `README.md` + `HANDOFF.md`)

| # | Sev | Gap / Issue | Where | Target Phase |
|---|---|---|---|---|
| G1 | 🔴 | **No "Back to Home" button on login pages** and no easy way to view the Hero/Overview page once logged in. | `Login.jsx`, `OfficerLogin.jsx`, `AdminLogin.jsx`, `Navbar.jsx` | Phase 2 |
| G2 | 🔴 | **Render free-tier spin-down** (~60s cold start) hurts live demos; local `backend/uploads/` is ephemeral and wipes lease documents on restart. | `backend/server.js`, `backend/middleware/upload.js` | Phase 1 |
| G3 | 🔴 | **Startup auto-migration** (`loadDpcCentres`, `ensureCentreDefaults`) runs on server boot; must not block or repeat on serverless cold starts. | `backend/server.js`, `backend/utils/loadDpcCentres.js` | Phase 0 / 1 |
| G4 | 🔴 | **Site-wide i18n is incomplete**: only Navbar + Homepage use `t('key')`; all other farmer/officer/admin pages stay in English even though Bhashini is now approved. | `frontend/src/pages/*`, `frontend/src/locales/*` | Phase 5 |
| G5 | 🟠 | **Database isolation**: ensure explicit `MONGO_DB_NAME=harvq` and fresh clean seed so it never collides with other projects on the Atlas cluster. | `backend/config/db.js`, `backend/seed/*` | Phase 0 |
| G6 | 🟠 | **Unverified live queue & ownership fixes**: booking cancellation, absent capacity release, check-in-order queue count, and ownership checks were never live-tested against MongoDB. | `backend/controllers/*`, `frontend/src/pages/*` | Phase 0 |
| G7 | 🟠 | **No PWA / Offline Gate Pass**: farmers at rural DPC yards with weak 4G cannot pull up their QR gate pass offline. | `frontend/vite.config.js`, SW | Phase 4 |
| G8 | 🟠 | **Hero page is minimal**: needs a rich pre-login story (problem, dual-channel Web + IVR, live 874-centre stats, how it works, role cards). | `frontend/src/pages/Home.jsx` | Phase 3 |
| G9 | 🟡 | **Static feel**: lacks EduMind-level fluid Framer Motion route transitions, spring nav pills, wizard slide animations, and skeleton loaders. | `frontend/src/components/*` | Phase 3 |
| G10 | 🟡 | **GIGW & security polish**: placeholder department name/contact in header strip & footer, missing `helmet`, `zod` validation, and AI rate limits. | `backend/server.js`, `frontend/src/components/Footer.jsx` | Phase 0 / 8 |

---

## 2. Locked Owner Decisions

- **Goal (Q1):** Portfolio showcase + SIH/hackathon demo. Non-commercial Vercel Hobby is fine; simulated OTP, payment, and IVR stay.
- **Backend Hosting (Q2 — Free, Least Work, Greatest Limit):**
  - **Move backend to Vercel Functions** (Hobby, Mumbai `bom1`, matching Atlas `ap-south-1`, 1M invocations/month, 300s max duration) with **two Vercel projects** (`frontend/`, `backend/`) and a **same-origin `/api/:path*` rewrite** in `frontend/vercel.json`.
  - **Realtime (Zero-Infra):** Replace Socket.IO with **lightweight ETag polling (every 5–10s while tab is visible) + SSE** behind a clean `Realtime` interface. *Why:* zero Redis setup, zero 5-minute WebSocket disconnect bugs on Vercel Hobby, 100% free, least work, and instant live updates across officer/farmer tabs.
  - **File Uploads:** Replace ephemeral local disk (`backend/uploads/`) with **Cloudinary Free Tier** (25 GB/month) or **Vercel Blob Free Tier** behind a `FileStore` interface in `backend/middleware/upload.js`.
  - **Portability:** Export `app.js` cleanly so the backend still runs locally (`server.js`) or on any container host if ever needed.
- **Visual Redesign (Q3 & Q4):** Redesign the entire website style while keeping all existing HarvQ flows intact ("as is"). **Antigravity must generate 3 interactive mockup renders first** (1. Earthy Modern Civic-Agri, 2. Clean Indian GovTech 2.0, 3. Bold Editorial Agritech) for owner approval before touching real pages.
- **Hero & Navigation (Q6):** Keep `/` behaving as the app entry/logged-in home, add a dedicated **`/welcome` (Overview / Hero)** route accessible anytime from the navbar/logo, AND add an unmistakable **"← Back to Home"** button on Farmer Login, Registration, Officer Login, and State Admin Login.
- **PWA (Q7):** Installable PWA (`vite-plugin-pwa`) + **Offline QR Gate Pass & Cached Bookings (read-only)** + **Farmer Bottom Tab Bar** on phones (no push notifications for now).
- **Bhashini & i18n (Q8):** Bhashini is **approved and working**. Run `npm run test:bhashini`, migrate **all** pages to `t('key')`, and run `npm run generate:translations` for all 22 languages.
- **Database (Q9):** **Fresh database start** (`MONGO_DB_NAME=harvq`, scoped Atlas DB user, cleanly re-seed 874 DPC centres + crop rates + demo accounts).
- **Farmer AI Suite (Q5):** Build **all 6 AI features** using a **Hybrid Gemini + Groq** provider with dynamic model discovery, automatic failover, and honest AI disclaimers:
  1. Smart Crop & Variety Recommender (TNAU-aligned rules + live Open-Meteo weather/soil + local DPC MSP match)
  2. Harvest Readiness, Rain-Risk Slot Advisor & Yield/Bag Estimator
  3. Crop Disease, Pest & Pre-Procurement Grain-Quality Photo Check (Gemini Vision)
  4. Voice-First Regional Agri & Booking Assistant (Groq Whisper / Bhashini STT + TTS)
  5. Smart Wait-Time & Crowd Insights (transparent throughput stats, keeping slot assignment rule-based per SIH brief)
  6. Mandi vs. DPC MSP Comparison (cached, with official Admin MSP as authoritative baseline)
- **SIH High-Impact Free Extras (Q10):**
  1. **Officer Camera QR Scanner** (1-tap farmer check-in via camera)
  2. **Printable / WhatsApp-Shareable Gate Pass Card** (tactile receipt-style pass)
  3. **Admin Analytics Charts** (district procurement volume, peak hours, complaint trends via Recharts)
  4. **Interactive Statewide DPC Map** (Leaflet + OpenStreetMap — 100% free, zero API key, plots open centres with crop & timing popups)
  5. **DPC Yard Live Token TV / Kiosk Display Mode** (`/kiosk/:centreCode` — full-screen high-contrast "Now Serving / Next Up" board for procurement yards)
  6. **MSP Payout Estimator** (bags × official MSP + estimated payment timeline)
  7. **SIH Judge Demo Quick-Switch Bar** (toggleable via env/footer for instant switching between Farmer, Officer, Admin, IVR, and Kiosk during live demos)

---

## 3. Phase 0 — Fresh DB Isolation, Hardening & Live Smoke Test

- [ ] **0.1 DB Isolation (`backend/config/db.js`):** Enforce `MONGO_DB_NAME` (default `harvq`), pass `dbName` explicitly to Mongoose, log `host/dbName`, throw on missing `MONGO_URI` instead of `process.exit(1)` (required for Vercel).
- [ ] **0.2 Fresh Seed & Migration CLI:** Move `loadDpcCentres`, `ensureCentreDefaults`, and `ensureCropRateDefaults` out of `server.listen()` into an idempotent CLI script `npm run db:init -- --confirm` (refuses to run unless DB name starts with `harvq`). Seed 874 TNCSC DPC centres, official crop rates, admin account, and a realistic demo farmer with sample bookings.
- [ ] **0.3 Security Hardening:** Add `helmet`, `zod` request validation on auth/booking/officer/admin routes, per-user rate limiting, strict CORS (production + Vercel preview URLs only), and `JWT_SECRET` boot check.
- [ ] **0.4 Live Smoke Test (from `HANDOFF.md`):** Verify against real MongoDB Atlas:
  - Registration → land records (Owned + Leased) → booking → cancellation → absent capacity release.
  - Check-in order matches call order; ownership middleware blocks cross-farmer/cross-centre access.
  - Run `npm run test:bhashini` to confirm live Bhashini API response.

**Accept:** Fresh `harvq` DB has 874 centres; all core flows pass end-to-end against Atlas; Bhashini test succeeds.

---

## 4. Phase 1 — Move Backend to Vercel (Free, Zero-Spin-Down)

- [ ] **1.1 Export Express App:** Split `backend/server.js` into `backend/app.js` (exports Express app, no `listen()`) and `backend/server.js` (local dev only). Add Vercel entrypoint (`backend/api/index.js` or auto-detected `src/index.js` per current Vercel Express docs).
- [ ] **1.2 Cached Mongo Connection:** Create `backend/lib/mongo.js` using `globalThis` connection caching, `bufferCommands: false`, `maxPoolSize: 5`, `serverSelectionTimeoutMS: 8000`. Await in middleware before API routes (skip `/api/health`).
- [ ] **1.3 Zero-Infra Realtime (`Realtime` Adapter):** Replace Socket.IO dependency on Vercel with:
  - `GET /api/queue/:centreId/live` and `GET /api/notifications/live` with `ETag` / `304 Not Modified` support.
  - Frontend `useLiveQueue()` and `useLiveNotifications()` hooks polling every 6s (paused when tab is hidden via `document.visibilityState`), with instant local refresh after any mutation.
  - Keep a clean adapter interface so Socket.IO/Redis can be plugged back in if ever needed.
- [ ] **1.4 Persistent Cloud Uploads (`FileStore`):** Swap `backend/middleware/upload.js` from local `backend/uploads/` to **Cloudinary** (or **Vercel Blob**) free tier. Validate MIME type + magic bytes (PDF/JPEG/PNG, ≤ 4 MB).
- [ ] **1.5 Vercel Config & Same-Origin Rewrite:**
  - `backend/vercel.json`: `regions: ["bom1"]`, `maxDuration: 60`.
  - `frontend/vercel.json`: rewrite `/api/:path*` → backend Vercel URL **before** the SPA fallback.
  - Remove Render sleep/keep-alive messaging from frontend error handlers.
- [ ] **1.6 Update `DEPLOYMENT.md`:** Step-by-step Vercel (2 projects) + Atlas + Cloudinary/Blob + Bhashini env var guide.

**Accept:** Cold request after 30 min idle responds in < 3s; lease PDF uploads survive redeploys; officer dashboard and farmer booking tracker stay in sync across two tabs.

---

## 5. Phase 2 — Design Render Gate & Navigation Fixes (Anti-AI-Slop)

> **STOP GATE:** Antigravity **must not** restyle any real app page until the owner approves one of the 3 mockup renders in Task 2.1.

- [ ] **2.1 Generate 3 Interactive Mockup Renders:** Create `design-previews/index.html` (with switcher tabs) showcasing the **Expanded Hero Page + Farmer Dashboard + QR Gate Pass** in 3 distinct, non-generic styles:
  1. **Earthy Modern Civic-Agri:** Warm rice-husk/parchment base (`#FAF8F3`), deep paddy green (`#14532D`), harvest turmeric/terracotta accents (`#D97706`), crisp dark ink text, high outdoor-sunlight contrast.
  2. **Clean Indian GovTech 2.0:** Crisp white (`#FFFFFF`), deep forest emerald (`#065F46`), subtle institutional slate & saffron stripe, DigiLocker/UPI-grade clarity and trust.
  3. **Bold Editorial Agritech:** Strong serif/display headlines paired with clean geometric sans, tactile paper-receipt gate passes, rich data-strip bands.
- [ ] **2.2 Owner Approval:** Present all 3 previews to the owner, apply any tweaks, and lock the chosen design tokens (`tokens.css`) in `HANDOFF.md`.
- [ ] **2.3 Navigation & Back-to-Home Fix (Q6):**
  - Add a persistent, high-contrast **"← Back to Home"** button on Farmer Login, Registration, Officer Login, and State Admin Login.
  - Add a dedicated **`/welcome`** route for the full Hero/Overview page, reachable anytime via the HarvQ logo or an "Overview" link even when logged in.

**Accept:** Owner selects 1 of the 3 visual directions; every login page has a working "← Back to Home" button; logged-in users can view `/welcome` without logging out.

---

## 6. Phase 3 — Expanded Hero Page, Approved Redesign & Fluid Animations

- [ ] **3.1 Expanded Hero / Landing Page (`/welcome` & pre-login `/`):**
  - **Above the fold:** Clear value proposition, dual-channel highlight (Web + IVR), primary CTAs ("Farmer Login / Register", "Try IVR Phone Simulator", "View Open Centres").
  - **Live Statewide Snapshot:** Real counts from MongoDB (874 open TNCSC DPCs, districts covered, active crops + current MSP ticker, 22 languages).
  - **How HarvQ Works:** Interactive 4-step visual flow (Register & Verify Land → Book Slot & Check Rain Risk → Show Offline QR Gate Pass → Weigh & Track Payment).
  - **Zero-Exclusion Spotlight:** Side-by-side comparison of Smartphone Web App vs. Keypad IVR Simulator.
  - **Portal Entry Cards:** Clear cards for Farmers, Procurement Officers, State Admins, and Live Yard Kiosk Demo.
- [ ] **3.2 Apply Approved Design System:** Roll out the approved `tokens.css`, typography, spacing, and tactile card/button styles across all existing pages (Farmer, Officer, Admin, IVR, Schedules) without breaking any existing form or flow.
- [ ] **3.3 Fluid Motion System (EduMind Feel):**
  - Install `framer-motion`.
  - Add `AnimatePresence` route transitions, spring-animated active nav pill (`layoutId="harvq-nav-pill"`), staggered card/list entrances, smooth slide transitions between registration wizard steps, and animated queue-position number tickers.
  - Add skeleton loaders for every async page (Dashboard, Bookings, Schedules, Officer Queue, Admin Overview) so no screen flashes blank.
  - Honour `useReducedMotion()` and `prefers-reduced-motion` everywhere.

**Accept:** Navigating across HarvQ feels smooth and cohesive like EduMind AI; Hero page thoroughly explains the project; zero existing flows broken; 320 px mobile layout clean.

---

## 7. Phase 4 — Installable PWA & Offline QR Gate Pass

- [ ] **4.1 PWA Setup (`vite-plugin-pwa`):** Configure `registerType: "prompt"`, `manifest.webmanifest` (`name: "HarvQ — Smart Procurement"`, `short_name: "HarvQ"`, `display: "standalone"`, theme/background colors matching the approved palette, 192px + 512px + maskable 512px icons, app shortcuts: *Book Slot*, *My Gate Pass*, *Agri AI*, *IVR Demo*).
- [ ] **4.2 Offline QR Gate Pass & Bookings (Read-Only):**
  - Workbox `NetworkFirst` (4s timeout) for read-only GETs (`/api/bookings/my`, `/api/centres/schedules`, `/api/crops`).
  - **Never cache** `/api/auth/*`, `/api/ai/*`, or any `POST/PUT/DELETE` writes.
  - **Strict User Isolation:** Purge all runtime API caches on logout or user switch so shared devices never leak another farmer's pass.
  - Show a subtle `"Offline — Showing saved Gate Pass"` banner when offline; disable booking/AI buttons with `"Needs internet"`.
- [ ] **4.3 Farmer Mobile Bottom Tab Bar (≤ 760 px):**
  - Tabs: `Home · Book · Bookings · Agri AI · Profile` + a `"More"` sheet (Schedules, IVR Simulator, Report Issue, Overview, Sign Out).
  - Reuse the spring active-pill animation; respect `env(safe-area-inset-bottom)` and hide when the virtual keyboard is open.
- [ ] **4.4 Install & Update UX:** Capture `beforeinstallprompt` for an unobtrusive install banner + iOS "Share → Add to Home Screen" guide; show `"New version available — Reload"` toast on SW update.

**Accept:** Installs from Chrome on Android as a standalone app; turning on Airplane Mode still opens the farmer's QR Gate Pass and booking details cleanly; logout clears cached personal data.

---

## 8. Phase 5 — Complete 22-Language Bhashini i18n Migration

- [ ] **5.1 Full String Extraction:** Migrate every remaining hardcoded English string across all pages (Registration wizard, Slot Booking, Bookings/Tracking, Profile, Complaint, Schedules, Officer Dashboard, Admin Dashboard, Agri AI, Hero) to `t('key')` in `frontend/src/locales/en.json`.
- [ ] **5.2 Generate All 22 Locales:** Run `npm run generate:translations` using the approved Bhashini key and verify `ta.json`, `hi.json`, `te.json`, and all Eighth Schedule locales populate cleanly.
- [ ] **5.3 Language Switcher Polish:** Persist chosen language in `localStorage` + user profile; ensure the switcher is accessible on both desktop navbar and mobile bottom sheet; verify Tamil/Hindi text does not overflow buttons or cards at 320 px.

**Accept:** Switching to Tamil or Hindi translates the entire Farmer flow (Hero, Registration, Booking, Gate Pass, Agri AI) with zero untranslated English leftovers.

---

## 9. Phase 6 — Hybrid AI Layer & Farmer AI Suite

### 6.1 Hybrid AI Infrastructure (`backend/services/ai/`)
- [ ] **6.1.1 Provider Registry & Dynamic Discovery:** Implement `groq.js` and `gemini.js` with `GET /api/ai/models` (live model discovery, 1h cache, capability tags: `chat`, `json`, `vision`, `stt`). Never hardcode model IDs.
- [ ] **6.1.2 Task Routing & Failover:**
  - `chat` → Groq primary, Gemini fallback.
  - `json` / `vision` / `tamil` → Gemini primary (`responseSchema`), Groq fallback.
  - `stt` → Groq Whisper primary, Bhashini fallback.
  - Per-user daily AI quota cap (`QuotaStore` in Mongo) + `zod` output validation + honest error with Retry on total failure (never fake AI).

### 6.2 Farmer AI Features (`frontend/src/pages/AgriAI.jsx` + `backend/routes/ai.js`)
- [ ] **6.2.1 Smart Crop & Variety Recommender:**
  - Pulls farmer's land district/taluk + live 16-day weather/soil forecast from **Open-Meteo** (free, no API key).
  - Scores crops deterministically using a curated **Tamil Nadu TNAU-aligned dataset** (`backend/data/tnCrops.json`: seasons *Kuruvai/Samba/Thaladi/Navarai*, soil, water, varieties).
  - Cross-references nearby open DPCs + official Admin MSP rates so farmers see *which recommended crops they can actually sell nearby*.
  - Gemini/Groq explains the recommendation in the farmer's selected language.
- [ ] **6.2.2 Harvest Rain-Risk Advisor & Yield/Bag Estimator:**
  - Flags rain/humidity risk over the next 16 days for drying/harvesting and suggests optimal booking dates in HarvQ's 30-day calendar.
  - Acreage + crop → estimated bags & approximate MSP payout preview.
- [ ] **6.2.3 Crop Disease, Pest & Grain-Quality Photo Check:**
  - Client-side image compression (≤ 1 MB JPEG) → Gemini Vision.
  - Structured JSON output: likely issue, confidence, immediate organic/standard steps, and pre-procurement grain tips (moisture/discoloration check before hauling to DPC). Clear AI disclaimer.
- [ ] **6.2.4 Voice-First Regional Agri & Booking Assistant:**
  - Hold-to-talk `MediaRecorder` → Groq Whisper / Bhashini STT → Agri AI → Bhashini / browser `speechSynthesis` TTS.
  - Understands both farming questions and HarvQ queries (e.g., *"Check my next slot"* or *"Nearest paddy centre in Thanjavur"*).
- [ ] **6.2.5 Smart Wait-Time Insights & Mandi vs. MSP Reference:**
  - Transparent wait-time range per slot based on centre throughput (keeps slot assignment rule-based per SIH brief).
  - Shows official Admin MSP alongside cached reference mandi range (clearly labelled if live mandi feed is unavailable).

**Accept:** Farmer gets live weather-backed crop recommendations matched to nearby DPCs, can upload a leaf/grain photo for structured diagnosis, and can ask questions by voice in Tamil/English.

---

## 10. Phase 7 — High-Impact SIH Extras (100% Free)

- [ ] **7.1 Officer Camera QR Scanner:** Add camera QR scanning (`html5-qrcode` / `BarcodeDetector`) to the Officer Dashboard so officers scan a farmer's Gate Pass for instant 1-tap check-in.
- [ ] **7.2 Printable & WhatsApp-Shareable Gate Pass:** Tactile receipt-style QR Gate Pass with `window.print()` stylesheet and 1-tap WhatsApp summary share (`wa.me/?text=...` — zero API cost).
- [ ] **7.3 Interactive Statewide DPC Map (`/centres/map`):** **Leaflet + OpenStreetMap** (100% free, no API key) plotting the 874 open TNCSC centres with marker clustering, district filter, crop filter, and 1-tap *"Book at this centre"* popup.
- [ ] **7.4 DPC Yard Live Token TV / Kiosk Mode (`/kiosk/:centreCode`):** Full-screen, ultra-high-contrast display showing *"Now Serving"*, *"Next 5 Tokens"*, and current slot status — auto-refreshes via `useLiveQueue()`.
- [ ] **7.5 Admin Analytics Charts:** Add Recharts dashboards to State Admin Overview (district-wise procurement volume, peak booking hours, complaint category breakdown, payment completion rate).
- [ ] **7.6 SIH Judge Demo Quick-Switch Bar:** Subtle, env-toggled (`VITE_DEMO_MODE=true`) bottom-right drawer letting judges jump cleanly between Farmer, Officer, Admin, IVR Simulator, and Yard Kiosk during presentations.

**Accept:** Officer scans a QR pass with a phone camera and checks the farmer in; 874 centres render smoothly on the Leaflet map; Kiosk mode displays live tokens cleanly on a big screen.

---

## 11. Phase 8 — Quality, GIGW Polish & Portfolio Readiness

- [ ] **8.1 GIGW & Accessibility Pass:** Replace placeholder department name/contact in the top identity strip and footer (use clean SIH/TNCSC demo attribution), verify AA color contrast in all views, keyboard-only navigation pass, proper `<main>` and ARIA landmarks.
- [ ] **8.2 Performance & Tests:** Route-level `React.lazy` + Suspense skeletons; Vitest unit tests for token generation, ownership checks, crop-recommender scoring, and AI schema validators; Lighthouse mobile ≥ 90 for Performance/Accessibility/Best Practices.
- [ ] **8.3 Docs & Showcase:** Update `README.md` with architecture Mermaid diagram, feature screenshots, live demo credentials, and honest limits; finalize `DEPLOYMENT.md` and `HANDOFF.md`.

---

## 12. Owner-Only Checklist (Agent Will Remind You at the Right Phase)

- [ ] **MongoDB Atlas:** Create a scoped DB user (`readWrite` on `harvq` only) and update `MONGODB_URI` + `MONGO_DB_NAME=harvq`.
- [ ] **Vercel:** Create 2 projects (`harvq-frontend`, `harvq-backend`), set region to Mumbai (`bom1`), add env vars (`MONGODB_URI`, `MONGO_DB_NAME`, `JWT_SECRET`, `BHASHINI_USER_ID`, `BHASHINI_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `CLOUDINARY_*` or `BLOB_READ_WRITE_TOKEN`).
- [ ] **Cloudinary / Vercel Blob:** Create a free account/store for persistent lease-document uploads.
- [ ] **Phase 2 Sign-off:** Open `design-previews/index.html`, compare all 3 visual renders, and tell Antigravity which one to lock in.
- [ ] **Phase 4 Phone Test:** Install HarvQ from Chrome on your Android phone, turn on Airplane Mode, and verify your QR Gate Pass opens offline.