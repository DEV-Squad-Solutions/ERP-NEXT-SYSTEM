# Restore verification (run it yourself, Windows + SQL Server)

This proves a restore lost nothing, before you trust the restored database.
It brackets a restore you run yourself: snapshot, restore, snapshot again, compare.

Nothing here holds a password. The script asks for it at the prompt and keeps it
in memory for that run only.

## What you need

- Windows with SQL Server Management Studio or the SQL Server command line tools (`sqlcmd` on PATH).
- A **scratch database** to restore into. Never do this against the live database.
- A backup file from the app's Backups screen.

## The short version

1. Double-click **`run-restore-verify.bat`**, choose **1** (before).
   - Server: `localhost` or `.\SQLEXPRESS`
   - Database: the name of the **scratch** database
   - Enter the password (or answer yes to Windows authentication)
2. Restore the backup into that same scratch database, from SSMS or from the app.
3. Double-click the .bat again, choose **2** (after), with the same server and database.
4. Read the table it prints. Every line should say `ok`. The script exits non-zero
   if any table has a different row count or a different content checksum.

## The same thing on the command line

```powershell
.\restore-verify.ps1 -Phase before -Server "localhost" -Database "ErpRestoreTest"
# ... restore into ErpRestoreTest ...
.\restore-verify.ps1 -Phase after  -Server "localhost" -Database "ErpRestoreTest"
```

Windows authentication instead of a password:

```powershell
.\restore-verify.ps1 -Phase before -Server "localhost" -Database "ErpRestoreTest" -WindowsAuth
```

## What "no loss" means here

- `snapshot.sql` walks every user table in the database, and for each one records
  the row count and `CHECKSUM_AGG(BINARY_CHECKSUM(*))` over all of its rows.
- The after-run repeats it and compares table by table.
- Same row count **and** same checksum for every table means the restored copy
  holds the same rows with the same values as the database you snapshotted.

Two limits worth knowing:

- The snapshot must be taken at a moment when nobody is writing to the source
  database, otherwise a table that changed in between will look different for a
  good reason. Take it in the quiet window, and note the time.
- A checksum is a strong signal, not a cryptographic proof. It is what a DBA
  would use for this job.

## Then open the restored copy

`sanity.sql` counts the tables that matter, shows the newest invoices, stock
movements and journal entries, lists the fiscal years and their state, and looks
for invoice lines whose parent invoice is missing.

```powershell
sqlcmd -S "localhost" -d "ErpRestoreTest" -i .\sanity.sql
```

If the counts match what the live system showed a minute earlier and the newest
rows are there, the restored copy is usable.
