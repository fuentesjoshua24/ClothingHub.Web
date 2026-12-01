# ClothingHub – Product Requirements & Build Plan

> Working name: **ClothingHub**. This document says **what** to build and in which order. `CLAUDE.md` says
> **how** (coding standards). `README.md` says how to run it. Status: **Batch 0 (entry point / sign-in) built**;
> everything else is planned.
>
> Repositories: `ClothingHub.Web` (Angular SPA + Cloudflare Worker, this file) and `ClothingHub.API`
> (ASP.NET Core Web API + EF Core + SQL Server). The sign-in foundation was ported from `LoginTemplate`
> (originally IConnect / BattleGrounds) and adapted for a store (§3).

---

## 1. Vision and scope

ClothingHub is a fashion e-commerce platform for the Philippine market: a customer storefront (browse, size and
colour variants, cart, checkout, orders, returns) plus a back office for staff (catalogue, inventory, orders,
customers, promotions, content, reports). It must run the whole store operation, not only show products.

| Interface | Who | Purpose |
|---|---|---|
| Storefront | Guests and customers | Browse, search, filter, product details, cart, checkout, account, orders, wishlist, reviews, returns |
| Back office (`/admin`) | Staff, by permission | Products, variants, inventory, orders, customers, promotions, content, reports, users |

Design direction: premium minimalist storefront (large imagery, generous whitespace, clean typography), practical
size selection and clear product information, strong filtering, a modern admin dashboard.

### 1.1 Project decisions (assumed — confirm in §24)

| # | Decision | Assumed answer | Effect |
|---|---|---|---|
| D1 | Business model | Own/curated store, **multi-brand ready** (brand table), single seller | No marketplace/seller accounts |
| D2 | Scope | MVP first (§22), production quality | Build in batches; no throwaway code |
| D3 | Platforms | Responsive website (phone → desktop) | Mobile app later (§21) |
| D4 | Hosting | Same as template: Cloudflare Workers (web) + MonsterASP (API + SQL Server) | To confirm |
| D5 | Currency / market | PHP (₱) only, Philippines shipping only | Multi-currency later |
| D6 | Payments | Gateway-based (GCash, Maya, cards, online banking) + Cash on Delivery; **COD first** | Gateway chosen in Batch 6 |
| D7 | Visual identity | Minimalist light theme (palette §19) | Tokens in `styles.scss` |
| D8 | Guest checkout | Supported (email + phone captured on the order) | Orders may have no UserId |
| D9 | Email (SMTP) | **Not configured yet** — all email flows log and drop | Admin fallbacks exist (§3.4) |

---

## 2. Architecture

```
Browser ──HTTPS──▶ Cloudflare Worker (ClothingHub.Web)
                     ├─ serves the Angular build (SPA)
                     └─ proxies /api/* ──▶ ASP.NET Core Web API (ClothingHub.API) ──▶ SQL Server
                                             └─ later: object storage (images), payment gateway, SMTP/SMS
```

* **Modular monolith** in one API project, organised by feature (`Controllers/`, `Services/`, `Domain/Entities/`,
  `Dtos/`, `Data/`). Pure rules (pricing, discounts, stock math, order state machine) live in `Domain/` classes
  with no EF or HTTP dependency so they are unit-testable.
* Deliberate differences from a generic “clean architecture” blueprint: no repository layer (services use the
  DbContext), no MediatR/AutoMapper/FluentValidation (DataAnnotations + DTO projection), no ASP.NET Identity stores
  (`PasswordHasher<User>` + our own tables). Serilog/Swagger UI are optional later; OpenAPI JSON is on in
  Development.
* Auth: JWT in an HttpOnly cookie (`clothinghub_auth`), revocable through `SessionVersion`; CSRF origin check;
  rate limits; account lockout. See §3.
* SEO: the storefront starts as an SPA. **Server-side rendering / prerendering of product and category pages is
  an open decision (Q7)** for Batch 10; routes and titles are already SEO-friendly (`/p/{slug}`, `/c/{slug}`).
* Images are **not** stored in SQL Server: object storage (Cloudflare R2 assumed) + URL/metadata rows.

---

## 3. Accounts, authentication and roles (Batch 0 – built)

### 3.1 Accounts

| Field | Rule |
|---|---|
| Email | Required, unique (stored trimmed + lower-case), max 254. **Sign-in identifier.** |
| First name / last name | Required, max 50 each |
| Phone | Optional, Philippine mobile (`09XXXXXXXXX` or `+639XXXXXXXXX`), stored as `+639XXXXXXXXX` |
| Password | 8–100 chars, at least one letter and one number, no leading/trailing spaces |
| Marketing opt-in | Optional checkbox, default off (newsletter consent) |
| Terms | Must accept Terms & Privacy Policy at registration (timestamp stored) |

Changes from the template: no username, display name or country — customers sign in with **email**; a store needs
first/last name and a phone for deliveries. `AccountStatus`: Active, Suspended (until a date), Banned,
Deactivated. `UserRules.CanSignIn` is the single definition of “may sign in / keep using a token”.

### 3.2 Sessions and security (kept from the template)

* 15-minute JWT in HttpOnly cookie, refreshed every 5 minutes while active; 10-minute idle sign-out on the web
  (applies only while signed in; guests browse freely).
* `session_version` claim: logout, password change/reset, role change and non-active status revoke all sessions.
* Lockout: 5 consecutive failures → 15 minutes. Rate limits: auth 10/min/IP, password reset 5/15 min/IP,
  account 30/min/user, global 120/min.
* CSRF: state-changing requests carrying the cookie must come from an allowed origin.
* Security events through `SecurityLog` (EventIds 5001–5099); ids only, never emails/passwords/tokens.

### 3.3 Roles

Batch 0 keeps three roles; Batch 1 replaces the coarse admin role with permission-based staff roles.

| Role (Batch 0) | Meaning |
|---|---|
| **Customer** | Every account |
| **Administrator** | Back office access (Users page in Batch 0) |
| **SuperAdministrator** | Everything; manages staff accounts and roles |

Only a super administrator manages accounts that hold an administrative role; nobody manages their own account
through admin endpoints. The first super administrator is created at startup from `Bootstrap:*` secrets.

### 3.4 Email not configured (SMTP)

Until SMTP is configured: verification and reset emails are logged and dropped, `Auth:RequireEmailVerification`
stays `false`, and staff can **mark an email verified** and **issue a one-hour reset link** from the Users page.
Later, when SMTP works: order confirmation, shipping updates, password reset, verification, back-in-stock.

### 3.5 Planned permission model (Batch 1)

Roles are data; permissions are codes checked by policies (`[Authorize(Policy = Permissions.ProductCreate)]`),
resolved per request and cached by user + `SessionVersion`.

```
PRODUCT_VIEW PRODUCT_CREATE PRODUCT_UPDATE PRODUCT_DELETE PRODUCT_PUBLISH
CATALOG_MANAGE (categories, brands, colours, sizes, size charts, attributes)
INVENTORY_VIEW INVENTORY_ADJUST INVENTORY_TRANSFER
ORDER_VIEW ORDER_UPDATE_STATUS ORDER_CANCEL ORDER_REFUND
RETURN_VIEW RETURN_DECIDE
CUSTOMER_VIEW CUSTOMER_UPDATE CUSTOMER_SUSPEND
PROMOTION_VIEW PROMOTION_MANAGE
CONTENT_MANAGE (banners, collections, pages)
REVIEW_MODERATE
REPORT_VIEW REPORT_EXPORT
USER_VIEW USER_MANAGE USER_ASSIGN_ROLE
SETTINGS_MANAGE AUDIT_VIEW
```

| Module | Super Admin | Store Mgr | Product Mgr | Inventory Mgr | Order Mgr | Marketing | Support | Finance | Content |
|---|---|---|---|---|---|---|---|---|---|
| Dashboard | Full | Full | Limited | Limited | Limited | Limited | Limited | Limited | — |
| Products / catalogue | Full | Full | Full | View | View | View | View | — | View |
| Inventory | Full | Full | View | Full | View | — | — | — | — |
| Orders | Full | Full | — | View | Full | — | View | View | — |
| Returns / refunds | Full | Full | — | Restock | Decide | — | Create/View | Refund | — |
| Customers | Full | Full | — | — | View | View (opt-in only) | Full (no suspend) | View | — |
| Promotions | Full | Full | — | — | — | Full | — | View | — |
| Content (CMS) | Full | Full | — | — | — | Full | — | — | Full |
| Reviews | Full | Full | Moderate | — | — | Moderate | Moderate | — | — |
| Reports | Full | Full | Limited | Limited | Limited | Limited | — | Full | — |
| Users & roles | Full | View | — | — | — | — | — | — | — |
| Settings / audit | Full | View | — | — | — | — | — | — | — |

Customers only ever reach their own data, always via `User.GetUserId()`.

---

## 4. Catalogue model (Batch 2–3)

### 4.1 Core rule

**A sellable item is a variant (product × colour × size), never the parent product.** Cart items, order items,
stock and reservations all point at `ProductVariant`.

| Entity | Notes |
|---|---|
| Category | Tree (`ParentCategoryId`), slug, sort order, active flag. Seed: Men, Women, Kids, Accessories, Footwear + subcategories (marked as seed data) |
| Brand | Name, slug, logo URL, active |
| Product | Name, slug, description, brand, category, gender (Men/Women/Unisex/Kids), base price, compare-at (sale) price, material, care instructions, fit, collection/season, status, published-at, featured/best-seller flags, tags, SEO title/description, model info (height, size worn) |
| Colour | Master table: name, hex, sort |
| SizeGroup / Size | Alpha (XXS…3XL), numeric waist (28…40), kids (2Y…12Y), footwear (EU/US), One Size |
| ProductVariant | SKU (unique), product, colour, size, price override, barcode, active, low-stock threshold |
| ProductImage | URL, alt text, sort, kind (front/back/side/detail/model/lifestyle/measurement), optional colour |
| ProductAttribute / Value | Attributes per category (pattern, sleeve, neckline, length, occasion…) |
| SizeChart / Measurement | Per category (optionally brand): size × measurement (chest, waist, hip, inseam, length…) in cm |

Product statuses: **Draft → Active ⇄ Inactive → Archived**. “Out of stock” is **derived** from variant stock, not
stored. Products with orders are archived, never hard-deleted.

SKU format (generated, editable): `{PRODUCTCODE}-{COLOURCODE}-{SIZE}`, e.g. `TS001-BLK-M`.

### 4.2 Attributes reference

| Attribute | Values (initial seed) |
|---|---|
| Gender | Men, Women, Unisex, Kids |
| Fit | Slim, Regular, Relaxed, Oversized |
| Material | Cotton, Polyester, Linen, Denim, Wool, Blend |
| Pattern | Plain, Striped, Floral, Printed, Checked |
| Sleeve | Sleeveless, Short, Long |
| Neckline | Round, V-neck, Polo, Collared |
| Length | Cropped, Regular, Long |
| Season | Summer, Rainy, All season |
| Occasion | Casual, Formal, Sportswear |

Attributes apply per category (neckline only for tops, inseam only for bottoms): configured, not hard-coded.

---

## 5. Inventory (Batch 4)

| Entity | Notes |
|---|---|
| Warehouse | Start with one (“Main”); the model supports many |
| InventoryLevel | Variant × warehouse: `OnHand`, `Reserved`, `rowversion`. Available = OnHand − Reserved |
| InventoryTransaction | Every change: type (StockIn, StockOut, Adjustment, Reservation, Release, Sale, Return, Damage, TransferIn/Out), quantity, before/after, reason, user, reference (order/return), time |
| StockReservation | Order, variant, quantity, expires-at (15 minutes for unpaid online payment) |

Rules:
1. Never change stock without an `InventoryTransaction` (single `SaveChanges`).
2. Overselling is prevented with an atomic conditional update
   (`UPDATE … SET Reserved += @q WHERE OnHand - Reserved >= @q`) inside the order transaction; 0 rows → 409.
3. Unpaid reservations expire via a background job and release stock.
4. Returned items are **not** automatically sellable: inspection decides restock vs damaged.
5. Low-stock alert when Available ≤ threshold (dashboard widget; email later).

---

## 6. Storefront (Batch 3, 5, 6)

### 6.1 Pages

| Route | Page |
|---|---|
| `/` | Home: hero banner, featured categories, new arrivals, best sellers, collections, promo banners, newsletter (all from CMS/data; empty sections hide) |
| `/c/:slug` | Category listing |
| `/collections/:slug` | Collection listing |
| `/search?q=` | Search results |
| `/p/:slug` | Product details |
| `/cart` | Cart |
| `/checkout` | Checkout (steps) |
| `/orders/:number` | Order confirmation / tracking (owner, or guest with a token) |
| `/account`, `/account/orders`, `/account/addresses`, `/account/wishlist`, `/account/returns` | Customer account |
| `/login`, `/reset-password`, `/verify-email`, `/terms` | Auth and legal (built) |
| `/pages/:slug` | CMS pages (About, Contact, FAQ, Shipping & Returns, Privacy) |

### 6.2 Listing (search and filters)

Sort: newest, price ↑/↓, popularity (units sold, 30 days), rating. Filters: category, price range, size, colour,
brand, material, fit, availability (in stock only), on sale. Badges: New (≤ 30 days), Sale, Best seller, Low stock.
Server-side paging (24 per page, “Load more”). Facets with counts come from the API. Grid: 2 columns phone,
3 tablet, 4 desktop. Quick view is optional (later).

### 6.3 Product details

Gallery (multiple angles, zoom, colour-specific images), name, brand, price / sale price, colour swatches, **size
buttons (not a dropdown)**, unavailable sizes visibly disabled (not hidden), availability updates when colour or
size changes, quantity, Add to cart, Add to wishlist, size guide (size chart dialog), fit and model info, material
and care, description, reviews summary + list, related products. Add to cart is disabled until a size is chosen
and the variant has stock.

### 6.4 Cart

* Items are variants; adding the same variant again increments quantity. Max per line = min(10, available).
* Guest cart: server-side, identified by an HttpOnly `clothinghub_cart` cookie (random id). On sign-in the guest
  cart **merges** into the customer cart.
* Prices, discounts, shipping and totals are **always recalculated by the API**; the client sends only variant ids
  and quantities. The cart warns when a price changed or stock dropped.

### 6.5 Checkout

1. Contact (email/phone; prefilled when signed in) — guest checkout allowed.
2. Shipping address (saved or new; PH region / province / city / barangay, postal code).
3. Shipping method (configured rates, e.g. Metro Manila vs provincial; free-shipping threshold from settings or a
   promotion).
4. Payment method (COD first; gateway in Batch 6).
5. Review (lines, discount, shipping, total) → Place order (client-generated idempotency key).
6. Confirmation: order number `CH-YYMMDD-XXXXX`; email once SMTP works.

Placing an order is one transaction: re-price, validate the coupon, reserve stock atomically, create order + items
+ address snapshot + payment record, record coupon usage. Online payment success is trusted only from the
gateway webhook (signature verified), never from the browser.

### 6.6 Customer account

Profile (name, phone, email-verified status, marketing opt-in) and password change (built), addresses (multiple,
one default), order history and tracking, wishlist (product level), reviews written, returns, notification
preferences.

---

## 7. Orders, payments, shipping (Batch 6–7)

### 7.1 Order state machine (validated transitions only)

```
PendingPayment ─paid─▶ Confirmed ─▶ Processing ─▶ Packed ─▶ Shipped ─▶ OutForDelivery ─▶ Delivered
      │                    │            │           │
      └─expired/failed─▶ Cancelled ◀────┴───────────┘   (staff, before Shipped: releases stock, refunds if paid)
COD orders start at Confirmed; the COD payment is marked Paid when the order is Delivered.
Delivered ─(approved return)─▶ PartiallyReturned / Returned;   payments: Paid ─▶ PartiallyRefunded / Refunded
```

Transitions live in a pure `OrderStateMachine` class with unit tests; every change writes an
`OrderStatusHistory` row (from, to, user, note, time).

### 7.2 Entities

| Entity | Notes |
|---|---|
| Order | Number (unique), user (nullable for guests), guest email/phone, status, currency PHP, subtotal, discount, shipping, total (`decimal(18,2)`), coupon snapshot, placed-at, idempotency key (unique), `rowversion` |
| OrderItem | Variant id + **snapshots**: product name, SKU, colour, size, image URL, unit price, quantity, discount, line total |
| OrderAddress | Shipping (and billing) snapshot |
| OrderStatusHistory | Audit of transitions |
| Payment | Order, method (COD, GCash, Maya, Card, OnlineBanking), provider, provider reference, amount, status (Pending, Authorized, Paid, Failed, Refunded), webhook event id, timestamps |
| Refund | Payment, amount, reason, status, staff |
| Shipment / ShipmentEvent | Courier, tracking number, status timeline |
| ShippingMethod | Name, base rate, free-over amount, active |

Never store card numbers or CVVs. PH gateway candidates: PayMongo, Xendit, Maya Business (Q4).

### 7.3 Back-office order tools

List with search (order number, customer email/phone) and filters (status, payment status, date range); details
with timeline; only valid status actions shown; tracking number entry; cancel with reason; refunds; printable
invoice / packing slip; CSV export.

### 7.4 Returns and refunds (Batch 8)

Customer requests a return for delivered items within the return window (setting, default 7 days): items and
quantities, reason, optional photos. Support/Order manager approves or rejects → item received → inspection
(restock / damaged) → Finance refunds → statuses and inventory updated → customer notified.

---

## 8. Promotions (Batch 8)

Coupon: code (unique, case-insensitive), type (Percentage, FixedAmount, FreeShipping), value, maximum discount,
minimum subtotal, start/end, total usage limit, per-customer limit, eligibility (all / new customers / categories /
products), active. Automatic sales: compare-at price on products/variants or category sales. BOGO later. One coupon
per order. All discount math in a pure `PricingCalculator` with unit tests; the API validates every discount at
checkout. Example: `WELCOME10` = 10% off, minimum ₱1,000, cap ₱300, 500 uses.

## 9. Reviews (Batch 9)

Only verified purchasers (delivered order item) review a product, once per product. 1–5 stars, title, text,
optional images, fit feedback (runs small / true to size / runs large). Moderation queue (approve / reject / hide),
staff reply, helpful votes. Average rating and count kept on the product row.

## 10. Content management (Batch 9)

Banners (image, headline, link, schedule, placement), homepage sections (ordered, typed), collections (curated
product lists), CMS pages (About, Contact, FAQ, Shipping & Returns, Terms, Privacy) in Markdown rendered safely,
announcement bar text, newsletter subscribers (opt-in, unsubscribe token).

## 11. Customers (back office, Batch 7)

Search customers, profile, addresses, orders, lifetime spend, status (suspend/reactivate exists from Batch 0),
internal notes. Sensitive fields only for roles with `CUSTOMER_VIEW`.

## 12. Dashboard and reports (Batch 10)

KPI cards (revenue, orders, average order value, pending orders, low-stock count), revenue chart
(day/week/month), best sellers, sales by category, payment status distribution, recent orders, pending returns.
All numbers come from real queries — **no mock figures in the UI**. CSV export for sales, inventory, customers.

## 13. Notifications (Batch 9)

Stored notifications (order status, return decisions, back-in-stock) in the account; email once SMTP is
configured; SMS later.

## 14. Audit log (Batch 1)

`audit_log`: user, action, entity type, entity id, summary/JSON diff, IP, time. Written for role and permission
changes, user status changes, price changes, inventory adjustments, order cancellations, refunds, promotion and
settings changes. Viewable with `AUDIT_VIEW`.

---

## 15. Data model summary (SQL Server)

Conventions: lower snake case tables, `{Entity}Id` GUID keys generated by the app, `datetime2` UTC,
`decimal(18,2)` money, unique indexes on email, SKU, slugs, order number, coupon code, idempotency key;
`rowversion` on inventory levels, orders, coupons; archive instead of delete for products and business records.

| Area | Tables |
|---|---|
| Accounts (built) | `users`, `roles`, `role_mapping` |
| Access (B1) | `permissions`, `role_permissions`, `audit_log`, `store_settings` |
| Catalogue (B2) | `categories`, `brands`, `products`, `product_images`, `colors`, `size_groups`, `sizes`, `product_variants`, `product_attributes`, `product_attribute_values`, `size_charts`, `size_chart_measurements`, `tags`, `product_tags` |
| Inventory (B4) | `warehouses`, `inventory_levels`, `inventory_transactions`, `stock_reservations` |
| Shopping (B5) | `carts`, `cart_items`, `wishlist_items`, `user_addresses` |
| Orders (B6–7) | `orders`, `order_items`, `order_addresses`, `order_status_history`, `payments`, `refunds`, `shipments`, `shipment_events`, `shipping_methods` |
| Marketing (B8–9) | `coupons`, `coupon_usages`, `collections`, `collection_products`, `banners`, `cms_pages`, `newsletter_subscribers`, `reviews`, `review_images`, `review_votes`, `notifications` |
| Returns (B8) | `return_requests`, `return_items` |

```mermaid
erDiagram
  CATEGORIES ||--o{ PRODUCTS : classifies
  BRANDS ||--o{ PRODUCTS : makes
  PRODUCTS ||--o{ PRODUCT_VARIANTS : has
  COLORS ||--o{ PRODUCT_VARIANTS : colour
  SIZES ||--o{ PRODUCT_VARIANTS : size
  PRODUCTS ||--o{ PRODUCT_IMAGES : shows
  PRODUCT_VARIANTS ||--o{ INVENTORY_LEVELS : stocked
  WAREHOUSES ||--o{ INVENTORY_LEVELS : holds
  PRODUCT_VARIANTS ||--o{ INVENTORY_TRANSACTIONS : moves
  USERS ||--o{ CARTS : owns
  CARTS ||--o{ CART_ITEMS : contains
  PRODUCT_VARIANTS ||--o{ CART_ITEMS : selected
  USERS ||--o{ ORDERS : places
  ORDERS ||--o{ ORDER_ITEMS : contains
  PRODUCT_VARIANTS ||--o{ ORDER_ITEMS : sold
  ORDERS ||--o{ PAYMENTS : paid_by
  ORDERS ||--o{ SHIPMENTS : fulfilled_by
  ORDERS ||--o{ ORDER_STATUS_HISTORY : tracks
  USERS ||--o{ REVIEWS : writes
  PRODUCTS ||--o{ REVIEWS : receives
  USERS ||--o{ ROLE_MAPPING : has
  ROLES ||--o{ ROLE_MAPPING : grants
  ROLES ||--o{ ROLE_PERMISSIONS : includes
  PERMISSIONS ||--o{ ROLE_PERMISSIONS : granted
```

---

## 16. API surface

Built (Batch 0):

```
POST  /api/auth/register  { email, firstName, lastName, phoneNumber?, password, marketingOptIn, acceptTerms } → 201 + cookie
POST  /api/auth/login     { email, password } → 200 + cookie
POST  /api/auth/refresh | logout | change-password
POST  /api/auth/forgot-password | reset-password | verify-email
POST  /api/auth/resend-verification      (400 while SMTP is missing)
GET   /api/auth/settings                 { requireEmailVerification, emailDeliveryEnabled }
GET   /api/users/me    PATCH /api/users/me { firstName, lastName, phoneNumber?, marketingOptIn }
GET   /api/admin/users?page&pageSize&search                       [Administrator]
PATCH /api/admin/users/{id}/status { status, suspendedUntil? }     [Administrator]
POST  /api/admin/users/{id}/verify-email                          [Administrator]
POST  /api/admin/users/{id}/password-reset-link                   [Administrator]
PUT   /api/admin/users/{id}/roles { roles }                       [SuperAdministrator]
GET   /health
```

Planned (storefront reads are anonymous and cacheable; admin under `/api/admin/*` by permission):

```
GET  /api/catalog/categories | brands | colors
GET  /api/products?category&q&sizes&colors&brands&minPrice&maxPrice&inStock&sort&page   (+ facets)
GET  /api/products/{slug}            (variants, availability, images, size chart, rating)
GET  /api/products/{slug}/related    GET /api/products/{id}/reviews
GET  /api/cart   POST /api/cart/items   PATCH|DELETE /api/cart/items/{id}   POST|DELETE /api/cart/coupon
POST /api/checkout/quote   POST /api/orders (Idempotency-Key header)   GET /api/orders/{number}
GET  /api/account/orders   POST /api/account/orders/{number}/cancel   POST /api/account/returns
GET|POST|PUT|DELETE /api/account/addresses   GET|POST|DELETE /api/account/wishlist
POST /api/payments/{provider}/webhook       (signature verified, idempotent)
/api/admin/products | variants | inventory | orders | customers | promotions | content | reviews | reports | roles | audit
```

---

## 17. Business rules (authoritative list)

1. Prices, discounts, shipping and stock are computed and validated by the API only.
2. Order items keep snapshots (name, SKU, colour, size, price): later product edits never change past orders.
3. Stock changes always create an inventory transaction; reservations are atomic; no overselling.
4. Order status changes only through the state machine; each change is recorded.
5. Online payments are “Paid” only from a verified gateway webhook; COD only on delivery confirmation.
6. Returned items need inspection before restock.
7. One coupon per order, server-validated, usage counted inside the order transaction.
8. Products with order history are archived, never deleted.
9. Customers only access their own data (id from the token). Staff access by role/permission.
10. Money is `decimal(18,2)`, PHP, rounded half away from zero at line level.

## 18. Non-functional requirements

| Area | Requirement |
|---|---|
| Security | HTTPS, HttpOnly cookie, CSRF origin check, rate limits, lockout, hashed passwords, EF parameterised SQL, webhook signatures, idempotent order/payment endpoints, CSP headers, **no secrets in the repository** |
| Privacy | Philippine Data Privacy Act (RA 10173): privacy notice, marketing consent, data access/deletion requests, retention policy (Q8) |
| Performance | Paged queries, SQL projections, indexes on hot filters, image CDN + responsive sizes |
| Availability | Health endpoint, SQL retry on transient errors, ProblemDetails errors, daily DB backups (host) |
| Accessibility | WCAG 2.1 AA: labels, focus states, keyboard navigation, colour never the only signal, reduced motion |
| Responsive | Phone < 600px, tablet 600–899px, desktop ≥ 900px; no horizontal scroll at 320px |
| Observability | Structured logs; security events by EventId |
| Testing | Every endpoint: success + 400/401/403/404/409/429 paths; pure domain classes unit-tested; web unit tests |

## 19. UI / design system

* Palette (light): ink `#171717`, surface `#FFFFFF`, background `#F4F1ED`, accent `#A58B70`, muted `#6B6560`,
  border `#E4DED6`, danger `#B42318`, success `#1F7A4D`, warning `#B54708`. All tokens in `src/styles.scss`;
  components never hard-code colours.
* Typography: system sans (Inter if installed); small uppercase tracked eyebrows; prices in tabular figures.
* Storefront: slim header (logo, category nav, search, account, wishlist, cart with count), full-width imagery,
  4-column grid on desktop, sticky add-to-cart on mobile product pages, footer with help and policy links.
* Back office: sidebar + top bar, tables that become cards below 640px, KPI cards, filters above tables.
* Inspiration: editorial look for home and product presentation, practical sizing clarity on product pages,
  rich filtering in listings, campaign banners on the home page, reviews and recommendations.

## 20. Testing strategy

API: xUnit + `WebApplicationFactory` against real SQL Server `clothinghub_test` (dropped and migrated per run,
guarded by `TestDatabaseGuard`); pure domain classes (pricing, state machine, stock math) with plain unit tests;
concurrency tests for stock reservation. Web: Vitest for services, guards, validators and components;
`npm run build` must pass. Manual browser check for each batch (phone and desktop widths).

## 21. Future features (not in MVP)

Recently viewed (high), back-in-stock alerts (high), recommendations, loyalty points, gift cards, live chat, size
recommendation, multi-warehouse UI, multi-currency, social login (Google), mobile app, affiliate program,
product comparison, BOGO promotions.

---

## 22. MVP definition

Customer registration and sign-in · role-based back office · product, category and brand management · size and
colour variants · product images · inventory with transactions · browsing, search and filters · cart · checkout
with COD (+ one online gateway) · order management · customer order history · basic sales dashboard.

## 23. Build plan (batches)

A batch is done only when it builds, its tests pass in both repositories, and it was checked in a browser.

| Batch | Content |
|---|---|
| **0 – Entry point** | Ported auth adapted to the store (email sign-in, first/last name, PH phone, marketing opt-in), Customer / Administrator / SuperAdministrator, public storefront shell + honest home page, sign-in / register / forgot / reset / verify pages, account page, back-office shell + Users page, light design tokens |
| 1 – Access control | Permissions + staff roles (§3.5), permission policies, roles admin UI, audit log, store settings |
| 2 – Catalogue admin | Categories, brands, colours, size groups/sizes, size charts, attributes, products, variant generator, images (object storage upload), publish/unpublish, sample seed data clearly marked |
| 3 – Storefront catalogue | Data-driven home, category/search listing with facets, product page (gallery, swatches, size buttons, size guide) |
| 4 – Inventory | Warehouses, levels, transactions, adjustments UI, low-stock widget, reservation primitives + concurrency tests |
| 5 – Cart & account | Guest/customer cart with merge, wishlist, addresses (PH address fields) |
| 6 – Checkout & payments | Shipping methods, checkout quote, place order (COD), confirmation, gateway + webhook (Q4) |
| 7 – Order operations | Back-office orders (state machine, tracking, invoices, cancel), customer order history/tracking, customers admin |
| 8 – Promotions & returns | Coupons, sale prices, returns and refunds |
| 9 – Engagement & CMS | Reviews + moderation, banners, collections, CMS pages, newsletter, notifications |
| 10 – Reports & launch | Dashboard KPIs, reports + CSV, SEO (prerender/SSR decision), performance, security review, deployment, backups |
| 11+ | Future features (§21) |

## 24. Open questions

| # | Question | Assumed default |
|---|---|---|
| Q1 | Own brand only, multi-brand reseller, or marketplace? | Multi-brand ready, single seller (D1) |
| Q2 | Final store name and domain | “ClothingHub”, Workers subdomain |
| Q3 | Hosting (Cloudflare + MonsterASP like the template?) | Yes (D4) |
| Q4 | Payment gateway (PayMongo / Xendit / Maya) and whether COD is offered | COD first, gateway in Batch 6 |
| Q5 | SMTP provider and sender address | Not configured (D9) |
| Q6 | Image storage (Cloudflare R2?) | R2 |
| Q7 | SSR/prerendering for SEO | Decide in Batch 10 |
| Q8 | Terms, privacy and retention policy text (RA 10173) | Needs legal input; the Terms page is a marked draft |
| Q9 | Couriers and shipping rates | Two flat rates + free-shipping threshold |
| Q10 | Return window | 7 days after delivery |

## 25. Checklist

- [x] Batch 0 – Entry point (2026-12-01: API 148 tests pass against SQL Express; web 110 unit tests + production build pass; checked in a browser on localhost: register, sign in/out, customer blocked from /admin, staff Users page, no horizontal scroll at 320px. **Not tested:** real SMTP, production hosting.)
- [ ] Batch 1 – Access control
- [ ] Batch 2 – Catalogue admin
- [ ] Batch 3 – Storefront catalogue
- [ ] Batch 4 – Inventory
- [ ] Batch 5 – Cart & account
- [ ] Batch 6 – Checkout & payments
- [ ] Batch 7 – Order operations
- [ ] Batch 8 – Promotions & returns
- [ ] Batch 9 – Engagement & CMS
- [ ] Batch 10 – Reports & launch
