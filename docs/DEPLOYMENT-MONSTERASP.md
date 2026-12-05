# Deploying the ERP API to MonsterASP

The live API is **not** on Vercel. `vercel.json` rewrites `/api/v1/*` to
`https://ai-job-hunter.runasp.net/api/v1/*`, which is a MonsterASP site in the
same account as the pharmacy site.

- Site: `ai-job-hunter.runasp.net`, site id `site111095`, internal name `erp-next`
- Panel: https://admin.monsterasp.net (account Dev_Team), sign in with the saved
  vault login "MonsterASP login"
- Website root: `D:\Sites\site111095\wwwroot`

## A push to `main` does not deploy the API

Automatic deploy on push is a Premium feature and this site is on Free, so a
push to `main` only updates the repository. The API is deployed by hand from the
panel:

1. Deploy → **Git deploy** → `https://admin.monsterasp.net/app/site/site/git?guid=501999d8-bb6d-4890-88fd-b32d52723391`
2. **Pull latest** stages the newest commit of `main` into the staging copy.
   The page shows a `window.confirm`; if it is dismissed nothing is pulled and
   the staged commit does not change.
3. Check "Staged commit" is the commit you expect.
4. **Build & publish** (project `backend\src\MiniErp.Api\MiniErp.Api.csproj`,
   deployment type Build (.NET)). The build runs in the background; the panel's
   "Recent builds" log is only refreshed by reloading the page.
5. The build ends with `Publish OK. Promoting to site (app_offline + copy)...`
   then `Promote completed.`

## Production configuration lives on the server only

The repository does not hold production secrets: `appsettings.Production.json`
in the repo carries only

```json
{ "Database": { "ApplyMigrationsOnStartup": true }, "Swagger": { "Enabled": false } }
```

The real file on the live site (`wwwroot\appsettings.Production.json`) also
carries `ConnectionStrings:DefaultConnection` and `Jwt:SigningKey`. Both are
set by hand in the panel's file manager and are **not** recoverable from git.

### The protected-files trap (read this before the first deploy)

Deploy → Git deploy → "Protected files" decides which files the publish must
never overwrite. The box asks for paths **relative to `/wwwroot`**.

It used to hold `wwwroot\appsettings.Production.json`. That resolves to
`wwwroot\wwwroot\appsettings.Production.json`, matched nothing, and the first
publish replaced the real file with the repo's placeholder. The app then died at
startup with `Connection string 'DefaultConnection' was not found`, and after
that file was restored, with `Jwt:SigningKey must contain at least 32 bytes`.

The value is now:

```
appsettings.Production.json
```

Verify it stays that way, and after every publish confirm the file is still
about 400 bytes with an unchanged timestamp before assuming the site is healthy.

### Where to rebuild the secrets if they are ever lost again

- **Connection string**: panel → Databases → `erp_next_system`
  (`db82621.databaseasp.net`) → "Show with password" shows the full string.
  Copy it into the protected file from inside the browser; never paste it into
  chat, a file in the repo, or a shell history.
- **JWT signing key**: not stored anywhere. Generate a new 64-byte random key
  (base64) and write it into `Jwt:SigningKey`. Rotating it signs everybody out
  once; it is a secret rotation, so ask first.

## Migrations

`Database:ApplyMigrationsOnStartup` is `true` in the committed Production file,
so the API applies pending EF migrations on startup — including the first start
after a publish. Take a backup from the panel (Databases → Backups → Create BAK
file) **before** publishing if a migration is included, because the startup that
applies it happens seconds after the promote.

The panel's "ASP.NET Core debug" log page (Logs → ASP.NET Core debug → Enabled,
then "Restart application & reload log") captures stdout, which is where a
startup exception shows. Turn it back off afterwards: it slows the site down.

## Frontend

The frontend deploys from `main` through Vercel (`erp-next-system.vercel.app`),
so a push is enough there. Check the new bundle hash after the build.
