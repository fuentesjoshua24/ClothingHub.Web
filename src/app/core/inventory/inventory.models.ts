import { ProductStatus } from '../catalog/catalog.models';

/** Mirrors the API's InventoryRules / InventoryDtos (Batch 4). The API checks every change; these only shape the UI. */
export type StockStatus = 'InStock' | 'Low' | 'Out';
export const StockStatuses: readonly StockStatus[] = ['InStock', 'Low', 'Out'];

export type StockAdjustmentKind = 'Receive' | 'Remove' | 'Damage' | 'Count';

export type InventoryTransactionType =
  | 'StockIn'
  | 'StockOut'
  | 'Damage'
  | 'Adjustment'
  | 'TransferOut'
  | 'TransferIn'
  | 'Reservation'
  | 'Release'
  | 'Sale'
  | 'Return';

export const MAX_QUANTITY = 100_000;
export const REASON_MAX_LENGTH = 300;
/** 2–10 letters, numbers or hyphens (stored upper case). */
export const WAREHOUSE_CODE_PATTERN = /^[A-Za-z0-9-]{2,10}$/;

export interface Warehouse {
  id: string;
  name: string;
  code: string;
  isActive: boolean;
  isDefault: boolean;
  onHand: number;
  reserved: number;
}

export interface SaveWarehouse {
  name: string;
  code: string;
  isActive: boolean;
  isDefault: boolean;
}

export interface InventoryItem {
  variantId: string;
  productId: string;
  productName: string;
  productCode: string;
  productStatus: ProductStatus;
  sku: string;
  colorName: string;
  sizeLabel: string;
  isActive: boolean;
  onHand: number;
  reserved: number;
  available: number;
  lowStockThreshold: number;
  status: StockStatus;
  imageUrl: string | null;
}

export interface InventorySummary {
  trackedVariants: number;
  inStock: number;
  lowStock: number;
  outOfStock: number;
  totalOnHand: number;
  totalReserved: number;
  defaultLowStockThreshold: number;
  needsAttention: InventoryItem[];
}

export interface WarehouseLevel {
  warehouseId: string;
  warehouseName: string;
  warehouseCode: string;
  warehouseActive: boolean;
  onHand: number;
  reserved: number;
  available: number;
}

export interface InventoryTransaction {
  id: string;
  type: InventoryTransactionType;
  warehouseCode: string;
  onHandChange: number;
  reservedChange: number;
  onHandAfter: number;
  reservedAfter: number;
  reason: string;
  reference: string | null;
  userName: string | null;
  createdAt: string;
}

export interface VariantStock {
  item: InventoryItem;
  levels: WarehouseLevel[];
  transactions: InventoryTransaction[];
}

export interface StockAdjustment {
  variantId: string;
  warehouseId: string | null;
  kind: StockAdjustmentKind;
  quantity: number;
  reason: string;
}

export interface StockTransfer {
  variantId: string;
  fromWarehouseId: string;
  toWarehouseId: string;
  quantity: number;
  reason: string;
}

export const STOCK_STATUS_LABELS: Record<StockStatus, string> = { InStock: 'In stock', Low: 'Low stock', Out: 'Out of stock' };

export const ADJUSTMENT_LABELS: Record<StockAdjustmentKind, string> = {
  Receive: 'Receive stock',
  Remove: 'Remove stock',
  Damage: 'Damaged or lost',
  Count: 'Stock count',
};

export const TRANSACTION_LABELS: Record<InventoryTransactionType, string> = {
  StockIn: 'Received',
  StockOut: 'Removed',
  Damage: 'Damaged',
  Adjustment: 'Count',
  TransferOut: 'Transfer out',
  TransferIn: 'Transfer in',
  Reservation: 'Reserved',
  Release: 'Released',
  Sale: 'Sold',
  Return: 'Returned',
};

export function stockBadgeClass(status: StockStatus): string {
  return status === 'Out' ? 'badge-danger' : status === 'Low' ? 'badge-warning' : 'badge-success';
}

/** "+5", "−3", "0" for movement tables (true minus sign for readability). */
export function signed(value: number): string {
  return value > 0 ? `+${value}` : value < 0 ? `−${Math.abs(value)}` : '0';
}
