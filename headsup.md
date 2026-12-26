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

## Decisions added 2026-12-26
- Password fields are normal inputs; other fields keep the keyboard-bar workaround.
- SMS / WhatsApp switches stay; sending is simulated behind `utils/notificationSimulator.js`.
- Officers see only farmers booked at their centre, with Aadhaar and bank numbers masked.
- On-screen OTP only for `DEMO_OTP_NUMBERS`.
- Voice call: button plus bottom bar; audio only; officer can join for 10 minutes after the farmer calls.
- Turn alert when 2 or fewer checked-in farmers are ahead in the slot.

## Open items
- Not tested: real Atlas database, real phone, real LiveKit audio, real push delivery, real email.
- `test:db` (slot and storage concurrency, indexes) runs only in CI; it has not been run yet.
- Backend `npm audit`: MongoDB driver advisories remain until a move to Mongoose 9 (breaking).
- Translations for new labels: `npm run generate:translations` in `backend/`.
- A walk-in booking for any mobile number gives that centre masked access to the farmer.
- Complaint and lease files are public Cloudinary links.

## File list (new or central)
- frontend/src/components/{AppInput,PasswordInput,NotificationBell}.jsx, utils/bookingState.js
- backend/services/{missedBookings,turnAlerts,pushService,callService}.js
- backend/routes/{push,call}Routes.js, middleware/farmerAccess.js, utils/demoAccess.js
- frontend/src/context/CallContext.jsx, utils/push.js, .github/workflows/reminders.yml
- Use `AppInput` / `PasswordInput` for new text fields, never a bare `<input>`.
- backend/services/ai/{registry,failover,keys,groq,gemini,router}.js, services/{bookingService,storagePurge}.js
- backend/routes/{system,officer,audit,announcement,export,i18n,cron}Routes.js
- backend/models/{AuditLog,Announcement,HandoverNote,ServiceStatus,Translation}.js
- backend/utils/{capacity,audit,csv,istTime,serviceStatus}.js
- frontend/src/i18n/runtime.js, context/LanguageContext.jsx
- frontend/src/components/{Navbar,UtilityBar,BookTabs,MapSheet,AiReply,RichText}.jsx, components/panel/
- frontend/src/pages/admin/, pages/officer/, utils/readAloud.js, public/sw-force-reload.js
- Logo: frontend/src/assets/harvq-logo.svg, public/favicon.svg and app icons

## Change log
- 2026-12-26: browser checks in e2e/ (CI "browser" job); security fixes; voice call; web push and turn alert; 15-minute reminder job; tested AI
  defaults; password keyboard; offline pass numbers; dependency upgrades; removed design-previews,
  CHANGES.md, LOCAL_DEMO.md; tests in backend/tests/security.test.js and tests/integration/.
- 2026-12-24: notification button and panel; Missed / Late arrival bookings; password eye; installed
  Android app keyboard bar, zoom and long-press; switcher corners, Settings gear, stuck refresh,
  analytics payments chart; safe dependency fixes.
- 2026-12-23: plough logo; one-line desktop nav; header text; removed nav divider line;
  whole-app translation; admin and centre panels with audit log, announcements, exports, system
  screens; centre storage limit; phone layout changes; AI reply formatting, pause and translate;
  editable preferred centres; PWA force reload; translated-layout fixes.
- 2026-12-22: AI model registry and key failover, 30-day storage purge, forced password
  change, default passwords removed, nearest-centre map, Agri AI fixes, phone shell
  without hamburger, state field, new logo, hero clean-up, one-line MSP ticker,
  Framer Motion removed, themed date pickers in staff panels, CI.

## 2026-12-25
- Booking rules tightened (ended slots, centre crops and limits, check-in date, forward-only stages, India time).
- Email reminder cron added; public notification feed and Socket.IO removed.
