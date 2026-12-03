#!/bin/bash
# Self-test for the installer scripts. Runs on Linux/macOS with PowerShell 7 (pwsh) and python3.
# It uses a FAKE docker (selftest/fake-docker.py), so it proves the script LOGIC only.
# It does NOT prove real Docker, real SQL Server or Windows behavior. For that, run tools\Smoke test.bat on the real machine.
# Usage: selftest/run-selftest.sh [path-to-pwsh]
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"; DEPLOY="$(dirname "$HERE")"
PWSH="${1:-$(command -v pwsh || echo /tmp/pwsh/pwsh)}"
[ -x "$PWSH" ] || { echo "pwsh not found. Pass its path as the first argument."; exit 2; }
W="$(mktemp -d)"; [ -n "${KEEP:-}" ] && trap 'kill $(jobs -p) 2>/dev/null' EXIT || trap 'kill $(jobs -p) 2>/dev/null; rm -rf "$W"' EXIT
mkdir -p "$W/bin" "$W/state/containers" "$W/io" "$W/backup" "$W/tmp" "$W/deploy"
cp -r "$DEPLOY/installer" "$DEPLOY/docker-compose.yml" "$DEPLOY/.env.example" "$W/deploy/"
mkdir -p "$W/deploy/images"; head -c 1024 /dev/urandom > "$W/deploy/images/erp-images-9.9.tar"
cp "$HERE/fake-docker.py" "$W/bin/docker"; chmod +x "$W/bin/docker"; sed -i '1s|.*|#!/usr/bin/env python3|' "$W/bin/docker"
printf '#!/bin/bash\nexec "%s" "$@"\n' "$PWSH" > "$W/bin/powershell"; chmod +x "$W/bin/powershell"
API=$((20000 + RANDOM % 10000)); WEB=$((API + 1))
cp "$W/deploy/.env.example" "$W/deploy/.env.tmp"; printf '\nERP_API_PORT=%s\nERP_WEB_PORT=%s\n' $API $WEB >> "$W/deploy/.env.example"; rm "$W/deploy/.env.tmp"
export PATH="$W/bin:$PATH" TEMP="$W/tmp" FAKE_DOCKER_STATE="$W/state" FAKE_DEPLOY="$W/deploy" ERP_VERSION=9.9
PASS=0; FAIL=0
check() { if [ "$2" = ok ]; then echo "  PASS  $1"; PASS=$((PASS+1)); else echo "  FAIL  $1"; FAIL=$((FAIL+1)); fi; }
answers() { rm -f "$W"/io/answer-*; echo TestGate99 > "$W/io/answer-gate1.txt"; echo TestGate99 > "$W/io/answer-gate2.txt"; echo 'Sa_Test.9876xyz' > "$W/io/answer-p1.txt"; echo 'jwtjwtjwtjwtjwtjwtjwtjwtjwtjwtjwtjwtjwtjw1234' > "$W/io/answer-p2.txt"; }
run() { # name, expected-text, script, args...
  local name="$1" expect="$2"; shift 2
  # stubs start after STUB_DELAY so the installer port check sees the ports as free, then the health wait finds them
  (sleep "${STUB_DELAY:-0.5}"; exec python3 "$HERE/stub_server.py" $API) & local s1=$!
  (sleep "${STUB_DELAY:-0.5}"; exec python3 "$HERE/stub_server.py" $WEB) & local s2=$!
  (cd "$W" && timeout 120 "$PWSH" -NoProfile -File "$@" > "$W/out-$name.txt" 2>&1); local rc=$?
  kill $s1 $s2 2>/dev/null; wait $s1 $s2 2>/dev/null
  if [ -n "$expect" ] && grep -q -- "$expect" "$W/out-$name.txt"; then check "$name" ok; else check "$name (rc=$rc)" bad; tail -15 "$W/out-$name.txt"; fi
  return $rc
}
echo "== 1. Parse check (every .ps1)"
cat > "$W/parse.ps1" <<'PS'
$bad = 0; Get-ChildItem $args[0] -Recurse -Filter *.ps1 | ForEach-Object { $e = $null; [void][Management.Automation.Language.Parser]::ParseFile($_.FullName, [ref]$null, [ref]$e); if ($e) { $bad++; Write-Host "ERR $($_.Name): $($e[0].Message)" } }
Write-Host "PARSE_ERRORS=$bad"
PS
"$PWSH" -NoProfile -File "$W/parse.ps1" "$DEPLOY" > "$W/parse.txt" 2>&1; grep -q 'PARSE_ERRORS=0' "$W/parse.txt" && check "all .ps1 parse" ok || { check "all .ps1 parse" bad; cat "$W/parse.txt"; }
echo "== 2. Smoke test must FAIL when nothing is installed"
touch "$W/state/down"
run smoke-no-docker "FAIL  Docker is running" deploy/installer/smoke-test.ps1 -BackupDir "$W/backup"; [ $? -eq 1 ] && check "smoke exit code 1 on failure" ok || check "smoke exit code 1 on failure" bad
rm -f "$W/state/down"
echo "== 3. Fresh install"
answers; STUB_DELAY=12 run fresh-install "SUCCESS" deploy/installer/install-or-update.ps1 -Gui -IoDir "$W/io" -BackupDir "$W/backup"
grep -q 'Mode      : FRESH INSTALL' "$W/out-fresh-install.txt" && check "mode is FRESH INSTALL" ok || check "mode is FRESH INSTALL" bad
grep -Eq '^SQL_SA_PASSWORD=.+' "$W/deploy/.env" && grep -Eq '^JWT_SIGNING_KEY=.{32,}' "$W/deploy/.env" && check ".env has both secrets" ok || check ".env has both secrets" bad
grep -q 'Sa_Test.9876xyz' "$W"/deploy/logs/*.log 2>/dev/null && check "SQL password NOT in log" bad || check "SQL password NOT in log" ok
echo "== 3b. Fresh install with an old .bak restored during install"
rm -rf "$W/state/containers"/* "$W/state/hasdb" "$W/state/restored" "$W/deploy/.env"; head -c 2200000 /dev/urandom > "$W/old.bak"; head -c 3000000 /dev/urandom > "$W/old.enc"; answers
STUB_DELAY=12 run fresh-restore "Old backup restored" deploy/installer/install-or-update.ps1 -Gui -IoDir "$W/io" -BackupDir "$W/backup" -RestoreBakFile "$W/old.bak"
[ -f "$W/state/restored" ] && grep -qi 'WITH REPLACE' "$W/state/restored" && grep -q 'MOVE' "$W/state/restored" && check "RESTORE DATABASE WITH REPLACE + MOVE was issued" ok || check "RESTORE DATABASE WITH REPLACE + MOVE was issued" bad
rm -rf "$W/state/containers"/* "$W/state/hasdb" "$W/state/restored" "$W/deploy/.env"; answers
STUB_DELAY=12 run restore-wrong-type "Only a SQL Server backup" deploy/installer/install-or-update.ps1 -Gui -IoDir "$W/io" -BackupDir "$W/backup" -RestoreBakFile "$W/old.enc"
[ ! -f "$W/state/restored" ] && check "wrong file type restores nothing" ok || check "wrong file type restores nothing" bad
echo "== 4. Bad SQL password is rejected (not saved)"
rm -rf "$W/state/containers"/* "$W/state/hasdb" "$W/deploy/.env"; answers; echo 'bad pw #1' > "$W/io/answer-p1.txt"; echo 'Sa_Test.9876xyz' > "$W/io/answer-p2.txt"; echo 'jwtjwtjwtjwtjwtjwtjwtjwtjwtjwtjwtjwtjwtjw1234' > "$W/io/answer-p3.txt"
STUB_DELAY=12 run bad-password "Not accepted" deploy/installer/install-or-update.ps1 -Gui -IoDir "$W/io" -BackupDir "$W/backup"
echo "== 5. Update (backup first, db untouched)"
rm -rf "$W/state/containers"/* "$W/deploy/.env"; answers; STUB_DELAY=12 run fresh-again "SUCCESS" deploy/installer/install-or-update.ps1 -Gui -IoDir "$W/io" -BackupDir "$W/backup"
touch "$W/state/hasdb"; echo erp_sql_data >> "$W/state/volumes"; answers
STUB_DELAY=12 run update "Mode      : UPDATE" deploy/installer/install-or-update.ps1 -Gui -IoDir "$W/io" -BackupDir "$W/backup"
ls "$W/backup"/ERP_DB_backup_*.bak >/dev/null 2>&1 && check "backup file created" ok || check "backup file created" bad
grep -q 'Updating api and frontend only' "$W/out-update.txt" && check "update leaves the database alone" ok || check "update leaves the database alone" bad
echo "== 6. Status + smoke on a healthy (fake) system"
answers; run status "Running API image" deploy/installer/status.ps1 -BackupDir "$W/backup"
STUB_DELAY=0 run smoke-ok "RESULT: .* 0 FAIL" deploy/installer/smoke-test.ps1 -BackupDir "$W/backup"
echo; echo "SELFTEST: $PASS passed, $FAIL failed (fake docker: logic only, not real Docker/SQL/Windows)"
[ $FAIL -eq 0 ]
