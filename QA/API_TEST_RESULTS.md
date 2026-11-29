# API test results

Run date 2026-11-29. Environment: the real API (all controllers, auth, validation, middleware) hosted in-process over a seeded throw-away SQLite database with synthetic data, on the dev machine. No SQL Server, no live site, no real company data.

## Statistics

- Endpoints discovered: **301** ({'GET': 149, 'POST': 67, 'PUT': 48, 'DELETE': 37})
- Role matrix (EndpointMatrixTests): every endpoint called anonymous and as Admin, Accountant, User, Cashier. Anonymous must be 401, a role outside [Authorize] must be 403, an allowed role never 401 or 5xx. Rows in the matrix: 301. Violations at last run: 0 (the test fails on any).
- Negative and boundary probes (EndpointProbeTests): **1667 requests**. Pass 1663, observed-by-design 4, FAIL 0.
- HTTP 5xx or connection error across all probes: **0**.

### Probes per category

| Probe | Requests | What it checks |
|---|---|---|
| garbage-token | 292 | invalid bearer token must be 401 |
| baseline | 149 | valid-shaped GET as Admin (required query values filled), median of 3, status and time recorded |
| path-wrong-type | 119 | non-numeric id in the route, must not succeed |
| path-missing-record | 119 | id that does not exist, writes must not succeed |
| path-negative-id | 119 | negative id, writes must not succeed |
| body-malformed-json | 115 | broken JSON, must be rejected (not 2xx) |
| body-empty-object | 115 | {} body, must not succeed on a non-existent id |
| body-wrong-types | 115 | fields with wrong JSON types, must not succeed where a body is required |
| body-null | 115 | null body, must not succeed where a body is required |
| body-huge-string | 115 | 200,000-character string in a body, must not 5xx |
| query-wrong-type | 98 | every query parameter set to a value of the wrong type, must not 5xx |
| query-boundary-low | 98 | min/zero/negative/old-date values, must not 5xx |
| query-boundary-high-or-injection | 98 | max values, 5000-char strings and an SQL-injection-looking string, must not 5xx |

### Status codes returned (all probes)

| Status | Count |
|---|---|
| 200 | 101 |
| 400 | 961 |
| 401 | 292 |
| 403 | 6 |
| 404 | 303 |
| 409 | 4 |

### Valid GET baseline (149 GET endpoints, Admin, seeded company)

| Status | Count | Meaning |
|---|---|---|
| 200 | 84 | returned data |
| 400 | 28 | needs a precondition or parameter the generic probe cannot know (fiscal year, filter, setup) |
| 403 | 1 | Admin is refused (see matrix) |
| 404 | 36 | id 1 does not exist for that entity in the seed |

## Observed (reviewed by hand, not counted as crashes)

- `PUT /api/v1/AuditLogs/retention` [body-wrong-types] -> 200. RetentionDays is nullable and null means retention off, so a body without it is read as 'off' and returns 200. Product decision whether a missing field should be rejected.
- `PUT /api/v1/Theme/me` [body-wrong-types] -> 200. All ThemeRequest fields are optional, so a body with unknown fields is accepted and returns 200.
- `DELETE /api/v1/Ai/history/{id}` [path-missing-record] -> 200. Delete is idempotent and scoped to the caller's own rows: a missing id returns 200 with nothing deleted.
- `DELETE /api/v1/Ai/history/{id}` [path-negative-id] -> 200. Same idempotent delete: a negative id matches nothing and returns 200.

## What is NOT proven by these runs

- Business correctness of write endpoints over HTTP, beyond the 5 master-data resources in EntityLifecycleHttpTests (ItemsCategories, Stores, Drivers, Containers, Cashboxes), BusinessPartners and the purchase/sale invoice flow in InvoiceHttpTests (no invoice update, no returns) and the receipt/payment flow in CashVoucherHttpTests (no bulk, no transfers, no employee or driver vouchers). Payroll has no HTTP flow test yet, and stock transfers are covered only for a transfer dated in the current fiscal year. All other POST/PUT/DELETE with valid data are covered by the service-level tests (about 1,500 xUnit tests), by PartnerLifecycleHttpTests, AiEntityHttpTests, StockReportVerificationTests, and by the SQL-checked report tests (KPIs, cash flow, trial balance, income statement, financial position, profitability). The generic probes only prove rejection of bad input and no crash.
- SQL Server behaviour (SQLite is used here), real data volumes beyond the opt-in 3,000-invoice volume test, concurrency, and the live Windows/Docker install.
- File upload and download endpoints are exercised only with bad input here; a successful upload or download is not part of this run.
- Company isolation over HTTP is proven for ItemsCategories only (get, list, update, delete from company 2 on a company 1 record). Other resources rely on service tests.
- Database-failure and unexpected-exception paths: not injected. We only know the endpoints never returned 5xx for the inputs above.
- Security tests beyond auth, role and malformed input (no penetration testing, no fuzzing campaign). See docs/SECURITY-REVIEW.md for the code review.


## Entity lifecycle over HTTP (EntityLifecycleHttpTests, 6 tests, all pass)

Resources: ItemsCategories, Stores, Drivers, Containers, Cashboxes (create 201, read, list search, update persists, validation 400 and failed update leaves the record unchanged, role denial 403, anonymous 401, delete, then 404). Invoices (InvoiceHttpTests, 1 test, passes): purchase 10 at 5 gives total 50, stock 10 and partner balance +50; a second purchase 10 at 7 gives moving average cost 6 and stock 20; a sale of 4 at 10 with a 5 discount gives subtotal 40, total 35, cost 24, stock 16 and partner balance -35; 6 bad requests (zero quantity, negative price, unknown item/store/partner, discount above subtotal) are refused with 400/404 and change neither the invoice count nor the balance; cashier delete is 403; delete without rowVersion is 400 and the invoice stays; delete with it removes the invoice and its effect on the partner balance. Cash vouchers (CashVoucherHttpTests, 1 test, passes): a new receipt of 200 is a draft with no balance change; the full PUT posts it and the cashbox and the partner statement both rise by 200; a supplier payment of 50 lowers both by 50; zero, negative, unknown-cashbox, unknown-direction and bad-date creates are refused (400/403) and nothing is stored; posting with an unknown partner is 404 and changes nothing; Sales and Cashier roles get 403, anonymous 401; deleting the posted receipt takes the 200 back from both balances. Stock transfers (StockTransferHttpTests, 1 test, passes): after a purchase of 10, a transfer of 4 between two stores lowers the source by 4, raises the destination by 4, carries the unit cost 5 (total cost 20 on both sides) and adds one transfer; same store, zero, negative, more-than-stock (409), unknown item and unknown destination (404) are refused and change nothing; Sales and Cashier roles 403; delete (204) puts both stocks back. Cross-company: a company 1 category is 404 for get, update and delete from company 2 and absent from its list. Duplicate-name behaviour differs per resource, see API_BUG_REPORT.md.


## Inventory counts over HTTP (InventoryCountHttpTests, 1 test, passes)

Purchase 10 at 5, create a count (snapshot system quantity 10), reject a negative quantity and a line set that does not match the snapshot (400), count 8 gives difference -2 with stock still 10, reconcile without rowVersion is refused (400), reconcile with rowVersion returns 200, creates a decrease adjustment and stock becomes 8, a second reconcile and an edit after reconcile give 409 with stock unchanged, Sales and Cashier get 403, bad store and bad date are rejected. Note: every item in the snapshot needs a physical quantity before reconcile (by design, error InventoryCounts.PhysicalQuantitiesRequired). Synthetic data, SQLite, dev machine.
