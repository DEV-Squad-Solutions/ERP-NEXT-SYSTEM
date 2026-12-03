# Upgrade procedure: customer data is never wiped

## Guarantees (and what enforces them)
| Guarantee | Enforced by |
|---|---|
| The app never drops, recreates or seeds the database at startup. Startup only applies pending EF migrations, and only when `Database__ApplyMigrationsOnStartup=true` (set in the compose files). Seeding is hard-disabled. | `DatabaseRecoveryService` (no `EnsureDeleted` or `EnsureCreated` in `src`) |
| New migrations are additive only. A new migration with DropTable, DropColumn, DeleteData, DropSchema, a narrowing or type-changing AlterColumn, nullable-to-required without a default, or SQL DELETE/TRUNCATE/DROP fails the build. | `backend/tests/MiniErp.Tests/Migrations/AdditiveMigrationGuardTests.cs` |
| An update takes a fresh, valid `.bak` first. If the backup fails, the update is cancelled and nothing changes. | `installer/install-or-update.ps1` step 3 + `backup.ps1` |
| If the new version does not become healthy, the installer switches the program (code only) back to the previous version automatically. The database is not touched. | `install-or-update.ps1` step 6 |
| Manual rollback to any installed version. A data restore needs a typed confirmation and takes a safety backup first. | `installer/rollback.ps1` |

Historical exceptions (already applied on every install, listed in `Migrations/destructive-baseline.txt`): `modify-employee`, `RemovePayrollPeriodTable`, `ScopePricingExpensesToItem` (recreated `InvoiceLinePricingExpenses` without copying rows), `AddJournalLineCurrency` (backfills first, safe). Do not add to that file without the owner's written approval.

## How to write a migration that is safe
- Add columns as nullable or with a default. Backfill with UPDATE, then (in a later release) tighten.
- Never drop a table or column that held customer data. To replace one: create the new one, copy rows, keep the old one for at least one release.
- Widening a column is fine. Narrowing is not.
- Run `dotnet test --filter AdditiveMigrationGuard` before pushing.

## Upgrading a customer (normal path)
1. Copy the new `erp-images-<version>.tar` next to the installer. Run the installer, choose update.
2. The installer takes and checks a backup in `C:\ERP_backup`. Wait for "Backup OK".
3. Images load, api and frontend restart (the database container is not touched). The API applies pending migrations on startup.
4. The installer waits up to 5 minutes for `/health/ready`. On failure it switches back to the previous version and stops. Send the log file to the developer.
5. Afterwards run `status.ps1`. Check login, trial balance and one invoice.

## Rehearsal before a risky release (recommended, on a copy)
1. Restore the customer's latest `.bak` into a scratch SQL container (never the live one) under another database name.
2. Start the new API against that scratch database with `ApplyMigrationsOnStartup=true`.
3. Compare row counts per table and the trial balance totals before and after. `installer/compare-db.ps1` prints table counts and migration history read-only.
4. Any count that went down, or a balance that changed, is a release blocker.

## If something goes wrong
- Do not delete anything. Do not restart containers repeatedly.
- Code problem: `rollback.ps1` option 1 (code only).
- Data problem: `rollback.ps1` option 2 restores the backup taken when leaving the old version. This replaces current data, so a safety backup is taken first.
- Production restore on the hosted live system stays disabled (`Backup:RestoreEnabled=false`) unless the owner enables it.

## Test status (honest)
- Real upgrade test on SQL Server 2022 (2026-12-03, see `deploy/upgrade-test/`): first migrated version (10a86211, 1 migration) loaded with 1,136 invoices, 609 cash vouchers, 25 employees, 50 payroll entries, 4,500 items; upgraded to main (49 migrations) the way the app does at startup. 127 checks (row counts and money sums of every old table/column): 0 differences. Dropped tables EmployeeTransactions and PayrollPeriods held 0 rows in this data, so their loss path was not exercised.
- Fiscal years: migration 20260926165941 now first creates one open fiscal year (Jan 1 of the earliest to Dec 31 of the latest transaction year) for any company that has transactions and no fiscal year (`EnsureFiscalYearsStep`, additive only). Companies that already have fiscal years are untouched, and if their data falls outside them the migration still stops safely (nothing changed) and the owner must fix the years. Verified in run 2 (deploy/upgrade-test/README.md).
- Migration guard: 4 tests.
- Not run: the PowerShell auto switch-back, and Docker/Windows paths.
