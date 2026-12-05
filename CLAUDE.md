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
7. **Any change to the database, operational seed data, or an application flow (including auth/invitation flows without a schema change) ships with both of these, in the same change:**
   - `docs/UML.md` updated (ER, state and sequence diagrams, flow → tables matrix, "last updated" line), copied to both
     repositories, and every Mermaid block still parses.
   - The deploy script regenerated with `ClothingHub.API/deploy/generate-migration-script.ps1` (never
     `dotnet ef migrations script` alone: it lacks the SET options). Keep `deploy/operational-seed.sql` aligned with
     `Data/CatalogStarterData.cs`; test with `sqlcmd -b` on local `clothinghub_test` only: apply once to a fresh test
     database, then rerun against that populated database to verify idempotency. Never use `clothinghub_db` for these
     checks. The owner runs this script on production by hand.
   The deploy script includes migration-seeded roles/permissions and non-secret operational starter data, but never
   creates users or embeds passwords. The first SuperAdministrator is created at API startup from `Bootstrap:*`
   secrets; remove those settings after the first account is provisioned.
   Raw SQL in a migration that touches columns added in the same migration goes through `EXEC(N'...')`.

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

* Access is **permission-based** (PRD §3.5). Every back-office endpoint has `[Authorize(Policy = Permissions.X)]`
  (each code in `Permissions` is a policy); controllers under `/api/admin` also carry `Policies.BackOffice`. Never
  check role names for access. Permissions are loaded from the database per request (`OnTokenValidated`), so role
  permission edits apply immediately; role *membership* changes bump `SessionVersion`.
* Roles are data: system roles **Customer** and **SuperAdministrator** are fixed (`RoleDefaults`); seeded staff
  roles are editable; `USER_ASSIGN_ROLE` is reserved to SuperAdministrator (`Permissions.Reserved`). A new module
  adds its permission codes to `Permissions.All` and a migration (and grants them to SuperAdministrator).
* Nobody manages their own account through admin endpoints; only a super administrator manages accounts that
  hold any staff role (`IUserService.EnsureCanManageAsync`).
* Administrative changes record an audit entry with `IAuditTrail.Record(...)` **before** the same `SaveChanges`
  (never a separate save). Never put secrets (reset links, tokens) in audit summaries.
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
* Order lines keep snapshots (name, SKU, colour, size, unit price).
* Inventory (PRD §5): every stock change goes through `InventoryService`, which checks the pure
  `Domain/Inventory/InventoryRules`, changes the `InventoryLevel` and adds an `InventoryTransaction` in **one**
  `SaveChanges`, retrying on `rowversion` conflicts. Never update `OnHand`/`Reserved` anywhere else, never remove
  reserved stock, and never delete warehouses, movements or variants with stock history. Checkout (Batch 6) uses
  `ReserveAsync` / `CommitAsync` / `ReleaseAsync`; `ReservationExpiryService` expires holds. The storefront shows
  stock status only (exact count only when low); the low-stock threshold is the variant override or the store setting.
* Cart (PRD §6.4): `CartService` owns resolution (guest cookie token → SHA-256 hash, or the signed-in user), the
  lazy merge after sign-in, and re-pricing/stock checks on every read (`Domain/Shopping/CartRules`). The controller
  only sets or clears the `clothinghub_cart` cookie (`AppCookies`). Never trust prices or totals from the client;
  never store the raw guest token. Account endpoints (`/api/account/*`) always use `User.GetUserId()`; another
  customer's address id is a 404. Region codes come from `PhilippineRegions`; never branch on a region name.
* Orders (PRD §6.5, §7): `OrderService.PlaceAsync` is the only way to create an order: one SaveChanges with the order,
  snapshot items, address, payment, first status row, stock taken through `IInventoryService.StageSaleAsync` (which
  never saves itself) and the emptied cart; a `DbUpdateException` retries the whole step. Refuse (409) when the bag
  changed or `expectedTotal` differs. Status changes only through `OrderStateMachine` and always add an
  `OrderStatusChange`. Orders, items and payments are never deleted. Guest order access uses the hashed link token,
  sent in the `X-Order-Token` header (never a query string). Online payments are "Paid" only from a verified webhook.
* Order operations go through `OrderOperationsService`: the API decides which actions are valid (`ManualNext`,
  `CanShip`, `CanCancel`) and the web app only shows them. Cancelling restocks through
  `IInventoryService.StageRestockAsync` in the same save. Dates in filters and CSV are Philippine time
  (`OrderRules.PhilippineDayStartUtc`); every CSV value goes through `OrderRules.CsvField`.
* Discounts (PRD §8): all coupon math is in `Domain/Pricing/PricingCalculator` (round half away from zero, discount
  spread over eligible lines). `ICouponService.EvaluateAsync` loads the facts; the bag, the quote and order placement
  all use it. Usage is counted only inside `OrderService.PlaceAsync`'s save and released when an order is cancelled.
* Returns (PRD §7.4): only through `ReturnService` and `Domain/Returns/ReturnRules`; restock happens only at inspection
  (`IInventoryService.StageReturnAsync`); refunds are recorded `Refund` rows (never deleted) and drive the payment and
  order statuses.
* Reviews (PRD §9): only through `ReviewService` and `Domain/Engagement/ReviewRules`. `Product.RatingAverage`/`RatingCount`
  are derived: never set them directly; `RecomputeRatingAsync` rewrites them from approved reviews after every change.
* Notifications (PRD §13): `INotificationService.Stage` adds the row to the caller's save (never a separate save). Which
  order steps are announced and what notifications and emails say (payment method, amount due/received, totals) is
  `Domain/Orders/OrderMessages` only. Emails are sent after the save, best effort; never put staff notes or a guest's
  order token in a status email.
* Reports (PRD §12): definitions (Philippine days, what counts as a sale, periods, ranges) live only in
  `Domain/Reports/ReportRules`; `ReportService` queries. Dashboard sections are filled per permission — never return a
  section the caller cannot see. Every CSV export goes through `OrderRules.CsvField` and is audited (`report.export`).
* SEO (PRD Q7): no SSR. `src/seo.ts` (pure, escaped) + the Worker write head tags from `GET /api/store/seo`; a new public
  page type needs a case in `SeoService.PageAsync`, `isSeoPath` and `run_worker_first` in `wrangler.jsonc`.
* Deployment: production never migrates on startup; ship schema changes with the idempotent script
  (`deploy/clothinghub-migrations.sql`, see docs/DEPLOYMENT.md). Responses under private API prefixes are `no-store`
  (`SecurityHeadersMiddleware`).
* CMS content (PRD §10): page bodies are Markdown rendered by `shared/markdown` (parsed to data, bound as text) —
  never use `innerHTML` or bypass sanitising for store content. Links must pass `ContentRules.IsSafeLink` /
  `isSafeLink` (store path or https only).
* Catalogue: customers buy **variants** (product × colour × size, unique SKU), never the parent product. Pure rules
  (slugs, SKUs, prices, status transitions, publish checks) live in `Domain/Catalog/CatalogRules.cs` with unit
  tests. Products are archived, never deleted; a live (Active) product must keep passing the publish checks.
  Reference data in use (categories, brands, colours, sizes) is never deleted (409).
* Images: never in SQL Server. Store through `IImageStorage` (key + metadata in `product_images`), accept only
  JPEG/PNG/WebP detected from the bytes (`ImageStorage.Detect`), ≤ 5 MB, served from `/api/media/*`. Delete the file
  only after the row is gone.
* Storefront (`/api/store/*`, anonymous): every query starts from `StoreCatalogService.IsLive` (Active product,
  active category and main category, active or no brand, at least one active variant). Prices shown are the
  stored `Product.MinPrice`/`MaxPrice`, refreshed by `ProductService` on every product save (`CatalogRules.PriceRange`);
  never compute them in the browser. SQL Server cannot aggregate expressions that mix a subquery's columns with
  outer columns, so keep such values denormalized rather than in `Min(x ?? outer)` queries.
* Development applies migrations on startup; production never does.
* Security events go through `SecurityLog` (`[LoggerMessage]`, EventIds 5001–5099). Log ids, never passwords,
  tokens, email addresses or phone numbers.

## 5. Web conventions

* Standalone components, `ChangeDetectionStrategy.OnPush`, `inject()`, signals/`computed()`,
  `input()`/`output()`, `@if/@for/@switch`. No NgModules, no constructor injection, no `any`.
* Typed `nonNullable` reactive forms. Validators mirror the API rules; the API stays authoritative.
* Every route lazy-loads its component and sets a `title` (`… · ClothingHub`). Guards: `authGuard`,
  `permissionGuard` (`data.permissions` = any of these codes from `core/auth/permissions.ts`; none = any staff
  permission), `guestGuard`. Each back-office page has a permission and a matching `ADMIN_NAV_ITEMS` entry; buttons
  for actions the user lacks are hidden (`AuthService.hasPermission`). The storefront is public; only account,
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
