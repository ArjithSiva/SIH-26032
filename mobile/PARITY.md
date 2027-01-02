# HarvQ Native Flutter Android App — Feature & API Parity Checklist

Target: **Native Flutter Android app** (`mobile/`, package `com.harvq.tndpc`, `2.0.0`, `versionCode 20000`) replacing the Bubblewrap TWA (`android-twa/`).
Backend reused as-is: `https://backend-pink-delta-50.vercel.app` (or configurable via `--dart-define=API_BASE_URL=...`).
Web app (`frontend/`) remains untouched and keeps working.

Status legend: `[ ]` Not started · `[~]` In progress · `[x]` Done & verified · `[!]` Native adaptation / gap flagged

---

## 1. Public Screens & Routes

| Status | Web Route / File | Feature / Sub-features | Backend APIs Called | Native Plan / Notes |
|---|---|---|---|---|
| [ ] | `/` & `/welcome` (`pages/Landing.jsx`) | Value proposition, live 873-DPC stats, MSP ticker, role entry cards, how it works, dual-channel spotlight | `GET /api/centres`, `GET /api/admin/crop-rates`, `GET /api/announcements/active` | Optional quick intro / portal entry for signed-out users; **skips web-only marketing hero on subsequent launches** (matches installed-app behaviour in `headsup.md`: opens straight to login or role dashboard). |
| [ ] | `/about` (`pages/About.jsx`) | Project overview & SIH 26032 attribution | None | Accessible from Profile / Login footer info sheet. |
| [ ] | `/centres/schedules` (`pages/CentreSchedules.jsx`) | Filterable list of 873 DPCs by district/search, preferred centres first when logged in, toggle preferred centres | `GET /api/centres`, `GET /api/centres/districts`, `PUT /api/farmers/:id/preferred-centres` | Native searchable list with bottom-sheet filters. |
| [ ] | `/centres/map` (`pages/CentreMap.jsx`) | Interactive map plotting all 873 DPCs, district/crop filters, 5 nearest by GPS/pincode, popup with "Book at this centre" & preferred toggle | `GET /api/centres`, `GET /api/centres/nearest`, `GET /api/centres/districts`, `PUT /api/farmers/:id/preferred-centres` | **`flutter_map` + OpenStreetMap tiles** with `geolocator` GPS + marker clustering (no paid Google Maps key needed). |
| [ ] | `/kiosk/:centreCode` (`pages/KioskDisplay.jsx`) | Public non-PII TV board: Now Serving, Next Up, live clock, ETag polling, fullscreen | `GET /api/queue/kiosk/:centreCode` (`If-None-Match` ETag) | Native landscape-friendly fullscreen mode (`SystemChrome.setEnabledSystemUIMode`) + Wakelock. |
| [!] | `/ivr` (`pages/IVRSimulator.jsx`) | Browser keypad feature-phone simulator (EN/TA/HI/TE) | N/A in mobile app | **Web only** — excluded from native Android app per owner decision. Web `/ivr` page remains untouched. |

---

## 2. Authentication & Shared Screens

| Status | Web Route / File | Feature / Sub-features | Backend APIs Called | Native Plan / Notes |
|---|---|---|---|---|
| [x] | `/farmer/login` (`pages/farmer/Login.jsx`) | Mobile number + simulated OTP login (demo OTP banner when `DEMO_OTP_NUMBERS` returns `devCode`) | `POST /api/auth/farmer/request-otp`, `POST /api/auth/farmer/verify-otp` | Native screen with `flutter_secure_storage` JWT persistence. |
| [ ] | `/farmer/register` (`pages/farmer/Register.jsx`) | 6-step resumable wizard: (1) Basic info + OTP, (2) Separate residence & land location (TN only), (3) Aadhaar + mock OTP, (4) Patta/Chitta + lease PDF upload + optional AI extract, (5) Policy acceptance, (6) Preferred centres | `POST /api/auth/farmer/register`, `POST /api/auth/farmer/verify-otp`, `GET /api/geo/districts`, `GET /api/geo/taluks`, `GET /api/geo/villages`, `PUT /api/farmers/:id/location`, `PUT /api/farmers/:id/aadhar`, `POST /api/farmers/:id/kyc/request-otp`, `POST /api/farmers/:id/kyc/verify-otp`, `PUT /api/farmers/:id/land-records`, `POST /api/ai/land-record-extract`, `PUT /api/farmers/:id/policy`, `GET /api/centres`, `PUT /api/farmers/:id/preferred-centres` | Native `PageView` / stepper wizard with `file_picker` for PDF/image lease upload (`multipart/form-data`). |
| [x] | `/officer/login` (`pages/officer/Login.jsx`) | Searchable centre picker + per-centre password login (with show/hide toggle) | `GET /api/centres`, `GET /api/centres/districts`, `POST /api/auth/officer/login` | Native searchable centre selector sheet + password field. |
| [x] | `/staff/login` (`pages/StaffLogin.jsx`) | State Admin username + password login | `POST /api/auth/staff/login` | Native login screen. |
| [x] | `/change-password` (`pages/ChangePassword.jsx`) | Forced first-login password change for staff/officers | `POST /api/auth/change-password` | Intercepts login redirect when `mustChangePassword` is true. |

---

## 3. Farmer Screens (Bottom Navigation: Home · Book · Bookings · Agri AI · Profile)

| Status | Web Route / File | Feature / Sub-features | Backend APIs Called | Native Plan / Notes |
|---|---|---|---|---|
| [ ] | `/farmer/home` (`pages/farmer/Home.jsx`) | Announcements banner (with Read-Aloud), active Gate Pass card (with Read-Aloud), quick actions, notification preview (with Read-Aloud) | `GET /api/announcements/active`, `GET /api/bookings/farmer/:farmerId`, `GET /api/notifications/farmer/:farmerId`, `GET /api/notifications/live` | Native Home tab with pull-to-refresh & shimmer skeletons. |
| [ ] | `/farmer/book` (`pages/farmer/BookSlot.jsx`) | Crop-first 30-day calendar picker, bag count + live MSP payout estimator, nearest/recommended centres (GPS/pincode/district), slot selection, bank details at booking, embedded tabs for My Bookings & DPC Map | `GET /api/admin/crop-rates`, `GET /api/centres`, `GET /api/centres/nearest`, `GET /api/centres/recommendations`, `GET /api/slots`, `GET /api/slots/upcoming-dates`, `POST /api/bookings` | Native booking flow using themed calendar sheet (no native OS spinner/select). |
| [ ] | `/farmer/bookings` (`pages/farmer/Dashboard.jsx`) | Active, Completed, Cancelled, **Missed**, and **Late arrival** booking cards with inline Read-Aloud | `GET /api/bookings/farmer/:farmerId` | Cached locally in `shared_preferences` / local JSON for offline viewing. |
| [ ] | `/farmer/track/:token` (`pages/farmer/TrackBooking.jsx`) + `QRGatePass.jsx` | Receipt-style **offline QR Gate Pass**, live ETag queue status & Read-Aloud, shorter-queue reschedule alert, cancel booking, **Call centre** (LiveKit), **Share on WhatsApp**, Print/Share PDF | `GET /api/bookings/token/:token` (ETag), `PUT /api/bookings/:id/reschedule`, `DELETE /api/bookings/:id/cancel`, `POST /api/calls/:bookingId/join`, `POST /api/calls/:bookingId/end` | `qr_flutter` renders QR strictly offline from cached booking JSON; `share_plus` shares text/image (replaces `wa.me` + `window.print()`); `printing`/`pdf` optional for printable pass. |
| [ ] | `/farmer/payments` (`pages/farmer/PaymentStatus.jsx`) | Procurement payment stages & amounts per booking | `GET /api/bookings/farmer/:farmerId` | Accessible from Profile / Bookings tab. |
| [ ] | `/farmer/complaint` (`pages/farmer/ReportComplaint.jsx`) | File complaint with category, centre, description, **camera / gallery photo attachment**, complaint history | `GET /api/centres`, `GET /api/complaints/farmer/:farmerId`, `POST /api/complaints` (multipart) | `image_picker` (camera + gallery) with client-side compression. |
| [ ] | `/farmer/profile` (`pages/farmer/Profile.jsx`) | View farmer profile, edit preferred centres, links to Payments/Complaints/Settings, **Log out** (clears secure storage & offline caches) | `GET /api/farmers/:id`, `GET /api/centres`, `PUT /api/farmers/:id/preferred-centres` | Native Profile tab. |
| [ ] | `/farmer/settings` (`pages/farmer/Settings.jsx`) | Language switcher, SMS/WhatsApp/reminder preferences, accessibility toggles (reduce motion, font scale), push toggle | `PUT /api/farmers/:id/preferences`, `GET /api/centres`, `PUT /api/farmers/:id/preferred-centres` | Syncs locally + server prefs. |
| [ ] | `/farmer/ai` (`pages/AgriAI.jsx` + `KisanAssistantPanel.jsx` + `CropQualityPreCheck.jsx` + `AiReply.jsx`) | 5 tabs: Crop Recommender (TNAU + Open-Meteo), 16-day Rain Risk, **Photo Check** (camera/gallery vision JSON), **Voice Assistant** (record → STT → chat), Wait/MSP Insights; pause & translate replies | `GET /api/admin/crop-rates`, `POST /api/ai/recommend-crops`, `GET /api/ai/weather`, `POST /api/ai/vision-check`, `POST /api/ai/crop-check`, `POST /api/ai/chat`, `POST /api/ai/assistant`, `POST /api/ai/stt`, `GET /api/ai/insights`, `POST /api/ai/translate` | `record` for voice capture, `image_picker` + `flutter_image_compress` (≤ 1 MB JPEG), `flutter_markdown` for rich replies. Clear AI disclaimer on every response. |

---

## 4. Officer Screens (Adaptive Sidebar on Tablet / Bottom Tabs on Phone)

| Status | Web Route / File | Feature / Sub-features | Backend APIs Called | Native Plan / Notes |
|---|---|---|---|---|
| [ ] | `/officer/dashboard` (`pages/officer/Dashboard.jsx`) | Live ETag-polled queue list, check-in, call next, mark absent, forward-only procurement stage updates, record quantity, request payment, **Join call** (LiveKit), **bulk no-shows** | `GET /api/queue/centre/:centreId/live` (ETag), `GET /api/queue/centre/:centreId/date/:date`, `POST /api/queue/:bookingId/check-in`, `POST /api/queue/:bookingId/call-next`, `POST /api/queue/:bookingId/mark-absent`, `POST /api/procurement/:bookingId/stage`, `POST /api/procurement/:bookingId/quantity`, `POST /api/payments/:bookingId/request`, `POST /api/calls/:bookingId/join`, `POST /api/calls/:bookingId/end`, `POST /api/officer/no-shows`, `GET /api/bookings/token/:token` | Native queue cards + persistent floating call bar. |
| [ ] | QR Scanner (`components/OfficerQRScanner.jsx`) | Camera QR scan + manual token fallback + cross-page backend token lookup | `GET /api/bookings/token/:token`, `POST /api/queue/:bookingId/check-in` | **`mobile_scanner`** native camera QR scanning (faster & more reliable than `html5-qrcode`). |
| [ ] | Today & Stock (`pages/officer/Today.jsx`) | Today's summary metrics, bag storage usage vs capacity, record dispatch | `GET /api/officer/today`, `GET /api/officer/stock`, `POST /api/officer/stock/dispatch` | Native summary tab. |
| [ ] | Walk-In (`pages/officer/WalkIn.jsx`) | Issue walk-in token for farmer | `GET /api/officer/today`, `POST /api/officer/walk-in` | Native form tab. |
| [ ] | Closures (`pages/officer/Closures.jsx`) | Manage centre closed dates with confirmation | `GET /api/officer/closures`, `POST /api/officer/closures`, `DELETE /api/officer/closures/:date` | Native calendar + list. |
| [ ] | Day Sheet (`pages/officer/DaySheet.jsx`) | Daily queue sheet view + export/share | `GET /api/officer/day-sheet` | Native tabular/card list + `share_plus` CSV export. |
| [ ] | Handover (`pages/officer/Handover.jsx`) | Shift handover notes list & create | `GET /api/officer/handover`, `POST /api/officer/handover` | Native notes feed. |
| [ ] | Centre Settings & Password (`pages/officer/Dashboard.jsx`) | Edit slot timings/capacity (policy-clamped), change centre password | `GET /api/centres/:id`, `PUT /api/centres/:id`, `PUT /api/centres/:id/password` | Native settings sheet/tab. |

---

## 5. Admin Screens (Adaptive Sidebar on Tablet / Bottom Tabs on Phone)

| Status | Web Route / File | Feature / Sub-features | Backend APIs Called | Native Plan / Notes |
|---|---|---|---|---|
| [ ] | `/admin` Overview (`pages/admin/Dashboard.jsx`) | Live statewide stats, district filter | `GET /api/admin/stats-overview`, `GET /api/centres`, `GET /api/centres/districts` | Native dashboard cards. |
| [ ] | Centres | List/search, add centre (one-time temp password), edit policy limits, reset officer password | `GET /api/centres`, `POST /api/centres`, `PUT /api/centres/:id`, `PUT /api/centres/:id/password`, `GET /api/geo/districts`, `GET /api/geo/taluks`, `GET /api/geo/villages` | Native list + edit modal sheet. |
| [ ] | Crop Rates | List, add, edit MSP rates & units | `GET /api/admin/crop-rates`, `POST /api/admin/crop-rates`, `PUT /api/admin/crop-rates/:id` | Native editable list. |
| [ ] | Complaints | Filter complaints, aging indicator, view attachments, resolve/update status | `GET /api/complaints`, `PUT /api/complaints/:id` | Native list + image preview (`url_launcher` for PDFs). |
| [ ] | Staff | List & create staff accounts | `GET /api/admin/staff`, `POST /api/admin/staff` | Native list + create form. |
| [ ] | Payments | View payment requests, process, complete | `GET /api/payments/requests`, `POST /api/payments/:bookingId/process`, `POST /api/payments/:bookingId/complete` | Native approval queue. |
| [ ] | Analytics (`components/AdminAnalytics.jsx`) | District procurement bar chart, complaint & payment pie charts | `GET /api/centres`, `GET /api/complaints`, `GET /api/payments/requests` | **`fl_chart`** native interactive bar & pie charts (replaces Recharts). |
| [ ] | Announcements (`pages/admin/Announcements.jsx`) | List, create (target role/district), delete | `GET /api/announcements`, `POST /api/announcements`, `DELETE /api/announcements/:id`, `GET /api/centres/districts` | Native announcements manager. |
| [ ] | Audit Log (`pages/admin/AuditLog.jsx`) | Paginated/filtered audit trail + export | `GET /api/audit`, `GET /api/audit/export` | Native paginated list + CSV share. |
| [ ] | Exports (`pages/admin/Exports.jsx`) | Download CSV exports (bookings, centres, etc.) | `GET /api/admin/export/:type` | Saves to temp dir via `path_provider` & opens share sheet (`share_plus`). |
| [ ] | System (`pages/admin/System.jsx`) | Service health checks, test service, AI models list/refresh, storage usage/purge, inventory minimum | `GET /api/system/health`, `POST /api/system/health/test/:service`, `GET /api/system/ai-models`, `POST /api/system/ai-models/refresh`, `GET /api/system/storage`, `POST /api/system/storage/purge`, `PUT /api/system/inventory-minimum` | Native diagnostics & controls. |

---

## 6. Cross-Cutting Parity Requirements

| Status | Requirement | Web Implementation | Native Flutter Plan |
|---|---|---|---|
| [ ] | **Role-based Auth & Secure Storage** | `localStorage` JWT (`farmer`, `officer`, `admin`) | `flutter_secure_storage` (Android Keystore-backed AES encryption); clears offline caches on logout or user switch. |
| [ ] | **22-Language i18n** | `frontend/src/locales/*.json` (23 files: `en` + 22) + `POST /api/i18n/translate` | Copy/symlink or bundle `frontend/src/locales/*.json` as Flutter assets (single source of truth), load lazily by locale code, fall back to `POST /api/i18n/translate` with local SQLite/JSON cache. |
| [ ] | **Offline QR Gate Pass** | Workbox + `localStorage` snapshot | Persist farmer's active/recent bookings + pass snapshots in local JSON (`shared_preferences` / `sqflite` / Hive-style box) purged on logout; `qr_flutter` renders QR offline. |
| [ ] | **Farmer Read-Aloud + PII Filtering** | `utils/speechText.js`, `readAloud.js`, `speechCache.js`, `POST /api/voice/tts` | Port exact `sanitizeForSpeech` regexes + token formatting (`formatTokenForSpeech`) to Dart with unit tests matching `frontend/tests/readAloud.test.js`; client-side bounded cache (memory + temp files, 24h TTL); `audioplayers` playback -> `flutter_tts` fallback -> plain message. Single active playback controller. |
| [ ] | **LiveKit Voice Calls** | `livekit-client`, `CallContext.jsx`, `/api/calls/*` | `livekit_client` Flutter SDK, audio-only, foreground/background mic permission (`permission_handler`), persistent bottom call bar above router. |
| [ ] | **Notifications Bell & Panel** | `NotificationBell.jsx`, `NotificationCentre.jsx`, `useLiveNotifications.js` | Native bell in app bar + modal bottom sheet, ETag polling every 8s while app is in foreground (`WidgetsBindingObserver`). |
| [ ] | **Push Notifications (FCM)** | Web Push (VAPID) via `/api/push/*` | **Flagged — requires additive backend change & Firebase setup.** See Section 7 below. |
| [ ] | **Design Tokens & Logo** | `tokens.css` (`#FAF8F3`, `#14532D`, `#B45309`, `#1C1917`), plough-Q SVG, `Noto Sans` / `Noto Sans Tamil` / `IBM Plex Mono` | `HarvqThemeExtension` with exact hex tokens, uniform `1px` hairline borders, zero decorative dots/edge accent strips, `google_fonts` (`Noto Sans` + `Noto Sans Tamil` + `IBM Plex Mono`), `flutter_svg` / PNG plough-Q logo, `lucide_icons_flutter`. |

---

## 7. Gaps & Things That Can't Be Matched 1:1 Natively

1. **Web Push (VAPID) does not work in native Flutter Android:**
   - Android native apps require **Firebase Cloud Messaging (FCM)** (`firebase_core` + `firebase_messaging`).
   - **Additive backend changes required (to be implemented only after approval):**
     - New optional Mongoose model `DeviceToken` (`{ farmer, token, platform: 'android'|'ios', updatedAt }`, capped at 5 per farmer, unique index on `token`).
     - New route `POST /api/push/device-token` (farmer auth) and `DELETE /api/push/device-token` (logout cleanup).
     - Update `backend/services/pushService.js` to also send via `firebase-admin` when `FIREBASE_SERVICE_ACCOUNT_JSON` (or `FIREBASE_*` env vars) is configured, keeping existing Web Push untouched.
     - Add unit tests covering token validation, cap, and graceful fallback when FCM is not configured.
   - **Owner setup required:**
     - Create a free Firebase project → add Android app with package `com.harvq.tndpc` → place `google-services.json` in `mobile/android/app/` (keep out of git if private, or inject via GitHub Secret in CI).
     - Generate a Firebase Admin service account JSON → add as `FIREBASE_SERVICE_ACCOUNT_JSON` env var in Vercel backend.
2. **Browser `window.print()`:** Replaced with native **Share Sheet (`share_plus`)** + optional **PDF export (`printing` / `pdf`)** for Gate Pass and Day Sheet.
3. **Browser `wa.me` link:** Works on Android via `url_launcher` (opens WhatsApp directly if installed) plus generic `share_plus` fallback.
4. **IndexedDB / Workbox Service Worker:** Replaced with native local persistence (scoped per user, wiped on logout) + `connectivity_plus` offline banner.
5. **Browser `speechSynthesis`:** Replaced with Android native `flutter_tts` fallback when Bhashini server TTS fails/is offline.
6. **PWA Install Modal / Pull-to-refresh Browser Hack / Keyboard-Bar Workaround:** Not needed natively; native Android uses `RefreshIndicator` and normal native `TextInput` keyboards.
7. **LiveKit audio in background:** Requires Android `RECORD_AUDIO` and `MODIFY_AUDIO_SETTINGS` permissions; foreground-service notification recommended if users switch apps during a call.
8. **Leaflet JS Canvas map:** Replaced with `flutter_map` (pure Dart/Flutter OpenStreetMap tiles, no WebView).
