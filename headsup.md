# HarvQ — heads-up for the next session

## Project
DPC Smart Procurement Queue System (SIH 26032). React + Vite PWA (`frontend/`),
Express + MongoDB (`backend/`), two Vercel projects: harvq.vercel.app and
backend-pink-delta-50.vercel.app. Atlas database `harvq`.

## Design direction
- One surface/border style: `border border-border-strong`. No thick coloured accent bars.
- No text underlines. No native `<select>`, number spinners or date inputs.
- No horizontal overflow at 375px.
- Logo: wooden plough inside a full white O, share facing up; the plough pole crosses the ring
  as the Q tail (chosen 2026-12-23, replaces the pickaxe).
- Desktop nav is always one row, full width; it tightens first, then moves extras into "More".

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
- Admin and centre panels: sidebar on desktop, bottom tabs on phones.
- Storage: each centre has a bag capacity (seed 5000, admin minimum 1000). Full centres refuse
  bookings; "record dispatch" frees space. A booking needs at least 1 bag.
- No back-arrow / "Dashboard" buttons anywhere. Log out is in Profile (phone).
- Translation: write English in `t()` or `tx()`. Locale file first, else `/api/i18n/translate`
  (Bhashini, cached in the `translations` collection). Do not wrap private or user-typed text.

## Not built yet
- First-run language/accessibility setup, farmer Settings page, saved farmer preferences.
- Splash animation and other native-feel polish.

## File list (new or central)
- backend/services/ai/{registry,failover,keys,groq,gemini,router}.js, services/{bookingService,storagePurge}.js
- backend/routes/{system,officer,audit,announcement,export,i18n,cron}Routes.js
- backend/models/{AuditLog,Announcement,HandoverNote,ServiceStatus,Translation}.js
- backend/utils/{capacity,audit,csv,istTime,serviceStatus}.js
- frontend/src/i18n/runtime.js, context/LanguageContext.jsx
- frontend/src/components/{Navbar,UtilityBar,BookTabs,MapSheet,AiReply,RichText}.jsx, components/panel/
- frontend/src/pages/admin/, pages/officer/, utils/readAloud.js, public/sw-force-reload.js
- Logo: frontend/src/assets/harvq-logo.svg, public/favicon.svg and app icons

## Change log
- 2026-12-23: plough logo; one-line desktop nav; header text; removed nav divider line;
  whole-app translation; admin and centre panels with audit log, announcements, exports, system
  screens; centre storage limit; phone layout changes; AI reply formatting, pause and translate;
  editable preferred centres; PWA force reload; translated-layout fixes.
- 2026-12-22: AI model registry and key failover, 30-day storage purge, forced password
  change, default passwords removed, nearest-centre map, Agri AI fixes, phone shell
  without hamburger, state field, new logo, hero clean-up, one-line MSP ticker,
  Framer Motion removed, themed date pickers in staff panels, CI.
