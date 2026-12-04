<#
  Restore verification: prove a restore lost nothing.

  Brackets a restore you run yourself:
      .\restore-verify.ps1 -Phase before
      ... restore the backup into the scratch database ...
      .\restore-verify.ps1 -Phase after

  "before" writes a snapshot of every table (row count + content checksum) to a
  CSV. "after" writes the same snapshot and compares the two, printing one line
  per table and exiting non-zero if anything differs.

  No secrets are stored: the password is asked for at the prompt and kept only
  in memory for the length of the run. Use -WindowsAuth to skip it entirely.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('before', 'after')]
    [string]$Phase,

    [string]$Server = 'localhost',
    [string]$Database,
    [switch]$WindowsAuth,
    [string]$User = 'sa',
    [string]$OutputDir = ".\restore-verify"
)

$ErrorActionPreference = 'Stop'

if (-not $Database) {
    $Database = Read-Host 'Database name (the scratch copy you are restoring into)'
}

if (-not (Get-Command sqlcmd -ErrorAction SilentlyContinue)) {
    throw 'sqlcmd was not found. Install the SQL Server command line tools, or run snapshot.sql in SSMS and compare by hand.'
}

New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null

$snapshotFile = Join-Path $OutputDir "$Phase-$Database.csv"

$authArgs = @()
if ($WindowsAuth) {
    $authArgs += '-E'
} else {
    $authArgs += @('-U', $User)
    $secure = Read-Host "Password for $User" -AsSecureString
    $plain = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
        [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
}

function Invoke-Snapshot {
    param([string]$OutFile)

    $common = @('-S', $Server, '-d', $Database, '-b', '-h', '-1', '-s', ',', '-W')
    $common += $authArgs

    if ($WindowsAuth) {
        & sqlcmd @common -i (Join-Path $PSScriptRoot 'snapshot.sql') -o $OutFile
    } else {
        & sqlcmd @common -P $plain -i (Join-Path $PSScriptRoot 'snapshot.sql') -o $OutFile
    }

    if ($LASTEXITCODE -ne 0) { throw "sqlcmd failed with exit code $LASTEXITCODE" }
}

Write-Host "Taking the $Phase snapshot of [$Database] on [$Server]..." -ForegroundColor Cyan
Invoke-Snapshot -OutFile $snapshotFile
Write-Host "Wrote $snapshotFile" -ForegroundColor Green

if ($Phase -eq 'before') {
    Write-Host ''
    Write-Host 'Now run the restore into this scratch database, then run:' -ForegroundColor Yellow
    Write-Host "    .\restore-verify.ps1 -Phase after -Server $Server -Database $Database" -ForegroundColor Yellow
    return
}

$beforeFile = Join-Path $OutputDir "before-$Database.csv"
if (-not (Test-Path $beforeFile)) {
    throw "No 'before' snapshot at $beforeFile. Run -Phase before first."
}

function Read-Snapshot([string]$Path) {
    $rows = Import-Csv -Path $Path
    $map = @{}
    foreach ($row in $rows) {
        if (-not $row.schema_name) { continue }
        $map["$($row.schema_name).$($row.table_name)"] = $row
    }
    return $map
}

$before = Read-Snapshot $beforeFile
$after = Read-Snapshot $snapshotFile

$all = ($before.Keys + $after.Keys) | Sort-Object -Unique
$mismatches = 0

'{0,-45} {1,12} {2,12} {3}' -f 'TABLE', 'ROWS BEFORE', 'ROWS AFTER', 'RESULT'
'-' * 90

foreach ($table in $all) {
    $b = $before[$table]
    $a = $after[$table]

    if (-not $a) {
        $mismatches++
        '{0,-45} {1,12} {2,12} {3}' -f $table, $b.row_count, '-', 'MISSING AFTER RESTORE'
        continue
    }
    if (-not $b) {
        $mismatches++
        '{0,-45} {1,12} {2,12} {3}' -f $table, '-', $a.row_count, 'NEW TABLE AFTER RESTORE'
        continue
    }

    $sameRows = $b.row_count -eq $a.row_count
    $sameHash = $b.checksum -eq $a.checksum

    if ($sameRows -and $sameHash) {
        '{0,-45} {1,12} {2,12} {3}' -f $table, $b.row_count, $a.row_count, 'ok'
    } else {
        $mismatches++
        $why = @()
        if (-not $sameRows) { $why += 'row count differs' }
        if (-not $sameHash) { $why += 'content differs' }
        '{0,-45} {1,12} {2,12} {3}' -f $table, $b.row_count, $a.row_count, ($why -join ', ')
    }
}

Write-Host ''
Write-Host 'Now open the restored copy and look at it: sanity.sql in this folder.' -ForegroundColor Cyan
Write-Host "    sqlcmd -S $Server -d $Database -i .\sanity.sql" -ForegroundColor Cyan

if ($mismatches -gt 0) {
    Write-Host ''
    Write-Host "$mismatches table(s) differ. Do not trust this restore: keep the safety backup and report the table list above." -ForegroundColor Red
    exit 1
}

Write-Host ''
Write-Host 'Every table matches: same row count and same content checksum before and after.' -ForegroundColor Green
exit 0
