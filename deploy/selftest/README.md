# Installer self-test

`run-selftest.sh [path-to-pwsh]` runs the installer scripts against a FAKE docker (`fake-docker.py`) and a tiny HTTP stub.
Needs PowerShell 7 (`pwsh`) and python3 on Linux/macOS. Checks: parse of every .ps1, fresh install, bad-password rejection,
update with backup first, status, and the smoke test (must fail when nothing runs, pass when healthy).

It proves the script LOGIC only. It does NOT prove real Docker, real SQL Server or Windows behavior.
For that, run `tools\Smoke test.bat` once on the real machine after install (add `-WithBackup` for a real backup check).
