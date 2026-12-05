# ClothingHub – deployment, backups and launch checklist (Batch 10)

> Kept identical in `ClothingHub.Web/docs` and `ClothingHub.API/docs`.

**Status:** nothing has been deployed. Hosting is still an open decision (PRD Q3); this guide assumes the template's
setup — Cloudflare Workers for the web app and MonsterASP (or any Windows/IIS or Linux host with .NET 10) for the API
and SQL Server. Every step below was written against the code; none has been run against a real host yet.

## 1. What runs where

| Part | Where | Notes |
|---|---|---|
| Web (Angular build + `src/worker.ts`) | Cloudflare Workers, static assets | Proxies `/api/*`, writes SEO head tags, serves `sitemap.xml` and `robots.txt` |
| API (`ClothingHub.API`) | .NET 10 host, HTTPS only | `ASPNETCORE_ENVIRONMENT=Production`; never migrates on startup |
| Database | SQL Server (any edition) | Schema from `deploy/clothinghub-migrations.sql` (in the API repository) |
| Product and banner images | Folder on the API host (`Storage:LocalPath`) | Must be backed up with the database (PRD Q6: move to object storage later) |

## 2. Database

1. Create an empty database and a login with `db_datareader`, `db_datawriter` and `db_ddladmin` (or run the script as an
   administrator and give the app login only reader/writer).
2. Run `ClothingHub.API/deploy/clothinghub-migrations.sql`. It is **idempotent**: it applies only the migrations the
   database does not have yet, so the same script is safe on a new or an existing database.
3. After every release with a new migration, regenerate and run it:
   ```powershell
   powershell -ExecutionPolicy Bypass -File ClothingHub.API\deploy\generate-migration-script.ps1
   ```
   The script adds the SET options SQL Server needs for filtered indexes (`QUOTED_IDENTIFIER ON` etc.); a plain
   `dotnet ef migrations script` output fails in sqlcmd with error 1934.
   Back up the database first (section 6).

The script seeds built-in roles and permissions plus non-secret catalogue setup (categories, colours, attributes,
size groups and the main warehouse). It contains no accounts, products, stock or secrets. Catalogue rows are inserted
only when their tables are empty and are never overwritten.

## 3. API

```powershell
cd ClothingHub.API\ClothingHub.API
dotnet publish -c Release -o ..\publish
```

Upload `publish/` and set these as **environment variables on the host** (never in appsettings or the repository):

| Variable | Value |
|---|---|
| `ASPNETCORE_ENVIRONMENT` | `Production` |
| `ConnectionStrings__Default` | SQL Server connection string (encrypted connection) |
| `Jwt__Secret` | 64+ random characters; the API refuses to start without it. Changing it signs everyone out |
| `App__FrontendUrl` | Public web address, e.g. `https://clothinghub.example` (links in emails) |
| `Cors__Origins__0` | The same web address |
| `RateLimiting__ProxySecret` | Random string, same value as the Worker's `PROXY_SECRET` |
| `Storage__LocalPath` | Writable folder outside the web root for uploaded images |
| `Bootstrap__SuperAdminEmail` / `Bootstrap__SuperAdminPassword` | Only for the first API start; **remove both** after the account is created |
| `Email__*` | SMTP settings (PRD Q5: Gmail for now, below). Leave `Auth__RequireEmailVerification` false until email works |

**Email through Gmail (production only).** Set these five on the host; leave `Email__FromName` at its default
("ClothingHub"):

| Variable | Value |
|---|---|
| `Email__Host` | `smtp.gmail.com` |
| `Email__Port` | `587` (STARTTLS) — or `465` together with `Email__UseSsl=true` |
| `Email__UseSsl` | `false` for 587, `true` for 465 (the pair must match, or connecting hangs and fails) |
| `Email__UserName` | `clothinghub.notifications@gmail.com` (the full address) |
| `Email__Password` | A 16-character Google **app password** (Google Account → Security → 2-Step Verification → App passwords), never the account password |
| `Email__FromAddress` | `clothinghub.notifications@gmail.com` (same account; Gmail rewrites any other sender) |

Registration verification, password recovery and staff invitations use six-digit codes that expire after one hour.
Password recovery also exchanges a verified code for a one-time reset grant, valid for one hour. Code hashes use the
existing `Jwt__Secret`; no additional secret is needed. A super administrator with `USER_ASSIGN_ROLE` can invite staff
from Admin → Users; the invitee sets their own password and accepts the terms. The invitation email links to the web
app's `/accept-invitation` page, so `App__FrontendUrl` must be correct.
Customers who close registration before verification can request a new code from the login screen using their email;
the resend response is generic and does not reveal whether the account exists or needs verification. Expiring an OTP
does not delete the pending account; no automatic cleanup policy is currently configured.

The migration script deliberately does **not** create a SuperAdministrator or contain a password. After applying it,
set `Bootstrap__SuperAdminEmail` and `Bootstrap__SuperAdminPassword` as host environment variables, then start the API.
`DbSeeder` creates (or promotes) the first SuperAdministrator at startup; it does not require an existing user to be
signed in. Once you confirm that account can sign in, remove the two bootstrap variables. Removing them does not
delete the account. In Development, use user secrets rather than committing bootstrap credentials.

Gmail sends at most about 500 messages a day from one account; move to a transactional provider before that becomes
a limit. To check it after a restart: `GET /api/auth/settings` shows `"emailDeliveryEnabled": true`; then use “Forgot
password” for an account whose inbox you can read. If nothing arrives, the API log shows “Password reset email delivery
failed.” with the SMTP error underneath (wrong app password, blocked port). Only then set
`Auth__RequireEmailVerification=true`; when enabled it blocks unverified customers at sign-in and on existing sessions.

Check `https://<api>/health` returns `{"status":"healthy"}`.

## 4. Web (Cloudflare Worker)

1. In `wrangler.jsonc`, set `vars.API_ORIGIN` to the API's https address.
2. Set the shared secret (prompted, never committed): `npx wrangler secret put PROXY_SECRET`
3. Build and deploy:
   ```powershell
   npm ci
   npm run build
   npx wrangler deploy
   ```
4. Attach the custom domain in Cloudflare. `public/_headers` sets the security headers (CSP, HSTS, frame and referrer
   policy) on every page.

## 5. After deploying

- [ ] `/health` on the API is healthy; the store home page loads through the Worker.
- [ ] Sign in as the super administrator; remove the `Bootstrap__*` variables; restart the API.
- [ ] Response headers: pages have `Content-Security-Policy` and `Strict-Transport-Security`; `/api/admin/*` and
      `/api/account/*` answer with `Cache-Control: no-store`.
- [ ] `https://<site>/robots.txt` and `https://<site>/sitemap.xml` load; view the source of a product page and check the
      title, description, canonical link and `application/ld+json` block.
- [ ] Submit the sitemap in Google Search Console.
- [ ] Place a test order with a sample product (marked sample), deliver it, then archive the product.

## 6. Backups

| What | How often | Keep | Notes |
|---|---|---|---|
| SQL Server full backup | Daily (host's automatic backups, or the job below) | 30 days | Plus a backup right before every migration |
| SQL Server log/differential | Hourly if the host supports point-in-time restore | 7 days | Optional; depends on the plan |
| Image folder (`Storage__LocalPath`) | Daily | 30 days | Without it, product and banner images are lost |
| Restore test | Monthly | — | Restore into a scratch database and open a few orders |

Self-managed SQL Server example (SQL Agent job or scheduled task):

```sql
BACKUP DATABASE [clothinghub] TO DISK = N'D:\Backups\clothinghub-full.bak'
WITH COMPRESSION, CHECKSUM, INIT, NAME = N'ClothingHub daily full backup';
RESTORE VERIFYONLY FROM DISK = N'D:\Backups\clothinghub-full.bak' WITH CHECKSUM;
```

Copy backup files off the server (e.g. to Cloudflare R2 or another provider). Backups contain personal data (RA 10173):
store them encrypted and limit who can read them.

## 7. Launch checklist (open decisions in PRD §24)

- [ ] **Q3** Hosting confirmed and the steps above run end to end.
- [ ] **Q4** Payment gateway chosen (merchant account, test keys, webhook) — until then the store takes cash on delivery only.
- [ ] **Q5** SMTP provider configured; then turn on `Auth:RequireEmailVerification` and check order, return and newsletter emails.
- [ ] **Q6** Image storage decision (local folder is fine for launch if backed up).
- [ ] **Q8** Real Terms of Service, Privacy Policy and retention policy written (the /terms page is a marked draft);
      publish FAQ / Shipping & Returns pages from Content → Pages.
- [ ] Shipping rates, free-shipping threshold, return window and announcement checked on the Settings and Shipping pages.
- [ ] Staff accounts created with the narrowest roles; no shared logins.
- [ ] Sample data archived or deleted; the dev/test databases are never copied to production.
