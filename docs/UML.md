# ClothingHub – UML: system, database and flows

> Kept identical in `ClothingHub.Web/docs` and `ClothingHub.API/docs`. **Update this file in the same change whenever a
> table, column, relationship, status or flow changes** (see CLAUDE.md). Diagrams are Mermaid: they render on GitHub and
> in VS Code (Markdown preview with Mermaid support).
>
> Last updated: 2026-12-05 (registration sends the code before saving, nothing kept on failure; email-unavailable
> warnings and 20 s SMTP limit; before that OTP authentication, staff
> invitations and operational deployment seeds) — schema = 12 migrations
> (InitialCreate … AuthOtpStaffInvitations), 48 tables + `__EFMigrationsHistory`. Deploy script includes the EF
> migrations and idempotent non-secret operational seed data.

Contents: [1 System](#1-system) · [2 Database](#2-database-er-diagram) · [3 States](#3-state-diagrams) ·
[4 Flows](#4-flows-sequence-diagrams) · [5 Flow → tables](#5-flow--tables-matrix)

---

## 1. System

```mermaid
flowchart LR
  Browser["Browser<br/>Angular SPA"] -->|"HTML, JS, CSS<br/>/p /c /collections /pages (SEO head)<br/>sitemap.xml, robots.txt"| Worker["Cloudflare Worker<br/>src/worker.ts + src/seo.ts"]
  Worker -->|"/api/* proxied<br/>+ client IP & proxy secret"| API["ClothingHub.API<br/>ASP.NET Core (.NET 10)"]
  Worker -->|"GET /api/store/seo, /api/store/sitemap<br/>(no cookies)"| API
  API -->|"EF Core 10"| DB[("SQL Server<br/>clothinghub")]
  API -->|"images"| Disk[("Storage:LocalPath<br/>/api/media/*")]
  API -->|"MailKit SMTP (Gmail)"| SMTP["SMTP<br/>smtp.gmail.com"]
  API -. "background jobs" .-> Jobs["ReservationExpiryService (1 min)<br/>CartCleanupService"]
  Jobs --> DB
```

Cross-cutting on every API request: security headers + `no-store` for private paths → CSRF origin check (cookie
requests) → JWT cookie `clothinghub_auth` (session version and permissions re-read from the database) → rate limits →
permission policy → controller → service → one `SaveChanges` (with its `audit_log` row when staff change something).

---

## 2. Database (ER diagram)

Keys are GUIDs (`{Entity}Id`); money `decimal(18,2)`; times UTC `datetime2`; enums stored as strings. Only keys and the
columns that drive flows are shown; see `Data/Configurations/*` for every column.

### 2.1 Accounts, access, settings

```mermaid
erDiagram
  users ||--o{ role_mapping : has
  roles ||--o{ role_mapping : "assigned by"
  roles ||--o{ role_permissions : grants
  permissions ||--o{ role_permissions : "granted in"
  users ||--o{ audit_log : "acted (UserId, nullable)"
  users ||--o{ store_settings : "last changed by"
  users ||--o{ user_addresses : owns
  users ||--o{ wishlist_items : saves
  users ||--o{ notifications : receives
  users ||--o{ customer_notes : "is about (UserId) / wrote (AuthorId)"
  users ||--o| newsletter_subscribers : "may link"

  users {
    guid UserId PK
    string Email UK
    string PasswordHash
    string Status "Active|Suspended|Banned|Deactivated"
    int SessionVersion "bumped to revoke tokens"
    datetime EmailVerifiedAt
    string EmailVerificationTokenHash "HMAC of six-digit OTP"
    datetime EmailVerificationExpiresAt "one hour"
    int EmailVerificationAttempts
    string PasswordResetTokenHash "OTP or one-time grant hash"
    datetime PasswordResetExpiresAt "one hour"
    int PasswordResetAttempts
    bool PasswordSetupRequired "invitation pending"
    datetime TermsAcceptedAt "nullable while invitation pending"
    bool MarketingOptIn
  }
  roles {
    guid RoleId PK
    string DisplayName UK
    bool IsSystem
  }
  role_mapping {
    guid RoleMappingId PK
    guid UserId FK
    guid RoleId FK
  }
  permissions {
    string Code PK
    string Group
  }
  role_permissions {
    guid RoleId PK
    string PermissionCode PK
  }
  audit_log {
    guid AuditLogEntryId PK
    guid UserId FK
    string Action
    string EntityType
    string EntityId
    string Summary
  }
  store_settings {
    guid StoreSettingId PK
    string Key UK
    string Value
  }
  user_addresses {
    guid UserAddressId PK
    guid UserId FK
    string Region
    bool IsDefault
  }
  wishlist_items {
    guid UserId PK
    guid ProductId PK
  }
  notifications {
    guid NotificationId PK
    guid UserId FK
    string Kind "Order|Return|Review"
    datetime ReadAt
  }
  customer_notes {
    guid CustomerNoteId PK
    guid UserId FK
    guid AuthorId FK
  }
  newsletter_subscribers {
    guid NewsletterSubscriberId PK
    string Email UK
    string Status
    string UnsubscribeTokenHash UK
    guid UserId FK
  }
```

### 2.2 Catalogue and inventory

```mermaid
erDiagram
  categories ||--o{ categories : "parent of"
  categories ||--o{ products : classifies
  brands ||--o{ products : makes
  size_groups ||--o{ sizes : contains
  size_groups ||--o{ products : "sized by"
  products ||--o{ product_variants : "sold as"
  colors ||--o{ product_variants : colour
  sizes ||--o{ product_variants : size
  products ||--o{ product_images : shows
  colors ||--o{ product_images : "tagged (optional)"
  categories ||--o{ product_attributes : "scopes (optional)"
  product_attributes ||--o{ product_attribute_values : "value of"
  products ||--o{ product_attribute_values : has
  size_groups ||--o{ size_charts : "chart for"
  size_charts ||--o{ size_chart_rows : rows
  sizes ||--o{ size_chart_rows : size
  warehouses ||--o{ inventory_levels : holds
  product_variants ||--o{ inventory_levels : "stocked as"
  product_variants ||--o{ inventory_transactions : moves
  warehouses ||--o{ inventory_transactions : at
  product_variants ||--o{ stock_reservations : held
  warehouses ||--o{ stock_reservations : from

  products {
    guid ProductId PK
    string Slug UK
    string Code UK
    string Status "Draft|Active|Inactive|Archived"
    decimal BasePrice
    decimal MinPrice "derived"
    decimal MaxPrice "derived"
    decimal RatingAverage "derived from reviews"
    int RatingCount "derived"
  }
  product_variants {
    guid ProductVariantId PK
    guid ProductId FK
    guid ColorId FK
    guid SizeId FK
    string Sku UK
    decimal PriceOverride
    bool IsActive
  }
  inventory_levels {
    guid InventoryLevelId PK
    guid ProductVariantId FK
    guid WarehouseId FK
    int OnHand
    int Reserved
    rowversion RowVersion
  }
  inventory_transactions {
    guid InventoryTransactionId PK
    guid ProductVariantId FK
    guid WarehouseId FK
    string Type "StockIn|StockOut|Damage|Adjustment|TransferIn|TransferOut|Reservation|Release|Sale|Return|Cancellation"
    int OnHandChange
    string Reference "order/return number"
  }
  stock_reservations {
    guid StockReservationId PK
    guid ProductVariantId FK
    int Quantity
    string Status
    datetime ExpiresAt
  }
```

### 2.3 Shopping, orders, payments, returns, promotions

```mermaid
erDiagram
  users ||--o| carts : "customer cart"
  carts ||--o{ cart_items : contains
  product_variants ||--o{ cart_items : chosen
  users ||--o{ orders : "places (null = guest)"
  shipping_rates ||--o{ orders : "chosen rate"
  orders ||--|{ order_items : contains
  product_variants ||--o{ order_items : "sold (snapshot)"
  orders ||--|| order_addresses : "ships to (snapshot)"
  orders ||--|{ order_status_history : "status changes"
  orders ||--|{ payments : "paid by"
  orders ||--o| shipments : "shipped as"
  coupons ||--o{ coupon_usages : used
  orders ||--o| coupon_usages : "used one coupon"
  orders ||--o{ return_requests : "returned in"
  return_requests ||--|{ return_items : contains
  order_items ||--o{ return_items : "item returned"
  return_requests ||--o{ refunds : "refunded by"
  payments ||--o{ refunds : "refunded from"

  carts {
    guid CartId PK
    guid UserId FK "null = guest"
    string TokenHash "SHA-256 of guest cookie"
    string CouponCode
  }
  orders {
    guid OrderId PK
    string Number UK "CH-YYMMDD-XXXXX"
    guid UserId FK
    string Status "see 3.1"
    string PaymentMethod "CashOnDelivery|GCash|Maya|Card|OnlineBanking"
    decimal Subtotal
    decimal DiscountTotal
    decimal ShippingFee
    decimal Total
    string CouponCode
    guid IdempotencyKey UK
    string GuestTokenHash
    rowversion RowVersion
  }
  order_items {
    guid OrderItemId PK
    guid OrderId FK
    guid ProductVariantId FK
    string ProductName "snapshot"
    decimal UnitPrice
    decimal Discount
    int Quantity
    guid WarehouseId
  }
  payments {
    guid PaymentId PK
    guid OrderId FK
    string Method
    string Status "see 3.2"
    decimal Amount
  }
  shipments {
    guid OrderId PK
    string Courier
    string TrackingNumber
    string TrackingUrl
  }
  coupons {
    guid CouponId PK
    string Code UK
    string Type
    int TimesUsed
    rowversion RowVersion
  }
  coupon_usages {
    guid CouponUsageId PK
    guid CouponId FK
    guid OrderId FK "unique"
    string Email
  }
  return_requests {
    guid ReturnRequestId PK
    string Number UK "RT-YYMMDD-XXXXX"
    guid OrderId FK
    string Status "see 3.3"
    decimal RefundAmount
    rowversion RowVersion
  }
  return_items {
    guid ReturnItemId PK
    guid ReturnRequestId FK
    guid OrderItemId FK
    int Quantity
    string Condition "Restock|Damaged"
  }
  refunds {
    guid RefundId PK
    guid OrderId FK
    guid ReturnRequestId FK
    guid PaymentId FK
    decimal Amount
    string Method
    guid StaffId FK
  }
```

### 2.4 Engagement and content

```mermaid
erDiagram
  products ||--o{ reviews : receives
  users ||--o{ reviews : writes
  order_items ||--o{ reviews : "proves purchase"
  reviews ||--o{ review_votes : "helpful votes"
  users ||--o{ review_votes : votes
  collections ||--o{ collection_products : lists
  products ||--o{ collection_products : "listed in"
  users ||--o{ cms_pages : "last edited by"

  reviews {
    guid ReviewId PK
    guid ProductId FK
    guid UserId FK "unique with ProductId"
    guid OrderItemId FK
    int Rating "1-5"
    string Status "see 3.4"
    rowversion RowVersion
  }
  review_votes {
    guid ReviewId PK
    guid UserId PK
  }
  banners {
    guid BannerId PK
    string Placement "HomeHero|HomeStrip"
    string LinkUrl "store path or https"
    datetime StartsAt
    datetime EndsAt
    bool IsActive
  }
  collections {
    guid CollectionId PK
    string Slug UK
    bool ShowOnHome
  }
  collection_products {
    guid CollectionId PK
    guid ProductId PK
    int SortOrder
  }
  cms_pages {
    guid CmsPageId PK
    string Slug UK
    string Body "Markdown"
    bool IsPublished
  }
```

---

## 3. State diagrams

### 3.1 Order (`OrderStateMachine`)

```mermaid
stateDiagram-v2
  [*] --> Confirmed: place order (COD)
  [*] --> PendingPayment: place order (online, after gateway Q4)
  PendingPayment --> Confirmed
  Confirmed --> Processing: staff
  Processing --> Packed: staff
  Packed --> Shipped: staff Ship (courier + tracking)
  Shipped --> OutForDelivery: staff
  Shipped --> Delivered: staff (COD payment → Paid)
  OutForDelivery --> Delivered: staff (COD payment → Paid)
  PendingPayment --> Cancelled
  Confirmed --> Cancelled: customer or staff
  Processing --> Cancelled: staff
  Packed --> Cancelled: staff
  Delivered --> PartiallyReturned: refund of some items
  Delivered --> Returned: refund of all items
  PartiallyReturned --> Returned
  Cancelled --> [*]
  Returned --> [*]
```

Customer emails on Processing, Shipped, OutForDelivery, Delivered, Cancelled (`OrderMessages`); account notification for
signed-in customers on staff changes. Cancelling puts stock back (`Cancellation` movement) and gives the coupon use back.

### 3.2 Payment

```mermaid
stateDiagram-v2
  [*] --> Pending: order placed (COD)
  Pending --> Paid: order Delivered (cash collected)
  Pending --> Cancelled: order cancelled
  Paid --> PartiallyRefunded: return refunded (part)
  Paid --> Refunded: return refunded (all)
  PartiallyRefunded --> Refunded
  Pending --> Authorized: online gateway (Q4, not built)
  Authorized --> Paid
  Pending --> Failed: online gateway (Q4, not built)
```

### 3.3 Return (`ReturnRules`)

```mermaid
stateDiagram-v2
  [*] --> Requested: customer / guest (within window after delivery)
  Requested --> Approved: RETURN_DECIDE
  Requested --> Rejected: RETURN_DECIDE (reason required)
  Approved --> Inspected: INVENTORY_ADJUST (each item Restock or Damaged)
  Inspected --> Refunded: ORDER_REFUND (cash, bank transfer, e-wallet)
  Rejected --> [*]
  Refunded --> [*]
```

### 3.4 Review (`ReviewRules`)

```mermaid
stateDiagram-v2
  [*] --> Pending: verified buyer writes (delivered order item)
  Pending --> Approved: publish
  Pending --> Rejected: reject (reason)
  Approved --> Hidden: take down (reason)
  Hidden --> Approved
  Rejected --> Approved
```

Every change recomputes `products.RatingAverage/RatingCount` from approved reviews.

---

## 4. Flows (sequence diagrams)

Legend: **R** = read, **W** = written. "Save" = one `SaveChanges` (one transaction).

### 4.1 Register, sign in, verify email, reset password

```mermaid
sequenceDiagram
  actor C as Customer
  participant W as Web (Angular)
  participant A as API AuthService
  participant D as DB
  participant M as SMTP
  C->>W: Register (email, names, password, terms)
  W->>A: POST /api/auth/register
  A->>D: R users (email free?)
  A->>M: Six-digit email code (valid 1 hour), at most 20 s for connect + send, BEFORE anything is saved
  alt email sent
    A->>D: W users, role_mapping (Customer), HMAC(code) · Save
    A-->>W: 201 message (no session)
    W-->>C: /verify-email
  else SMTP not configured, unreachable or refusing the address
    Note over A,D: nothing written - no account is kept
    A-->>W: 503 - could not send a code, check the address and retry, or contact the store administrator
    W-->>C: stays on the registration form with the details filled in
  end
  C->>W: Enters code at /verify-email
  W->>A: POST /api/auth/verify-email (email, code)
  A->>D: W users.EmailVerifiedAt, clear code and attempts
  opt Customer closed the browser or lost the OTP
    C->>W: Clicks "Didn't verify your email? Resend a code"
    C->>W: Enters email only
    W->>A: POST /api/auth/resend-verification
    A->>D: Lookup account; if pending, replace OTP hash and expiry
    A->>M: Send new six-digit code (one-hour expiry)
    A-->>W: Same generic response for pending, verified and unknown emails
    W-->>C: Offer code entry; no account-existence disclosure
  end
  Note over D: OTP expiry invalidates the code only; pending accounts are not automatically deleted
  C->>W: Sign in
  W->>A: POST /api/auth/login (rate limited, lockout)
  A->>D: R users · W users (FailedLoginCount / LockoutEndsAt)
  Note over A: If Auth:RequireEmailVerification is true, unverified sign-in and sessions are refused
  C->>W: Forgot password
  W->>A: POST /api/auth/forgot-password
  Note over A: SMTP settings missing - 503 problem sending email, contact the store administrator (before any account lookup)
  A->>D: W users.PasswordResetTokenHash = HMAC(code)
  A->>M: Six-digit reset code (valid 1 hour)
  C->>W: Enters code, then chooses a new password
  W->>A: POST /api/auth/verify-password-reset-code
  A->>D: Exchange OTP hash for one-time grant hash (valid 1 hour)
  W->>A: POST /api/auth/reset-password
  A->>D: Consume grant, W users.PasswordHash, SessionVersion+1 (all sessions end)
```

### 4.1.1 SuperAdministrator staff invitation

```mermaid
sequenceDiagram
  actor S as SuperAdministrator (USER_ASSIGN_ROLE)
  actor I as Invitee
  participant W as Web
  participant A as API AuthService
  participant D as DB
  participant M as SMTP
  S->>W: Enter email, name and staff roles
  W->>A: POST /api/admin/users/invitations
  A->>D: W users (PasswordSetupRequired), role_mapping, audit_log · Save
  A->>M: Six-digit invitation code (valid 1 hour)
  I->>W: Open /accept-invitation and enter code, password and terms acceptance
  W->>A: POST /api/auth/accept-invitation
  A->>D: Verify code, W PasswordHash, EmailVerifiedAt, TermsAcceptedAt, clear pending state
  I->>W: Sign in with newly chosen password
```

### 4.2 Bag and checkout (cash on delivery)

```mermaid
sequenceDiagram
  actor C as Customer or guest
  participant W as Web
  participant A as API (Cart/Order services)
  participant D as DB
  participant M as SMTP
  C->>W: Add to bag
  W->>A: POST /api/cart/items
  A->>D: R products, product_variants, inventory_levels · W carts (guest: TokenHash + cookie), cart_items
  C->>W: Coupon in bag (optional)
  W->>A: POST /api/cart/coupon
  A->>D: R coupons, coupon_usages, orders · W carts.CouponCode
  C->>W: Checkout: address, rate, COD
  W->>A: POST /api/checkout/quote
  A->>D: R carts, cart_items, shipping_rates, store_settings (incl. payments.cod-enabled), coupons
  A-->>W: totals + delivery options + payment options: COD available, GCash / Maya / Card / Online banking listed "Coming soon" (greyed out, not selectable)
  W->>A: POST /api/orders (idempotency key, expected total, payment method, rate limited)
  Note over A: 400 unless the payment method is available (only COD until a gateway exists, PRD Q4)
  A->>D: R carts, cart_items, coupons, inventory_levels
  Note over A,D: ONE Save (retried on rowversion conflict):<br/>W orders, order_items, order_addresses, order_status_history,<br/>payments (Pending), inventory_levels (OnHand−), inventory_transactions (Sale),<br/>coupon_usages + coupons.TimesUsed+1, user_addresses (if saved),<br/>cart_items deleted, carts.CouponCode cleared
  A-->>W: 201 order (+ guest link token once)
  A->>M: Confirmation: items, totals, "COD – have ₱X ready", link
```

### 4.3 Fulfilment, cancellation and customer messages

```mermaid
sequenceDiagram
  actor S as Staff (ORDER_UPDATE_STATUS / ORDER_CANCEL)
  actor C as Customer or guest
  participant A as API OrderOperationsService
  participant D as DB
  participant M as SMTP
  S->>A: POST /api/admin/orders/{n}/status | /ship | /cancel
  A->>D: R orders (+ items, payments, shipment)
  Note over A,D: ONE Save (rowversion, retried):<br/>W orders.Status, order_status_history,<br/>shipments (ship), payments.Status (Delivered → Paid, cancel → Cancelled),<br/>inventory_levels + inventory_transactions (cancel: Cancellation),<br/>coupon_usages deleted + coupons.TimesUsed−1 (cancel),<br/>notifications (signed-in customer), audit_log
  A->>M: Step email (prepared / shipped + tracking / out for delivery / delivered / cancelled)<br/>with payment line and totals — after the save, best effort
  C->>A: POST /api/orders/{n}/cancel (before processing, guest uses X-Order-Token)
  A->>D: same cancel writes, no notification, no audit
  A->>M: "Order cancelled – nothing to pay"
```

### 4.4 Return and refund

```mermaid
sequenceDiagram
  actor C as Customer or guest
  actor S as Staff
  participant A as API ReturnService
  participant D as DB
  participant M as SMTP
  C->>A: POST /api/orders/{n}/returns (items, reason)
  A->>D: R orders, order_items, order_status_history (delivered time), store_settings (window), return_items · W return_requests, return_items
  A->>M: "We received your return"
  S->>A: POST /api/admin/returns/{r}/decision (RETURN_DECIDE)
  A->>D: W return_requests (Approved/Rejected), notifications, audit_log
  A->>M: Approved / not approved (reason)
  S->>A: POST …/inspection (INVENTORY_ADJUST)
  A->>D: W return_items.Condition/RefundAmount, return_requests, inventory_levels + inventory_transactions (Return, resellable only), audit_log
  S->>A: POST …/refund (ORDER_REFUND)
  A->>D: W refunds, payments.Status, return_requests (Refunded), orders.Status + order_status_history (PartiallyReturned/Returned), notifications, audit_log
  A->>M: "Refund for return …"
```

### 4.5 Reviews

```mermaid
sequenceDiagram
  actor C as Verified buyer
  actor S as Moderator (REVIEW_MODERATE)
  participant A as API ReviewService
  participant D as DB
  C->>A: POST /api/account/reviews
  A->>D: R order_items + orders (Delivered/Returned), reviews · W reviews (Pending)
  S->>A: POST /api/admin/reviews/{id}/moderate | PUT …/reply
  A->>D: W reviews (status/reply), notifications, audit_log · Save
  A->>D: UPDATE products SET RatingAverage, RatingCount FROM approved reviews (one statement)
  C->>A: POST /api/reviews/{id}/helpful (other shoppers)
  A->>D: W review_votes
```

### 4.6 Content, newsletter, notifications

```mermaid
sequenceDiagram
  actor E as Content editor (CONTENT_MANAGE)
  actor V as Visitor
  participant A as API
  participant D as DB
  participant M as SMTP
  E->>A: banners / collections / pages (+ banner image upload)
  A->>D: W banners, collections, collection_products, cms_pages, audit_log · image file on disk
  V->>A: GET /api/store/home, /content, /collections/{s}, /pages/{s}
  A->>D: R banners (live), collections, products (live), cms_pages (published), store_settings (announcement)
  V->>A: POST /api/newsletter/subscribe (consent, rate limited)
  A->>D: W newsletter_subscribers (UnsubscribeTokenHash)
  A->>M: Welcome + unsubscribe link (token in URL fragment)
  V->>A: POST /api/newsletter/unsubscribe
  A->>D: W newsletter_subscribers.Status
  V->>A: GET /api/account/notifications · POST …/read, …/read-all
  A->>D: R/W notifications.ReadAt
```

### 4.7 Dashboard, reports, exports, SEO

```mermaid
sequenceDiagram
  actor S as Staff
  participant W as Worker
  participant A as API ReportService / SeoService
  participant D as DB
  S->>A: GET /api/admin/dashboard (sections by permission)
  A->>D: R orders, order_items, payments, refunds, products, categories, return_requests, inventory_levels
  S->>A: GET /api/admin/reports/sales | …/export (REPORT_EXPORT)
  A->>D: R orders, refunds (+ inventory_levels / users for those exports) · W audit_log (report.export)
  W->>A: GET /api/store/seo?path=/p/{slug} · GET /api/store/sitemap
  A->>D: R products, categories, collections, cms_pages, inventory_levels (live only)
```

### 4.8 Background jobs and staff tools (no diagram)

| Job / tool | Tables |
|---|---|
| ReservationExpiryService (every minute) | R/W `stock_reservations`, `inventory_levels` |
| CartCleanupService | W (delete) old guest `carts`, `cart_items` |
| Catalogue setup, products, images | W `categories`, `brands`, `colors`, `size_groups`, `sizes`, `size_charts`, `size_chart_rows`, `product_attributes`, `product_attribute_values`, `products`, `product_variants`, `product_images`, `audit_log` |
| Inventory adjust / transfer | W `inventory_levels`, `inventory_transactions`, `audit_log` |
| Users, roles, settings | W `users`, `role_mapping`, `roles`, `role_permissions`, `store_settings`, `audit_log` |
| Customers (staff) | W `users`, `customer_notes`, `audit_log` |
| Coupons | W `coupons`, `audit_log` |
| Shipping rates | W `shipping_rates`, `audit_log` |
| Deploy SQL (`clothinghub-migrations.sql`) | Applies pending migrations, seeds roles/permissions and non-secret catalogue defaults if each table is empty; never creates users, products or stock |
| Startup (`DbSeeder`) | Development: applies migrations. All environments: creates/promotes the first SuperAdministrator from `Bootstrap:*` (`users`, `role_mapping`, `audit_log`) and keeps a fallback catalogue seeder; no existing login is required |

### 4.9 Deployment and first-administrator setup

```mermaid
sequenceDiagram
  actor O as Owner
  participant D as Deployment SQL
  participant DB as SQL Server
  participant A as API / DbSeeder
  O->>D: Run clothinghub-migrations.sql
  D->>DB: Apply pending migrations
  D->>DB: Seed roles, permissions and non-secret catalogue defaults
  Note over D,DB: No user or password is included
  O->>A: Configure Bootstrap email/password secret and start API
  A->>DB: Check for an existing SuperAdministrator
  alt None exists and bootstrap email is configured
    A->>DB: Create verified account, hash password, assign Customer + SuperAdministrator
  else Matching account exists, no admin exists
    A->>DB: Promote configured account and record audit entry
  else SuperAdministrator already exists
    A->>DB: Leave accounts unchanged, ignore bootstrap settings
  end
  O->>A: Remove Bootstrap secrets after confirming first sign-in
```

---

## 5. Flow → tables matrix

W = written, R = read only.

| Flow | users | carts / cart_items | products / variants | inventory_* | orders / items / address / history | payments | shipments | coupons / usages | return_* / refunds | reviews / votes | notifications | audit_log | content tables | newsletter |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Register / sign in / OTP password reset | W | | | | | | | | | | | | | |
| SuperAdministrator staff invitation | W | | | | | | | | | | | W | | |
| Bag | | W | R | R | | | | R | | | | | | |
| Place order | R | W | R | W | W | W | | W | | | | | | |
| Status change / ship | | | | | W | W | W | | | | W | W | | |
| Cancel | | | | W | W | W | | W | | | W (staff) | W (staff) | | |
| Return → refund | | | | W (inspection) | W (refund) | W | | | W | | W | W | | |
| Review write / moderate | | | W (rating) | | R | | | | | W | W | W | | |
| Content admin | | | R | | | | | | | | | W | W | |
| Newsletter | | | | | | | | | | | | | | W |
| Dashboard / reports | R | | R | R | R | R | | | R | | | W (exports) | | |
| SEO / sitemap | | | R | R | | | | | | | | | R | |
