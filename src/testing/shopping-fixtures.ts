import { Address, Cart, CartLine } from '../app/core/shopping/shopping.models';

export function cartLine(overrides: Partial<CartLine> = {}): CartLine {
  return {
    id: 'line-1', variantId: 'v2', productId: 'p-1', productName: 'Oversized Tee', productSlug: 'oversized-tee', sku: 'TS001-BLK-M',
    colorName: 'Black', sizeLabel: 'M', imageUrl: '/api/media/products/p-1/a.png', unitPrice: 799, compareAtPrice: null, quantity: 2,
    lineTotal: 1598, maxQuantity: 10, stock: 'InStock', issue: null, message: null, ...overrides,
  };
}

export function cart(overrides: Partial<Cart> = {}): Cart {
  return { lines: [cartLine()], itemCount: 2, subtotal: 1598, freeShippingThreshold: null, freeShippingRemaining: null, hasIssues: false, coupon: null, discount: 0, ...overrides };
}

export function address(overrides: Partial<Address> = {}): Address {
  return {
    id: 'a-1', label: 'Home', recipientName: 'Maria Santos', phone: '+639171234567', line1: 'Unit 5B, 123 Rizal St.', line2: '',
    barangay: 'San Antonio', city: 'Taguig City', province: '', region: 'NCR', regionName: 'National Capital Region (Metro Manila)',
    postalCode: '1630', isDefault: true, ...overrides,
  };
}

export const regions = [
  { code: 'NCR', name: 'National Capital Region (Metro Manila)' },
  { code: 'VII', name: 'Central Visayas (Region VII)' },
];
