# ERP Android app (Capacitor)

Packages the ERP web app as an Android app. No business logic and no UI live here.

- App id `com.devsquad.erp`, version 1.0 (versionCode 1), minSdk 23 (Android 6+), targetSdk 35.
- The app opens the hosted ERP: `server.url` in `capacitor.config.json` is `https://erp-next-system.vercel.app`,
  so the app always matches the deployed site and a frontend deploy needs no rebuild.
- API calls stay same-origin: the page requests `/api/v1/...` on the site origin and `vercel.json` proxies it
  to the API host, so nothing depends on CORS.
- `MainActivity` exposes `window.ErpNative` to the page so printing and file saving work inside the WebView.

## Build a debug APK (clean clone)

Needs JDK 21 and Android SDK platform 35 with build-tools 35 (`ANDROID_HOME` set).

```
cd android
npm install
cd android && ./gradlew assembleDebug
# result: android/android/app/build/outputs/apk/debug/app-debug.apk
```

`android/android/capacitor-cordova-android-plugins/` is committed (it is empty: this app has no Cordova
plugins), so Gradle builds on a clean clone without running `cap sync` first.

Optional: to package the web build inside the APK instead of loading the live site, run `npm run sync`
(builds `../frontend` and copies it into the app) and remove `server.url` from `capacitor.config.json`.
Then set `VITE_API_URL` to the absolute API URL, because the app no longer has the Vercel proxy.

## Install on a phone without a computer

1. Copy `app-debug.apk` to the phone (USB cable, Telegram to yourself, Google Drive).
2. Open it from the phone's Files app; allow "Install unknown apps" for the app you opened it from.
3. Play Protect may ask; choose Install anyway.
4. The app needs internet: it loads the live ERP.

The APK is signed with the local debug key. A build signed with a different key cannot install over it;
uninstall the old app first. For a stable update path, sign release builds with one keystore you keep.

## Release (when you have a keystore)

```
keytool -genkey -v -keystore erp-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias erp
npm run aab:release   # then sign with that keystore
```

Publishing to Google Play needs a paid developer account; installing the APK directly does not.
