# HarvQ Mobile (Flutter Android)

Native Android app (`com.harvq.tndpc`, `2.0.0+20000`, `minSdk 24`) replacing the Bubblewrap TWA.
Debug flavor (`HarvQ Dev`, `com.harvq.tndpc.debug`) installs side-by-side next to v1.0.0.

## Status
- **Phase 1:** Foundation, Option A theme (`HarvqTokens`), secure JWT auth, 23 locales + `/api/i18n/translate`, PII-safe `SpeechSanitizer`, login screens.
- **Phase 2:** Farmer shell, Home, Book Slot, My Bookings, offline QR Gate Pass (`qr_flutter`), inline Read-Aloud (`SpeakButton`), Payments, Profile, Settings.
- **Phase 3:** DPC Map (`flutter_map` + OSM, `userAgentPackageName: 'com.harvq.tndpc'`), Centre Schedules, Camera Complaints, 6-step Registration with lease PDF upload, Agri AI Suite (5 tabs).
- **Phase 4:** Officer Portal (live ETag Queue, Today & Stock/Dispatch, Walk-In, Closures, Day Sheet CSV share, Handover Notes), `mobile_scanner` QR Pass Scanner, and `livekit_client` 2.16.0 audio-only voice calls (Farmer ↔ Officer).
- **Phase 5:** Admin Portal (Overview, Complaints review/resolve + photo preview, `fl_chart` Analytics, Centres, Payments, System Health, CSV Exports, Announcements, strict route guards) and immersive Yard Kiosk Display (`/kiosk/:centreCode`, wakelock, exit PIN guard `2603`, idle reset).
- **Remaining:** Phase 6 (FCM push notifications with additive backend setup) and Phase 7 (release workflow + `android-twa/` removal).

## Android Permissions (`AndroidManifest.xml`)
- `INTERNET`, `ACCESS_NETWORK_STATE`
- `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION` (requested only on GPS tap)
- `CAMERA` (requested only when opening camera complaint, AI photo check, or QR scanner)
- `RECORD_AUDIO`, `BLUETOOTH_CONNECT` (requested only when starting/joining a LiveKit voice call)
- `MODIFY_AUDIO_SETTINGS`, `WAKE_LOCK` (audio routing & screen wakelock during active call)

## Release / ProGuard / R8 Notes (Phase 7)
- `isMinifyEnabled = false` and `isShrinkResources = false` currently avoid WebRTC/LiveKit reflection stripping.
- If enabling R8 minification in Phase 7, add keep rules for `org.webrtc.**` and `com.cloudwebrtc.webrtc.**` before signing a release APK.
- Release builds **fail loudly** if `mobile/android/key.properties` or `ANDROID_KEYSTORE_*` env vars are missing (never falls back to debug signing).
- See [`PARITY.md`](./PARITY.md) for the full parity checklist.
