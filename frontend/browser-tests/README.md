Manual headless-Chrome checks of the disabled-submit gating (puppeteer-core, not part of `npm test`).
They need a temporary harness page that renders one form per `?f=` value (driver, store, chpw, register, unit, qcompany, fy, ...). It was deleted after the run; recreate it from `src/main.jsx` (Provider + MemoryRouter + the form with `isOpen onClose`) before reuse.
Run: `npx vite --port 5199`, then `node browser-tests/gating-check-1.cjs` (needs puppeteer-core and /usr/bin/google-chrome).

## Print output check

`print-output-check.mjs` renders a real print template with the real hook in
headless Chrome, captures the print iframe, prints it to PDF and asserts the
page size, the page count, the repeated table header and the Arabic text. It
catches the class of bug where a template prints on the wrong page box.

Run it with the dev server up:

    npx vite --port 5199 &
    node browser-tests/print-output-check.mjs

Cases live in the `CASES` list; adding a template means adding its sample data
to `print-harness.jsx` and a case. It is not part of `npm test` because it needs
Chrome, pdfinfo and pdftotext.
