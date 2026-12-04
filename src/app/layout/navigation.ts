import { Permissions } from '../core/auth/permissions';

export interface NavItem {
  label: string;
  path: string;
  /** SVG path data (24x24 viewBox). */
  icon: string;
  /** Visible when the user holds any of these; omit for every staff member. Routes enforce the same. */
  permissions?: readonly string[];
  /** Match the path exactly for the active state (the overview at /admin). */
  exact?: boolean;
}

/**
 * Back-office sidebar entries. Only pages that exist are listed; each needs the permission shown (routes and the API
 * enforce the same).
 */
export const ADMIN_NAV_ITEMS: readonly NavItem[] = [
  {
    label: 'Overview',
    path: '/admin',
    exact: true,
    icon: 'M3 13h8V3H3v10Zm0 8h8v-6H3v6Zm10 0h8V11h-8v10Zm0-18v6h8V3h-8Z',
  },
  {
    label: 'Reports',
    path: '/admin/reports',
    permissions: [Permissions.ReportView],
    icon: 'M3 3h2v16h16v2H3V3Zm4 10h3v5H7v-5Zm5-5h3v10h-3V8Zm5 3h3v7h-3v-7Z',
  },
  {
    label: 'Products',
    path: '/admin/products',
    permissions: [Permissions.ProductView],
    icon: 'M16 3 12 5 8 3 2 6l2 5 2-1v11h12V10l2 1 2-5-6-3Zm0 16H8V8.5L6.9 9.1 5.6 6.9 8 5.6l4 2 4-2 2.4 1.3-1.3 2.2L16 8.5V19Z',
  },
  {
    label: 'Catalogue setup',
    path: '/admin/catalog',
    permissions: [Permissions.CatalogManage],
    icon: 'M3 3h8v8H3V3Zm2 2v4h4V5H5Zm8-2h8v8h-8V3Zm2 2v4h4V5h-4ZM3 13h8v8H3v-8Zm2 2v4h4v-4H5Zm11-2h2v3h3v2h-3v3h-2v-3h-3v-2h3v-3Z',
  },
  {
    label: 'Orders',
    path: '/admin/orders',
    permissions: [Permissions.OrderView],
    icon: 'M19 3h-4.18C14.4 1.84 13.3 1 12 1s-2.4.84-2.82 2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2Zm-7 0c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1Zm2 14H7v-2h7v2Zm3-4H7v-2h10v2Zm0-4H7V7h10v2Z',
  },
  {
    label: 'Returns',
    path: '/admin/returns',
    permissions: [Permissions.ReturnView],
    icon: 'M12 5V1L7 6l5 5V7c3.3 0 6 2.7 6 6s-2.7 6-6 6-6-2.7-6-6H4c0 4.4 3.6 8 8 8s8-3.6 8-8-3.6-8-8-8Z',
  },
  {
    label: 'Customers',
    path: '/admin/customers',
    permissions: [Permissions.CustomerView],
    icon: 'M12 12c2.2 0 4-1.8 4-4s-1.8-4-4-4-4 1.8-4 4 1.8 4 4 4Zm0 2c-2.7 0-8 1.3-8 4v2h16v-2c0-2.7-5.3-4-8-4Z',
  },
  {
    label: 'Promotions',
    path: '/admin/promotions',
    permissions: [Permissions.PromotionView],
    icon: 'M21.4 11.6 12.4 2.6C12 2.2 11.5 2 11 2H4c-1.1 0-2 .9-2 2v7c0 .6.2 1.1.6 1.4l9 9c.4.4.9.6 1.4.6s1-.2 1.4-.6l7-7c.4-.4.6-.9.6-1.4s-.2-1.1-.6-1.4ZM5.5 7C4.7 7 4 6.3 4 5.5S4.7 4 5.5 4 7 4.7 7 5.5 6.3 7 5.5 7Z',
  },
  {
    label: 'Reviews',
    path: '/admin/reviews',
    permissions: [Permissions.ReviewModerate],
    icon: 'm12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9L12 2.5Z',
  },
  {
    label: 'Content',
    path: '/admin/content',
    permissions: [Permissions.ContentManage],
    icon: 'M21 3H3c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2Zm0 16H3V5h18v14ZM5 15l3.5-4.5 2.5 3 3.5-4.5L19 15H5Z',
  },
  {
    label: 'Newsletter',
    path: '/admin/newsletter',
    permissions: [Permissions.PromotionView],
    icon: 'M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2Zm0 4-8 5-8-5V6l8 5 8-5v2Z',
  },
  {
    label: 'Inventory',
    path: '/admin/inventory',
    permissions: [Permissions.InventoryView],
    icon: 'M20 2H4c-1.1 0-2 .9-2 2v3.01c0 .72.43 1.34 1 1.69V20c0 1.1 1.1 2 2 2h14c.9 0 2-.9 2-2V8.7c.57-.35 1-.97 1-1.69V4c0-1.1-.9-2-2-2Zm-1 18H5V9h14v11Zm1-13H4V4h16v3ZM9 12h6v2H9v-2Z',
  },
  {
    label: 'Users',
    path: '/admin/users',
    permissions: [Permissions.UserView],
    icon: 'M16 11c1.7 0 3-1.3 3-3s-1.3-3-3-3-3 1.3-3 3 1.3 3 3 3Zm-8 0c1.7 0 3-1.3 3-3S9.7 5 8 5 5 6.3 5 8s1.3 3 3 3Zm0 2c-2.3 0-7 1.2-7 3.5V20h14v-3.5C15 14.2 10.3 13 8 13Zm8 0c-.3 0-.7 0-1.1.1 1.3.9 2.1 2.1 2.1 3.4V20h7v-3.5c0-2.3-4.7-3.5-7-3.5Z',
  },
  {
    label: 'Roles',
    path: '/admin/roles',
    permissions: [Permissions.UserView],
    icon: 'M12 2 4 5v6c0 5.5 3.4 10.3 8 11 4.6-.7 8-5.5 8-11V5l-8-3Zm-1.2 14.2-3.5-3.5 1.4-1.4 2.1 2.1 4.9-4.9 1.4 1.4-6.3 6.3Z',
  },
  {
    label: 'Audit log',
    path: '/admin/audit-log',
    permissions: [Permissions.AuditView],
    icon: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Zm2 16H8v-2h8v2Zm0-4H8v-2h8v2Zm-3-5V3.5L18.5 9H13Z',
  },
  {
    label: 'Shipping',
    path: '/admin/shipping',
    permissions: [Permissions.SettingsManage],
    icon: 'M20 8h-3V4H3c-1.1 0-2 .9-2 2v11h2c0 1.66 1.34 3 3 3s3-1.34 3-3h6c0 1.66 1.34 3 3 3s3-1.34 3-3h2v-5l-3-4ZM6 18.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5Zm13.5-9 1.96 2.5H17V9.5h2.5ZM18 18.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5Z',
  },
  {
    label: 'Settings',
    path: '/admin/settings',
    permissions: [Permissions.SettingsManage],
    icon: 'M19.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.6 7.6 0 0 0-1.7-1L15 3h-4l-.4 2.9c-.6.3-1.2.6-1.7 1l-2.5-1-2 3.5L6.6 11a7.5 7.5 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1c.5.4 1.1.7 1.7 1L11 21h4l.4-2.9c.6-.3 1.2-.6 1.7-1l2.5 1 2-3.5-2.2-1.6ZM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7Z',
  },
];
