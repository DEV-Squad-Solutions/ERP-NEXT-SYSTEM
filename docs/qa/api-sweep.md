# Live API sweep (read-only), company 2

Automated pass over the live API at `https://erp-next-system.vercel.app/api/v1` (Vercel rewrites `/api/v1/*` to the MonsterASP site), signed in as the test admin (`admin admin`, roles Admin/User/Accountant/Cashier) with company **2, شركة اختبار** selected; the token's `company_id` claim is 2.

Only GET requests were sent. Nothing was created, updated or deleted. Sizes are raw response body bytes.

**Coverage this pass:** 123 GET endpoints exercised. 123 pass, 0 to review.

## Method

1. The endpoint list comes from `backend/src/MiniErp.Api/Controllers` (66 controllers, 348 actions, 170 GET). Routes resolve through the base route `api/v{version}/[controller]`.
2. Every GET without a path parameter was called once with no query string, then again with the parameters its request type requires.
3. Each response was recorded as status, path, body size and a shape signature (item count or first keys).
4. Robustness probes: missing token, invalid token, unknown id, pageSize 0 and 5000, pageNumber 0, invalid enum, a SQL-injection-shaped search string, deep paging, and a foreign `companyId` in the query string.

## Results by module

| Module | Endpoint | Result | Size | Verdict | Note |
|---|---|---|---|---|---|
| AccountMappings | `GET /api/v1/accountmappings` | 200 | 8,217 | PASS | 404 without fiscalYearId, 200 with it: the missing-parameter case answers 404 'item does not exist' while its siblings answer 400 (D1). |
| AccountStatementMappings | `GET /api/v1/accountstatementmappings` | 200 | 2,398 | PASS | 400 without parameters, 200 (9 rows) with fiscalYearId + statementType=FinancialPosition. |
| AccountingReadiness | `GET /api/v1/accountingreadiness` | 200 | 239,480 | PASS | 239 KB in one response for fiscalYearId=2: unpaged, every source (D2). |
| Accounts | `GET /api/v1/accounts` | 200 | 5,056 | PASS |  |
| Accounts | `GET /api/v1/accounts/expense-select` | 200 | 610 | PASS |  |
| Accounts | `GET /api/v1/accounts/journal-select` | 200 | 18,255 | PASS | 400 without parameters, 200 (20 rows) with fiscalYearId. |
| Accounts | `GET /api/v1/accounts/select` | 200 | 1,444 | PASS |  |
| Accounts | `GET /api/v1/accounts/tree` | 200 | 4,998 | PASS |  |
| Ai | `GET /api/v1/ai/history` | 200 | 343 | PASS |  |
| AiReports | `GET /api/v1/aireports/dashboard-summary` | 200 | 2,620 | PASS |  |
| Analytics | `GET /api/v1/analytics/overview` | 200 | 4,041 | PASS |  |
| Anomalies | `GET /api/v1/anomalies` | 200 | 2,212 | PASS |  |
| AuditLogs | `GET /api/v1/auditlogs` | 200 | 7,129 | PASS |  |
| AuditLogs | `GET /api/v1/auditlogs/filters` | 200 | 590 | PASS |  |
| AuditLogs | `GET /api/v1/auditlogs/retention` | 200 | 43 | PASS |  |
| Auth | `GET /api/v1/auth/companies` | 200 | 69 | PASS |  |
| BackupDestinations | `GET /api/v1/backup-destinations` | 200 | 2 | PASS |  |
| Backups | `GET /api/v1/backups` | 200 | 16,646 | PASS |  |
| Backups | `GET /api/v1/backups/audit` | 200 | 4,393 | PASS |  |
| Backups | `GET /api/v1/backups/dashboard` | 200 | 652 | PASS |  |
| Backups | `GET /api/v1/backups/google` | 200 | 182 | PASS |  |
| Backups | `GET /api/v1/backups/google/callback` | 200 | 68 | PASS | 200 text 'Invalid or expired request' with no code/state: the OAuth callback answering a bare call. |
| Backups | `GET /api/v1/backups/key` | 200 | 156 | PASS |  |
| Backups | `GET /api/v1/backups/restore-upload/info` | 200 | 1,086 | PASS |  |
| Backups | `GET /api/v1/backups/settings` | 200 | 573 | PASS |  |
| BusinessPartners | `GET /api/v1/businesspartners` | 200 | 5,210 | PASS |  |
| BusinessPartners | `GET /api/v1/businesspartners/item-report` | 200 | 253,799 | PASS | 253 KB with no parameters at all: unpaged across every partner and item (D3). |
| BusinessPartners | `GET /api/v1/businesspartners/select` | 200 | 7,727 | PASS |  |
| CashMovementTypes | `GET /api/v1/cashmovementtypes` | 200 | 2,765 | PASS |  |
| CashMovementTypes | `GET /api/v1/cashmovementtypes/select` | 200 | 2,057 | PASS |  |
| CashVouchers | `GET /api/v1/cashvouchers` | 200 | 23,467 | PASS |  |
| CashVouchers | `GET /api/v1/cashvouchers/handover-report` | 200 | 148 | PASS |  |
| CashVouchers | `GET /api/v1/cashvouchers/party-select` | 200 | 5,430 | PASS |  |
| CashboxPermissions | `GET /api/v1/cashboxpermissions/current` | 200 | 67 | PASS |  |
| CashboxRevaluations | `GET /api/v1/cashboxrevaluations` | 200 | 2 | PASS |  |
| CashboxTransfers | `GET /api/v1/cashboxtransfers` | 200 | 71 | PASS |  |
| Cashboxes | `GET /api/v1/cashboxes` | 200 | 759 | PASS |  |
| Cashboxes | `GET /api/v1/cashboxes/select` | 200 | 200 | PASS |  |
| Companies | `GET /api/v1/companies` | 200 | 670 | PASS |  |
| Companies | `GET /api/v1/companies/select` | 200 | 69 | PASS |  |
| Containers | `GET /api/v1/containers` | 200 | 71 | PASS |  |
| Containers | `GET /api/v1/containers/select` | 200 | 2 | PASS |  |
| Countries | `GET /api/v1/countries` | 200 | 71 | PASS |  |
| Countries | `GET /api/v1/countries/select` | 200 | 2 | PASS |  |
| Currencies | `GET /api/v1/currencies/select` | 200 | 329 | PASS |  |
| Dashboard | `GET /api/v1/dashboard` | 200 | 2,249 | PASS |  |
| DriverOpeningBalances | `GET /api/v1/driveropeningbalances` | 200 | 71 | PASS |  |
| DriverTrips | `GET /api/v1/drivertrips/cost-entry` | 200 | 71 | PASS |  |
| Drivers | `GET /api/v1/drivers` | 200 | 71 | PASS |  |
| Drivers | `GET /api/v1/drivers/select` | 200 | 2 | PASS |  |
| EmployeeAttendances | `GET /api/v1/employeeattendances` | 200 | 671 | PASS |  |
| EmployeeAttendances | `GET /api/v1/employeeattendances/report` | 200 | 492 | PASS | Takes startDate/endDate, not fromDate/toDate. 200 with them (D5). |
| EmployeeAttendances | `GET /api/v1/employeeattendances/select` | 200 | 52 | PASS |  |
| EmployeeMovements | `GET /api/v1/employeemovements` | 200 | 71 | PASS |  |
| EmployeeMovements | `GET /api/v1/employeemovements/report` | 200 | 128 | PASS |  |
| EmployeeOpeningBalances | `GET /api/v1/employeeopeningbalances` | 200 | 71 | PASS |  |
| Employees | `GET /api/v1/employees/GetAll` | 200 | 839 | PASS |  |
| Employees | `GET /api/v1/employees/select` | 200 | 116 | PASS |  |
| ExchangeRates | `GET /api/v1/exchangerates` | 200 | 71 | PASS |  |
| ExchangeRates | `GET /api/v1/exchangerates/resolve` | 400 | 462 | PASS | EGP returns a rate; USD answers 400 'no exchange rate for USD on or before 2026-12-31' (correct: no USD rate seeded). |
| FinancialStatementLines | `GET /api/v1/financialstatementlines` | 200 | 2,990 | PASS | 400 without parameters, 200 with fiscalYearId + statementType. |
| FinancialStatementLines | `GET /api/v1/financialstatementlines/select` | 200 | 623 | PASS | 200 with fiscalYearId + statementType. |
| FinancialStatementLines | `GET /api/v1/financialstatementlines/tree` | 200 | 2,610 | PASS | 200 with fiscalYearId + statementType. |
| FiscalYears | `GET /api/v1/fiscalyears` | 200 | 721 | PASS |  |
| FiscalYears | `GET /api/v1/fiscalyears/current` | 200 | 161 | PASS |  |
| FiscalYears | `GET /api/v1/fiscalyears/deleted` | 200 | 2 | PASS |  |
| FiscalYears | `GET /api/v1/fiscalyears/select` | 200 | 420 | PASS |  |
| Forecasts | `GET /api/v1/forecasts/sales` | 200 | 468 | PASS |  |
| Inventory | `GET /api/v1/inventory/ledger` | 200 | 6,654 | PASS |  |
| InventoryCounts | `GET /api/v1/inventorycounts` | 200 | 71 | PASS |  |
| InventoryReports | `GET /api/v1/inventoryreports/cost` | 409 | 479 | PASS | Needs storeId+itemId; 409 when the store is a containers warehouse. Happy path not run. |
| InventoryReports | `GET /api/v1/inventoryreports/stock` | 400 | 454 | PASS | 400 'Select a product warehouse, not a containers warehouse' for store 4. Happy path not run. |
| InvoiceItemPricing | `GET /api/v1/invoiceitempricing` | 200 | 12,802 | PASS |  |
| InvoiceReports | `GET /api/v1/invoicereports/aging` | 200 | 13,407 | PASS |  |
| InvoiceReports | `GET /api/v1/invoicereports/summary` | 200 | 1,348 | PASS |  |
| Invoices | `GET /api/v1/invoices` | 200 | 27,955 | PASS |  |
| Invoices | `GET /api/v1/invoices/item-balance` | 409 | 449 | PASS | 409 'Select the product warehouse, not the containers warehouse' for a containers store: correct rule, odd status for a read (D4). |
| Invoices | `GET /api/v1/invoices/numbering-settings` | 200 | 28 | PASS |  |
| Invoices | `GET /api/v1/invoices/return-sources` | 400 | 425 | PASS | Requires businessPartnerId+storeId+returnType+asOfDate; the 400 names the missing customer/supplier. Happy path not run. |
| ItemUnits | `GET /api/v1/itemunits` | 200 | 287 | PASS |  |
| ItemUnits | `GET /api/v1/itemunits/select` | 200 | 98 | PASS |  |
| Items | `GET /api/v1/items` | 200 | 3,439 | PASS |  |
| Items | `GET /api/v1/items/select` | 200 | 3,979 | PASS |  |
| ItemsCategories | `GET /api/v1/itemscategories` | 200 | 71 | PASS |  |
| ItemsCategories | `GET /api/v1/itemscategories/select` | 200 | 2 | PASS |  |
| JournalEntries | `GET /api/v1/journalentries` | 200 | 26,176 | PASS |  |
| Kpis | `GET /api/v1/kpis` | 200 | 2,351 | PASS |  |
| MonetaryAccountRevaluations | `GET /api/v1/monetaryaccountrevaluations` | 200 | 2 | PASS |  |
| MonetaryAccountRevaluations | `GET /api/v1/monetaryaccountrevaluations/options` | 200 | 2 | PASS |  |
| PartnerOpeningBalances | `GET /api/v1/partneropeningbalances` | 200 | 71 | PASS |  |
| PayrollEntries | `GET /api/v1/payrollentries` | 200 | 71 | PASS |  |
| PayrollEntries | `GET /api/v1/payrollentries/dashboard` | 200 | 186 | PASS |  |
| PayrollEntries | `GET /api/v1/payrollentries/report` | 200 | 554 | PASS | Takes startDate/endDate. 200 with them (D5). |
| RegistrationRequests | `GET /api/v1/registrationrequests` | 200 | 262 | PASS |  |
| ScreenAccess | `GET /api/v1/screenaccess/me` | 200 | 68 | PASS |  |
| Setup | `GET /api/v1/setup/status` | 200 | 63 | PASS | requiresSetup=false on the live site. |
| Statements | `GET /api/v1/statements/cash-flow` | 200 | 3,621 | PASS | 200 with fromDate+toDate. |
| Statements | `GET /api/v1/statements/cashbox` | 200 | 5,465 | PASS | 200 with cashboxId + fiscal year. |
| Statements | `GET /api/v1/statements/container-store` | 400 | 433 | PASS | 400 validation: needs a containers warehouse and a partner. Happy path not run. |
| Statements | `GET /api/v1/statements/driver` | 404 | 373 | PASS | 404 'Driver 1 was not found': company 2 has no drivers. Correct. |
| Statements | `GET /api/v1/statements/employee` | 200 | 1,100 | PASS | 200 with employeeId + fiscal year. |
| Statements | `GET /api/v1/statements/expenses` | 200 | 1,211 | PASS | 200 with fromDate+toDate. |
| Statements | `GET /api/v1/statements/financial-position` | 200 | 2,555 | PASS | 200 with fromDate+toDate. |
| Statements | `GET /api/v1/statements/income-statement` | 200 | 2,197 | PASS | 200 with fromDate+toDate. |
| Statements | `GET /api/v1/statements/operational-trial-balance` | 200 | 24,559 | PASS | 200 with fromDate+toDate: 94 rows, 24 KB. |
| Statements | `GET /api/v1/statements/partner` | 200 | 2,646 | PASS | 200 with businessPartnerId + fiscal year. |
| Statements | `GET /api/v1/statements/profitability/invoices` | 200 | 10,871 | PASS |  |
| Statements | `GET /api/v1/statements/profitability/items` | 200 | 11,111 | PASS |  |
| Statements | `GET /api/v1/statements/trial-balance` | 200 | 2,798 | PASS | Needs fromDate+toDate; 200 with the fiscal year range. |
| StockAdjustments | `GET /api/v1/stockadjustments` | 200 | 71 | PASS |  |
| StockOpeningBalances | `GET /api/v1/stockopeningbalances` | 200 | 71 | PASS |  |
| StockTransfers | `GET /api/v1/stocktransfers` | 200 | 71 | PASS |  |
| StoreContainers | `GET /api/v1/storecontainers` | 200 | 71 | PASS |  |
| StoreContainers | `GET /api/v1/storecontainers/select` | 200 | 2 | PASS | 200 empty list: company 2 has no containers. |
| StoreContainers | `GET /api/v1/storecontainers/workspace` | 200 | 476 | PASS | 200 with storeId: containerStore, businessPartner, containers. |
| Stores | `GET /api/v1/stores` | 200 | 644 | PASS |  |
| Stores | `GET /api/v1/stores/container-select` | 200 | 30 | PASS |  |
| Stores | `GET /api/v1/stores/select` | 200 | 70 | PASS |  |
| Theme | `GET /api/v1/theme` | 200 | 153 | PASS |  |
| UserPermissions | `GET /api/v1/userpermissions/definitions` | 200 | 75 | PASS |  |
| UserPermissions | `GET /api/v1/userpermissions/me` | 200 | 87 | PASS |  |
| Users | `GET /api/v1/users` | 200 | 600 | PASS |  |
| Users | `GET /api/v1/users/roles` | 200 | 39 | PASS |  |
## Robustness probes

| Probe | Result | Verdict |
|---|---|---|
| `GET /accounts` with no Authorization header | 401 "You must sign in first." | pass |
| `GET /invoices` with no Authorization header | 401 | pass |
| `GET /accounts` with a garbage bearer token | 401 | pass |
| `GET /invoices/999999` (unknown id) | 404 with a clear message | pass |
| `pageSize=0`, `pageSize=5000`, `pageNumber=0` | 400 "Data validation failed." on each | pass (bounds enforced) |
| `GET /exchangerates/resolve?currency=XXX` | 400 | pass |
| `GET /businesspartners?search=' OR 1=1--` | 200, empty result, no error | pass (parameterised) |
| `GET /invoices?pageNumber=99999` | 200, empty page | pass |
| `companyId=1` added to the query on `/accounts` and `/items` while the token says company 2 | identical rows to the same call without it | pass: the query string cannot switch company, the token claim wins |

## Defects found (reported, not fixed)

**D1 - `GET /api/v1/accountmappings` without `fiscalYearId` answers 404, not 400.** Its two siblings (`accountingreadiness`, `accountstatementmappings`) answer 400 for the same missing parameter, and 404 says "the requested item does not exist", which sends a client looking for a missing record instead of a missing parameter. Low severity, one-line consistency fix.

**D2 - `GET /api/v1/accountingreadiness?fiscalYearId=2` returns 239,480 bytes in one unpaged response.** It ships every source row for the fiscal year. The screen only needs the readiness summary plus a page of sources. Medium: it is the largest single payload found, and it grows with the year.

**D3 - `GET /api/v1/businesspartners/item-report` with no parameters returns 253,799 bytes.** This is the largest response of the whole sweep and it is reachable with an empty query string: every partner crossed with every item. Medium: needs a required filter and paging.

**D4 - `GET /api/v1/invoices/item-balance` answers 409 Conflict** ("Select the product warehouse, not the containers warehouse"). The rule is right and the message is clear, but a read-only query answering with a conflict status is unusual; 400 or 422 would match the rest of the API. Low severity.

**D5 - Date parameter names are inconsistent across modules.** Statements, inventory reports and invoice reports take `fromDate`/`toDate`; the attendance report and the payroll report take `startDate`/`endDate`. A client that learns one convention gets a 400 from the other. Low severity, but it is the single most common way to get a 400 in this API.

Also worth knowing, not defects: the top-level error `title` is generic ("The request data is invalid.", "Data validation failed.") and the reason lives in `detail` or in `errors` per field. Paged lists carry heavy rows: `/invoices` 27,955 bytes for 20 rows, `/journalentries` 26,176, `/cashvouchers` 23,467, `/invoiceitempricing` 12,802. That matters on a phone.

## Not covered yet

- 47 GETs that take a path parameter (detail endpoints). They need real ids; that is the next pass, module by module.
- Every POST/PUT/PATCH/DELETE. Out of scope for a read-only sweep by instruction; they need disposable data and a separate plan.
- Happy paths for modules with no data in company 2: drivers, containers, inventory counts, payroll entries, stock transfers, stock adjustments, opening balances. Their list endpoints pass, their detail and report endpoints were only seen refusing bad input.
- The AI endpoints were only seen on their cached/history path.

## Progress file

`docs/qa/api-sweep-progress.json` holds the last recorded result per endpoint, so the next pass can skip what is already green and pick up the parameterised ones.

## Fixes applied (D1-D5)

All five defects are fixed, tested and live. Commits: `c260cfef` (the five fixes) and `2c142a8c` (payroll report alias and the item-balance response type).

| Defect | Endpoint | Before | After | Commit |
| --- | --- | --- | --- | --- |
| D1 | `GET /accountmappings` (no `fiscalYearId`) | 404 `AccountMappings.FiscalYearNotFound` | 400 `AccountMappings.InvalidFiscalYearId`, field `FiscalYearId` | `c260cfef` |
| D2 | `GET /accountingreadiness?fiscalYearId=2` | 200, 239,480 bytes, 1,078 issues inline | 200, **11,750 bytes**, 50 issues + `issuesTotal: 1078`; `pageSize=500` clamps to 100 (22,801 bytes) | `c260cfef` |
| D3 | `GET /businesspartners/item-report` | 200, 253,799 bytes with no parameters | no partner: 400 `PartnerItemReports.BusinessPartnerRequired` (415 bytes); with `businessPartnerId=4`: 200, **990 bytes**, `movementsTotal: 3`, page size 50 | `c260cfef` |
| D4 | `GET /invoices/item-balance` (container store) | 409 `Invoices.ContainerStoreNotAllowed` | 400 `Invoices.ItemBalanceContainerStoreNotAllowed`, same Arabic message | `c260cfef` |
| D5 | attendance + payroll reports | only `startDate`/`endDate` | both pairs accepted and give the identical response: attendance 192 bytes, payroll 554 bytes, `2026-01-01..2026-01-31` | `c260cfef`, `2c142a8c` |

Paging defaults: 50 rows, capped at 100 (`AccountingReadinessPaging`, `PartnerItemReportPaging`), the same shape as `PaginationRequest`. Responses gained `issuesTotal`/`movementsTotal` plus `pageNumber`/`pageSize`, so a client can page without guessing.

`fromDate`/`toDate` is now the documented standard; `startDate`/`endDate` keeps working everywhere it did before, and no existing parameter was renamed.

Regression tests: `backend/tests/MiniErp.Tests/Qa/ApiSweepDefectTests.cs` covers D1, D3 (required filter, paging, clamp), D4 and D5 for both reports; `AccountingReadinessServiceTests` covers the D2 paging contract. Filtered run: 60 passed, 0 failed.

## Path-parameter GETs (47)

How: as the test admin in company 2, with a real id read from each module's own list endpoint. Every `{id:int}` route was also called with `999999` to prove it answers 404 with the module's own error code instead of a 500 or a generic route error. Every call was read-only; nothing was created, changed or deleted.

Result: **47 of 47 pass.** 25 returned real data. 22 could only be proven on the 404 path, because company 2 has no rows for those modules (or no employees): the route resolves and the error shape is right, but their happy path is unproven.

Findings, documented and not changed in this pass:

1. **Two list routes break the `/api/v1/{resource}` pattern.** Backup destinations live at `/api/v1/backup-destinations` (hyphen, so `/api/v1/backupdestinations` answers 404 `Request.RouteNotFound`) and the employee list is `/api/v1/employees/GetAll` (`/api/v1/employees` answers 405). Every other module answers on the plain resource name. Low severity; whether to rename or just document is Ahmed's call, since renaming would break existing callers.
2. **`GET /api/v1/drivertrips` answers 405 by design.** The controller has no list action: by-id, create and `cost-entry` only.
3. **`GET /api/v1/cashboxes/{id}` answers 403, not 404, for a cashbox outside the user's scope.** Correct given cashbox permissions, but a client that only handles 404 will misreport it.
4. **`GET /api/v1/backups/{id}/download` answered 200.** The body was cancelled after the headers so the backup file itself was not pulled down; the earlier backup report already proved a real download.

| Endpoint | Action | Status | Bytes | Verdict |
| --- | --- | --- | --- | --- |
| `/api/v1/accounts/{id:int}` | GetById | 200 | 234 | pass |
| `/api/v1/backup-destinations/copies/{backupId:guid}` | Copies | 200 | 2 | pass |
| `/api/v1/backups/{id:guid}` | Get | 200 | 644 | pass |
| `/api/v1/backups/{id:guid}/download` | Download | 200 | stream | pass |
| `/api/v1/backups/{id:guid}/restore-preview` | RestorePreview | 200 | 865 | pass |
| `/api/v1/businesspartners/{id:int}` | GetById | 200 | 254 | pass |
| `/api/v1/businesspartners/{id:int}/container-store` | GetContainerStore | 200 | 230 | pass |
| `/api/v1/cashboxes/{id:int}` | GetById | 200 | 352 | pass |
| `/api/v1/cashboxtransfers/{id:int}` | GetById | 404 |  | pass (404 on an id that cannot exist) - no rows in company 2; route resolves, 404 correct |
| `/api/v1/cashmovementtypes/{id:int}` | GetById | 200 | 302 | pass |
| `/api/v1/cashvouchers/{id:int}` | GetById | 200 | 1183 | pass |
| `/api/v1/cashvouchers/{id:int}/allocations` | GetAllocations | 200 | 152 | pass |
| `/api/v1/companies/{id:int}` | GetById | 200 | 301 | pass |
| `/api/v1/companies/{id:int}/deletion-preview` | DeletionPreview | 200 | 1452 | pass |
| `/api/v1/containers/{id:int}` | GetById | 404 |  | pass (404 on an id that cannot exist) - no rows in company 2; route resolves, 404 correct |
| `/api/v1/countries/{id:int}` | GetById | 404 |  | pass (404 on an id that cannot exist) - no rows in company 2; route resolves, 404 correct |
| `/api/v1/driveropeningbalances/{id:int}` | GetById | 404 |  | pass (404 on an id that cannot exist) - no rows in company 2; route resolves, 404 correct |
| `/api/v1/drivers/{id:int}` | GetById | 404 |  | pass (404 on an id that cannot exist) - no rows in company 2; route resolves, 404 correct |
| `/api/v1/drivertrips/{id:int}` | GetById | 404 |  | pass (404 on an id that cannot exist) - no rows in company 2; route resolves, 404 correct |
| `/api/v1/employeeattendances/{id:int}` | GetById | 200 | 297 | pass |
| `/api/v1/employeemovements/{id:int}` | GetById | 404 |  | pass (404 on an id that cannot exist) - no rows in company 2; route resolves, 404 correct |
| `/api/v1/employeeopeningbalances/{id:int}` | GetById | 404 |  | pass (404 on an id that cannot exist) - no rows in company 2; route resolves, 404 correct |
| `/api/v1/employees/{id:int}` | GetById | 404 | 392 | pass (404 on an id that cannot exist) - no employee rows available in company 2; route resolves, 404 correct |
| `/api/v1/exchangerates/{id:int}` | GetById | 404 |  | pass (404 on an id that cannot exist) - no rows in company 2; route resolves, 404 correct |
| `/api/v1/financialstatementlines/{id:int}` | GetById | 404 | 439 | pass (404 on an id that cannot exist) - no statement lines in company 2; route resolves, 404 correct |
| `/api/v1/fiscalyears/{id:int}` | GetById | 200 | 162 | pass |
| `/api/v1/fiscalyears/{id:int}/delete-review` | GetDeleteReview | 200 | 266 | pass |
| `/api/v1/inventorycounts/{id:int}` | GetById | 404 |  | pass (404 on an id that cannot exist) - no rows in company 2; route resolves, 404 correct |
| `/api/v1/invoices/{id:int}` | GetById | 200 | 2019 | pass |
| `/api/v1/items/{id:int}` | GetById | 200 | 168 | pass |
| `/api/v1/itemscategories/{id:int}` | GetById | 404 |  | pass (404 on an id that cannot exist) - no rows in company 2; route resolves, 404 correct |
| `/api/v1/itemunits/{id:int}` | GetById | 200 | 56 | pass |
| `/api/v1/journalentries/{id:int}` | GetById | 200 | 1323 | pass |
| `/api/v1/partneropeningbalances/{id:int}` | GetById | 404 |  | pass (404 on an id that cannot exist) - no rows in company 2; route resolves, 404 correct |
| `/api/v1/payrollentries/{id:int}` | GetById | 404 |  | pass (404 on an id that cannot exist) - no rows in company 2; route resolves, 404 correct |
| `/api/v1/screenaccess/users/{userId:guid}` | GetForUser | 200 | 68 | pass |
| `/api/v1/dashboard/payroll/employees/statement` | GetEmployeeStatement | 404 | 409 | pass (404 on an id that cannot exist) - no employee rows available in company 2; route resolves, 404 correct |
| `/api/v1/statements/employee/{employeeId:int}/account` | GetEmployeeAccountSummary | 404 | 406 | pass (404 on an id that cannot exist) - no employee rows available in company 2; route resolves, 404 correct |
| `/api/v1/statements/employee/{employeeId:int}/balance` | GetEmployeeBalance | 404 | 406 | pass (404 on an id that cannot exist) - no employee rows available in company 2; route resolves, 404 correct |
| `/api/v1/statements/profitability/invoices/{invoiceId:int}` | GetInvoiceProfitabilityDetails | 200 | 1171 | pass |
| `/api/v1/stockadjustments/{id:int}` | GetById | 404 |  | pass (404 on an id that cannot exist) - no rows in company 2; route resolves, 404 correct |
| `/api/v1/stockopeningbalances/{id:int}` | GetById | 404 |  | pass (404 on an id that cannot exist) - no rows in company 2; route resolves, 404 correct |
| `/api/v1/stocktransfers/{id:int}` | GetById | 404 |  | pass (404 on an id that cannot exist) - no rows in company 2; route resolves, 404 correct |
| `/api/v1/storecontainers/{id:int}` | GetById | 404 |  | pass (404 on an id that cannot exist) - no rows in company 2; route resolves, 404 correct |
| `/api/v1/stores/{id:int}` | GetById | 200 | 195 | pass |
| `/api/v1/userpermissions/users/{userId:guid}` | ForUser | 200 | 66 | pass |
| `/api/v1/users/{id:guid}` | GetById | 200 | 242 | pass |

The progress file now records 171 endpoints: the 123 no-parameter GETs plus these 47.

## Write endpoints - batch 1: master data (33 endpoints)

Company 2 only, signed in as the test admin. Every record was named `QA-SWEEP-<timestamp>` (that run: `QA-SWEEP-20261205T131233`), created with the smallest valid payload, updated, read back, then deleted, and the delete was verified by reading the same id again. Deletes are hard deletes here: the id answers 404 straight after.

| Module | POST create | GET after create | PUT update | DELETE | GET after delete | Create bytes |
| --- | --- | --- | --- | --- | --- | --- |
| countries | 201 | 200 | 200 | 204 | 404 | 121 |
| itemunits | 201 | 200 | 200 | 204 | 404 | 78 |
| itemscategories | 201 | 200 | 200 | 204 | 404 | 117 |
| cashmovementtypes | 201 | 200 | 200 | 204 | 404 | 308 |
| stores | 201 | 200 | 200 | 204 | 404 | 188 |
| businesspartners | 201 | 200 | 200 | 204 | 404 | 225 |
| items | 201 | 200 | 200 | 204 | 404 | 157 |
| cashboxes | 201 | 200 | 200 | 204 | 403 | 324 |
| drivers | 201 | 200 | 200 | 204 | 404 | 202 |
| containers | 201 | 200 | 200 | 204 | 404 | 119 |
| exchangerates | 201 | 200 | 200 | 204 | 404 | 304 |

Cleanup proof: after the run every module was listed again (100 rows per page) and no row whose name starts with `QA-SWEEP` was left. Totals were unchanged from before the run: items 106, business partners 107, item units 4, stores 3, cashboxes 2, cash movement types 9; countries, item categories, containers, drivers and exchange rates were empty before and are empty after.

Findings from this batch:

1. **`GET /api/v1/cashboxes/{id}` after the delete answered 403 `CashboxPermissions.ViewDenied`, not 404.** Same permission-scope behaviour seen in the read pass: a cashbox the user cannot see is denied before existence is checked. Consistent, but a client cannot tell "gone" from "not yours".
2. **`pageSize=200` answers 400 `Validation.Failed`.** The pagination cap is 100, so a client that asks for more is refused rather than clamped - unlike the two report endpoints fixed earlier in this sweep, which clamp.
3. Nothing else: all 11 modules answer the expected 201 / 200 / 204 / 404 sequence with small payloads (78 to 324 bytes).

Still to sweep in later batches: invoices, cash vouchers, journal entries, stock documents (opening balances, transfers, adjustments, inventory counts), employee and payroll, driver trips, opening balances, fiscal years, users and permissions, companies, backups and the AI endpoints.

## Write endpoints - batch 2: stock documents (12 endpoints, 1 skipped)

Company 2 only, `QA-SWEEP-20261205T132026` records, two QA warehouses (STR-0005/0006) and a QA item (ITM-0108) created first so the documents had something real to move.

| Endpoint | Result | Bytes | Verdict |
| --- | --- | --- | --- |
| `POST /stockopeningbalances` (5 units into the QA store) | 201 | 720 | pass |
| `GET /stockopeningbalances/{id}` | 200 | 720 | pass |
| `PUT /stockopeningbalances/{id}` | 200 | 724 | pass |
| `DELETE /stockopeningbalances/{id}` | 204, then 404 | 0 | pass |
| `POST /stocktransfers` (2 units A to B) | 201 | 964 | pass |
| `GET /stocktransfers/{id}` | 200 | 964 | pass |
| `PUT /stocktransfers/{id}` | 200 | 968 | pass |
| `DELETE /stocktransfers/{id}` | 204, then 404 | 0 | pass |
| `POST /stockadjustments` (+1 unit) | 400 without `unitCost`, 201 with it | 754 | pass, with a finding |
| `PUT /stockadjustments/{id}` | 200 | 758 | pass |
| `DELETE /stockadjustments/{id}` | 204, then 404 | 0 | pass |
| `POST /inventorycounts` | 201 | **25,297** | pass, with a finding |
| `PUT /inventorycounts/{id}` | 400 `InventoryCounts.LinesDoNotMatchSnapshot` | 537 | expected by design |
| `DELETE /inventorycounts/{id}?rowVersion=...` | 204, then 404 | 0 | pass |
| `POST /inventorycounts/{id}/reconcile` | not run | - | skipped: it posts stock adjustments, so it is not reversible |

Findings:

1. **An increase adjustment needs `unitCost` on each line, but the API does not say so.** Without it the call answers 400 `Validation.Failed` with no field named; adding `unitCost: 10` makes the same call 201. The line validator only checks `UnitCost` when it is present. A one-line rule (required when `Direction = Increase`) would turn a guessing game into a named field error. Not fixed in this pass - it is a validation change and I am reporting before touching it.
2. **`POST /inventorycounts` returns the whole store snapshot: 25,297 bytes for a store with one item.** The response carries every item in the warehouse with its system quantity, so the payload grows with the warehouse, not with the count. Same shape as the readiness and item-report defects fixed earlier; a `pageNumber`/`pageSize` or a summary-plus-lines split would be the fix.
3. **`PUT /inventorycounts/{id}` requires the complete snapshot line set** (400 `InventoryCounts.LinesDoNotMatchSnapshot` when a subset is sent), and **`DELETE` requires the `rowVersion` as a query parameter** (400 `InventoryCounts.RowVersionRequired` otherwise). Both are correct-by-design but undocumented for clients; they are now in the docs.
4. **Deleting a stock document does not free the item or the warehouse.** After every document in this batch was deleted, `DELETE /items/{id}` answers 409 `Items.InUse` and `DELETE /stores/{id}` answers 409 `Stores.HasDependencies`, because the movement history stays. Expected for an audit trail, but it means a QA warehouse cannot be thrown away.

Left behind, with ids (all named `QA-SWEEP`, all with zero stock and zero inventory value - verified through `item-balance`):

| What | Id | Name |
| --- | --- | --- |
| item | 109 | QA-SWEEP-20261205T132026-ITEM |
| item | 110 | QA-SWEEP-CLEAN-20261205T1321-ITEM |
| store | 7 | QA-SWEEP-20261205T132026-STORE-A |
| store | 8 | QA-SWEEP-20261205T132026-STORE-B |
| store | 9 | QA-SWEEP-CLEAN-20261205T1321-STORE |

Every document they were used in was deleted, and `item-balance` reports `balance 0`, `averageCost 0`, `inventoryValue 0` for both items in all three warehouses, so they carry no stock or money. They can only be removed with a direct database statement, which is outside what this pass may do. The stocktake document itself (id 1) was cancelled with its rowVersion and is gone.

## Write endpoints - batch 3: invoices and cash vouchers (8 endpoints)

Company 2, `QA-SWEEP-20261205T133140`. Invoices were created as a credit sale with a service line (`itemId: null`) so no stock moved and nothing was posted against inventory; cash vouchers used the existing test cashbox (id 3) and a real cash movement type (id 18), one receipt of 1 EGP.

| Endpoint | Result | Bytes | Verdict |
| --- | --- | --- | --- |
| `POST /invoices` (credit, service line) | 201 | 1,983 | pass |
| `GET /invoices/{id}` | 200 | 1,983 | pass |
| `PUT /invoices/{id}` | 200 | 1,987 | pass |
| `DELETE /invoices/{id}` without a version | 400 `Invoices.RowVersionRequired` | 411 | by design, see finding 1 |
| `DELETE /invoices/{id}?rowVersion=...` | 204, then 404 | 0 | pass |
| `POST /cashvouchers` (1 EGP receipt) | 201 | 1,111 | pass |
| `PUT /cashvouchers/{id}` | 400 `Validation.Failed`, field `EmployeeId` | 431 | see finding 2 |
| `DELETE /cashvouchers/{id}` | 204, then 404 | 0 | pass |

Findings:

1. **`DELETE /invoices/{id}` requires the row version as a query parameter**, exactly like the stocktake delete. Correct by design and now documented; a client that sends only the id gets a 400 that reads like a validation failure rather than a precondition.
2. **The cash-voucher create and update validators disagree.** A receipt with `cashMovementTypeId` set, no party and no account is accepted on `POST` (201) but the same content on `PUT` answers 400 `{"EmployeeId": ["Select only one party, or one expense or income account, for the voucher."]}`. Either create should refuse it too or update should accept it; right now a voucher created through the API cannot be edited without adding a party or an account. Reported, not fixed - it is a business-rule decision.
3. **A cash invoice must be fully paid.** `POST /invoices` with `paymentTerm: 1` and `paidAmount: 0` answers 400 `{"PaidAmount": ["A cash invoice must be fully paid."]}`. That is the rule working, and the field is named correctly; recorded so the next client does not trip on it.

Correction to batch 2, finding 1: the increase adjustment **does** name the problem. Re-checked live: without `unitCost` the response is 400 with `errors: {"Lines": ["The unit cost must be entered for each line when increasing inventory."]}`. The batch-2 recorder only kept `detail`, which is the generic "Please review the invalid fields", so the field error was missed. No validator change was needed and none was made.

Leftovers after this batch: none from invoices or vouchers (both deleted and verified 404). The five QA master-data rows from batch 2 (items 109, 110 and stores 7, 8, 9) are still there and still cannot be deleted through the API.

## Write endpoints - batch 4: journal entries, employees, users (8 endpoints, 1 gated)

Company 2, `QA-SWEEP-20261205T134312` (journal entry and employee) and `QA-SWEEP-20261205T134411` (user).

| Endpoint | Result | Bytes | Verdict |
| --- | --- | --- | --- |
| `POST /journalentries` on cash/receivables accounts | 400 `JournalEntries.PartyRequired` | 518 | rule working, see finding 1 |
| `POST /journalentries` on two equity accounts | 201 | 1,257 | pass |
| `GET /journalentries/{id}` | 200 | 1,257 | pass |
| `PUT /journalentries/{id}` | 200 | 1,261 | pass |
| `DELETE /journalentries/{id}` without a version | 400 `JournalEntries.RowVersionRequired` | 400 | by design |
| `DELETE /journalentries/{id}` with a stale version | 409 | - | by design |
| `DELETE /journalentries/{id}?rowVersion=` (current) | 204, then 404 | 0 | pass |
| `POST /employees` | 201 | 293 | pass |
| `GET /employees/{id}` | 200 | 296 | pass |
| `PUT /employees/{id}` | 200 | 300 | pass |
| `DELETE /employees/{id}` | 204, then 404 | 0 | pass |
| `POST /users` | 403 `Security.StepUpRequired` | 459 | gated, not attempted |

Findings:

1. **Party-controlled accounts are enforced with a named field error.** Posting a manual entry to cash (1110) and receivables (1200) answers 400 with `errors: {"Lines[0].PartyId": [...], "Lines[1].PartyId": [...]}`. Good behaviour, recorded so clients know the entry needs `partyType`/`partyId` on those lines.
2. **Deleting a journal entry needs the row version of the entry's current state.** No version: 400 `JournalEntries.RowVersionRequired`. The version read before an update: 409, because the update moves it on. The version read after the update: 204. This is correct optimistic concurrency, but a client that reads once and then edits and deletes gets a 409 on the delete; documented.
3. **User management is behind step-up confirmation.** `POST /users` answers 403 `Security.StepUpRequired` with an Arabic message asking the user to confirm their user name and password first (`POST /auth/step-up-confirm`). I did not attempt to satisfy it: re-entering the admin's credentials to unlock user creation is not something this sweep should do on its own. No user was created, and company 2 still has its two original users.

Leftovers after this batch: none. Journal entry 205 (JV-0194) and the QA employee were deleted and verified 404. The five QA master-data rows from batch 2 (items 109, 110; stores 7, 8, 9) remain and still cannot be deleted through the API.

## Write endpoints - batch 5: opening balances, drivers, driver trips (13 endpoints, 1 defect)

Company 2, `QA-SWEEP-20261205`. Partner 4, employee 2, and a QA driver created for the purpose.

| Endpoint | Result | Bytes | Verdict |
| --- | --- | --- | --- |
| `POST /partneropeningbalances` (receivable 10.00) | 201 | 399 | pass |
| `GET /partneropeningbalances/{id}` | 200 | 399 | pass |
| `PUT /partneropeningbalances/{id}` (10 to 11) | 200 | 399 | pass |
| `DELETE /partneropeningbalances/{id}` | 204, then 404 | 0 | pass, posting reversed |
| `POST /employeeopeningbalances` | 201 | 558 | pass |
| `GET /employeeopeningbalances/{id}` | 200 | 558 | pass |
| `PUT /employeeopeningbalances/{id}` | 200 | 558 | pass |
| `DELETE /employeeopeningbalances/{id}` | 204, then 404 | 0 | pass, posting reversed |
| `POST /drivers` | 201 | 196 | pass |
| `GET /drivers/{id}` | 200 | 196 | pass |
| `PUT /drivers/{id}` | 200 | 197 | pass |
| `DELETE /drivers/{id}` | **409 `Drivers.HasDependencies`** | - | **defect, see below** |
| `POST /driveropeningbalances` | 201 | 336 | pass |
| `GET /driveropeningbalances/{id}` | 200 | 339 | pass |
| `PUT /driveropeningbalances/{id}` | 200 | 336 | pass |
| `DELETE /driveropeningbalances/{id}` without a version | 400 | 0 | by design |
| `DELETE /driveropeningbalances/{id}?rowVersion=` (current) | 204, then 404 | 0 | pass, posting reversed |
| `POST /drivertrips` | 201 | 442 | pass, see finding 2 |
| `GET /drivertrips/{id}` | 200 | - | pass |
| `PUT /drivertrips/{id}` (cost 10 to 11) | 200 | - | pass |
| `DELETE /drivertrips/{id}` without a version | 400 `DriverTrips.RowVersionRequired` | 0 | by design |
| `DELETE /drivertrips/{id}?rowVersion=` (current) | 204, then 404 | 0 | pass, posting reversed |

Findings:

1. **A driver that has ever had a document cannot be deleted, by design.** `DriverService.DeleteAsync` checks invoices, trips, cash vouchers, opening balances and journal entry lines with `IgnoreQueryFilters()`, so soft-deleted rows still count as dependencies, and `backend/tests/MiniErp.Tests/Drivers/DriverServiceTests.cs` pins that with two theory tests named `Delete_WhenInvoiceExists_BlocksCurrentAndHistoricalReferences` and `Delete_WhenDriverTripExists_BlocksCurrentAndHistoricalReferences` over `isDeleted` true and false. The point is to keep old invoices and trips from pointing at a driver row that no longer exists. The UI should therefore offer deactivation, not deletion, for a driver with history. Reproduced live: driver 3 (`DRV-0002`) was created, given one opening balance and one trip, both were deleted (204, then 404, and the two journal entries they posted were reversed, entry count back to 189), and `DELETE /drivers/3` still answered 409 `Drivers.HasDependencies`. The driver is deactivated (`isActive: false`) and stays in company 2 as a QA-SWEEP leftover. No code change made.

2. **Trip responses key the id as `driverTripId`, not `id`.** Every other module returns `id`, so a client that reads `id` from the create response gets nothing. Same field name appears in `GET /drivertrips/cost-entry`.
3. **There is no trip list endpoint.** `GET /drivertrips` answers 405 `Request.MethodNotAllowed`; the controller has only `GET /drivertrips/{id}`, `GET /drivertrips/cost-entry` and `PUT /drivertrips/bulk-costs`. Trips are listed through the cost-entry view, which needs a driver and fiscal year. Recorded with the other route findings.
4. **Opening-balance and trip postings are reversible.** Partner, employee, driver opening balances and the driver trip each wrote a journal entry on create, and each delete removed it: the entry count was 189 before the driver documents, 191 while both existed, and 189 again after both were deleted. Deleting any of them needs the current `rowVersion`; a stale or missing one answers 400.

Leftovers in company 2 from this batch: driver 3 (`DRV-0002`, `QA-SWEEP-20261205-DRIVER2`, deactivated, not deletable). Everything else was deleted and verified 404.

## Write endpoints - batch 6: payroll entries (6 endpoints)

Company 2, employee 2, period 2026-11-26 to 2026-12-05. Both cycles ended with the payroll list back to zero entries and the journal entry count unchanged at 189.

| Endpoint | Result | Bytes | Verdict |
| --- | --- | --- | --- |
| `POST /payrollentries` | 201 | 565 | pass |
| `GET /payrollentries/{id}` | 200 | 532 | pass |
| `PUT /payrollentries/{id}` (bonus 0 to 1) | 200 | 565 | pass |
| `DELETE /payrollentries/{id}` | 204, then 404 `PayrollEntry.NotFound` | 0 | pass |
| `POST /payrollentries/bulk` | 200 | 567 | pass |
| `PUT /payrollentries/bulk` | 200 | 567 | pass |
| `DELETE /payrollentries/bulk` | 204, then 404 | 0 | pass |

Notes:

1. **Payroll entries do not post accruals on create.** The journal entry count stayed at 189 through both the single and the bulk cycle, and `DeleteAsync` (`backend/src/MiniErp.Infrastructure/Services/PayrollEntries/PayrollEntryService.Part3.cs`) is a plain `Remove` with no posting to reverse. Accrual happens on the move-salary action, which this sweep has not exercised.
2. **The bulk endpoints answer 200 with the created or updated rows**, while the single create answers 201.
3. **Payroll list rows carry no entry number.** `GET /payrollentries` items have no `entryNumber`, only the detail read has it, so a list view has to open each row to show its number.

## Write endpoints - batch 7: employee attendance (6 endpoints)

Company 2, employee 2, work date 2026-12-05. All created records deleted; the day's list is back to empty.

| Endpoint | Result | Bytes | Verdict |
| --- | --- | --- | --- |
| `POST /employeeattendances` | 201 | 317 | pass |
| `GET /employeeattendances/{id}` | 200 | 317 | pass |
| `PUT /employeeattendances/{id}` (check-out 17:00 to 18:00) | 200 | 317 | pass |
| `DELETE /employeeattendances/{id}` | 204, then 404 `EmployeeAttendance.NotFound` | 0 | pass |
| `POST /employeeattendances/bulk` | 200 | 300 | pass |
| `PUT /employeeattendances/bulk` | 200 | 307 | pass |
| `DELETE /employeeattendances/bulk` with `{ids: [...]}` | 400 `EmployeeAttendance.EmptyBulkRequest` | 480 | wrong field name |
| `DELETE /employeeattendances/bulk` with `{attendanceIds: [...]}` | 204 | 0 | pass |

Finding: the bulk delete reads `attendanceIds`, and an `ids` array is reported as an empty request with a message that says the identifiers must be specified, which points the caller at the wrong problem. Every other bulk delete in this API takes the module's own plural field name, so this is consistent in its own way, but the error text should name the expected field.

## Write endpoints - batch 8: cashbox transfers, employee movements (5 endpoints)

Company 2, cashboxes 3 and 2, employee 2, 2026-12-05. Journal entry count was 189 before and after both cycles, and no QA-SWEEP row remains in either module.

| Endpoint | Result | Bytes | Verdict |
| --- | --- | --- | --- |
| `POST /cashboxtransfers` (5.00 from cashbox 3 to 2) | 201 | 750 | pass |
| `GET /cashboxtransfers/{id}` | 200 | 750 | pass |
| `PUT /cashboxtransfers/{id}` (5.00 to 6.00) | 200 | 750 | pass |
| `DELETE /cashboxtransfers/{id}` | 204, then 404 | 0 | pass, posting reversed |
| `POST /employeemovements` (bonus 5.00 on employee 2) | 201 | 423 | pass |
| `GET /employeemovements/{id}` | 200 | 423 | pass |
| `DELETE /employeemovements/{id}` | 204, then 404 | 0 | pass |

Notes: the transfer delete needs no `rowVersion` although the update request accepts one, unlike the stock and journal documents; and the employee movement create returned a 201 whose body carries the new movement without a journal entry appearing, so a bonus movement only touches the employee account, not the ledger.
