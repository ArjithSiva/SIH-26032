# Android TWA Release Guide (HarvQ)

This guide sets up automated, signed Android APK builds for **HarvQ** (`com.harvq.tndpc`) on GitHub Actions and publishes them directly to GitHub Releases. You do **not** need Android Studio or the Android SDK installed locally.

- **Live PWA:** `https://harvq.vercel.app`
- **Package ID:** `com.harvq.tndpc`
- **Keystore Alias:** `harvq`
- **Workflow:** `.github/workflows/android-release.yml`

> **Never commit** `*.jks`, `*.keystore`, `*.p12`, or `keystore.properties` to Git. Keep a safe offline backup of your release keystore — losing it prevents issuing updates for the installed app.

---

## 1. Generate the release keystore once (outside the repo)

Open **PowerShell** (requires JDK `keytool` on `PATH`). Store the keystore outside the repo, e.g. `D:\Keys\harvq-release.jks`:

```powershell
New-Item -ItemType Directory -Force -Path "D:\Keys" | Out-Null

keytool -genkeypair `
  -v `
  -keystore "D:\Keys\harvq-release.jks" `
  -alias "harvq" `
  -keyalg RSA `
  -keysize 2048 `
  -validity 10000
```

Print the SHA-256 certificate fingerprint (uppercase, colon-separated hex):

```powershell
keytool -list -v -keystore "D:\Keys\harvq-release.jks" -alias "harvq" | Select-String "SHA256:"
```

Copy the `XX:XX:XX:...` value printed after `SHA256:`.

---

## 2. Update Digital Asset Links

Replace `REPLACE_WITH_RELEASE_SHA256_FINGERPRINT` in `frontend/public/.well-known/assetlinks.json` with your exact SHA-256 fingerprint from Step 1:

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "com.harvq.tndpc",
      "sha256_cert_fingerprints": [
        "AA:BB:CC:DD:..."
      ]
    }
  }
]
```

Once deployed on Vercel, verify it returns JSON (not HTML) at:
`https://harvq.vercel.app/.well-known/assetlinks.json`

---

## 3. Upload signing secrets to GitHub

Run these PowerShell commands from inside `D:\Project\SIH-26032-main` (requires GitHub CLI `gh` logged in):

```powershell
# Encode keystore as single-line Base64 and upload
$ksBase64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes("D:\Keys\harvq-release.jks"))
$ksBase64 | gh secret set ANDROID_KEYSTORE_BASE64 --repo ArjithSiva/SIH-26032

# Upload passwords securely (prompts without echoing or saving in history)
$storePass = Read-Host "Enter keystore password" -AsSecureString
[Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($storePass)) | gh secret set ANDROID_KEYSTORE_PASSWORD --repo ArjithSiva/SIH-26032

$keyPass = Read-Host "Enter key password (same as keystore if you pressed Enter during generation)" -AsSecureString
[Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($keyPass)) | gh secret set ANDROID_KEY_PASSWORD --repo ArjithSiva/SIH-26032
```

---

## 4. Deploy `assetlinks.json` and publish `v1.0.0`

```powershell
git add .gitignore frontend/vite.config.js frontend/vercel.json frontend/public/.well-known/assetlinks.json android-twa/twa-manifest.json .github/workflows/android-release.yml docs/ANDROID_RELEASE.md README.md
git commit -m "feat(android): add Bubblewrap TWA config, assetlinks, and release workflow"
git push origin main

# Wait ~1 minute for Vercel to deploy https://harvq.vercel.app/.well-known/assetlinks.json, then:
git tag v1.0.0
git push origin v1.0.0
```

GitHub Actions will build `HarvQ-1.0.0.apk`, `HarvQ-1.0.0.apk.sha256`, and `HarvQ-latest.apk` and publish them at:
- Releases page: `https://github.com/ArjithSiva/SIH-26032/releases/latest`
- Permanent direct download: `https://github.com/ArjithSiva/SIH-26032/releases/latest/download/HarvQ-latest.apk`

### Future Releases

Bump the tag (`v1.0.1`, `v1.1.0`, etc.):

```powershell
git tag v1.0.1
git push origin v1.0.1
```

You can also run a manual test build from **GitHub → Actions → Android TWA Release → Run workflow** (uploads the APK as a workflow artifact without creating a release).
