#!/bin/sh
# usage: runapi.sh <publish-dir> <seed true|false> <itemcount>
export DOTNET_ROOT=/home/sandbox/dotnet PATH=/home/sandbox/dotnet:$PATH
export ASPNETCORE_URLS=http://127.0.0.1:5055 ASPNETCORE_ENVIRONMENT=Production
export ConnectionStrings__DefaultConnection="Server=127.0.0.1,1433;Database=ErpUpgrade;User Id=sa;Password=$(cat /home/sandbox/mssql/sa.txt);Encrypt=True;TrustServerCertificate=True;MultipleActiveResultSets=True;"
export Jwt__SigningKey=MiniErp-development-signing-key-change-before-production-2026 Jwt__Issuer=MiniErp.Api
export Database__ApplyMigrationsOnStartup=true Seed__Enabled=$2 Seed__ItemCount=$3
cd $1 && exec dotnet MiniErp.Api.dll
