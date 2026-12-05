import { Routes } from '@angular/router';
import { authGuard, guestGuard, permissionGuard } from './core/auth/auth.guards';
import { Permissions } from './core/auth/permissions';

export const routes: Routes = [
  {
    // Printable order documents: a bare page (no shell) so only the document prints.
    path: 'print/orders/:number/:doc',
    title: 'Print order · ClothingHub Admin',
    canActivate: [authGuard, permissionGuard],
    data: { permissions: [Permissions.OrderView] },
    loadComponent: () => import('./features/admin/orders/order-print').then((m) => m.OrderPrint),
  },
  {
    // Back office: sidebar layout, any staff permission; each page needs its own permission. The API enforces
    // the same rules (403) regardless.
    path: 'admin',
    canActivate: [authGuard, permissionGuard],
    loadComponent: () => import('./layout/admin-shell/admin-shell').then((m) => m.AdminShell),
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'Back office · ClothingHub Admin',
        loadComponent: () => import('./features/admin/overview/admin-overview').then((m) => m.AdminOverview),
      },
      {
        path: 'products',
        title: 'Products · ClothingHub Admin',
        canActivate: [permissionGuard],
        data: { permissions: [Permissions.ProductView] },
        loadComponent: () => import('./features/admin/products/admin-products').then((m) => m.AdminProducts),
      },
      {
        path: 'products/new',
        title: 'New product · ClothingHub Admin',
        canActivate: [permissionGuard],
        data: { permissions: [Permissions.ProductCreate] },
        loadComponent: () => import('./features/admin/products/product-editor').then((m) => m.ProductEditor),
      },
      {
        path: 'products/:id',
        title: 'Product · ClothingHub Admin',
        canActivate: [permissionGuard],
        data: { permissions: [Permissions.ProductView] },
        loadComponent: () => import('./features/admin/products/product-editor').then((m) => m.ProductEditor),
      },
      {
        path: 'orders',
        title: 'Orders · ClothingHub Admin',
        canActivate: [permissionGuard],
        data: { permissions: [Permissions.OrderView] },
        loadComponent: () => import('./features/admin/orders/admin-orders').then((m) => m.AdminOrders),
      },
      {
        path: 'orders/:number',
        title: 'Order · ClothingHub Admin',
        canActivate: [permissionGuard],
        data: { permissions: [Permissions.OrderView] },
        loadComponent: () => import('./features/admin/orders/admin-order-detail').then((m) => m.AdminOrderDetail),
      },
      {
        path: 'returns',
        title: 'Returns · ClothingHub Admin',
        canActivate: [permissionGuard],
        data: { permissions: [Permissions.ReturnView] },
        loadComponent: () => import('./features/admin/returns/admin-returns').then((m) => m.AdminReturns),
      },
      {
        path: 'returns/:number',
        title: 'Return · ClothingHub Admin',
        canActivate: [permissionGuard],
        data: { permissions: [Permissions.ReturnView] },
        loadComponent: () => import('./features/admin/returns/admin-return-detail').then((m) => m.AdminReturnDetail),
      },
      {
        path: 'promotions',
        title: 'Promotions · ClothingHub Admin',
        canActivate: [permissionGuard],
        data: { permissions: [Permissions.PromotionView] },
        loadComponent: () => import('./features/admin/promotions/admin-promotions').then((m) => m.AdminPromotions),
      },
      {
        path: 'reviews',
        title: 'Reviews · ClothingHub Admin',
        canActivate: [permissionGuard],
        data: { permissions: [Permissions.ReviewModerate] },
        loadComponent: () => import('./features/admin/reviews/admin-reviews').then((m) => m.AdminReviews),
      },
      { path: 'content', pathMatch: 'full', redirectTo: 'content/banners' },
      {
        path: 'content/banners',
        title: 'Banners · ClothingHub Admin',
        canActivate: [permissionGuard],
        data: { permissions: [Permissions.ContentManage] },
        loadComponent: () => import('./features/admin/content/admin-banners').then((m) => m.AdminBanners),
      },
      {
        path: 'content/collections',
        title: 'Collections · ClothingHub Admin',
        canActivate: [permissionGuard],
        data: { permissions: [Permissions.ContentManage] },
        loadComponent: () => import('./features/admin/content/admin-collections').then((m) => m.AdminCollections),
      },
      {
        path: 'content/pages',
        title: 'Pages · ClothingHub Admin',
        canActivate: [permissionGuard],
        data: { permissions: [Permissions.ContentManage] },
        loadComponent: () => import('./features/admin/content/admin-pages').then((m) => m.AdminPages),
      },
      {
        path: 'newsletter',
        title: 'Newsletter · ClothingHub Admin',
        canActivate: [permissionGuard],
        data: { permissions: [Permissions.PromotionView] },
        loadComponent: () => import('./features/admin/newsletter/admin-newsletter').then((m) => m.AdminNewsletter),
      },
      {
        path: 'reports',
        title: 'Reports · ClothingHub Admin',
        canActivate: [permissionGuard],
        data: { permissions: [Permissions.ReportView] },
        loadComponent: () => import('./features/admin/reports/admin-reports').then((m) => m.AdminReports),
      },
      {
        path: 'customers',
        title: 'Customers · ClothingHub Admin',
        canActivate: [permissionGuard],
        data: { permissions: [Permissions.CustomerView] },
        loadComponent: () => import('./features/admin/customers/admin-customers').then((m) => m.AdminCustomers),
      },
      {
        path: 'customers/:id',
        title: 'Customer · ClothingHub Admin',
        canActivate: [permissionGuard],
        data: { permissions: [Permissions.CustomerView] },
        loadComponent: () => import('./features/admin/customers/admin-customer-detail').then((m) => m.AdminCustomerDetail),
      },
      {
        path: 'inventory',
        title: 'Stock · ClothingHub Admin',
        canActivate: [permissionGuard],
        data: { permissions: [Permissions.InventoryView] },
        loadComponent: () => import('./features/admin/inventory/admin-inventory').then((m) => m.AdminInventory),
      },
      {
        path: 'inventory/warehouses',
        title: 'Warehouses · ClothingHub Admin',
        canActivate: [permissionGuard],
        data: { permissions: [Permissions.InventoryView] },
        loadComponent: () => import('./features/admin/inventory/admin-warehouses').then((m) => m.AdminWarehouses),
      },
      {
        path: 'inventory/variants/:id',
        title: 'Variant stock · ClothingHub Admin',
        canActivate: [permissionGuard],
        data: { permissions: [Permissions.InventoryView] },
        loadComponent: () => import('./features/admin/inventory/variant-stock').then((m) => m.VariantStockPage),
      },
      {
        path: 'shipping',
        title: 'Shipping · ClothingHub Admin',
        canActivate: [permissionGuard],
        data: { permissions: [Permissions.SettingsManage] },
        loadComponent: () => import('./features/admin/shipping/admin-shipping').then((m) => m.AdminShipping),
      },
      {
        path: 'catalog',
        title: 'Catalogue setup · ClothingHub Admin',
        canActivate: [permissionGuard],
        data: { permissions: [Permissions.CatalogManage] },
        loadComponent: () => import('./features/admin/catalog/admin-catalog').then((m) => m.AdminCatalog),
      },
      {
        path: 'users',
        title: 'Users · ClothingHub Admin',
        canActivate: [permissionGuard],
        data: { permissions: [Permissions.UserView] },
        loadComponent: () => import('./features/admin/users/admin-users').then((m) => m.AdminUsers),
      },
      {
        path: 'roles',
        title: 'Roles · ClothingHub Admin',
        canActivate: [permissionGuard],
        data: { permissions: [Permissions.UserView] },
        loadComponent: () => import('./features/admin/roles/admin-roles').then((m) => m.AdminRoles),
      },
      {
        path: 'audit-log',
        title: 'Audit log · ClothingHub Admin',
        canActivate: [permissionGuard],
        data: { permissions: [Permissions.AuditView] },
        loadComponent: () => import('./features/admin/audit-log/admin-audit-log').then((m) => m.AdminAuditLog),
      },
      {
        path: 'settings',
        title: 'Settings · ClothingHub Admin',
        canActivate: [permissionGuard],
        data: { permissions: [Permissions.SettingsManage] },
        loadComponent: () => import('./features/admin/settings/admin-settings').then((m) => m.AdminSettings),
      },
    ],
  },
  {
    // Public storefront: header + footer. Browsing never requires an account.
    path: '',
    loadComponent: () => import('./layout/store-layout/store-layout').then((m) => m.StoreLayout),
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'ClothingHub',
        loadComponent: () => import('./features/home/home').then((m) => m.Home),
      },
      {
        path: 'shop',
        title: 'Shop all · ClothingHub',
        loadComponent: () => import('./features/store/store-listing').then((m) => m.StoreListing),
      },
      {
        path: 'search',
        title: 'Search · ClothingHub',
        loadComponent: () => import('./features/store/store-listing').then((m) => m.StoreListing),
      },
      {
        path: 'c/:slug',
        title: 'Shop · ClothingHub',
        loadComponent: () => import('./features/store/store-listing').then((m) => m.StoreListing),
      },
      {
        path: 'p/:slug',
        title: 'Product · ClothingHub',
        loadComponent: () => import('./features/store/store-product').then((m) => m.StoreProduct),
      },
      {
        path: 'collections/:slug',
        title: 'Collection · ClothingHub',
        loadComponent: () => import('./features/store/collection-page').then((m) => m.CollectionPage),
      },
      {
        path: 'pages/:slug',
        title: 'ClothingHub',
        loadComponent: () => import('./features/store/cms-page').then((m) => m.CmsPageView),
      },
      {
        // Target of the newsletter unsubscribe link (/newsletter/unsubscribe#token=...). No guard: no account needed.
        path: 'newsletter/unsubscribe',
        title: 'Unsubscribe · ClothingHub',
        loadComponent: () => import('./features/store/unsubscribe-page').then((m) => m.UnsubscribePage),
      },
      {
        path: 'login',
        title: 'Sign in · ClothingHub',
        canActivate: [guestGuard],
        loadComponent: () => import('./features/auth/login').then((m) => m.Login),
      },
      {
        // Target of the emailed or administrator-issued reset link (/reset-password#email=...&token=...).
        // No guard: a signed-in user following a reset link should still see the form.
        path: 'reset-password',
        title: 'Reset password · ClothingHub',
        loadComponent: () => import('./features/auth/login').then((m) => m.Login),
      },
      {
        // Registration email verification uses an OTP; the address is a non-secret query parameter.
        path: 'verify-email',
        title: 'Verify email · ClothingHub',
        loadComponent: () => import('./features/auth/verify-email').then((m) => m.VerifyEmail),
      },
      {
        path: 'accept-invitation',
        title: 'Accept staff invitation · ClothingHub',
        loadComponent: () => import('./features/auth/login').then((m) => m.Login),
      },
      {
        path: 'terms',
        title: 'Terms & Privacy · ClothingHub',
        loadComponent: () => import('./features/legal/terms').then((m) => m.Terms),
      },
      {
        path: 'cart',
        title: 'Your bag · ClothingHub',
        loadComponent: () => import('./features/store/cart-page').then((m) => m.CartPage),
      },
      {
        path: 'checkout',
        title: 'Checkout · ClothingHub',
        loadComponent: () => import('./features/checkout/checkout-page').then((m) => m.CheckoutPage),
      },
      {
        path: 'orders/:number',
        title: 'Your order · ClothingHub',
        loadComponent: () => import('./features/checkout/order-page').then((m) => m.OrderPage),
      },
      {
        path: 'account/orders',
        title: 'My orders · ClothingHub',
        canActivate: [authGuard],
        loadComponent: () => import('./features/account/account-orders').then((m) => m.AccountOrders),
      },
      {
        path: 'account/returns',
        title: 'My returns · ClothingHub',
        canActivate: [authGuard],
        loadComponent: () => import('./features/account/account-returns').then((m) => m.AccountReturns),
      },
      {
        path: 'account/reviews',
        title: 'My reviews · ClothingHub',
        canActivate: [authGuard],
        loadComponent: () => import('./features/account/account-reviews').then((m) => m.AccountReviews),
      },
      {
        path: 'account/notifications',
        title: 'Notifications · ClothingHub',
        canActivate: [authGuard],
        loadComponent: () => import('./features/account/account-notifications').then((m) => m.AccountNotifications),
      },
      {
        path: 'account/addresses',
        title: 'Addresses · ClothingHub',
        canActivate: [authGuard],
        loadComponent: () => import('./features/account/account-addresses').then((m) => m.AccountAddresses),
      },
      {
        path: 'account/wishlist',
        title: 'Wishlist · ClothingHub',
        canActivate: [authGuard],
        loadComponent: () => import('./features/account/account-wishlist').then((m) => m.AccountWishlist),
      },
      {
        path: 'account',
        title: 'My account · ClothingHub',
        canActivate: [authGuard],
        loadComponent: () => import('./features/account/account').then((m) => m.Account),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
