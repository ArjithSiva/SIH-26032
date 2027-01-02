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

## Read-aloud decisions (locked 2026-12-30)
- Design: **Option A** — small inline speaker button beside each notice, booking card, gate pass, and queue status (parchment, paddy green, turmeric; uniform `1px border-border-strong`; CSS-only motion respecting `reduceMotion`; no emojis, dots, edge strips, or native selects; text always visible).
- Scope: **Farmer screens only** for now. `NotificationCentre` will be gated via a `showSpeak` prop enabled only on farmer views.
- PII safety: Auto-strip 12-digit numbers (Aadhaar), bank account / IFSC patterns, and Patta/Chitta/land details on **both client and server** before TTS. Never strip booking tokens (e.g. `TNJ-014-20260908-PADDY-S3-Q05`), dates, times, or queue numbers. Hide/disable Speak if no safe text remains.
- Audio caching: **Client-side only** (in-memory `Map` + bounded IndexedDB store, 24h TTL, capped entry count) for repeated standard phrases. Do **not** store raw WAV base64 audio in Upstash Redis.
- Explicit language priority: Always pass the user's chosen app language to `readAloud.js` instead of relying only on `langDetect.js`; format token IDs and numbers cleanly in `speechText.js` for clear Tamil TTS pronunciation.
- Single active playback: Shared playback state/controller so tapping Listen on a new card automatically stops the currently playing card and resets its button state.
- Fallback chain: Bhashini server TTS (cached or live) -> browser `speechSynthesis` (with chosen language locale) -> plain message, keeping text visible.

## Open items
- Not tested: real Atlas database, real phone, real LiveKit audio, real push delivery, real email.
- `test:db` (slot and storage concurrency, indexes) runs only in CI; it has not been run yet.
- Backend `npm audit`: MongoDB driver advisories remain until a move to Mongoose 9 (breaking).
- Translations for new labels: `npm run generate:translations` in `backend/`.
- A walk-in booking for any mobile number gives that centre masked access to the farmer.
- Complaint and lease files are public Cloudinary links.

## File list (new or central)
- frontend/src/components/{AppInput,PasswordInput,NotificationBell,SpeakButton}.jsx, utils/bookingState.js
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
- frontend/src/pages/admin/, pages/officer/, utils/{readAloud,speechText,speechCache}.js, public/sw-force-reload.js
- backend/utils/speechSanitizer.js, backend/tests/voice.test.js, frontend/tests/readAloud.test.js
- Logo: frontend/src/assets/harvq-logo.svg, public/favicon.svg and app icons

## Change log
- 2027-01-02 (Flutter Phase 7 prep, branch `feature/flutter-app`): Added `.github/workflows/flutter-release.yml` (reusing `ANDROID_KEYSTORE_*` secrets, optional `GOOGLE_SERVICES_JSON_BASE64` + `KIOSK_EXIT_PIN`, `apksigner verify`, SHA-256, dry-run artifact on `workflow_dispatch`, GitHub Release only on `v2.*` tags), `mobile/android/app/proguard-rules.pro`, `@pragma('vm:entry-point')` background FCM handler, and `PushOptInBanner` on Officer & Admin shells. Removed `android-twa/` and `.github/workflows/android-release.yml`. Web/PWA (`frontend/`) untouched (`PwaManager.jsx` install modal intact; no hardcoded `v1.0.2` APK download card existed in `frontend/src/`). **STOPPED before merge to `main`, `v2.0.0` tag, or old-release deletion.**
- 2027-01-02 (Flutter Phase 6, branch `feature/flutter-app`): Added additive backend FCM HTTP v1 support (`DeviceToken` model, `fcmService.js` with zero extra deps + 55-min cached OAuth2 JWT + 2.5s timeout + strict string `data` coercion + safe `UNREGISTERED`/invalid-token pruning, scoped `POST`/`DELETE /api/push/device-token`, `broadcastEvent` hook including LiveKit `call_requested` payload) keeping Web Push untouched. Added Flutter `firebase_core`, `firebase_messaging`, `flutter_local_notifications` with conditional `google-services` Gradle plugin, contextual `POST_NOTIFICATIONS` opt-in banner + Settings status, 4 Android channels (`harvq_queue`, `harvq_calls`, `harvq_complaints`, `harvq_announcements`), role-guarded deep-link routing, token unregister on logout, Kiosk `PopScope` Back-button guard + `--dart-define=KIOSK_EXIT_PIN`, and Android 11+ `<queries>` `https` `VIEW` intent. `frontend/` untouched. Backend tests **47/47**, Flutter `analyze` **0 issues**, `flutter test` **36/36**. **Phase 7 note:** once signed `v2.0.0` Flutter release is published, also update the website's "Download APK" card (`v1.0.2 • 3.9 MB`) to point to the new `v2.0.0` release.
- 2027-01-02 (Flutter Phase 5, branch `feature/flutter-app`): Added native Admin Portal (Overview, Complaints review/resolve + photo preview/PDF launcher, `fl_chart` Analytics bar/pie charts, searchable Centres, Payments queue sheet, System Health/AI refresh, CSV exports via `share_plus`, Announcements, strict `AdminLogic.canAccessRoute` guards) and immersive Yard Kiosk TV Display (`/kiosk/:centreCode`, ETag polling, EN/TA toggle, wakelock, exit PIN guard `2603`, 60s idle reset). Fixed Phase 4 LiveKit sanity items: explicit one-time `LiveKitClient.initialize()` and auto-hangup/wakelock cleanup on sign-out. Zero backend/PWA changes; no new `AndroidManifest.xml` permissions. `flutter analyze` 0 issues, `flutter test` 31/31 passing.
- 2027-01-02 (Flutter Phase 4, branch `feature/flutter-app`): Added Officer Portal (live ETag Queue, Check In, Call Next, Mark Absent, Weighment sheet, forward-only stage moves, Request Payment, Bulk No-Shows, Today & Stock/Dispatch, Walk-In, Closures list/delete, Day Sheet CSV share, Handover Notes), native `mobile_scanner` QR Pass Scanner (on-tap CAMERA permission, debounce/pause, wrong-centre / already-checked-in / closed states, manual fallback), and `livekit_client` 2.16.0 audio-only voice calls (on-tap `RECORD_AUDIO` + optional `BLUETOOTH_CONNECT`, mute, speaker/earpiece, timer, wakelock, floating `CallBarOverlay` above router). Upgraded `connectivity_plus` to `^7.3.1` for LiveKit 2.16.0. Zero backend/PWA changes. `flutter analyze` 0 issues, `flutter test` 25/25 passing.
- 2027-01-02 (Flutter Phase 3, branch `feature/flutter-app`): Added DPC Map (`flutter_map` + OpenStreetMap + `geolocator` on-tap GPS with denial handling), Centre Schedules (873 DPCs, district filter, search, preferred centres first + toggle), Camera Complaints (`image_picker` camera/gallery multipart upload + history), 6-step Farmer Registration wizard (TN geo cascade, Aadhaar mock OTP, Patta/Chitta + `file_picker` lease PDF upload, policy, preferred centres), and Agri AI Suite (5 tabs: Crops, Rain Risk, Photo Check, Chat, Insights with honest AI disclaimer). `flutter analyze` 0 issues, `flutter test` 10/10 passing.
- 2027-01-02 (Flutter Phase 2, branch `feature/flutter-app`): Added Farmer Core & Offline QR Gate Pass — `FarmerCache` (`harvq_offline_` user-scoped, wiped on logout), `isOfflineProvider`, `BookingState` (IST + Late arrival), `ReadAloudController` (Bhashini `/api/voice/tts` + 24h bounded temp cache + `flutter_tts` fallback + `SpeechSanitizer`), `SpeakButton`, 5-tab `FarmerShellScreen`, Home, Notifications sheet, Book Slot (30-day calendar sheet, MSP estimator, bank details), My Bookings, Track Booking (`qr_flutter` offline QR, ETag queue, cancel, `share_plus`), Payments, Profile, Settings. `flutter analyze` 0 issues, `flutter test` 10/10 passing.
- 2027-01-02 (Flutter Phase 1, branch `feature/flutter-app`): Created `mobile/` Flutter Android app (`com.harvq.tndpc`, `2.0.0+20000`, `minSdk 24`) with `mobile/PARITY.md`, Option A `HarvqTokens` theme, `dio` + ETag poller, `flutter_secure_storage` auth/role router (clean v2.0 upgrade notice since TWA logins/passes don't carry over), 23 bundled locales + `/api/i18n/translate` fallback, `SpeechSanitizer` (PII strip + token formatting), and Farmer/Officer/Staff login + forced Change Password screens. IVR simulator marked web-only. Release Gradle fails loudly if keystore is missing. `flutter test` 8/8 passing. Note: local Android SDK is not installed on this machine, so `flutter build apk --debug` requires Android SDK / GitHub Actions.
- 2026-12-30 (Phase 4, read-aloud verification): Added `frontend/tests/readAloud.test.js` and `backend/tests/voice.test.js`; fixed Tamil Unicode label boundary & standalone `Account:` matching in both client and server PII sanitizers. Results: backend `npm test` 43/43, frontend `npm test` 27/27, `frontend` `npm run build` green (6.03s, PWA precache 75 entries). Checked `android-twa/twa-manifest.json` (`com.harvq.tndpc`, `customtabs`, `minSdkVersion: 24`, no extra permissions or rebuild needed).
- 2026-12-30 (Phase 3, read-aloud UI): Added `SpeakButton.jsx` (Option A, hides when unsafe/empty, unmount stop cleanup, CSS-only motion respecting `reduceMotion`, wraps cleanly at 375px). Wired into `AnnouncementBanner` (farmer audience only), `NotificationCentre` (`showSpeak` prop enabled only on farmer `Home` and `NotificationBell` for farmer role), `QRGatePass` (removed legacy English-only `/voice/tts` handler), `Home` active pass card, `Dashboard` booking cards (`preventLink`), and `TrackBooking` live queue status.
- 2026-12-30 (Phase 1 & 2, read-aloud): Locked Option A (farmer screens only, `showSpeak` prop), client-only TTS caching (in-memory + bounded IndexedDB, 24h TTL), client+server PII sanitizer (protects booking tokens/dates/times/queue numbers), explicit app language priority, token formatting for Tamil TTS, shared single-active playback controller, and backend `/api/voice/tts` length/PII hardening. No UI components added yet (awaiting Phase 3 approval).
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
