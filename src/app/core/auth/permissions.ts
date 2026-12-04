/**
 * Back-office permission codes, exactly as the API defines them (Domain/Entities/Permission.cs, PRD §3.5).
 * The UI only uses them to decide what to show; the API enforces each one independently (403).
 */
export const Permissions = {
  DashboardView: 'DASHBOARD_VIEW',
  ProductView: 'PRODUCT_VIEW',
  ProductCreate: 'PRODUCT_CREATE',
  ProductUpdate: 'PRODUCT_UPDATE',
  ProductDelete: 'PRODUCT_DELETE',
  ProductPublish: 'PRODUCT_PUBLISH',
  CatalogManage: 'CATALOG_MANAGE',
  InventoryView: 'INVENTORY_VIEW',
  InventoryAdjust: 'INVENTORY_ADJUST',
  InventoryTransfer: 'INVENTORY_TRANSFER',
  OrderView: 'ORDER_VIEW',
  OrderUpdateStatus: 'ORDER_UPDATE_STATUS',
  OrderCancel: 'ORDER_CANCEL',
  OrderRefund: 'ORDER_REFUND',
  ReturnView: 'RETURN_VIEW',
  ReturnDecide: 'RETURN_DECIDE',
  CustomerView: 'CUSTOMER_VIEW',
  CustomerUpdate: 'CUSTOMER_UPDATE',
  CustomerSuspend: 'CUSTOMER_SUSPEND',
  PromotionView: 'PROMOTION_VIEW',
  PromotionManage: 'PROMOTION_MANAGE',
  ContentManage: 'CONTENT_MANAGE',
  ReviewModerate: 'REVIEW_MODERATE',
  ReportView: 'REPORT_VIEW',
  ReportExport: 'REPORT_EXPORT',
  UserView: 'USER_VIEW',
  UserManage: 'USER_MANAGE',
  UserAssignRole: 'USER_ASSIGN_ROLE',
  SettingsManage: 'SETTINGS_MANAGE',
  AuditView: 'AUDIT_VIEW',
} as const;
export type PermissionCode = (typeof Permissions)[keyof typeof Permissions];

export interface PermissionInfo {
  code: string;
  group: string;
  description: string;
  /** Only the SuperAdministrator role can hold it. */
  reserved: boolean;
}

export interface RoleInfo {
  id: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: string[];
  memberCount: number;
}

export interface SaveRoleRequest {
  name: string;
  description: string;
  permissions: string[];
}

export interface AuditLogEntry {
  id: string;
  createdAt: string;
  userId: string | null;
  userEmail: string | null;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  ipAddress: string | null;
}

export type StoreSettingType = 'Integer' | 'Decimal' | 'Boolean' | 'Text';

export interface StoreSetting {
  key: string;
  group: string;
  label: string;
  description: string;
  type: StoreSettingType;
  value: string;
  defaultValue: string;
  min: number | null;
  max: number | null;
  updatedAt: string | null;
  updatedByEmail: string | null;
}

/** Mirrors RoleDefaults.NamePattern: letters, digits and single spaces, starting with a letter, 3-50 characters. */
export const ROLE_NAME_PATTERN = /^[A-Za-z](?:[A-Za-z0-9]| (?! ))*[A-Za-z0-9]$/;
export const ROLE_NAME_MIN_LENGTH = 3;
export const ROLE_NAME_MAX_LENGTH = 50;
export const ROLE_DESCRIPTION_MAX_LENGTH = 300;
