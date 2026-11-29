# Automated tests

Backend tests live in `backend/tests/MiniErp.Tests` (xUnit). Build: `dotnet build tests/MiniErp.Tests`, then `dotnet test --no-build --filter ...`.

| Test | What it covers |
|---|---|
| Http/EndpointMatrixTests | Every endpoint x anonymous/Admin/Accountant/User/Cashier. Writes `docs/endpoint-coverage.md` when `ENDPOINT_MATRIX_OUT` is set. |
| Http/EndpointProbeTests | 13 negative/boundary probe types on every endpoint, timing, inventory. Writes JSON when `QA_PROBE_OUT` is set. |
| Http/EntityLifecycleHttpTests | Over HTTP: create, read, list, update, duplicate name, validation (empty and 1000-char name), role denial, unauthenticated, delete, gone-after-delete, for ItemsCategories, Stores, Drivers, Containers, Cashboxes. Plus a cross-company check: a company 1 record is 404 (get, update, delete) and absent from the list when seen from company 2. |
| Http/InvoiceHttpTests | Purchase and sale over HTTP: totals, moving-average cost, stock after, partner statement balance, bad inputs change nothing, delete restores the balance. |
| Http/CashVoucherHttpTests | Receipt and payment over HTTP: draft then post, cashbox and partner balance effects, bad inputs change nothing, roles, delete restores balances. |
| Http/InventoryCountHttpTests | Count, reconcile over HTTP: snapshot, difference, stock adjusted 10 to 8, double reconcile 409, roles, bad input. |
| Http/StockTransferHttpTests | Transfer between stores over HTTP: quantities, carried cost, bad inputs change nothing, roles, delete restores stock. |
| Http/PartnerLifecycleHttpTests, AiEntityHttpTests, StockReportVerificationTests, ApiSmokeTests | Real HTTP success and failure flows for those areas. |
| Kpis/* | KPIs, cash flow, trial balance, income statement, financial position, profitability checked against independent SQL. |
| Other folders | About 1,500 service-level tests (accounting, inventory, payroll, partners, security, company isolation). |

Regenerate the reports after a run:

    QA_PROBE_OUT=QA/Automated_Tests/probe-results.json dotnet test --no-build --filter FullyQualifiedName~EndpointProbeTests
    python3 QA/Automated_Tests/gen_qa.py

`ERP_API.postman_collection.json` lists every endpoint with `{{baseUrl}}` and `{{token}}` variables. Bodies are empty placeholders, not tested examples.
