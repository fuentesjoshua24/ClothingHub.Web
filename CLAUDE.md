# CLAUDE.md – ClothingHub development guide

ClothingHub is a fashion e-commerce platform (storefront + back office) for the Philippine market. **What** to
build is in [`docs/PRD.md`](docs/PRD.md) (in the ClothingHub.Web repository). This file says **how**: the
standards every change follows. When code conflicts with these rules, the code is probably wrong.

> This file is kept identical in `ClothingHub.Web` and `ClothingHub.API`.

The authentication entry point (sign-in, sessions, lockout, rate limiting, CSRF, Cloudflare Worker, test harness)
was ported from LoginTemplate (IConnect / BattleGrounds) and adapted for a store. Do not rewrite it; extend it.

---

## 1. Working rules

1. Work **one batch at a time** (PRD §23). A batch is done only when it builds, its tests pass, and it has been
   checked. Update the checklist in PRD §25 when a batch finishes.
2. Report status precisely: *compiled* ≠ *unit-tested* ≠ *tested against SQL Server* ≠ *tested in a browser*
   ≠ *tested with real SMTP / payment gateway* ≠ *tested in production*.
3. No placeholder business logic, no fabricated products, prices, statistics, reviews or notifications in the UI.
   Seed data must be clearly marked as sample data.
4. Store behaviour comes from data and settings (categories, size groups, attributes, shipping rates, return
   window). Never branch on a category, brand or product name in code.
5. Business rules live in services and pure domain classes (pricing, discounts, stock, order state machine), never
   in controllers or components. **The API computes every price, discount, shipping fee and stock check**; the
   web app only displays them.
6. New feature = new tests in both repositories.

## 2. Stack

| Concern | Choice |
|---|---|
| Frontend | Angular 21, standalone components, signals, TypeScript strict, SCSS design tokens |
| Frontend tests | Vitest via `@angular/build:unit-test` (`npm test`) |
| Edge | Cloudflare Worker (`src/worker.ts`) serves the SPA and proxies `/api/*` |
| Backend | ASP.NET Core (.NET 10) Web API, controllers, ProblemDetails, built-in rate limiter |
| Data | EF Core 10 + SQL Server in **every** environment (SQL Express locally) |
| Auth | JWT (HS256) in an HttpOnly cookie `clothinghub_auth`, revoked via `SessionVersion` |
| Hashing | `PasswordHasher<User>` (no Identity stores/UI) |
| Email | SMTP via MailKit; **not configured yet** (see README) |
| Backend tests | xUnit + `WebApplicationFactory` against a real `clothinghub_test` SQL Server database |

Do not add packages for what the framework already does (validation, mapping, mediator, rate limiting).

## 3. Accounts, roles and sessions

* Roles (Batch 0): **Customer** (every account), **Administrator**, **SuperAdministrator** (`RoleDefaults`, fixed
  ids). Policies: `Administrator` = Administrator or SuperAdministrator; `SuperAdministrator` = only that role.
  Batch 1 adds permission-based staff roles (PRD §3.5); new back-office endpoints then use permission policies.
* Nobody manages their own account through admin endpoints; only a super administrator manages accounts that
  hold an administrative role (`IUserService.EnsureCanManageAsync`).
* `AccountStatus`: Active, Suspended (with `SuspendedUntil`), Banned, Deactivated. `UserRules.CanSignIn`
  (SQL expression + in-memory twin) is the single definition of "may sign in / keep using a token".
* Customers sign in with **email** (unique, stored trimmed + lower-case). Profile: first name, last name, optional
  Philippine mobile number (stored `+639XXXXXXXXX`, `UserRules.NormalizePhone`), marketing opt-in.
* Every token carries `session_version`; `OnTokenValidated` rejects it unless the account can sign in and the
  version matches. Logout, password change/reset, role change and non-active status bump the version.
* Email verification and password reset use random tokens stored as SHA-256 hashes, sent in the URL fragment.
  `Auth:RequireEmailVerification` stays **false** until SMTP is configured. Until then admins can mark an email
  verified and issue a one-hour reset link.
* The first super administrator is created (or promoted) at startup from `Bootstrap:SuperAdmin*` settings (user
  secrets / environment variables only) while none exists.
* Secrets (`Jwt:Secret`, bootstrap password, SMTP, proxy secret, payment keys) are **never** committed: user
  secrets locally, environment variables on hosts.

## 4. API conventions

* Layout: `Common/` (claims, auth, policies, exceptions, extensions, middleware, logging, options, rate limiting,
  validation), `Controllers/`, `Data/` (DbContext, configurations, migrations, seeder, queries),
  `Domain/Entities/` and pure domain rules, `Dtos/`, `Services/`.
* Controllers are thin: bind, call one service method, return. No try/catch in controllers.
* Services take the DbContext directly (no repository layer). One interface per service only where it is a seam
  for tests or substitution.
* Throw `AppException` subclasses (400/401/403/404/409/429); `GlobalExceptionHandler` writes ProblemDetails.
  Unexpected errors return a generic 500.
* Never trust a user id from the route or body for "self" operations: use `User.GetUserId()`. Never trust a
  price, total, discount or stock figure from the client.
* Requests are classes with DataAnnotations; responses are immutable records; never return entities. Project to
  DTOs in SQL (`SelectDto()`), so sensitive columns are never read.
* IDs are application-generated GUIDs; timestamps are UTC `datetime2` read back as `DateTimeKind.Utc`; money is
  `decimal(18,2)` (PHP).
* Tables lower snake case, keys `{Entity}Id`, routes kebab case, JSON camelCase, enums as strings.
* Columns with database defaults use `.HasDefaultValue(x).ValueGeneratedNever()` (`RegisterSqlTests`).
* SQL Server uses `EnableRetryOnFailure`: write related rows in a **single `SaveChanges`**; use idempotency keys
  and `rowversion` / atomic conditional updates for concurrent writes (stock, orders, coupons, payments).
* Order lines keep snapshots (name, SKU, colour, size, unit price). Stock never changes without an inventory
  transaction row.
* Development applies migrations on startup; production never does.
* Security events go through `SecurityLog` (`[LoggerMessage]`, EventIds 5001–5099). Log ids, never passwords,
  tokens, email addresses or phone numbers.

## 5. Web conventions

* Standalone components, `ChangeDetectionStrategy.OnPush`, `inject()`, signals/`computed()`,
  `input()`/`output()`, `@if/@for/@switch`. No NgModules, no constructor injection, no `any`.
* Typed `nonNullable` reactive forms. Validators mirror the API rules; the API stays authoritative.
* Every route lazy-loads its component and sets a `title` (`… · ClothingHub`). Guards: `authGuard`, `roleGuard`
  (`data.roles`, use `STAFF_ROLES` for back-office pages), `guestGuard`. The storefront is public; only account,
  checkout-as-customer and `/admin` pages need guards.
* Layouts: `StoreLayout` (public header/footer) for the storefront and account; `AdminShell` (sidebar + top bar)
  for `/admin`.
* Never store tokens or user objects in browser storage. Role checks in the UI only control visibility.
* All colours come from the tokens in `src/styles.scss` (light theme, PRD §19). Component styles never hard-code
  colours. Shared primitives: `.panel`, `.btn`, `.form-field`, `.alert`, `.badge`, `.checkbox-field`.
* Prices are formatted with the `₱` currency pipe helper; never compute totals in the browser.
* Responsive: phone < 600px, tablet 600–899px, desktop ≥ 900px; tables become cards below 640px; 16px inputs on
  mobile; no horizontal scroll at 320px; respect `prefers-reduced-motion`.
* Accessibility: labels for every input, `role="alert"` for errors, `role="status"` for confirmations, visible
  focus, `aria-label` on icon-only buttons, colour never the only signal (e.g. sold-out sizes are struck through
  *and* labelled).

## 6. Tests

* API: `dotnet test` (needs local SQL Express; the test database `clothinghub_test` is dropped and migrated per
  run and guarded by `TestDatabaseGuard`). Cover every endpoint's success and 400/401/403/404/409/429 paths.
* Web: `npm test` and `npm run build` must both pass.
