# Live API sweep - final report

Sweep of the deployed API behind https://erp-next-system.vercel.app (frontend on Vercel, API on MonsterASP site111095, `erp-next`), run as the test admin against company 2 only. Every write used a `QA-SWEEP-<timestamp>` name, was cleaned up in the same pass, and was checked with a follow-up read. Nothing was written to company 1 and the production admin was never used.

## Coverage

| Area | Endpoints | Exercised | Notes |
| --- | --- | --- | --- |
| GET reads | 178 | 171 recorded calls | 141 answered 200, 23 answered 404 on a detail route, 7 answered a validation or conflict error with a correct message |
| Write endpoints | 179 (85 POST, 53 PUT, 41 DELETE) | **77 (27 POST, 25 PUT, 25 DELETE)** | 43 percent, each with a create, read, update and delete where the module allowed it |
| Total recorded | - | 248 endpoint results | `docs/qa/api-sweep-progress.json` |

The 102 write endpoints not attempted fall into groups that are out of scope for this sweep on purpose:

- **Authentication and session (9)**: login, refresh, logout, change/forgot/reset password, step-up confirm, select and switch company. The sweep runs inside a live session.
- **Backups, restore and keys (17)**: create backup, restore, restore-upload, reindex, backup destinations, Google connect and callback, backup key ensure/reveal/rotate. Destructive or secret-bearing.
- **Companies (4)**: create, update, delete, permanent-delete. Cross-company and irreversible.
- **Fiscal years (6)**: create, update, close, reopen, restore, set-current. Would lock the test company's year.
- **Users, permissions, screen access, theme (12)**: `POST /users` answers 403 `Security.StepUpRequired`; the rest need that same confirmation.
- **Registration requests and setup (5)**: public onboarding and first-run initialization.
- **AI (3)**: ask, history.
- **Remaining CRUD, queued for the next pass (46)**: cashbox transfers and revaluations, container movements, employee attendances and movements, financial statement lines, accounts, account mappings, exchange-rate import, invoice price changes, monetary revaluations, cash voucher bulk and allocations, payroll move-salary and out-company, `drivertrips/bulk-costs`, `storecontainers/upsert`, invoice item pricing expenses, audit log retention.

## Modules proven only on the 404 path

These answered correctly but never with data, so their success shape is unverified:

- `GET /statements/driver` - 404 `Driver 1 was not found` (company 2 had no drivers until this sweep created one).
- `GET /statements/employee/{employeeId}/account` and `/balance` - 404 `Statements.EmployeeNotFound`.
- `GET /dashboard/payroll/employees/statement` - 404 `Statements.EmployeeNotFound`.
- Detail reads probed with a nonexistent id and answering 404 as designed: cashbox transfers, containers, countries, driver opening balances, drivers, driver trips, employee movements, employee opening balances, employees, exchange rates, financial statement lines, inventory counts, item categories, partner opening balances, payroll entries, stock adjustments, stock opening balances, stock transfers, store containers.

Validation paths that answered correctly but were not re-run with valid input: `GET /exchangerates/resolve` (no rate for USD on that date), `GET /inventoryreports/cost` and `/stock` (product-warehouse only), `GET /invoices/item-balance` and `/return-sources` (needs a customer or supplier), `GET /statements/container-store` (field validation).

## Findings and their disposition

| # | Finding | Disposition |
| --- | --- | --- |
| D1 | `GET /accountmappings` answered 500 when `fiscalYearId` was missing | **fixed**, test added, deployed and verified |
| D2 | `GET /businesspartners/item-report` returned every movement unpaged | **fixed** |
| D3 | Partner item report did not require a partner | **fixed** |
| D4 | `pageSize` above 100 answered 500 | **fixed**, now a named validation error |
| D5 | Payroll report ignored `fromDate`/`toDate` | **fixed** (alias added) |
| F1 | Cash voucher create and update validators disagree | documented, **waiting on Ahmed** (business rule) |
| F2 | `GET /inventorycounts` returns a 25 KB payload per row | documented, **waiting on Ahmed** |
| F3 | `pageSize` above 100 is refused rather than clamped | documented, **waiting on Ahmed** |
| F4 | `backup-destinations` and `employees` list routes are named differently from their siblings | documented |
| F5 | A manual journal entry is created already `Posted` (no draft state) and posts to the ledger immediately | documented, **waiting on Ahmed** |
| F6 | Deleting a journal entry needs the current `rowVersion`; a version read before an update answers 409 | documented (correct optimistic concurrency, client note) |
| F7 | Party-controlled accounts answer 400 `JournalEntries.PartyRequired` with the field named per line | documented (working as intended) |
| F8 | A driver with any document, live or deleted, cannot be deleted; deactivation is the path | documented (deliberate, tests pin it), no code change |
| F9 | Trip responses key the id as `driverTripId`, not `id` | documented |
| F10 | There is no trip list route; `GET /drivertrips` answers 405, trips come from `/drivertrips/cost-entry` | documented |
| F11 | Payroll list rows carry no entry number; only the detail read does | documented |
| F12 | `POST /users` is behind step-up confirmation and was not attempted | documented, **waiting on Ahmed** if he wants it exercised |

## Leftovers in company 2

| Item | Id | Why it stays |
| --- | --- | --- |
| Driver | 3 (`DRV-0002`, `QA-SWEEP-20261205-DRIVER2`, deactivated) | has had documents, deletion blocked by design |
| Items | 109, 110 | zero stock, zero value, no delete path in the API |
| Stores | 7, 8, 9 | empty, referenced by their containers, no delete path in the API |

Everything else created during the sweep was deleted and verified with a 404 on the follow-up read. The journal entry count in company 2 is back to 189, the payroll entry list to 0, and the opening-balance and trip postings were reversed with their documents.
