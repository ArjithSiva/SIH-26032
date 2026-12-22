# HarvQ — heads-up for the next session

## Project
Tamil Nadu DPC Smart Procurement Queue (SIH 26032). React + Vite PWA (`frontend/`),
Express + MongoDB (`backend/`), two Vercel projects: harvq.vercel.app and
backend-pink-delta-50.vercel.app. Atlas database `harvq`.

## Design direction
- One surface/border style: `border border-border-strong`. No thick coloured accent bars.
- No text underlines. No native `<select>`, number spinners or date inputs.
- No horizontal overflow at 375px.
- Logo: white O ring, pickaxe head in the middle, handle leaving the ring as the Q tail.

## Decisions
- Phone browser: hero, About, Overview, IVR, bottom nav. Installed phone app: none of
  those four web pages; opens on login or dashboard. Desktop unchanged.
- No hamburger menu. Language and accessibility are header icons.
- All states are listed at registration; only Tamil Nadu can be chosen.
- Closest centre first: GPS, then pincode, then district.
- Cloudinary files under `harvq/` older than 30 days are deleted daily.
- AI model ids are never written in code; they live in the `aimodels` collection.
- Staff must change temporary passwords at first login.
- Animation: CSS + IntersectionObserver only (Framer Motion removed).

## Not built yet (agreed, still pending)
- Admin/centre redesign: sidebar (desktop) and bottom tabs (phone).
- Admin: system health, AI model and storage screens (APIs exist under `/api/system`),
  audit log, announcements, CSV exports, complaint ageing.
- Centre: today summary, walk-in token, closure dates, bulk no-show, day sheet, handover notes.
- `/api/audit`, `/api/announcements`, `/api/officer` routers are empty stubs.
- First-run language/accessibility setup, farmer Settings page, saved farmer preferences.
- Native-feel polish (splash animation).
- Translations for new strings (English fallback until `npm run generate:translations`).

## File list (new or central)
- backend/services/ai/{registry,failover,keys,groq,gemini,router}.js
- backend/services/storagePurge.js, routes/{cron,system}Routes.js
- backend/utils/{nearestCentres,pincodeGeo,passwords}.js, data/tnPincodes.json
- backend/scripts/officerCredentials.js, tests/
- frontend/src/hooks/{useAppMode,useInViewOnce}.js, utils/{mobileNav,districts,indianStates}.js
- frontend/src/components/{Navbar,LanguageMenu,StateSelect,ThemedNumberInput,BackButton,motionShim}.jsx
- frontend/src/pages/ChangePassword.jsx

## Change log
- 2026-12-22: AI model registry and key failover, 30-day storage purge, forced password
  change, default passwords removed, nearest-centre map, Agri AI fixes, phone shell
  without hamburger, state field, new logo, hero clean-up, one-line MSP ticker,
  Framer Motion removed, themed date pickers and back buttons in staff panels, CI.
