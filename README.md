# ERP System

An ERP for trading and distribution companies, Arabic (RTL) first with English available, light and dark themes.
It covers sales and purchases, stores and inventory, treasury and cashboxes, partners (customers and suppliers), drivers and trips,
expenses, payroll and attendance, accounting (chart of accounts, journal entries, fiscal years, financial statements), reports,
backups, audit log, and per-user permissions and screen access.

![Dashboard (Arabic, light)](docs/screenshots/dashboard.ar.light.jpg)

More screens (Arabic and English, light and dark): [docs/screenshots](docs/screenshots/README.md).

## Repository layout

| Folder | What it is |
| --- | --- |
| `backend/` | ASP.NET Core (.NET 10), Clean Architecture (Api, Application, Domain, Infrastructure), SQL Server, xUnit tests |
| `frontend/` | React 19 + Vite + Tailwind, RTK Query, SignalR for live updates. Detailed guide: [frontend/README.md](frontend/README.md) |
| `deploy/` | Windows installer (Docker), compose files, backup and restore scripts, smoke test, installer self-test, guides (Arabic and English) |
| `android/` | Android app (debug APK build) |
| `desktop/` | Electron desktop scaffold (Windows installer via electron-builder, not yet built on Windows) |
| `tools/` | `screenshots/` (regenerates the images below), `i18n/` |
| `docs/` | Security review, QA notes, backup design, AI notes, screenshots |

## Run it locally (development)

You need: .NET SDK 10, Node.js 20+, and a SQL Server you can use for development.

```bash
# backend (see backend/README.md for settings; copy appsettings.example.json and fill in your own values)
cd backend && dotnet run --project src/MiniErp.Api

# frontend
cd frontend && npm ci
VITE_API_URL=http://localhost:5236/api/v1 npm run dev      # use the port your API prints
```

Seeding demo data is OFF by default. Never turn it on for a real-data server.
Sign in with username or email. New users send a registration request at `/register`; an Admin approves it and assigns the company and role.

## Deploy

There are three supported ways. Pick one.

1. **Company server with Docker (recommended for an offline company machine).** Use the installer in `deploy/`.
   Step-by-step guide in Arabic: [deploy/GUIDE-COMPANY-SERVER-AR.md](deploy/GUIDE-COMPANY-SERVER-AR.md)
   (a single-file HTML copy is [deploy/GUIDE-COMPANY-SERVER-AR.html](deploy/GUIDE-COMPANY-SERVER-AR.html)).
   Also: [deploy/README-AR.md](deploy/README-AR.md), [deploy/README-EN.md](deploy/README-EN.md), [deploy/DELIVERY.md](deploy/DELIVERY.md).
   The installer takes a verified backup before every update and never deletes the data volume.
   After installing, run `deploy/tools/Smoke test.bat` once to get a health report.
2. **Hosted frontend (Vercel).** `vercel.json` builds `frontend/` and proxies `/api/v1` to the API host. It deploys automatically from `main`.
3. **API on a Windows/IIS host.** `publish-api.bat` builds `erp-api-update.zip` (no appsettings or web.config inside, so host settings are kept). See [README-PUBLISH.md](README-PUBLISH.md). Take a database backup first.

Backups and restore: [deploy/BACKUP-RESTORE.md](deploy/BACKUP-RESTORE.md), [docs/BACKUP-RESTORE-SYSTEM.md](docs/BACKUP-RESTORE-SYSTEM.md).
Restore is off by default (`Backup:RestoreEnabled`). HTTPS is not set up by the installer: do not expose the system to the internet without it.

## Android and Windows apps

- **Android** (`android/`): Capacitor shell that opens the hosted site. Build a debug APK with
  `cd android && npm install && cd android && ./gradlew assembleDebug`, copy the APK to the phone and
  install it (allow install from unknown apps). Steps and limits: `android/README.md`.
- **Windows desktop** (`desktop/`): thin Electron window on the same site, defaults to the hosted ERP.
  `npm install && npm start` runs it; `desktop/README.md` has the portable (no-installer, unsigned) build.

Both are unsigned and outside Google Play and the Microsoft Store, so Windows shows a SmartScreen prompt and
Android asks to allow installs from unknown apps. See `ARCHITECTURE.md` for how the clients share one web UI.

## Tests

```bash
cd backend && dotnet test                 # xUnit
cd frontend && npm test                   # unit tests, and `npm run lint`
deploy/selftest/run-selftest.sh           # installer logic against a fake docker (needs PowerShell 7 and python3)
```

The installer self-test proves script logic only. It does not prove real Docker, SQL Server or Windows behavior; use the smoke test on the real machine.
Known test status and stale tests: [docs/QA-NOTES.md](docs/QA-NOTES.md). Security findings: [docs/SECURITY-REVIEW.md](docs/SECURITY-REVIEW.md).

## Screenshots (auto-generated)

The images in `docs/screenshots/` are produced from the real frontend with invented demo data (no real customers, no secrets):

```bash
cd tools/screenshots && npm install
npm run shots     # regenerate every image
npm run check     # says whether the images are older than frontend/src
```

By default it starts a built-in demo API, so most list pages show a few demo rows or an empty state.
For fuller screens, point it at a seeded development backend: `node capture.mjs --api http://localhost:5236/api/v1`.
Re-run it after UI changes and commit the result. GitHub Actions is not used for this (manual run only).

## History

Both original repositories were merged with their full commit history:
`DEV-Squad-Solutions/ERP_SYSTEM` (backend) and `DEV-Squad-Solutions/ERP-SYSTEM_FRONTENDTEAM` (frontend).
