@echo off
REM Double-click helper: picks the phase, then runs the PowerShell script.
REM Nothing secret is stored here; the password is asked for at the prompt.
setlocal
cd /d "%~dp0"

echo.
echo   Restore verification
echo   -------------------
echo   1. Before the restore  (snapshot every table)
echo   2. After the restore   (snapshot and compare)
echo.
set /p PHASE=Choose 1 or 2:

if "%PHASE%"=="1" (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0restore-verify.ps1" -Phase before
) else if "%PHASE%"=="2" (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0restore-verify.ps1" -Phase after
) else (
    echo Unknown choice.
)

echo.
pause
