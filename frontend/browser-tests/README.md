Manual headless-Chrome checks of the disabled-submit gating (puppeteer-core, not part of `npm test`).
They need a temporary harness page that renders one form per `?f=` value (driver, store, chpw, register, unit, qcompany, fy, ...). It was deleted after the run; recreate it from `src/main.jsx` (Provider + MemoryRouter + the form with `isOpen onClose`) before reuse.
Run: `npx vite --port 5199`, then `node browser-tests/gating-check-1.cjs` (needs puppeteer-core and /usr/bin/google-chrome).
