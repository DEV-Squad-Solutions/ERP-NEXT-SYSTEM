# Dev Squad ERP desktop app (Windows)

A small Electron window around the ERP web app. It holds no business logic and no data: it opens the address of your own ERP server. The address is asked on first start and can be changed from the menu (ERP > Change server address).

Security: contextIsolation on, nodeIntegration off, sandbox on, only http/https server addresses, other sites open in the normal browser, one window instance.

## Build the installer (on a Windows PC with Node 20+, internet needed once)
```
cd desktop
npm install
npm run check
npm start            (try it)
npm run dist         (makes dist\Dev Squad ERP Setup 1.0.0.exe)
```
The installer is unsigned (no paid certificate): Windows SmartScreen shows "Windows protected your PC", then More info > Run anyway. Send it the same safe way as the server installer (see ../deploy/DELIVERY.md): SHA256 in a separate message.

## Portable Windows build (no installer, no wine, no signing)

The installer above needs Windows (or wine on Linux). A portable folder can be built on Linux:

```
cd desktop
npm install
npm run check
# 1. download the official Electron runtime for Windows x64 (same version as devDependencies)
curl -sSL -o /tmp/electron-win.zip https://github.com/electron/electron/releases/download/v33.4.11/electron-v33.4.11-win32-x64.zip
# 2. unpack it and drop the app next to the runtime
mkdir -p dist-portable/DevSquadERP-win32-x64
unzip -q /tmp/electron-win.zip -d dist-portable/DevSquadERP-win32-x64
cd dist-portable/DevSquadERP-win32-x64 && mv electron.exe "Dev Squad ERP.exe" && mkdir -p resources/app
cp ../../main.js ../../preload.js ../../server.html resources/app/
printf '%s' '{"name":"devsquad-erp-desktop","productName":"Dev Squad ERP","version":"1.0.0","main":"main.js","author":"Dev Squad Solutions","license":"UNLICENSED","private":true}' > resources/app/package.json
# 3. zip it for delivery
cd ../.. && zip -q -r -9 DevSquadERP-win32-x64-portable.zip DevSquadERP-win32-x64
```

Result: `desktop/dist-portable/DevSquadERP-win32-x64-portable.zip` (about 100 MB).

To run it: unzip anywhere and start `Dev Squad ERP.exe`. No installation, no admin rights, no account.
The window opens the hosted ERP; ERP > Change server address points it at a company server instead.

Windows SmartScreen shows "Windows protected your PC" on first start because the exe is unsigned:
choose More info, then Run anyway. Defender may scan the first launch.

## Status
The Android and portable builds were produced and smoke-tested on Linux (the Electron window opened the hosted
site and rendered the login page). The Windows binaries were not executed on Windows yet, and the NSIS
installer has not been built.
