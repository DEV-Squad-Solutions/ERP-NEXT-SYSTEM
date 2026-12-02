<#
 ERP smoke test. Run it ONCE on the company machine after install/update (and any time you want a quick health report).
 Read-only: it changes nothing, except a tiny temp file in the backup folder to prove it is writable (removed right away).
 Optional -WithBackup also takes a real backup through backup.ps1 and checks it.
 No password or key is ever printed or written to the report.
 Result: PASS / WARN / FAIL per check, a report file in logs\, exit code 0 (no FAIL) or 1 (some FAIL).
#>
param([string]$BackupDir = "C:\ERP_backup", [switch]$WithBackup, [int]$TimeoutSec = 8)
$ErrorActionPreference = "Continue"
$Root = $(if (Test-Path (Join-Path $PSScriptRoot "docker-compose.yml")) { $PSScriptRoot } else { Split-Path $PSScriptRoot -Parent })
Set-Location $Root
$script:pass = 0; $script:warn = 0; $script:fail = 0; $script:lines = New-Object System.Collections.Generic.List[string]
function Rec($level, $name, $detail) {
    $c = @{ PASS = "Green"; WARN = "Yellow"; FAIL = "Red" }[$level]
    $t = ("  {0,-5} {1,-34} {2}" -f $level, $name, $detail)
    Write-Host $t -ForegroundColor $c
    $script:lines.Add($t)
    switch ($level) { "PASS" { $script:pass++ } "WARN" { $script:warn++ } "FAIL" { $script:fail++ } }
}
function Get-EnvValue([string]$text, [string]$key) { if ($text -match "(?m)^[ \t]*$key[ \t]*=[ \t]*([^\r\n]*)") { $v = $Matches[1].Trim().Trim('"').Trim("'"); if ($v) { return $v } }; return $null }
function Http([string]$url) { try { $r = Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec $TimeoutSec; return @{ code = [int]$r.StatusCode; body = [string]$r.Content } } catch { $c = 0; try { $c = [int]$_.Exception.Response.StatusCode } catch { }; return @{ code = $c; body = "" } } }

Write-Host ""
Write-Host "  ================================================================" -ForegroundColor Cyan
Write-Host "    ERP SYSTEM  -  Smoke test (read-only)" -ForegroundColor White
Write-Host "  ================================================================" -ForegroundColor Cyan

# 1. Docker
docker version --format "{{.Server.Version}}" *> $null
if ($LASTEXITCODE -ne 0) { Rec FAIL "Docker is running" "Docker is not running. Start Docker Desktop and run again."; $dockerOk = $false } else { Rec PASS "Docker is running" ""; $dockerOk = $true }

# 2. Files
foreach ($f in "docker-compose.yml", ".env") { if (Test-Path (Join-Path $Root $f)) { Rec PASS "File $f" "found" } else { Rec FAIL "File $f" "missing in $Root" } }
$envFile = Join-Path $Root ".env"
$envText = $(if (Test-Path $envFile) { [IO.File]::ReadAllText($envFile, [Text.Encoding]::UTF8) } else { "" })

# 3. .env sanity (values are never shown)
$sa = Get-EnvValue $envText "SQL_SA_PASSWORD"; $jwt = Get-EnvValue $envText "JWT_SIGNING_KEY"
if ($sa) { Rec PASS "SQL_SA_PASSWORD set" ("length " + $sa.Length) } else { Rec FAIL "SQL_SA_PASSWORD set" "empty in .env" }
if ($jwt -and $jwt.Length -ge 32) { Rec PASS "JWT_SIGNING_KEY set (>= 32)" ("length " + $jwt.Length) } elseif ($jwt) { Rec FAIL "JWT_SIGNING_KEY set (>= 32)" "too short" } else { Rec FAIL "JWT_SIGNING_KEY set (>= 32)" "empty in .env" }
if ($envText -match '(?im)^\s*SEED_ENABLED\s*=\s*true') { Rec FAIL "Seeding is off" "SEED_ENABLED=true (set false on a real-data server)" } else { Rec PASS "Seeding is off" "" }
$apiPort = $(if (Get-EnvValue $envText "ERP_API_PORT") { Get-EnvValue $envText "ERP_API_PORT" } else { "8080" })
$webPort = $(if (Get-EnvValue $envText "ERP_WEB_PORT") { Get-EnvValue $envText "ERP_WEB_PORT" } else { "80" })
if ($apiPort -match '^\d+$' -and $webPort -match '^\d+$') { Rec PASS "Ports in .env" "web $webPort, api $apiPort" } else { Rec FAIL "Ports in .env" "not numbers: web '$webPort', api '$apiPort'" }

if ($dockerOk) {
    # 4. Containers
    foreach ($n in "erp-db", "erp-api", "erp-frontend") {
        $st = docker inspect -f "{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{else}}n/a{{end}}" $n 2>$null
        if (-not $st) { Rec FAIL "Container $n" "not found"; continue }
        $p = $st -split '\|'
        if ($p[0] -ne "running") { Rec FAIL "Container $n" "state: $($p[0])" }
        elseif ($p[1] -eq "unhealthy") { Rec FAIL "Container $n" "running but UNHEALTHY" }
        elseif ($p[1] -eq "starting") { Rec WARN "Container $n" "running, health still starting" }
        else { Rec PASS "Container $n" "running, health: $($p[1])" }
    }
    # 5. Images and version
    $apiImg = docker inspect -f "{{.Config.Image}}" erp-api 2>$null; $webImg = docker inspect -f "{{.Config.Image}}" erp-frontend 2>$null
    if ($apiImg -and $webImg) {
        $va = ($apiImg -split ':')[-1]; $vw = ($webImg -split ':')[-1]
        if ($va -eq $vw) { Rec PASS "API and frontend same version" $va } else { Rec FAIL "API and frontend same version" "api $va, frontend $vw" }
    }
    # 6. SQL reachable inside the db container
    $env:SQLCMDPASSWORD = $sa
    $sqlcmd = "sqlcmd"
    docker exec erp-db bash -lc "test -x /opt/mssql-tools18/bin/sqlcmd && echo tools18" 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) { $sqlcmd = "/opt/mssql-tools18/bin/sqlcmd" }
    docker exec -e SQLCMDPASSWORD erp-db $sqlcmd -S localhost -U sa -C -b -Q "SELECT 1" *> $null
    if ($LASTEXITCODE -eq 0) { Rec PASS "SQL Server answers (login sa)" "" } else { Rec FAIL "SQL Server answers (login sa)" "login or connection failed; check SQL_SA_PASSWORD in .env" }
    $q = docker exec -e SQLCMDPASSWORD erp-db $sqlcmd -S localhost -U sa -C -h -1 -W -Q "SET NOCOUNT ON; SELECT CASE WHEN DB_ID('MiniErp') IS NULL THEN 'NO' ELSE 'YES' END" 2>$null
    if (($q | Out-String).Trim() -match 'YES') { Rec PASS "Database MiniErp exists" "" } else { Rec WARN "Database MiniErp exists" "not found (normal only before the API created it on first start)" }
    Remove-Item Env:\SQLCMDPASSWORD -ErrorAction SilentlyContinue
}

# 7. HTTP checks
$h = Http "http://localhost:$apiPort/health/ready"
if ($h.code -eq 200) { Rec PASS "API /health/ready" "HTTP 200" } else { Rec FAIL "API /health/ready" "HTTP $($h.code) (0 = no answer)" }
$h = Http "http://localhost:$apiPort/health/live"
if ($h.code -eq 200) { Rec PASS "API /health/live" "HTTP 200" } else { Rec WARN "API /health/live" "HTTP $($h.code)" }
$h = Http "http://localhost:$apiPort/api/v1/setup/status"
if ($h.code -eq 200) { Rec PASS "API setup status" ($(if ($h.body -match '"requiresSetup"\s*:\s*true') { "first-run setup is waiting (create the owner account)" } else { "setup already done" })) } else { Rec WARN "API setup status" "HTTP $($h.code)" }
$h = Http "http://localhost:$webPort/"
if ($h.code -eq 200 -and $h.body -match '(?i)<html|<!doctype') { Rec PASS "Web page opens" "http://localhost:$webPort" } else { Rec FAIL "Web page opens" "HTTP $($h.code) on port $webPort" }
$h = Http "http://localhost:$webPort/api/v1/setup/status"
if ($h.code -eq 200) { Rec PASS "Web reaches API (proxy)" "" } else { Rec WARN "Web reaches API (proxy)" "HTTP $($h.code) through the web port (ignore if the browser uses another API address)" }

# 8. Backup folder + latest backup
try {
    if (-not (Test-Path $BackupDir)) { New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null }
    $tmp = Join-Path $BackupDir (".smoke-" + [guid]::NewGuid().ToString("N") + ".tmp")
    [IO.File]::WriteAllText($tmp, "x"); Remove-Item $tmp -Force
    Rec PASS "Backup folder writable" $BackupDir
} catch { Rec FAIL "Backup folder writable" "$BackupDir : $($_.Exception.Message)" }
$bak = Get-ChildItem $BackupDir -Filter "*.bak" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not $bak) { Rec WARN "Latest backup" "none in $BackupDir (run Backup now)" }
else {
    $age = [math]::Round(((Get-Date) - $bak.LastWriteTime).TotalHours, 1)
    $lvl = $(if ($age -gt 72) { "WARN" } else { "PASS" })
    Rec $lvl "Latest backup" ("{0}, {1} MB, {2} h old" -f $bak.Name, [math]::Round($bak.Length / 1MB, 1), $age)
}
# disk space
try { $drv = (Get-Item $BackupDir).PSDrive; if ($drv -and $null -ne $drv.Free) { $gb = [math]::Round($drv.Free / 1GB, 1); Rec $(if ($gb -lt 5) { "WARN" } else { "PASS" }) "Free disk for backups" "$gb GB" } } catch { }

# 9. Optional real backup
if ($WithBackup -and $dockerOk) {
    $bs = Join-Path $PSScriptRoot "backup.ps1"
    $before = @(Get-ChildItem $BackupDir -Filter "*.bak" -ErrorAction SilentlyContinue).Count
    & $bs -BackupDir $BackupDir *> $null
    $after = @(Get-ChildItem $BackupDir -Filter "*.bak" -ErrorAction SilentlyContinue).Count
    if ($LASTEXITCODE -eq 0 -and $after -gt $before) { Rec PASS "Backup now (real backup)" "new .bak created" } else { Rec FAIL "Backup now (real backup)" "backup.ps1 failed or produced no new file; see logs" }
}

Write-Host ""
$sum = "  RESULT: $($script:pass) PASS, $($script:warn) WARN, $($script:fail) FAIL"
Write-Host $sum -ForegroundColor $(if ($script:fail) { "Red" } elseif ($script:warn) { "Yellow" } else { "Green" })
$logDir = Join-Path $Root "logs"; New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$rep = Join-Path $logDir ("erp-smoke-" + (Get-Date -Format "yyyyMMdd_HHmmss") + ".txt")
$script:lines.Add($sum)
[IO.File]::WriteAllLines($rep, $script:lines, (New-Object Text.UTF8Encoding($false)))
Write-Host "  Report: $rep  (no passwords inside; safe to send to your developer)"
if ($script:fail) { exit 1 } else { exit 0 }
