# Restoring an app-level (logical) backup, by hand

Status: the tool is proven only on a small sample dump written in the exact dump format and encrypted by the real
encryptor (decrypt, row counts, join check, SQLite load). It is NOT proven on a real production dump, and the T-SQL
output has never been run on a real SQL Server. Nothing here touches production. Do every step on a scratch copy.

What the file is: `*.bak.enc` in the app's local backup folder. It is gzip NDJSON (one JSON line per row) encrypted
with AES-GCM using the backup key. It holds application tables only (no Hangfire tables, no schema, no users of the SQL server).
Backups taken before the 2 Dec fix (the 452-byte ones) contain no data and cannot be restored.

1. Get the file: copy the `.bak.enc` from the host's backup folder (or download it from the host file manager).
2. Get the key: in the app, Backups, "show key" (admin password needed). Save the base64 text in `key.txt`. Never share it in chat.
3. `pip install cryptography`, then:
   - `python tools/logical-restore/restore.py decrypt FILE.bak.enc key.txt dump.ndjson.gz`
   - `python tools/logical-restore/restore.py inspect dump.ndjson.gz`   (tables, row counts, end marker must say OK)
   - `python tools/logical-restore/restore.py sqlite dump.ndjson.gz check.sqlite`  (look at the data, compare counts with the live app)
4. Rebuild a database: create an EMPTY scratch SQL Server database and let the app create the schema (run the API once against it).
   Then `python tools/logical-restore/restore.py tsql dump.ndjson.gz restore.sql` and run `restore.sql` on that scratch database.
   It inserts rows with their original ids, skips rowversion columns, and re-checks constraints at the end.
5. Compare row counts per table with the `inspect` output. Only then decide about switching the app to that copy.

What it overwrites: nothing by itself. The script only inserts, and only into the database you point it at. Never run it on the live database.
