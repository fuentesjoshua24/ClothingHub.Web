import { InventoryItem, InventorySummary, VariantStock, Warehouse } from '../app/core/inventory/inventory.models';

export const mainWarehouse: Warehouse = { id: 'w-main', name: 'Main warehouse', code: 'MAIN', isActive: true, isDefault: true, onHand: 12, reserved: 2 };
export const branchWarehouse: Warehouse = { id: 'w-mkt', name: 'Makati branch', code: 'MKT', isActive: true, isDefault: false, onHand: 0, reserved: 0 };

export function stockItem(overrides: Partial<InventoryItem> = {}): InventoryItem {
  return {
    variantId: 'v-1', productId: 'p-1', productName: 'Oversized Tee', productCode: 'TS001', productStatus: 'Active', sku: 'TS001-BLK-M',
    colorName: 'Black', sizeLabel: 'M', isActive: true, onHand: 12, reserved: 2, available: 10, lowStockThreshold: 5, status: 'InStock',
    imageUrl: null, ...overrides,
  };
}

export function variantStock(overrides: Partial<VariantStock> = {}): VariantStock {
  return {
    item: stockItem(),
    levels: [
      { warehouseId: 'w-main', warehouseName: 'Main warehouse', warehouseCode: 'MAIN', warehouseActive: true, onHand: 12, reserved: 2, available: 10 },
      { warehouseId: 'w-mkt', warehouseName: 'Makati branch', warehouseCode: 'MKT', warehouseActive: true, onHand: 0, reserved: 0, available: 0 },
    ],
    transactions: [
      {
        id: 't-1', type: 'StockIn', warehouseCode: 'MAIN', onHandChange: 12, reservedChange: 0, onHandAfter: 12, reservedAfter: 0,
        reason: 'Supplier delivery', reference: null, userName: 'Ines Reyes', createdAt: '2026-12-01T01:00:00Z',
      },
      {
        id: 't-2', type: 'Reservation', warehouseCode: 'MAIN', onHandChange: 0, reservedChange: 2, onHandAfter: 12, reservedAfter: 2,
        reason: 'Reserved for checkout', reference: 'order-1', userName: null, createdAt: '2026-12-01T02:00:00Z',
      },
    ],
    ...overrides,
  };
}

export function inventorySummary(overrides: Partial<InventorySummary> = {}): InventorySummary {
  return {
    trackedVariants: 10, inStock: 7, lowStock: 2, outOfStock: 1, totalOnHand: 140, totalReserved: 3, defaultLowStockThreshold: 5,
    needsAttention: [
      stockItem({ variantId: 'v-out', sku: 'TS001-WHT-S', colorName: 'White', sizeLabel: 'S', onHand: 0, reserved: 0, available: 0, status: 'Out' }),
      stockItem({ variantId: 'v-low', sku: 'TS001-BLK-L', sizeLabel: 'L', onHand: 3, reserved: 0, available: 3, status: 'Low' }),
    ],
    ...overrides,
  };
}
