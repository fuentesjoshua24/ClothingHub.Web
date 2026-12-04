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

**Batches 0–10 are built**: sign-in (the LoginTemplate foundation adapted for a store), access control
(permission-based staff roles, audit log, store settings), catalogue admin (categories, brands, colours, sizes,
products, variants, images, size charts, attributes), the storefront catalogue (home, listings with filters,
product pages), inventory (warehouses, stock levels and movements, adjustments, transfers, reservations) and the
bag and account (guest/customer cart with merge on sign-in, wishlist, address book), checkout with cash on delivery,
order operations (back-office orders and customers, customer order history), coupons, returns with refunds, and
engagement (verified reviews, banners, collections, information pages, newsletter sign-up, account notifications), and
reports and launch preparation (dashboard, sales report, CSV exports, SEO head tags and sitemap, security headers,
deployment guide). Diagrams of the system, database and flows: [docs/UML.md](docs/UML.md). **Nothing is deployed yet**: see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) and the open decisions in PRD §24.

| Works now | Notes |
|---|---|
| Register (email, first and last name, optional PH mobile, marketing opt-in, terms) | Email is the sign-in identifier |
| Sign in, sign out, 15-minute token with refresh, 10-minute idle timeout while signed in | Sign-out revokes every session |
| Account lockout (5 failures → 15 minutes), rate limits, CSRF origin check | From the template |
| Account page: name, phone, marketing opt-in, password change, email verification status | |
| Permission-based staff roles: 30 permission codes, 8 editable seeded staff roles, custom roles | Super administrators create, edit, delete and assign roles (Roles and Users pages) |
| Back office: overview, Users (search, suspend, ban, deactivate, reactivate), Roles, Audit log, Settings | Each page and endpoint needs its own permission; only super administrators manage staff accounts |
| Audit log of account, role and setting changes | Written in the same transaction as the change |
| Store settings (free-shipping threshold, return window, low-stock threshold, reservation minutes, COD) | Used by later batches |
| Admin fallbacks while SMTP is missing: mark email verified, create a one-hour reset link | |
| First super administrator created from `Bootstrap:*` settings | See setup below |
| Catalogue setup: two-level categories, brands, colours (SKU codes), size groups, size charts, attributes | Starter data (categories, colours, size groups, attributes) is added once to empty tables; no sample products or charts |
| Products: drafts, details and prices, variants generated per colour × size with SKUs, images (JPEG/PNG/WebP ≤ 5 MB), attribute values | Publish needs an active variant and an image; archived products are read-only, never deleted |
| Storefront: category bar and search, home sections, listings (`/shop`, `/c/:slug`, `/search`) with size/colour/brand/price/sale/gender/fit/in-stock filters and facet counts, product pages (`/p/:slug`) with colour and size choice, size guide, related products | Only live products are shown. Sold-out products stay listed with a badge; sold-out sizes are struck through and labelled; “Only N left” when low. Add to bag needs a size in stock |
| Bag (`/cart`): server-side cart for guests (HttpOnly `clothinghub_cart` cookie) and customers, merged on sign-in; quantities limited to min(10, stock); re-priced and stock-checked by the API on every load with price-change, lowered-quantity and sold-out warnings; free-shipping progress | Checkout is blocked while a line is sold out or unavailable |
| Checkout (`/checkout`) for guests and customers: contact, saved or new address, delivery options for the region, cash on delivery, summary priced by the API; confirmation page `/orders/:number` (guests via a secret link) | Online payment waits for a gateway choice (PRD Q4); order emails wait for SMTP |
| Back office Orders: list with search, status/payment/date filters and CSV export; detail with timeline; next status, ship with courier and tracking, cancel with reason (stock goes back); printable invoice and packing slip | Delivered marks cash on delivery Paid. Refunds go through returns |
| Coupons: % off, ₱ off or free shipping, with minimum, cap, dates, usage limits, new-customer / category / product rules; entered in the bag, re-checked at checkout, counted per order (Promotions page) | One code per order; a used code can only be deactivated |
| Returns: requested from the order page within the return window; staff approve, inspect (resellable items go back into stock) and record the refund (cash, bank transfer or e-wallet) on the Returns pages; customers follow them under Account → Returns | Refunds are recorded manually until a payment gateway exists; shipping is not refunded; return photos come later |
| Reviews: verified buyers (delivered order) review from the product page; staff publish, reject or take down with a reason and reply (Reviews page); helpful votes; stars and “Top rated” sort in the store; Account → Reviews | Review images come later |
| Content: home banners (hero/strip, schedule, image), collections (/collections/:slug, optional home section), information pages in a safe Markdown subset (/pages/:slug, optional footer link), announcement bar (Settings) | No page text is seeded; the legal pages need real text (PRD Q8) |
| Newsletter: footer sign-up with consent, unsubscribe link page, subscriber list with CSV export (Newsletter page) | Nothing is mailed until SMTP is configured |
| Notifications: order steps, return decisions/refunds and review moderation appear under Account → Notifications; unread count on the header bell (tablet/desktop) | No back-in-stock alerts yet |
| Emails (once `Email__*` is set, see docs/DEPLOYMENT.md): verification, password reset, order confirmation, each order step (prepared, shipped with tracking, out for delivery, delivered, cancelled) with payment method and amount, returns, newsletter welcome | Guests included. Review decisions are in-account only. Not yet tested with real SMTP |
| Dashboard on the back-office overview: sales, orders, average order, refunds, orders to fulfil, open returns, low stock, sales chart, best sellers, sales by category, payment status, recent orders (7/30/90 days) | Each section needs the permission for its data; all figures come from the database |
| Reports page: sales by day/week/month for any range up to 366 days; CSV exports of sales, stock and customers | Exports need “Export reports” plus the data's permission and are recorded in the audit log |
| SEO: the Worker writes title, description, canonical link, Open Graph and product data into product/category/collection/information pages; `/sitemap.xml` and `/robots.txt` | No server-side rendering (PRD Q7). Verified with unit tests; not yet run in a real Cloudflare Worker |
| Back office Customers: search, orders, lifetime spend, addresses, internal notes, profile edit, suspend/ban/reactivate | Staff accounts stay manageable only by super administrators |
| My orders (`/account/orders`), tracking on the order page, cancel before processing starts (customers, and guests via their order link) | |
| Back office Shipping page: delivery rates (fee, free-over amount, regions served) | No rates are seeded; checkout offers nothing until one exists |
| Account tabs: profile, addresses (up to 10 Philippine addresses with region, province, city, barangay, postal code; one default), wishlist (saved products; ones no longer sold stay listed) | On phones, Sign out and the wishlist are on the account tabs |
| Inventory: warehouses (one default, “Main warehouse” from starter data), stock per variant and warehouse, receive / remove / damage / count adjustments with a reason, transfers, movement history, low-stock thresholds (store setting or per variant), overview stock widget, stock on the product editor | Every change writes a movement row in the same save; concurrent changes are retried (no overselling). Reservations (reserve, release, commit, expire every minute) exist for checkout but have no endpoint until Batch 6 |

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

* `Jwt:Secret` is never in appsettings. Production refuses to start without `Jwt__Secret`. In Development a user secret
  is used when set; otherwise the API makes a random key per run (local sign-ins end when the API restarts).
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
| `Inventory:ReservationSweepSeconds` | appsettings (optional, default 60) | How often expired checkout reservations are released |
| `Storage:LocalPath` | appsettings.Development.json (`App_Data/media`, git-ignored) / env `Storage__LocalPath` | Folder for product images, served at `/api/media/*`. Empty = uploads refused (400) |

`appsettings.Production.json` and `wrangler.jsonc` contain the expected production hostnames
(`clothinghub-web.myproject24.workers.dev`, `clothinghub-api.runasp.net`). They are not deployed yet; correct
them when the hosting is set up.

## API surface (Batches 0–10)

`[CODE]` = required permission (PRD §3.5).

```
POST  /api/auth/register              { email, firstName, lastName, phoneNumber?, password, marketingOptIn, acceptTerms } → 201 (sets cookie)
POST  /api/auth/login                 { email, password } → 200 (sets cookie)
POST  /api/auth/refresh | logout | change-password
POST  /api/auth/forgot-password | reset-password | verify-email
POST  /api/auth/resend-verification   (signed in; 400 while SMTP is missing)
GET   /api/auth/settings              { requireEmailVerification, emailDeliveryEnabled }
GET   /api/users/me    PATCH /api/users/me { firstName, lastName, phoneNumber?, marketingOptIn }
GET   /api/admin/users?page&pageSize&search                    [USER_VIEW]
PATCH /api/admin/users/{id}/status { status, suspendedUntil? }  [USER_MANAGE]
POST  /api/admin/users/{id}/verify-email                       [USER_MANAGE]
POST  /api/admin/users/{id}/password-reset-link                [USER_MANAGE]
PUT   /api/admin/users/{id}/roles { roles }                    [USER_ASSIGN_ROLE]
GET   /api/admin/permissions | roles                           [USER_VIEW]
POST  /api/admin/roles   PUT|DELETE /api/admin/roles/{id}      [USER_ASSIGN_ROLE]
GET   /api/admin/audit-log?page&pageSize&action&entityType&entityId&userId   [AUDIT_VIEW]
GET   /api/admin/settings   PUT /api/admin/settings/{key} { value }          [SETTINGS_MANAGE]
GET   /api/admin/catalog/categories | brands | colors | size-groups | size-charts | attributes   [CATALOG_MANAGE or PRODUCT_VIEW]
POST  /api/admin/catalog/{list}   PUT|DELETE /api/admin/catalog/{list}/{id}  [CATALOG_MANAGE]
GET   /api/admin/products[/{id}]                                             [PRODUCT_VIEW]
POST  /api/admin/products   PUT /api/admin/products/{id}                     [PRODUCT_CREATE / PRODUCT_UPDATE]
POST  /api/admin/products/{id}/publish | unpublish | archive | restore      [PRODUCT_PUBLISH / PRODUCT_DELETE / PRODUCT_UPDATE]
POST  /api/admin/products/{id}/variants/generate   PUT|DELETE …/variants/{id}   [PRODUCT_UPDATE]
POST  /api/admin/products/{id}/images (multipart)   PUT …/images/order   PUT|DELETE …/images/{id}   [PRODUCT_UPDATE]
PUT   /api/admin/products/{id}/attributes { values }                         [PRODUCT_UPDATE]
GET   /api/media/{key}                                                       (public image files)
GET   /api/store/home | categories                                           (anonymous)
GET   /api/store/products?category&q&colors&sizes&brands&gender&fit&minPrice&maxPrice&onSale&inStock&sort&page   (anonymous, + facets)
GET   /api/store/products/{slug}                                             (anonymous; variant stock InStock|Low|Out, left when low)
GET   /api/admin/inventory?page&pageSize&search&status&warehouseId | /summary | /variants/{id}   [INVENTORY_VIEW]
POST  /api/admin/inventory/adjustments { variantId, warehouseId?, kind, quantity, reason }    [INVENTORY_ADJUST]
POST  /api/admin/inventory/transfers { variantId, fromWarehouseId, toWarehouseId, quantity, reason }   [INVENTORY_TRANSFER]
GET   /api/admin/inventory/warehouses [INVENTORY_VIEW]   POST | PUT …/warehouses/{id} [INVENTORY_ADJUST]
GET   /api/cart   POST /api/cart/items { variantId, quantity }   PATCH|DELETE /api/cart/items/{id}   (guest cookie or signed in)
GET   /api/store/regions                                                     (anonymous)
GET|POST /api/account/addresses   PUT|DELETE …/addresses/{id}   POST …/addresses/{id}/default   (signed in)
GET|POST /api/account/wishlist   DELETE /api/account/wishlist/{productId}    (signed in)
POST  /api/checkout/quote { region?, shippingRateId? }                       (guest cookie or signed in)
POST  /api/orders { idempotencyKey, email?, phone, address, saveAddress, shippingRateId, paymentMethod, expectedTotal } → 201
GET   /api/orders/{number}                                                   (owner, or guest with X-Order-Token header)
GET|POST /api/admin/shipping-rates   PUT|DELETE /api/admin/shipping-rates/{id}   [SETTINGS_MANAGE]
POST  /api/orders/{number}/cancel                                            (owner, or guest with X-Order-Token)
GET   /api/account/orders?page                                               (signed in)
GET   /api/admin/orders?search&status&paymentStatus&from&to&page | /export | /{number}   [ORDER_VIEW]
POST  /api/admin/orders/{number}/status | /ship                              [ORDER_UPDATE_STATUS]
POST  /api/admin/orders/{number}/cancel { reason }                          [ORDER_CANCEL]
GET   /api/admin/customers?search&status&page | /{id}                        [CUSTOMER_VIEW]
PUT   /api/admin/customers/{id}   POST …/{id}/notes                          [CUSTOMER_UPDATE]
PATCH /api/admin/customers/{id}/status { status, suspendedUntil? }           [CUSTOMER_SUSPEND]
POST|DELETE /api/cart/coupon { code }                                        (guest cookie or signed in)
GET   /api/admin/coupons [PROMOTION_VIEW]   POST | PUT|DELETE …/{id} [PROMOTION_MANAGE]
POST  /api/orders/{number}/returns { items, reason, note? }                  (owner, or guest with X-Order-Token)
GET   /api/account/returns                                                   (signed in)
GET   /api/admin/returns | /{number} [RETURN_VIEW]   POST …/decision [RETURN_DECIDE]   …/inspection [INVENTORY_ADJUST]   …/refund [ORDER_REFUND]
GET   /api/store/content | collections/{slug} | pages/{slug}              (anonymous: announcement + footer pages, collection, published page)
GET   /api/store/products/{slug}/reviews?sort&page                     (anonymous; signed in adds eligibility and "voted")
GET|POST /api/account/reviews   DELETE /api/account/reviews/{id}       (signed in; POST needs a delivered order item, 403 otherwise)
POST  /api/reviews/{id}/helpful                                        (signed in; not one's own review)
GET   /api/admin/reviews?status&rating&search&page   POST …/{id}/moderate   PUT …/{id}/reply   [REVIEW_MODERATE]
GET|POST /api/admin/content/banners | collections | pages   PUT|DELETE …/{id}   POST …/banners/{id}/image   [CONTENT_MANAGE]
POST  /api/newsletter/subscribe { email, consent } → 202 | unsubscribe { token } → 204   (anonymous, rate limited per IP)
GET   /api/admin/newsletter [PROMOTION_VIEW]   GET …/export | POST …/{id}/unsubscribe [PROMOTION_MANAGE]
GET   /api/account/notifications?page | …/unread-count   POST …/{id}/read | …/read-all   (signed in)
GET   /api/admin/dashboard?from&to                                    [DASHBOARD_VIEW; sales need REPORT_VIEW, orders ORDER_VIEW, returns RETURN_VIEW, stock INVENTORY_VIEW]
GET   /api/admin/reports/sales?from&to&grouping=Day|Week|Month          [REPORT_VIEW]  (Philippine dates, ≤ 366 days)
GET   /api/admin/reports/sales/export | inventory/export | customers/export → text/csv   [REPORT_EXPORT + REPORT_VIEW | INVENTORY_VIEW | CUSTOMER_VIEW; audited]
GET   /api/store/seo?path=/p/{slug} | /c/… | /collections/… | /pages/…   (anonymous; 404 when not live)   GET /api/store/sitemap
GET   /health
```
