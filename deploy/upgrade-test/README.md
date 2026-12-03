# Real upgrade test (SQL Server 2022 Developer, Linux)
Run 2026-12-03. Old = commit 10a86211 (first commit with an EF migration set, 1 migration). New = main fe12f126 (49 migrations).
1. Old API (Seed:Enabled=true, ItemCount=1500) migrated an empty SQL Server DB, then api.py/load.py/emp.py added invoices, cash vouchers, employees, payroll via the API.
2. snapshot-Program.cs (small console app) wrote before.json: row count of every table + SUM of every decimal column.
3. Stopped the old API, started the new one on the same DB (ApplyMigrationsOnStartup=true, seeding off). after.json is the same snapshot.
Result: 127 checks (row counts and money sums of every old table and column) equal, 0 differences. 14,261 old rows. Only tables removed: EmployeeTransactions and PayrollPeriods (both had 0 rows in this data).
Finding: migration 20260926165941_AddFiscalYearOwnershipToTransactions stops (THROW 51000, nothing changed) when a company has transactions but no fiscal year covering them. A fiscal year per company had to exist first. See UPGRADE-PROCEDURE.md.
Passwords: runapi.sh reads the local SQL password from a file you create; no secret is in this folder.
