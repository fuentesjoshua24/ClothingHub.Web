# ClothingHub

ClothingHub (working name) is a fashion e-commerce platform for the Philippine market: a public storefront with
size/colour variants, cart and checkout, plus a back office for catalogue, inventory, orders, customers,
promotions and content. The product plan is [`docs/PRD.md`](docs/PRD.md) (ClothingHub.Web repository); coding
standards are in `CLAUDE.md`.

> This README is kept identical in `ClothingHub.Web` and `ClothingHub.API`.

| Repository | Purpose | Hosting (planned) |
|---|---|---|
| `ClothingHub.Web` | Angular SPA + Cloudflare Worker that proxies `/api/*` | Cloudflare Workers (to be confirmed, PRD Q3) |
| `ClothingHub.API` | ASP.NET Core Web API, EF Core, SQL Server | MonsterASP (to be confirmed, PRD Q3) |

## Status

**Batch 0 (entry point) is built**: the LoginTemplate sign-in foundation, adapted for a store. Catalogue, cart,
checkout, orders and everything else are planned in PRD §23 and not built yet.

| Works now | Notes |
|---|---|
| Register (email, first and last name, optional PH mobile, marketing opt-in, terms) | Email is the sign-in identifier |
| Sign in, sign out, 15-minute token with refresh, 10-minute idle timeout while signed in | Sign-out revokes every session |
| Account lockout (5 failures → 15 minutes), rate limits, CSRF origin check | From the template |
| Account page: name, phone, marketing opt-in, password change, email verification status | |
| Roles Customer / Administrator / SuperAdministrator | Super administrators grant and revoke admin roles |
| Back office Users page: search, suspend (until a date), ban, deactivate, reactivate | Only super administrators manage admin accounts |
| Admin fallbacks while SMTP is missing: mark email verified, create a one-hour reset link | |
| First super administrator created from `Bootstrap:*` settings | See setup below |
| Public storefront header/footer and home page | No products yet (Batch 2–3) |

> [!WARNING]
> **SMTP is not configured.** Until `Email__Host`, `Email__UserName`, `Email__Password` and
> `Email__FromAddress` are set on the API host, no email is sent: forgot-password and verification emails are
> logged and dropped, and `Auth:RequireEmailVerification` must stay `false`. Administrators can verify emails
> and create reset links from the Users page instead. Never put placeholder SMTP values in config files.

## Local setup

Prerequisites: .NET 10 SDK, Node 24 + npm, SQL Server Express (`.\SQLEXPRESS`, Windows authentication).

### API (`ClothingHub.API`)

```powershell
cd ClothingHub.API\ClothingHub.API
dotnet user-secrets set "Jwt:Secret" "<at least 32 random characters>"
dotnet user-secrets set "Bootstrap:SuperAdminEmail" "<your email>"
dotnet user-secrets set "Bootstrap:SuperAdminPassword" "<password: 8+ chars, a letter and a number>"
dotnet run
```

* `Jwt:Secret` is required: the API refuses to start without it (it is deliberately **not** in appsettings).
* Runs on `http://localhost:5000`; Development applies migrations to `clothinghub_db` on startup.
* The bootstrap settings are used only while no super administrator exists (optional:
  `Bootstrap:SuperAdminFirstName` / `LastName`). If an account with that email already exists it is promoted
  instead. Remove the password secret afterwards.
* If Windows Application Control blocks `ClothingHub.API.exe`, run the DLL instead:
  `dotnet build` then `dotnet bin\Debug\net10.0\ClothingHub.API.dll` (set `ASPNETCORE_ENVIRONMENT=Development`).

### Web (`ClothingHub.Web`)

```powershell
npm ci
npm start
```

Open `http://localhost:4200`. In development the app calls the API at `http://localhost:5000` directly.

## Tests

| Command | Where | Notes |
|---|---|---|
| `dotnet test` | `ClothingHub.API` | Needs SQL Express; drops and migrates `clothinghub_test` each run. If Windows Application Control blocks the Debug test DLL ("An Application Control policy has blocked this file"), run `dotnet test -c Release` |
| `npm test` | `ClothingHub.Web` | Vitest unit tests |
| `npm run build` | `ClothingHub.Web` | Production build (must pass) |

## Configuration

| Setting | Where | Purpose |
|---|---|---|
| `ConnectionStrings:Default` | appsettings.Development.json / env `ConnectionStrings__Default` | SQL Server |
| `Jwt:Secret` | user secrets / env `Jwt__Secret` | Token signing key (≥ 32 chars; startup fails without it) |
| `Bootstrap:SuperAdmin*` | user secrets / env `Bootstrap__SuperAdmin*` | First super administrator |
| `Auth:RequireEmailVerification` | appsettings.json | Keep `false` until SMTP works |
| `Email:*` | user secrets / env `Email__*` | SMTP (not configured) |
| `App:FrontendUrl`, `Cors:Origins` | appsettings.{Environment}.json | Links in emails, allowed web origin |
| `RateLimiting:ProxySecret` | env `RateLimiting__ProxySecret` + Worker secret `PROXY_SECRET` | Real client IP through the Worker |

`appsettings.Production.json` and `wrangler.jsonc` contain the expected production hostnames
(`clothinghub-web.myproject24.workers.dev`, `clothinghub-api.runasp.net`). They are not deployed yet; correct
them when the hosting is set up.

## API surface (Batch 0)

```
POST  /api/auth/register              { email, firstName, lastName, phoneNumber?, password, marketingOptIn, acceptTerms } → 201 (sets cookie)
POST  /api/auth/login                 { email, password } → 200 (sets cookie)
POST  /api/auth/refresh | logout | change-password
POST  /api/auth/forgot-password | reset-password | verify-email
POST  /api/auth/resend-verification   (signed in; 400 while SMTP is missing)
GET   /api/auth/settings              { requireEmailVerification, emailDeliveryEnabled }
GET   /api/users/me    PATCH /api/users/me { firstName, lastName, phoneNumber?, marketingOptIn }
GET   /api/admin/users?page&pageSize&search                    [Administrator]
PATCH /api/admin/users/{id}/status { status, suspendedUntil? }  [Administrator]
POST  /api/admin/users/{id}/verify-email                       [Administrator]
POST  /api/admin/users/{id}/password-reset-link                [Administrator]
PUT   /api/admin/users/{id}/roles { roles }                    [SuperAdministrator]
GET   /health
```
