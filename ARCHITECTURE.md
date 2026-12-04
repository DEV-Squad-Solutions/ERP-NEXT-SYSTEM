# Architecture

One ERP, three clients, one backend. The web app is the product; the Android and Windows apps are thin
shells around that same web app, so a screen is built once and appears everywhere.

```
frontend/  React 19 + Vite (the only UI code)
backend/   ASP.NET Core API, SQL Server (the only business logic)
android/   Capacitor shell that opens the web app on Android
desktop/   Electron shell that opens the web app on Windows
deploy/    Docker, Windows installer, backup and restore for a company server
docs/      Security review, QA notes, screenshots
tools/     Screenshot generator, i18n helpers
QA/        Manual and browser test scripts
```

## How the three clients share one UI

- `frontend/` builds the web app. Nothing about the screens lives outside it.
- On Vercel, `vercel.json` builds `frontend/` and rewrites `/api/v1/*` to the API host, so the browser
  talks to one origin.
- `android/` and `desktop/` do not copy the UI. Both open `https://erp-next-system.vercel.app`
  (the Android `server.url`, the Electron default server). The page's `/api/v1/*` calls therefore stay
  on the site's own origin and go through the same Vercel proxy: no CORS, no second API configuration,
  and a frontend deploy reaches both apps without a rebuild.
- Only `backend/` holds logic and data. No client has a database connection.

### Why the Android project is nested (`android/android/`)

`android/` is the Capacitor project root: `package.json`, `capacitor.config.json`, the sync scripts.
`android/android/` is the native Gradle project that `npx cap` generates and expects under that name.
Both levels are standard Capacitor layout, so they are left as they are.

## Build each client

| Client | Command | Output |
| --- | --- | --- |
| Web | `cd frontend && npm ci && npm run build` | `frontend/dist` |
| API | `cd backend && dotnet build` | `backend/src/MiniErp.Api` |
| Android | `cd android && npm install && cd android && ./gradlew assembleDebug` | `android/android/app/build/outputs/apk/debug/app-debug.apk` |
| Windows desktop | `cd desktop && npm install && npm start` (run) | window on the hosted ERP |
| Windows portable | see `desktop/README.md` (no installer, unsigned) | `DevSquadERP-win32-x64-portable.zip` |

Requirements: Node 20+ for web and desktop, JDK 21 and Android SDK platform 35 for Android, .NET 10 for the API.

## Deploying

The Vercel deployment builds `frontend/` only (`installCommand`, `buildCommand`, `outputDirectory` in
`vercel.json`). The company-server path uses `deploy/` with Docker. Neither path reads `android/` or
`desktop/`, which is why the apps can be built and shipped independently of a deploy.

## Install without a store

- Android: copy the APK to the phone, allow "install unknown apps", install. Unsigned for Play.
- Windows: unzip the portable folder and run `Dev Squad ERP.exe`. Unsigned, so SmartScreen shows
  "Windows protected your PC" once; choose More info, then Run anyway.
