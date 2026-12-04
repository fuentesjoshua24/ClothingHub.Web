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
* SEO (Q7, decided in Batch 10): the storefront stays an SPA without server-side rendering. The Cloudflare Worker
  writes each product, category, collection and information page's title, description, canonical URL, Open Graph tags
  and schema.org Product data into index.html (from `GET /api/store/seo`), answers 404 + noindex for pages that do not
  exist, and serves `sitemap.xml` (live pages) and `robots.txt` (private areas excluded). Full SSR can be revisited
  if search traffic needs it.
* Images are **not** stored in SQL Server, only their key and metadata. Batch 2 stores files on the API host's disk (`Storage:LocalPath`) and serves them at `/api/media/*` (proxied by the Worker like the rest of `/api`); object storage such as Cloudflare R2 can replace it behind `IImageStorage` (Q6).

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

Built in Batch 1. Back-office access is decided by **permissions** (§3.5), granted through roles.

| Role | Kind | Meaning |
|---|---|---|
| **Customer** | System (fixed) | Every account; no back-office permissions |
| **SuperAdministrator** | System (fixed) | Every permission, including role management (`USER_ASSIGN_ROLE`, reserved to this role) |
| Administrator | Seeded, editable | Store manager: every permission except role management |
| Product / Inventory / Order / Marketing Manager, Customer Support, Finance Manager, Content Editor | Seeded, editable | Starting permission sets from the matrix in §3.5 |
| Custom roles | Created by super administrators | Any permissions except reserved ones |

Rules: only a super administrator manages accounts that hold **any** staff role (any role besides Customer);
nobody manages their own account through admin endpoints; a role in use cannot be deleted; system roles cannot be
renamed, edited or deleted. Role membership changes sign the user out (new token); permission changes to a role
apply on the members' next request. The first super administrator is created at startup from `Bootstrap:*` secrets.

### 3.4 Email not configured (SMTP)

Until SMTP is configured: verification and reset emails are logged and dropped, `Auth:RequireEmailVerification`
stays `false`, and staff can **mark an email verified** and **issue a one-hour reset link** from the Users page.
Later, when SMTP works: order confirmation, shipping updates, password reset, verification, back-in-stock.

### 3.5 Permission model (Batch 1 – built)

Roles are data; permissions are codes checked by policies (`[Authorize(Policy = Permissions.ProductCreate)]`).
Every authenticated request loads the user's current permissions from the database (in the same query that
checks `SessionVersion`) and adds them as `perm` claims; `perm` claims inside a token are ignored. The
`BackOffice` policy means "holds at least one permission". Codes live in `Domain/Entities/Permission.cs` and the
`permissions` table (seeded by migration); `DASHBOARD_VIEW` was added to the list below.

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

## 5. Inventory (Batch 4 – built)

| Entity | Notes |
|---|---|
| Warehouse | Starter data creates one default (“Main warehouse”, MAIN); staff add more. Exactly one default (receives stock, filled first). Never deleted; cannot be deactivated while it holds stock |
| InventoryLevel | Variant × warehouse: `OnHand`, `Reserved`, `rowversion`. Available = OnHand − Reserved |
| InventoryTransaction | Every change: type (StockIn, StockOut, Adjustment, Reservation, Release, Sale, Return, Damage, TransferIn/Out), quantity, before/after, reason, user, reference (order/return), time |
| StockReservation | Reference (order), variant, warehouse, quantity, status (Active/Released/Expired/Committed), expires-at (store setting, default 15 minutes), `rowversion` |

Rules:
1. Never change stock without an `InventoryTransaction` (single `SaveChanges`).
2. Overselling is prevented with `rowversion` optimistic concurrency on `InventoryLevel`: load, check
   `InventoryRules`, save level + transaction together; a concurrent change makes the save fail and the step is
   retried on fresh values (not enough stock → 409). The database also enforces 0 ≤ Reserved ≤ OnHand. Proven by a
   test of 10 parallel reservations against 3 units (exactly 3 succeed).
3. Unpaid reservations expire via a background job (`ReservationExpiryService`, every minute) and release stock.
   Commit (paid) and release are idempotent; an expired or released reservation cannot be committed (409).
   One reservation is held in one warehouse (default first); splitting across warehouses is not supported.
4. Returned items are **not** automatically sellable: inspection decides restock vs damaged.
5. Low-stock alert when Available ≤ threshold (variant override or the `inventory.low-stock-threshold` setting):
   back-office overview widget; email later.
6. Staff adjustments: Receive, Remove, Damage (by quantity) and Count (sets on hand); a reason is required and
   reserved stock can never be removed or counted away. Transfers move available stock between warehouses in one save.
   Each adjustment and transfer is also audited.
7. Variants with stock history cannot be deleted (deactivate instead).
8. Storefront: products stay listed when sold out (badge); sold-out sizes are disabled, struck through and labelled;
   exact quantities are shown only when low (“Only 3 left”); listings filter by `inStock`.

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

Sort: newest, price ↑/↓, name (built in Batch 3); popularity (units sold, 30 days) and rating arrive with orders (Batch 6–7) and reviews (Batch 9). Filters: category, price range, size, colour,
brand, material, fit, availability (in stock only), on sale. Badges: New (≤ 30 days), Sale, Best seller, Low stock.
Server-side paging (24 per page, “Load more”). Facets with counts come from the API. Grid: 2 columns phone,
3 tablet, 4 desktop. Quick view is optional (later).

### 6.3 Product details

Gallery (multiple angles, zoom, colour-specific images), name, brand, price / sale price, colour swatches, **size
buttons (not a dropdown)**, unavailable sizes visibly disabled (not hidden), availability updates when colour or
size changes, quantity, Add to cart, Add to wishlist, size guide (size chart dialog), fit and model info, material
and care, description, reviews summary + list, related products. Add to cart is disabled until a size is chosen
and the variant has stock.

### 6.4 Cart (Batch 5 – built)

* Items are variants; adding the same variant again increments quantity. Max per line = min(10, available); at
  most 50 different items. Only live, active variants with stock can be added.
* Guest cart: server-side, identified by an HttpOnly `clothinghub_cart` cookie (random 256-bit token; only its
  SHA-256 hash is stored; 30 days). The first cart request after sign-in **merges** the guest cart into the
  customer cart (quantities added, capped at 10; original order kept) and drops the cookie. Guest carts untouched for
  30 days are deleted every six hours. Cart changes carrying the cookie need an allowed Origin (CSRF).
* Prices, discounts, shipping and totals are **always recalculated by the API**; the client sends only variant ids
  and quantities. Every read re-prices and re-checks stock: unavailable or sold-out lines stay but are excluded
  from the subtotal; a quantity above stock is lowered and a changed price is reported (both said once, on the read
  that finds them; the web app keeps the notice until the customer changes that line). The cart shows progress to
  the free-shipping threshold setting. Checkout (and stock reservation) is Batch 6.

### 6.5 Checkout (Batch 6 – built for cash on delivery)

Built: one page with contact (guests give an email; customers use their account email), delivery address (saved or
new, optionally saved to the address book), delivery option (active shipping rates serving the address's region;
store-wide free-shipping threshold or the rate's own free-over amount), payment (cash on delivery when the
`payments.cod-enabled` setting is on) and a summary priced by `POST /api/checkout/quote`. `POST /api/orders` re-reads
the cart and refuses with 409 when the bag changed or the total differs from the one the customer saw. COD orders
start at Confirmed and take the stock as a Sale in the same SaveChanges (rowversion retry; two shoppers racing for
the last unit get one order). The idempotency key makes a repeated submit return the same order. Guests get a
random order-link token (only its SHA-256 hash is stored) in the URL fragment, sent as `X-Order-Token`; customers see
their own orders. Order emails are logged and dropped until SMTP is configured. No shipping rates are seeded: staff
add them on the back-office Shipping page (SETTINGS_MANAGE). **Online payment (gateway + webhook) waits for Q4.**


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

### 6.6 Customer account (addresses and wishlist built in Batch 5)

Profile (name, phone, email-verified status, marketing opt-in) and password change (built), addresses (multiple,
one default), order history and tracking, wishlist (product level), reviews written, returns, notification
preferences.

Addresses: up to 10, exactly one default (the first; deleting the default promotes another). Fields: label,
recipient, PH mobile, house/street, subdivision or landmark, barangay, city/municipality, province (not for NCR),
region (one of 18 regions, `GET /api/store/regions`; drives shipping rates in Batch 6), 4-digit postal code.
Province, city and barangay are free text (no PSGC dataset yet). Wishlist: product level, live products only,
up to 200; products that stop selling stay listed by name until removed.

---

## 7. Orders, payments, shipping (Batch 6–7)

Payment methods at checkout (2026-12-04): the quote lists every method — **Cash on delivery (COD)** is the only one that
can be chosen (store setting `payments.cod-enabled`); GCash, Maya, credit/debit card and online banking are shown greyed
out as “Coming soon”, and the API refuses them (400) until a gateway is connected (Q4). Enabling one later = set it
available in `OrderService.PaymentOptionsAsync` once its gateway and webhook exist.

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

### 7.3 Back-office order tools (Batch 7 – built, except refunds)

List with search (order number, customer email/phone) and filters (status, payment status, date range); details
with timeline; only valid status actions shown; tracking number entry; cancel with reason; refunds; printable
invoice / packing slip; CSV export.

Built: Orders page (search number/email/phone/recipient; status, payment status and Philippine-date filters; CSV
export of up to 5,000 rows with spreadsheet-formula guarding) [ORDER_VIEW]; order detail with items, delivery,
payments, shipment and a timeline naming the staff member [ORDER_VIEW]; actions computed by the API from
`OrderStateMachine`: next status (Processing, Packed, Out for delivery, Delivered) and Ship (courier, tracking number,
optional https tracking link) [ORDER_UPDATE_STATUS], Cancel with a reason [ORDER_CANCEL]. Delivered marks a COD
payment Paid. Cancelling puts the stock back into the warehouses it left from (`Cancellation` movement) and marks the
unpaid payment Cancelled; paid orders need a refund (Batch 8). Orders carry a rowversion: two staff changing the
same order at once get one success and one 409. Every staff change is audited. Printable invoice and packing slip
(`/print/orders/:number/invoice|packing-slip`; the invoice is the store's document, not a BIR official receipt).
Customers see their order history (`/account/orders`), tracking on the order page, and can cancel (customers or guests
with the link token) until processing starts.

### 7.4 Returns and refunds (Batch 8 – built, photos later)

Customer requests a return for delivered items within the return window (setting, default 7 days): items and
quantities, reason, optional photos. Support/Order manager approves or rejects → item received → inspection
(restock / damaged) → Finance refunds → statuses and inventory updated → customer notified.

Built: customers (and guests via their order link) request a return from the order page within the window after
delivery (from the Delivered status time): items and quantities (at most what is left after earlier, not rejected
returns), reason, note (required for “damaged” and “other”). `ReturnRules`: Requested → Approved | Rejected (a note is
required to reject; rejected quantities become returnable again) → Inspected → Refunded. Approve/reject
[RETURN_DECIDE]; inspection records each item as resellable (back into stock as a `Return` movement in the warehouse it
left from) or damaged (written off) [INVENTORY_ADJUST]; the refund is the price paid after the item's share of the
coupon discount, recorded manually as cash, bank transfer or e-wallet with a reference [ORDER_REFUND] — shipping is
not refunded. Payment becomes PartiallyRefunded / Refunded and the order PartiallyReturned / Returned. Every step is
audited; customer emails are logged and dropped until SMTP is set up. **Not built:** return photos (later),
gateway refunds (after Q4).

---

## 8. Promotions (Batch 8 – coupons built)

Coupon: code (unique, case-insensitive), type (Percentage, FixedAmount, FreeShipping), value, maximum discount,
minimum subtotal, start/end, total usage limit, per-customer limit, eligibility (all / new customers / categories /
products), active. Automatic sales: compare-at price on products/variants or category sales. BOGO later. One coupon
per order. All discount math in a pure `PricingCalculator` with unit tests; the API validates every discount at
checkout. Example: `WELCOME10` = 10% off, minimum ₱1,000, cap ₱300, 500 uses.

Built: coupons with every field above [PROMOTION_VIEW / PROMOTION_MANAGE; used codes cannot be renamed or deleted,
only deactivated]. The bag keeps one code and the API re-checks it on every read (it shows why a code stopped
applying); checkout re-checks it with the contact email (per-customer limits apply to guests too; new-customer codes
need sign-in), refuses a code that no longer applies (409), and counts the use in the order's SaveChanges (coupon
`rowversion`: two orders cannot both take the last use). The discount is spread over the eligible lines (order
items keep their share for refunds); free-shipping thresholds compare the subtotal after the discount. Cancelling an
order gives the use back. Sale prices remain the product “was” price (Batch 2); scheduled category sales and BOGO
are later.

## 9. Reviews (Batch 9 – built, images later)

Only verified purchasers (delivered order item) review a product, once per product. 1–5 stars, title, text,
optional images, fit feedback (runs small / true to size / runs large). Moderation queue (approve / reject / hide),
staff reply, helpful votes. Average rating and count kept on the product row.

Built: signed-in customers with a Delivered (or later partially/fully returned) order item for the product write one
review per product (title ≤ 100, text 10–2,000 characters, optional fit) from the product page; it waits as Pending.
`ReviewRules`: Pending → Approved | Rejected; Approved → Hidden; Hidden/Rejected → Approved; a reason is required to
reject or hide and is shown to the customer [REVIEW_MODERATE]. Public reply from the store. Helpful votes: signed in,
once per review, never one's own. Authors appear as “Ana R.” and every review is marked verified. The product's
`RatingAverage`/`RatingCount` are recomputed from approved reviews in one SQL statement after each change, so
parallel moderations cannot leave a stale figure; cards and the product page show stars, listings sort by
“Top rated”. Customers see their reviews and statuses under Account → Reviews and can delete them. **Not built:**
review images.

## 10. Content management (Batch 9 – built)

Banners (image, headline, link, schedule, placement), homepage sections (ordered, typed), collections (curated
product lists), CMS pages (About, Contact, FAQ, Shipping & Returns, Terms, Privacy) in Markdown rendered safely,
announcement bar text, newsletter subscribers (opt-in, unsubscribe token).

Built [CONTENT_MANAGE]: banners (headline, text, link = store path or https:// only, button, image upload, placement
“home hero” or “home strip”, order, optional schedule in Philippine days); several hero banners are stepped through
with buttons (no auto-rotation). Collections: ordered product lists (≤ 60) with a page at /collections/slug and an
optional home section; the store shows only their live products. Home sections are typed by what they are: hero
banners, categories, strip banners, home collections, then featured / new / best sellers. Pages at /pages/slug in a
Markdown subset (headings, paragraphs, lists, bold, italic, safe links, rules) parsed into data and rendered with
bindings only, never as HTML; drafts stay private; “footer link” lists them in the store footer. No page text is
seeded (the legal pages need real text, Q8). Announcement bar = store setting `content.announcement`
[SETTINGS_MANAGE]. Newsletter: footer sign-up with a consent box, one row per address, same answer whether or not the
address was already subscribed, rate limited per IP; unsubscribe page /newsletter/unsubscribe#token=… (SHA-256 hash
stored); staff list [PROMOTION_VIEW], CSV export of current subscribers and unsubscribe on request [PROMOTION_MANAGE].
No newsletter is sent yet (SMTP, Q5); the account “marketing opt-in” and the newsletter list are separate.

## 11. Customers (back office, Batch 7 – built)

Search customers, profile, addresses, orders, lifetime spend, status (suspend/reactivate exists from Batch 0),
internal notes. Sensitive fields only for roles with `CUSTOMER_VIEW`.

Built: Customers page (search name/email/mobile, status filter; order count, lifetime spend of non-cancelled orders,
last order) and customer detail (profile, roles, addresses, recent orders, internal notes) [CUSTOMER_VIEW]; edit
profile and add notes [CUSTOMER_UPDATE]; suspend (until the end of a Philippine day), ban, deactivate, reactivate
[CUSTOMER_SUSPEND]. Account rules still apply: nobody manages their own account here, and only a super administrator
manages accounts with a staff role. Audit summaries hold ids only, never personal data.

## 12. Dashboard and reports (Batch 10 – built)

KPI cards (revenue, orders, average order value, pending orders, low-stock count), revenue chart
(day/week/month), best sellers, sales by category, payment status distribution, recent orders, pending returns.
All numbers come from real queries — **no mock figures in the UI**. CSV export for sales, inventory, customers.

Built: definitions in `ReportRules` — Philippine days (UTC+8); sales = totals of orders placed in the period that were
not cancelled (cash on delivery counts before it is collected); refunds count on the day recorded; net = sales −
refunds; average order = sales ÷ orders (rounded half away from zero); periods by day, week (Monday) or month, with
empty periods shown as zero; at most 366 days, default last 30. Dashboard on the back-office overview [DASHBOARD_VIEW]:
each section needs the permission for its data (sales KPIs, chart, best sellers, sales by main category and payment
status: REPORT_VIEW; orders to fulfil and recent orders: ORDER_VIEW; open returns: RETURN_VIEW; low/out of stock:
INVENTORY_VIEW); periods 7, 30 or 90 days. Reports page [REPORT_VIEW] with range, grouping, totals, chart and table.
CSV exports (UTF-8 with BOM, formula-safe): sales [REPORT_EXPORT], stock [REPORT_EXPORT + INVENTORY_VIEW], customers
[REPORT_EXPORT + CUSTOMER_VIEW]; every export is written to the audit log (who and what, never the data).

## 13. Notifications (Batch 9 – built for orders, returns and reviews)

Stored notifications (order status, return decisions, back-in-stock) in the account; email once SMTP is
configured; SMS later.

Built: a notification is written in the same save as the change for orders of signed-in customers changed by staff
(processing, shipped, out for delivery, delivered, cancelled — not packed, and not the customer's own cancellation),
return decisions and refunds, and review moderation. Account → Notifications (newest first, opening one marks it
read and follows its link, “mark all as read”); the header bell shows the unread count on tablets and desktops.
Order emails (2026-12-03): the confirmation, then every announced step (being prepared, shipped with courier and
tracking, out for delivery, delivered, cancelled — including the customer's own cancellation) is emailed to customers
and guests after the change is saved; a failed email never undoes the change. Messages come from `OrderMessages` and
always state the payment: method (e.g. “Cash on delivery (COD)”) and amount — “please have ₱X ready for the courier”
while unpaid, “₱X received” once paid, “nothing to pay” when cancelled — and emails list subtotal, discount,
shipping and total. Guest emails point to the private link in their confirmation email; staff cancellation reasons
are not sent. Return emails and the newsletter welcome were already sent. **Not built:** back-in-stock alerts (§21),
email for review decisions, SMS. **Not tested:** delivery through real SMTP (Gmail, Q5).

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

Built (Batches 0–10). `[CODE]` = required permission; every `/api/admin/*` route also needs at least one permission.

```
POST  /api/auth/register  { email, firstName, lastName, phoneNumber?, password, marketingOptIn, acceptTerms } → 201 + cookie
POST  /api/auth/login     { email, password } → 200 + cookie
POST  /api/auth/refresh | logout | change-password
POST  /api/auth/forgot-password | reset-password | verify-email
POST  /api/auth/resend-verification      (400 while SMTP is missing)
GET   /api/auth/settings                 { requireEmailVerification, emailDeliveryEnabled }
GET   /api/users/me    PATCH /api/users/me { firstName, lastName, phoneNumber?, marketingOptIn }   (UserDto includes roles + permissions)
GET   /api/admin/users?page&pageSize&search                       [USER_VIEW]
PATCH /api/admin/users/{id}/status { status, suspendedUntil? }     [USER_MANAGE]
POST  /api/admin/users/{id}/verify-email                          [USER_MANAGE]
POST  /api/admin/users/{id}/password-reset-link                   [USER_MANAGE]
PUT   /api/admin/users/{id}/roles { roles: [names] }              [USER_ASSIGN_ROLE]
GET   /api/admin/permissions                                      [USER_VIEW]
GET   /api/admin/roles                                            [USER_VIEW]
POST  /api/admin/roles { name, description?, permissions } → 201  [USER_ASSIGN_ROLE]
PUT   /api/admin/roles/{id}                                       [USER_ASSIGN_ROLE]
DELETE /api/admin/roles/{id} → 204 (409 while assigned)           [USER_ASSIGN_ROLE]
GET   /api/admin/audit-log?page&pageSize&action&entityType&entityId&userId   [AUDIT_VIEW]
GET   /api/admin/settings                                         [SETTINGS_MANAGE]
PUT   /api/admin/settings/{key} { value }                         [SETTINGS_MANAGE]
GET   /api/admin/catalog/categories | brands | colors | size-groups          [CATALOG_MANAGE or PRODUCT_VIEW]
POST  /api/admin/catalog/{list}   PUT|DELETE /api/admin/catalog/{list}/{id}  [CATALOG_MANAGE]  (409 while in use)
GET   /api/admin/products?page&pageSize&search&categoryId&brandId&status     [PRODUCT_VIEW]
GET   /api/admin/products/{id}                                    [PRODUCT_VIEW]  (variants, images, publishProblems)
POST  /api/admin/products → 201 (Draft)                           [PRODUCT_CREATE]
PUT   /api/admin/products/{id}                                    [PRODUCT_UPDATE]
POST  /api/admin/products/{id}/publish | unpublish                [PRODUCT_PUBLISH]
POST  /api/admin/products/{id}/archive                            [PRODUCT_DELETE]
POST  /api/admin/products/{id}/restore                            [PRODUCT_UPDATE]  (Archived → Draft)
POST  /api/admin/products/{id}/variants/generate { colorIds, sizeIds }       [PRODUCT_UPDATE]
PUT|DELETE /api/admin/products/{id}/variants/{variantId}          [PRODUCT_UPDATE]
POST  /api/admin/products/{id}/images (multipart: file, kind, colorId?, altText?)   [PRODUCT_UPDATE]
PUT   /api/admin/products/{id}/images/order { imageIds }   PUT|DELETE /api/admin/products/{id}/images/{imageId}   [PRODUCT_UPDATE]
GET   /api/media/{key}                                            (public image files, cached a year)
GET   /api/store/home                                             (anonymous: live categories, new arrivals, featured, best sellers)
GET   /api/store/categories                                       (anonymous: active categories with live product counts)
GET   /api/store/products?category&q&colors&sizes&brands&gender&fit&minPrice&maxPrice&onSale&inStock&sort&page&pageSize   (anonymous, + facets; cards carry inStock)
GET   /api/store/products/{slug}                                  (anonymous: variants with stock InStock|Low|Out and left-when-low, images, attributes, size chart, related)
GET|POST /api/admin/catalog/size-charts | attributes   PUT|DELETE …/{id}   [read: CATALOG_MANAGE or PRODUCT_VIEW; write: CATALOG_MANAGE]
PUT   /api/admin/products/{id}/attributes { values }              [PRODUCT_UPDATE]
GET   /api/admin/inventory?page&pageSize&search&status&warehouseId [INVENTORY_VIEW]  (one row per variant)
GET   /api/admin/inventory/summary                                [INVENTORY_VIEW]  (live products: in/low/out counts, needs attention)
GET   /api/admin/inventory/variants/{variantId}                   [INVENTORY_VIEW]  (levels per warehouse, last 50 movements)
POST  /api/admin/inventory/adjustments { variantId, warehouseId?, kind, quantity, reason }   [INVENTORY_ADJUST]
POST  /api/admin/inventory/transfers { variantId, fromWarehouseId, toWarehouseId, quantity, reason }   [INVENTORY_TRANSFER]
GET   /api/admin/inventory/warehouses                             [INVENTORY_VIEW]
GET   /api/cart   POST /api/cart/items { variantId, quantity }   PATCH|DELETE /api/cart/items/{id}   (guest cookie or customer)
GET   /api/store/regions                                          (anonymous)
GET|POST /api/account/addresses   PUT|DELETE /api/account/addresses/{id}   POST …/{id}/default   (signed in)
GET|POST /api/account/wishlist   DELETE /api/account/wishlist/{productId}   (signed in)
POST  /api/checkout/quote { region?, shippingRateId? }            (guest cookie or customer)
POST  /api/orders { idempotencyKey, email?, phone, address, saveAddress, shippingRateId, paymentMethod, expectedTotal } → 201   (rate limited)
GET   /api/orders/{number}                                         (owner, or guest with X-Order-Token)
GET|POST /api/admin/shipping-rates   PUT|DELETE /api/admin/shipping-rates/{id}   [SETTINGS_MANAGE]  (409 delete when used)
POST  /api/orders/{number}/cancel                                  (owner, or guest with X-Order-Token; before processing)
GET   /api/account/orders?page                                     (signed in; 10 per page)
GET   /api/admin/orders?page&pageSize&search&status&paymentStatus&from&to   [ORDER_VIEW]
GET   /api/admin/orders/export?(same filters) → text/csv          [ORDER_VIEW]
GET   /api/admin/orders/{number}                                   [ORDER_VIEW]  (nextStatuses, canShip, canCancel)
POST  /api/admin/orders/{number}/status { status, note? } | /ship { courier, trackingNumber, trackingUrl?, note? }   [ORDER_UPDATE_STATUS]
POST  /api/admin/orders/{number}/cancel { reason }                [ORDER_CANCEL]
GET   /api/admin/customers?page&pageSize&search&status  | /{id}    [CUSTOMER_VIEW]
PUT   /api/admin/customers/{id}   POST /api/admin/customers/{id}/notes   [CUSTOMER_UPDATE]
PATCH /api/admin/customers/{id}/status { status, suspendedUntil? }   [CUSTOMER_SUSPEND]
POST|DELETE /api/cart/coupon { code }                              (guest cookie or customer; 404 unknown, 409 not applicable)
GET   /api/admin/coupons [PROMOTION_VIEW]   POST | PUT|DELETE …/{id} [PROMOTION_MANAGE]
POST  /api/orders/{number}/returns { items, reason, note? } → 201   (owner, or guest with X-Order-Token)
GET   /api/account/returns                                         (signed in)
GET   /api/admin/returns?search&status&page | /{number}            [RETURN_VIEW]
POST  /api/admin/returns/{number}/decision { approve, note? }      [RETURN_DECIDE]
POST  /api/admin/returns/{number}/inspection { items: [{ returnItemId, condition }] }   [INVENTORY_ADJUST]
POST  /api/admin/returns/{number}/refund { method, reference? }    [ORDER_REFUND]
POST  /api/admin/inventory/warehouses → 201   PUT …/warehouses/{id}   [INVENTORY_ADJUST]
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

Planned (storefront reads are anonymous and cacheable; admin under `/api/admin/*` by permission):

```
POST /api/payments/{provider}/webhook       (signature verified, idempotent; after Q4)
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
| 2 – Catalogue admin | Categories (two levels), brands, colours, size groups/sizes, products, variant generator (colour × size → SKU), images (upload, colour tag, order), publish/unpublish/archive/restore with publish checks, starter setup data (categories, colours, size groups; no sample products). **Moved to Batch 3:** size charts and per-category attributes (built with the product page that shows them) |
| 3 – Storefront catalogue | Size charts and per-category attributes (admin + display), data-driven home, category/search listing with facets, product page (gallery, swatches, size buttons, size guide) |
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
| Q4 | Payment gateway (PayMongo / Xendit / Maya) and whether COD is offered | COD built (Batch 6); gateway still to choose: needs a merchant account and test keys |
| Q5 | SMTP provider and sender address | Not configured (D9) |
| Q6 | Image storage (Cloudflare R2?) | Local disk on the API host for now (Batch 2); R2 when hosting is decided |
| Q7 | SSR/prerendering for SEO | **Decided (Batch 10):** no SSR; the Worker writes SEO head tags, sitemap.xml and robots.txt (§2) |
| Q8 | Terms, privacy and retention policy text (RA 10173) | Needs legal input; the Terms page is a marked draft |
| Q9 | Couriers and shipping rates | Two flat rates + free-shipping threshold |
| Q10 | Return window | 7 days after delivery |

## 25. Checklist

- [x] Batch 0 – Entry point (2026-12-01: API 148 tests pass against SQL Express; web 110 unit tests + production build pass; checked in a browser on localhost: register, sign in/out, customer blocked from /admin, staff Users page. **Not tested:** real SMTP, production hosting. Correction found in Batch 1: the 320px check was measured wrongly; the Users search box and the signed-in staff header overflowed at 320px; both fixed in Batch 1.)
- [x] Batch 1 – Access control (2026-12-01: permissions table + 30 codes, 10 seeded roles, permission policies, roles/audit log/settings API and pages, back-office overview. API 188 tests pass against SQL Express; web 131 unit tests + production build pass; checked in a browser on localhost as a super administrator: overview, create role, audit entry, settings page, no horizontal scroll at 320px on store and back-office pages. **Not tested:** production hosting.)
- [x] Batch 2 – Catalogue admin (2026-12-01: catalogue setup, products, variants, images, lifecycle. API 243 tests pass against SQL Express; web 153 unit tests + production build pass; checked in a browser on localhost: created a draft, generated 6 variants, uploaded an image (served and displayed), published, archived; no horizontal scroll at 320px. Size charts and attributes moved to Batch 3. **Not tested:** object storage (not chosen), production hosting.)
- [x] Batch 3 – Storefront catalogue (2026-12-01: size charts and attributes (admin + product page), public store API with live-product rule, home, category/search listing with filters and facets, product page with colour/size selection and size guide. API 258 tests pass against SQL Express; web 172 unit tests + production build pass; checked in a browser on localhost with two temporary products (archived afterwards): home sections, category listing, size filter, search, product page, size guide, no horizontal scroll at 320px. Sort by popularity/rating waits for orders/reviews; stock and add to cart wait for Batches 4–5. **Not tested:** production hosting.)
- [x] Batch 4 – Inventory (2026-12-01: warehouses, levels with rowversion, movement history, staff adjustments and transfers, reservation primitives (reserve/release/commit/expire job) for checkout, stock on the product editor, Inventory and Warehouses pages, overview stock widget, storefront sold-out / only-N-left / in-stock filter. API 294 tests pass against SQL Express (including 10 parallel reservations on 3 units, repeated 5 times); web 191 unit tests + production build pass; checked in a browser on localhost with a sample product (archived afterwards) and a sample warehouse (deactivated): overview counts, stock list filter from the URL, new warehouse, damage adjustment, transfer, product page sold-out sizes and “Only 3 left”, sold-out card and in-stock filter, no horizontal scroll at 320px. Reservations have no HTTP endpoint yet (checkout, Batch 6). **Not tested:** production hosting.)
- [x] Batch 5 – Cart & account (2026-12-01: server-side guest/customer cart with HttpOnly cookie, merge on sign-in, re-pricing and stock checks on every read, bag page with free-shipping progress, Add to bag and wishlist on the product page, header bag count, account tabs with addresses (PH regions) and wishlist, guest-cart cleanup job. API 326 tests pass against SQL Express; web 211 unit tests + production build pass; checked in a browser on localhost with a sample product (archived afterwards): guest add to bag (cookie not readable by script), low-stock quantity limit, sign-in merge (account item + guest items = 5), quantity change, remove, stock-drop warning, wishlist save, new Cebu address with province check, no horizontal scroll at 320px. Found and fixed in the check: the one-time cart warning was lost when the header and bag page loaded together; the signed-in header overflowed at 320px (wishlist and sign-out moved to the account tabs on phones); the bag page had no side margins. Checkout stays disabled until Batch 6. **Not tested:** production hosting.)
- [x] Batch 6 – Checkout & payments (2026-12-01, cash on delivery only: shipping rates admin, checkout quote, place order with idempotency key and total check, stock taken as a Sale in the same save, order snapshots/address/payment/status history, guest order link token, confirmation page, order-state machine (pure, for Batch 7), checkout rate limit. API 359 tests pass against SQL Express (including two shoppers racing for the last unit, repeated 5 times); web 220 unit tests + production build pass; checked in a browser on localhost: shipping rate created on the Shipping page, guest checkout to Cebu (only the nationwide rate offered) → order CH-261201-HQ2AN with link token (404 without it), customer checkout to Metro Manila choosing between two rates and saving the address → order CH-261201-P52QM, stock 10 → 7, no horizontal scroll at 320px. Sample product archived and sample rates deactivated afterwards; the two sample orders stay in the dev database (orders are never deleted). **Not built:** online payment gateway and webhook (PRD Q4). **Not tested:** real SMTP, production hosting.)
- [x] Batch 7 – Order operations (2026-12-02: back-office orders list with filters and CSV export, order detail with timeline and API-computed actions (status, ship with tracking, cancel with stock returned), printable invoice and packing slip, customer order history, tracking and self-cancel (customers and guests with the link), customers admin with spend, addresses, orders, internal notes, profile edit and status. API 382 tests pass against SQL Express (including two staff changing one order at once, repeated 5 times); web 233 unit tests + production build pass; checked in a browser on localhost: guest order CH-261201-HQ2AN moved Confirmed → Processing → Packed → Shipped (sample courier) → Delivered with COD marked Paid, invoice printed view, customer cancelled CH-261201-P52QM from the order page (stock 7 → 8, spend excludes it), customer page refuses editing one's own account, no horizontal scroll at 320px. **Not built:** refunds (Batch 8 with returns), online payments (Q4). **Not tested:** real SMTP, production hosting.)
- [x] Batch 8 – Promotions & returns (2026-12-02: coupons (percentage, fixed, free shipping; limits, dates, new-customer, category and product eligibility) with a pure `PricingCalculator`, coupon in bag and checkout, usage counted in the order transaction and released on cancellation, Promotions page; returns from the order page (customers and guests), approve/reject, inspection with restock or write-off, manual refunds with order/payment statuses, Returns pages and account Returns tab. API 412 tests pass against SQL Express (including two orders racing for a coupon's last use, repeated 5 times); web 244 unit tests + production build pass; checked in a browser on localhost: coupon SAMPLE10 created on the Promotions page, refused below ₱1,000 with the reason, applied at ₱1,500 (−₱150), order CH-261202-TR55N placed for ₱1,530, delivered, return RT-261202-Q5G7M requested from the order page, approved, inspected as resellable (stock 7), refunded ₱675.00 in cash (discount share deducted), order PartiallyReturned and payment PartiallyRefunded, no horizontal scroll at 320px. Found and fixed in the check: the order page kept saying “Your order is placed … prepare cash” after the order moved on; the bag said discounts were calculated at checkout. Sample coupon deactivated, sample product archived, sample rate deactivated afterwards. **Not built:** return photos, scheduled category sales/BOGO, gateway refunds (Q4). **Not tested:** real SMTP, production hosting.)
- [x] Batch 9 – Engagement & CMS (2026-12-02: verified reviews (delivered purchase, once per product) with moderation, store replies, helpful votes, rating on the product row recomputed from approved reviews, stars on cards and product pages, “Top rated” sort, Account → Reviews; banners (hero/strip, schedule, safe links, image upload), collections (pages + home sections), Markdown information pages rendered without HTML, footer links, announcement bar setting; newsletter sign-up with consent, unsubscribe link page, subscriber list/export; account notifications for order steps, return decisions/refunds and review moderation with a header bell. API 467 tests pass against SQL Express (including three moderators approving reviews of one product at once, repeated 5 times); web 276 unit tests + production build pass; checked in a browser on localhost with a new local test account (given Administrator in the dev database for the check, removed afterwards): order CH-261202-XKTXF placed and delivered → 3 notifications (packed not announced), opening one marked it read; review form shown only after delivery, review moderated → published with a store reply, product shows 4.0 · 1 review and the card stars; page with Markdown (script text shown as text, javascript: link dropped), collection on the home page and its own page, hero banner linking to it (unsafe link refused), announcement bar, footer page link, newsletter sign-up (consent required) and subscriber list, no horizontal scroll at 320px. Found and fixed in the check: spaces around bold text and links in rendered pages; a large empty hero when a banner has no image; the profile page still said checkout had not opened. Sample banner, collection and page deleted, announcement cleared, sample product archived, sample rate deactivated and the test address unsubscribed afterwards. **Not built:** review images, back-in-stock alerts, newsletter sending. **Not tested:** real SMTP, production hosting.)
- [x] Batch 10 – Reports & launch (2026-12-02: dashboard on the back-office overview with sections by permission (sales KPIs, sales chart, best sellers, sales by category, payment status, orders to fulfil, recent orders, open returns, stock), Reports page (day/week/month, ≤ 366 days) with CSV exports for sales, stock and customers (each audited); SEO decision Q7: Worker writes title/description/canonical/Open Graph/schema.org Product into product, category, collection and information pages, 404 + noindex for missing pages, sitemap.xml and robots.txt; API security headers and no-store on private responses, Cross-Origin-Opener-Policy on the web; dependency audit (API and web production dependencies: no known vulnerabilities; npm audit fix applied to tooling — the remaining advisories are in @angular/cli's own dependencies and need a breaking upgrade); idempotent migration script and docs/DEPLOYMENT.md (deployment, backups, launch checklist). API 486 tests pass against SQL Express; web 286 unit tests + production build pass; checked in a browser on localhost with the local test account (Administrator granted in the dev database for the check and removed afterwards): dashboard figures match the dev orders (sales ₱4,140 = ₱1,680 + ₱1,530 + ₱930, cancelled ₱849 excluded, refunds ₱675, net ₱3,465, average ₱1,380, best seller 5 units / ₱3,600), Reports page totals and table, sales and stock CSV content and their audit entries, SEO data for a live category and 404 for an archived product, API security headers, no horizontal scroll at 320px. **Not done:** deployment and backups on a real host (hosting not chosen, Q3), the Worker's SEO pages in a real Cloudflare Worker (unit-tested only), production load testing. **Not tested:** real SMTP, production hosting.)
