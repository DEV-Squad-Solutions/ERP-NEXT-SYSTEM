@echo off
setlocal
cd /d "%~dp0"

echo Publishing MiniErp.Api ...
if exist publish rmdir /s /q publish
if exist erp-api-update.zip del /q erp-api-update.zip

dotnet publish backend\src\MiniErp.Api\MiniErp.Api.csproj -c Release -o publish
if errorlevel 1 goto failed

rem Never ship host config: the hosting keeps its own settings.
del /q publish\appsettings*.json 2>nul
del /q publish\web.config 2>nul
del /q publish\*.pdb 2>nul

powershell -NoProfile -Command "Compress-Archive -Path 'publish\*' -DestinationPath 'erp-api-update.zip' -Force"
if errorlevel 1 goto failed

echo.
echo DONE: erp-api-update.zip created in %~dp0
goto end

:failed
echo.
echo FAILED: see the error above.

:end
pause
