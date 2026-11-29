# API performance report

Measured in-process over HTTP on the dev machine, SQLite, seeded with 100 items. Times exclude the network. Treat them as relative signals for finding slow endpoints, not production numbers.

- Valid GET baseline (149 endpoints, median of 3 each): p50 3.7 ms, p95 11.0 ms, max 22.9 ms.
- All 1667 probe requests: p50 2.2 ms, p95 14.1 ms, max 63.3 ms.
- Endpoints over 500 ms: none

## Slowest 15 GET endpoints

| Endpoint | Status | ms (median) | Note |
|---|---|---|---|
| GET `/api/v1/Invoices` | 200 | 22.9 | min 19.3 max 315.4 ms |
| GET `/api/v1/Dashboard` | 200 | 21 | min 19.2 max 287.1 ms |
| GET `/api/v1/Kpis` | 200 | 16.8 | min 16.7 max 26.7 ms |
| GET `/api/v1/CashVouchers` | 200 | 15 | min 14.4 max 139.7 ms |
| GET `/api/v1/PartnerOpeningBalances` | 200 | 12 | min 7.5 max 103.3 ms |
| GET `/api/v1/AccountingReadiness` | 400 | 11.2 | min 5.2 max 54.7 ms |
| GET `/api/v1/Cashboxes` | 200 | 11.1 | min 10.6 max 59.0 ms |
| GET `/api/v1/BusinessPartners` | 200 | 11 | min 8.6 max 71.7 ms |
| GET `/api/v1/Ai/history` | 200 | 10.2 | min 4.5 max 21.5 ms |
| GET `/api/v1/Invoices/{id}` | 404 | 10.2 | min 7.6 max 228.3 ms |
| GET `/api/v1/Employees/GetAll` | 200 | 9.9 | min 9.0 max 135.5 ms |
| GET `/api/v1/StockOpeningBalances` | 200 | 8.8 | min 8.4 max 103.2 ms |
| GET `/api/v1/CashVouchers/handover-report` | 200 | 8.4 | min 8.1 max 50.1 ms |
| GET `/api/v1/Accounts` | 200 | 8.3 | min 6.7 max 84.0 ms |
| GET `/api/v1/Analytics/overview` | 200 | 8.3 | min 8.3 max 76.2 ms |

## Larger-volume results from earlier opt-in runs (same machine, SQLite)

- Volume seed with 3,225 invoices (`ERP_VOLUME_INVOICES=3000`): KPI endpoint 0.55 s, net sales and purchases equal an independent SQL sum.
- InventoryCountService (commit 270cb12): add, update and reconcile of a count at 100 items went from about 10 s to 0.04-0.23 s after removing a per-row reload. The whole volume seed went from 64 s to 16 s.

## N+1 and slow-query status

- Found and fixed: inventory count response (per-row queries). Measured before and after, see above.
- Not done: query-count instrumentation on every endpoint, SQL Server execution plans, load or concurrency tests. These need a SQL Server test instance.