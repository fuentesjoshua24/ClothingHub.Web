import { ApiUser } from '../app/core/auth/auth.models';
import { Permissions } from '../app/core/auth/permissions';

const ALL_PERMISSIONS: string[] = Object.values(Permissions).sort();

/** Shared fixtures for unit tests (not shown in the app). Permissions mirror the API's seeded roles. */
export const customer: ApiUser = {
  id: 'customer-1',
  email: 'customer@example.test',
  firstName: 'Maria',
  lastName: 'Santos',
  phoneNumber: '+639171234567',
  marketingOptIn: false,
  roles: ['Customer'],
  permissions: [],
  status: 'Active',
  suspendedUntil: null,
  emailVerified: false,
  createdAt: '2026-01-15T10:00:00Z',
};

export const administrator: ApiUser = {
  id: 'admin-1',
  email: 'admin@example.test',
  firstName: 'Ana',
  lastName: 'Reyes',
  phoneNumber: null,
  marketingOptIn: false,
  roles: ['Administrator', 'Customer'],
  permissions: ALL_PERMISSIONS.filter((code) => code !== Permissions.UserAssignRole),
  status: 'Active',
  suspendedUntil: null,
  emailVerified: true,
  createdAt: '2026-01-01T10:00:00Z',
};

export const superAdministrator: ApiUser = {
  id: 'super-1',
  email: 'owner@example.test',
  firstName: 'Store',
  lastName: 'Owner',
  phoneNumber: null,
  marketingOptIn: false,
  roles: ['Customer', 'SuperAdministrator'],
  permissions: ALL_PERMISSIONS,
  status: 'Active',
  suspendedUntil: null,
  emailVerified: true,
  createdAt: '2025-12-01T10:00:00Z',
};

/** Staff without user, audit or settings access. */
export const productManager: ApiUser = {
  id: 'pm-1',
  email: 'products@example.test',
  firstName: 'Paolo',
  lastName: 'Cruz',
  phoneNumber: null,
  marketingOptIn: false,
  roles: ['Customer', 'Product Manager'],
  permissions: [
    Permissions.CatalogManage,
    Permissions.DashboardView,
    Permissions.InventoryView,
    Permissions.ProductCreate,
    Permissions.ProductDelete,
    Permissions.ProductPublish,
    Permissions.ProductUpdate,
    Permissions.ProductView,
    Permissions.ReportView,
    Permissions.ReviewModerate,
  ],
  status: 'Active',
  suspendedUntil: null,
  emailVerified: true,
  createdAt: '2026-02-01T10:00:00Z',
};

export const API = 'http://localhost:5000/api';

/** Stock staff: sees and changes inventory, no catalogue editing. */
export const inventoryManager: ApiUser = {
  ...productManager,
  id: 'im-1',
  email: 'stock@example.test',
  firstName: 'Ines',
  lastName: 'Reyes',
  roles: ['Customer', 'Inventory Manager'],
  permissions: [
    Permissions.DashboardView,
    Permissions.InventoryAdjust,
    Permissions.InventoryTransfer,
    Permissions.InventoryView,
    Permissions.OrderView,
    Permissions.ProductView,
    Permissions.ReportView,
    Permissions.ReturnView,
  ],
};
