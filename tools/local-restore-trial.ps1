# Local restore trial. Run from the repo root in PowerShell:  .\tools\local-restore-trial.ps1
# Creates .env with random secrets (only if missing), turns restore ON for THIS machine only, and starts Docker.
# Never run this on a server with real data. Live is not touched.
$ErrorActionPreference = "Stop"
if (-not (Test-Path .env)) {
  $rnd = { -join ((48..57 + 65..90 + 97..122) | Get-Random -Count 40 | % { [char]$_ }) }
  $sa  = "Erp#" + (& $rnd).Substring(0, 12) + "9a"
  $jwt = & $rnd
  $key = [Convert]::ToBase64String((1..32 | % { Get-Random -Max 256 }) -as [byte[]])
  $tok = & $rnd
  @(
    "SQL_SA_PASSWORD=$sa", "JWT_SIGNING_KEY=$jwt", "BACKUP_ENCRYPTION_KEY_BASE64=$key", "SETUP_TOKEN=$tok",
    "BACKUP_RESTORE_ENABLED=true", "BACKUP_ALLOW_FROMFILE=true"
  ) | Set-Content .env -Encoding ascii
  Write-Host "Created .env. Your setup token (for the first admin screen): $tok"
} else {
  Write-Host ".env exists, keeping it. Make sure BACKUP_RESTORE_ENABLED=true and BACKUP_ALLOW_FROMFILE=true are in it."
}
docker compose up --build -d
Write-Host "Wait until all show healthy:  docker compose ps"
Write-Host "Then open http://localhost:8080"
