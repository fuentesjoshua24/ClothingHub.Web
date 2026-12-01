import { STAFF_ROLES } from '../core/auth/auth.models';

export interface NavItem {
  label: string;
  path: string;
  /** SVG path data (24x24 viewBox). */
  icon: string;
  /** Visible only to these roles; omit for every staff member. Routes enforce the same via roleGuard. */
  roles?: readonly string[];
}

/**
 * Back-office sidebar entries. Only pages that exist are listed; later batches (dashboard, products, inventory,
 * orders, customers, promotions, content, reports) add their entries here when they ship (PRD §23).
 */
export const ADMIN_NAV_ITEMS: readonly NavItem[] = [
  {
    label: 'Users',
    path: '/admin/users',
    roles: STAFF_ROLES,
    icon: 'M16 11c1.7 0 3-1.3 3-3s-1.3-3-3-3-3 1.3-3 3 1.3 3 3 3Zm-8 0c1.7 0 3-1.3 3-3S9.7 5 8 5 5 6.3 5 8s1.3 3 3 3Zm0 2c-2.3 0-7 1.2-7 3.5V20h14v-3.5C15 14.2 10.3 13 8 13Zm8 0c-.3 0-.7 0-1.1.1 1.3.9 2.1 2.1 2.1 3.4V20h7v-3.5c0-2.3-4.7-3.5-7-3.5Z',
  },
];
