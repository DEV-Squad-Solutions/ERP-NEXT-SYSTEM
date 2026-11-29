# API bug report

Source: EndpointMatrixTests, EndpointProbeTests (this run) plus fixes already pushed earlier. Synthetic data, SQLite, dev machine.

## New defects found by this run

None that crash. 1,667 negative and boundary requests across 301 endpoints produced no HTTP 5xx and no dropped connection, and the role matrix has no violations.

## Observed behaviour that needs a product decision (not changed)

| Endpoint | Observation | Why it is not a crash |
|---|---|---|
| PUT `/api/v1/AuditLogs/retention` | A body without `retentionDays` returns 200 and is read as "retention off" (the field is nullable, null means off). | Valid by the current contract. Decide whether a missing field should be rejected. Needs Ahmed. |
| PUT `/api/v1/Theme/me` | A body with unknown or wrong-typed fields returns 200 because every field is optional. | Valid by the current contract. |
| DELETE `/api/v1/Ai/history/{id}` | A non-existent or negative id returns 200 with nothing deleted. | Idempotent delete scoped to the caller's own rows. |

| ItemsCategories, Containers, Stores POST | A second record with the same name is accepted (201). Cashboxes and Drivers refuse it (409). | Inconsistent duplicate rule across master data. Product decision: which of these must be unique per company? |
| Cashboxes GET/DELETE after delete | Returns 403 for Admin instead of 404 for a deleted cashbox (the cashbox access check runs before the lookup). | Harmless but inconsistent with the other resources, which return 404. |
| Cashboxes and ItemsCategories PUT with an old rowVersion | Returned 200 on the SQLite test database. | Not a verdict: SQLite emulates row versions in tests. 409 on a stale version can only be proven on SQL Server. |

| Invoices POST | A second invoice with an existing invoice number is accepted (201). | No uniqueness on the invoice number per company at the API. Product decision: should it be refused? Needs Ahmed. |
| Invoices POST | A sale larger than the stock is accepted (201) and the extra quantity is stored as pending cost (costStatus PartiallyCosted, 980 pending in the test). | Looks deliberate (pending-cost design). Listed so it is a known behaviour, not a surprise. |
| Invoices POST | An empty invoice number is accepted and a number such as INV-2026-0001 is generated. | By design (numbering settings). |
| Invoices DELETE | Needs the rowVersion query value; without it the API answers 400 and the invoice stays. | By design (optimistic concurrency). |

| CashVouchers POST | A new voucher is saved as a draft with no effect on balances; it only posts on the full PUT. A voucher created with a partner id but no movement type is stored with party type None (the partner is dropped) until the PUT. | Works as built, but an API client that expects POST to post will see no balance change. Worth a line in the user guide. |
| CashVouchers POST with a non-existent cashbox | Returns 403, not 404 (cashbox access check runs first). | Same pattern as the deleted-cashbox case. |

## Defects found and fixed earlier (commits on main)

- Cash voucher bulk delete opened a second transaction inside the batch transaction and returned a failure with no error on success (d94147a).
- InventoryCountService loaded each row again per save; add, update and reconcile took about 10 s at 100 items, now 0.04-0.23 s (270cb12).
- Phone top bar scrolled away on mobile browsers (7c13fe9, needs Vercel redeploy; real phone untested).
- Test-schema gaps behind about 70 false failures (see docs/QA-NOTES.md).

## Still open

- `StockTransferServiceTests.Create_InOpenNonCurrentFiscalYear_CostsTheTransferInItsOwnYear` fails. It waits on a product decision about fiscal-year scope for stock transfers. The guard code is unchanged.
