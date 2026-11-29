# In-app backup scheduling and specific-backup restore

This is separate from the installer scripts in `deploy/` (`minierp-backup.ps1`, `BACKUP-RESTORE.md`). Those back up SQL Server from the host. This system runs inside the API, is configured from the UI (Admin, screen "النسخ الاحتياطي") and restores one exact backup chosen by its id.

## What it does

- One database, so one backup stream. Fiscal years are rows in the database, not separate databases. The current fiscal year name is stored on each record for information only.
- Defaults: daily, 01:00, `Africa/Cairo`, local copy ON, Google Drive ON, keep 55 backups. All of it is editable.
- Frequencies: every 6 hours (4 slots a day starting at the configured time), daily, every 3 days, weekly (day chosen), monthly (day chosen, last day when the month is shorter).
- Two independent destinations. Each has its own status. A failed Drive upload never marks a good local backup as failed (overall status becomes `PartiallySucceeded`).
- Every backup file is encrypted (AES-256-GCM) before it leaves the server and has a SHA-256 and a manifest next to it.
- History: every attempt is a row (id, database, fiscal year, type, frequency, size, local status, Drive status, Drive file id, SHA-256, verification, overall status, error, created by, time). Filter by type, status, frequency, dates; sort; page; search by file name, id, user, SHA-256.
- Restore of any specific backup by id from Local or Drive. Never "the latest" by default.

## Scheduling

Hangfire runs a job named `backup-tick` every minute (registered in `DeferredHangfireServer`). The tick computes the latest scheduled slot at or before now. If no backup row exists for that slot it creates one. A unique index on `BackupRecords.ScheduledForUtc` plus an in-process exclusive lock guarantee one execution per slot, even with two API instances or after a restart. Nothing depends on the UI being open.

- Slots are wall-clock times in the configured time zone. DST gap: the slot moves forward. DST overlap: the first instance is used.
- Changing the schedule sets `EffectiveFromUtc`, so no old slot is backfilled.
- A backup left in `Running` by a crash is marked `Failed (interrupted)` on the next tick. Failed scheduled backups are not retried until the next slot.
- Retention runs after each scheduled backup.

## Retention

- Daily, 3-day, weekly, monthly: newest N kept (default 55).
- Every 6 hours: separate policy, newest M kept (default 120 = 30 days) with an optional maximum age in days. 55 six-hourly backups would be only about 14 days, which is why it is separate.
- Never deleted automatically: manual and pre-restore backups, the newest fully good backup, anything in a restore.
- Nothing is deleted at all while the newest scheduled backup is missing a copy on an enabled destination.
- Deleted copies are removed from local and Drive together. The history row stays with status `Deleted`. Each deletion writes an audit entry.

## Restore procedure

Needs all three: role Admin, `Backup:RestoreEnabled=true` on the server (off by default), and the typed confirmation phrase `RESTORE <database> <backup id>` returned by the preview.

1. UI: pick the row, "استعادة هذه النسخة", choose source (Local or Drive), "عرض ملخص التأكيد", type the phrase, confirm.
2. The server fetches that exact backup (downloads from Drive if chosen), checks SHA-256 against the record, decrypts with authentication, checks that the header database name, installation id and backup id match, and runs engine verification (`RESTORE VERIFYONLY ... WITH CHECKSUM`). Nothing is changed so far, and any failure stops here.
3. The API enters maintenance mode (other requests get 503 with Retry-After). Backups and restores are blocked while it runs.
4. A fresh encrypted safety backup of the current database is taken (type `PreRestore`, local, kept). If it fails the restore does not start.
5. The backup history tables are snapshotted in memory and to a file in the staging folder.
6. Engine restore: `ALTER DATABASE ... SINGLE_USER WITH ROLLBACK IMMEDIATE`, `RESTORE DATABASE ... WITH REPLACE, CHECKSUM`, back to `MULTI_USER`, connection pools cleared.
7. Health check (database online, multi-user, tables and migration history readable). If the restore or health check fails, the safety backup is restored automatically (`FailedRolledBack`). If that also fails the operation is `FailedRollbackFailed` and the message names the safety backup id for manual recovery.
8. The backup history, settings and audit rows are put back, because the restored database contains the older history of its own moment. History is never lost.
9. Audit entries are written at every step.

`RESTORE VERIFYONLY` proves the file is readable and the checksums match. It does not prove every record is logically right. The system also runs a real test restore into a throwaway database (`<db>_restoretest_<guid>`, then `DBCC CHECKDB PHYSICAL_ONLY`, then dropped) every `Backup:TestRestoreEveryDays` days (default 7) and marks that backup `TestRestored`.

After a restore from an older backup, the restored data is older. If the backup was taken before a migration that is now deployed, run the normal migration step before using the system.

## Configuration (section `Backup`)

| Key | Meaning |
|---|---|
| `LocalRoot` | Folder for encrypted backups, as the API sees it. Layout `LocalRoot/<Database>/<year>/<file>.bak.enc` plus `.manifest.json`. Never returned to clients. |
| `SqlStagingDirectory` | Folder where SQL Server writes and reads plain `.bak` files, as the SQL Server process sees the path. |
| `ApiStagingDirectory` | The same folder as the API sees it (leave empty when API and SQL Server see the same path). Plain `.bak` files live here only for the length of an operation. |
| `RestoreEnabled` | `false` by default. Turn on only when someone is ready to restore. |
| `EncryptionKeyBase64` or `EncryptionKeyFile` | 32-byte key. Use an environment variable (`Backup__EncryptionKeyBase64`) or a key file outside the repo and outside `LocalRoot`. |
| `RetiredKeys` | Old keys kept for reading old backups after rotation. |
| `GoogleDrive:ClientId/ClientSecret/RefreshToken/FolderId` | Drive access. Environment variables or user secrets only. |
| `TestRestoreEveryDays` | Real test restore cadence, 0 turns it off. |

Do not put keys or Google credentials in `appsettings*.json` or in the database, and never in chat or logs. On MonsterASP, set them as environment values in the host panel and do not overwrite the host `appsettings`/`web.config`.

## SQL Server permissions

- The login in `DefaultConnection` must be able to run `BACKUP DATABASE`, `RESTORE DATABASE`, `ALTER DATABASE` on the application database, and read `sys.databases`. In practice `db_owner` on the database plus the `dbcreator` server role (needed for `RESTORE ... WITH REPLACE` and for the test-restore database), or `sysadmin`.
- The SQL Server service account needs read/write on `SqlStagingDirectory`. The API process needs read/write on the same folder (`ApiStagingDirectory`) and on `LocalRoot`. On a shared host where SQL Server cannot see the API disk (typical shared hosting), the in-app engine cannot work and a host-side backup must be used instead.
- Express edition is fine (no compression option is used).

## Google Drive setup

1. In Google Cloud, create a project, enable the Drive API, create an OAuth client (type Desktop or Web).
2. Authorise once with scope `https://www.googleapis.com/auth/drive.file` and obtain a refresh token. Store the client id, secret and refresh token in the server environment.
3. Create a Drive folder, copy its id into `GoogleDrive:FolderId`. With the `drive.file` scope the app can only see files it created, so the folder should be created or shared to that same OAuth user.
4. The dashboard shows Drive health. Upload is resumable in chunks (a multiple of 256 KiB, default 8 MiB), retries with backoff, refreshes the token on 401, and checks the stored size and MD5 after upload. A mismatch deletes the upload and marks Drive failed.
5. The Windows server in the company has no internet. Use local only there (turn Drive off in settings) and copy `LocalRoot` off the machine some other way.

## Encryption, key recovery and rotation

- AES-256-GCM in 1 MiB authenticated chunks. The header (database name, installation id, backup id, key id) is authenticated. Truncation, reordering, a flipped byte or a wrong key all fail decryption.
- **If the key is lost, the backups cannot be read.** Keep at least two copies of the key in separate safe places (for example a password manager and an offline printout in the safe). The key is never in the database.
- Rotation: generate a new key, move the current key into `RetiredKeys`, set the new one as the active key. New backups use the new key, old backups stay readable while their key stays in `RetiredKeys`. Delete a retired key only after every backup using it is gone (the key id is shown in the file header and `EncryptionKeyId`).
- Recovery without the app history: `POST /api/v1/Backups/reindex` rebuilds records from the `.manifest.json` files next to the local backups.

## API (all Admin only)

`GET/PUT /api/v1/Backups/settings`, `GET /dashboard`, `GET /` (history, query: search, type, status, frequency, fromUtc, toUtc, sortBy, descending, pageNumber, pageSize), `GET /{id}`, `POST /` (manual backup), `GET /{id}/restore-preview`, `POST /{id}/restore`, `GET /audit`, `POST /reindex`.

## Migration

`20261129203749_AddBackupSystem` creates four new tables (`BackupSettings`, `BackupRecords`, `BackupRestoreOperations`, `BackupAuditEntries`). It changes nothing that exists. Apply it with the normal migration step.

## Tested and not tested

Tested here (xUnit, `backend/tests/MiniErp.Tests/Backups` and `Http/BackupHttpTests.cs`, on a development machine with SQLite files and synthetic data): schedule maths including Cairo DST, one-run-per-slot and restart, retention rules, encryption, Drive protocol against a fake HTTP server (chunks, retry, 401 refresh, checksum mismatch), local and Drive backups, partial failure, the acceptance test (3 backups with different content, restore the oldest by id, exactly that content comes back), restore from Drive, wrong database, tampered file, rollback after a failed restore, history surviving a restore, role and switch guards.

Not tested, needs real systems: the SQL Server engine (`SqlServerBackupEngine`: `BACKUP`, `RESTORE VERIFYONLY`, `RESTORE ... WITH REPLACE`, single-user switching, test restore), the real Google Drive service and OAuth, behaviour on Windows time zone ids, and any restore against production. First use on a copy of the real database is strongly advised.

## Known limits

- Backups are whole-database only. There is no per-company or per-fiscal-year restore.
- A restore needs an exclusive window: everyone is blocked while it runs.
- Failed scheduled backups are reported but not retried until the next slot.
- Restore needs an Admin. A separate Super Admin role was built on its own branch and is not part of this change.
