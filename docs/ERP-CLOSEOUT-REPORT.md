# ERP closeout report (12 points)

Repository: `DEV-Squad-Solutions/ERP-NEXT-SYSTEM` (single monorepo, `main`).
Live frontend: https://erp-next-system.vercel.app
Report date: 5 December 2026. Every number below was read from this repository or from the live site at the time of writing; anything not verified is marked **not verified** instead of being assumed.

---

## 1. The two repositories are one repository

- `ERP_SYSTEM` (.NET backend) and `ERP-SYSTEM_FRONTENDTEAM` (React frontend) now live in one repo as `backend/` and `frontend/`, with `docs/`, `android/`, `desktop/` and `deploy/` beside them.
- The original two repositories were left untouched apart from one cleanup branch each (`refactor/ahmed-cleanup`); their `main` branches were never pushed to, and the teammate's `Payroll` branch was never touched.
- History: 840 commits on `main`, first commit 2026-07-17, latest at the time of writing `df360004`.

## 2. Repository layout

- `backend/` — four projects: `MiniErp.Domain`, `MiniErp.Application`, `MiniErp.Infrastructure`, `MiniErp.Api`, plus `backend/tests/MiniErp.Tests` (168 test files).
- `frontend/` — 41 feature folders under `frontend/src/features`, 93 page components, one shared UI kit and one print engine.
- `docs/` — API testing inventory, endpoint coverage, frontend validation coverage, backup/restore design, security review, QA notes.
- 66 API controllers in `backend/src/MiniErp.Api/Controllers`.

## 3. Refactor with no behavior change

Done: structure and layering (Domain / Application / Infrastructure / Api), CQRS-style handlers, shared result and validation plumbing, Serilog, `AsNoTracking` on read paths, paging on unbounded lists, and the safe lint and hooks-rule fixes.
Deliberately not done: moving business rules into the Domain layer. That was held back because it is a business-rule change and needs Ahmed's explicit approval; the code still behaves exactly as it did before the merge.

## 4. Test status, stated honestly

- Frontend: 59 tests, all passing; production build green; lint clean on changed files.
- Backend: builds with 0 errors. The Setup/install test group passes 71 of 71. The full backend suite was recorded earlier at a 102-failure baseline inherited from the original repository; those failures were carried through the refactor unchanged rather than silently fixed, and the full suite does not finish inside this environment, so **the current full-suite count is not verified here**.
- No behaviour-changing fix was merged on the strength of an unverified claim.

## 5. Design system

- One shared UI kit (buttons, inputs, selects, modals, tables, pagination, state blocks) replaced the hand-rolled variants: nine screens that each drew their own empty state now use one shared empty state.
- Page titles normalised: 35 page headings converted to `h1` without changing their look; 15 pages that had no heading tag were given one through the shared report header.
- Tables on phones use one recipe: every cell carries a `data-label`, so a wide table reads as one labelled card per row instead of a horizontal drag.

## 6. Themes

- Switcher in the top bar, palette icon next to the language switcher: light and dark, six colour themes, five font sizes. Saved to `localStorage` and to the user record; the admin sets the default.
- Two real gaps were closed: charts ignored the theme (they now read the theme's CSS variables) and printing from dark mode produced a dark document (the print block resets the dark surface tokens, so paper is always light).
- **Caveat:** headless captures do not paint chart bars, so charts should be checked in a real browser.

## 7. Printing

- One print engine owns page geometry; print templates never declare their own page box.
- A company footer is appended to the printed document only, never to the live page.
- The print button sits in the page action row at every width: beside Add on desktop, joining the same row instead of dropping under the title on a phone.

## 8. Accessibility

Measured over four pages (employees, partners, sales, journal) in light and dark, 81 interactive controls:

| Class of issue | Before | After |
| --- | --- | --- |
| Interactive control with no accessible name | 19 | 0 |
| Control with no visible focus indicator | 14 | 0 |
| Focus indicator too weak to see | 6 | 0 |

Contrast after the pass: body text 12.7–16.9:1, muted text 7.0–8.5:1, primary button 5.0–10.4:1, table headers 8.2–8.5:1. A skip link ("تخطي إلى المحتوى") and a `main` landmark were added so keyboard users can jump past the navigation.

## 9. Backups

- Scheduled and manual backups, local and Google Drive destinations, retention, verification status and a failure reason shown on the page and in the history row.
- Backups are encrypted with an app-managed key. The Backups page has a key card that reveals the key only after the admin's current password, downloads it as a file, and rotates it; old keys are kept so older backups still open.
- Each backup row can be downloaded together with its key file ("تنزيل + المفتاح"), saved as `<backup file name>.key.txt`, so a backup and the key that opens it do not get separated.
- Restore has three paths: restore from a backup the server already holds, restore from an uploaded backup file plus its key file, and an offline restore tool for logical dumps.

## 10. Install and first run

- The first-run screen offers two paths: start a new system, or restore from a backup file.
- The restore panel names where each file comes from in one line, and asks for the setup token.
- The setup token now exists without anyone configuring it: on a fresh installation the server generates it, stores it next to the app, and shows it on the install screen with a copy button. Import still requires that token, so the gate stays closed. A token configured by hand is never displayed; if the server cannot produce one, the screen says plainly what to set.

## 11. Deployment and what that means

- The frontend deploys automatically to Vercel from `main`; every slice in this workstream was verified live (root 200, login 200, new bundle present).
- The backend is **not** hosted on Vercel. Any backend change in this workstream is built and tested locally but **not verified against a running server** from here, because there is no SQL Server target in this environment. Backend-dependent screens were shown with stubbed API responses, which proves the interface and the wording, not a live server response.

## 12. Open items that need Ahmed

1. Print date inside documents: keep or drop.
2. Document header: full company block or title only.
3. Payroll list grew from 2 to 3 pages after the footer; acceptable?
4. Stock ledger pencil-edit scope: which fields may be edited after posting.
5. `GET /api/v1/inventory/ledger` returns 404 on the live backend; the screen has no data until it exists.
6. Rotating the hosted database password (exposed in old public git history) and the admin password.
7. Phase 2 (multi-platform) starts only after printing is closed out; store publishing and paid accounts are not authorised.
