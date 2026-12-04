import type { StockStatus } from '../inventory/inventory.models';
import type { ProductCard } from '../store/store.models';

/** Mirrors the API's ShoppingDtos (Batch 5). The API prices and stock-checks everything; the UI only displays it. */
export type CartLineIssue = 'Unavailable' | 'SoldOut' | 'QuantityReduced' | 'PriceChanged';

export const MAX_PER_LINE = 10;

export interface CartLine {
  id: string;
  variantId: string;
  productId: string;
  productName: string;
  productSlug: string;
  sku: string;
  colorName: string;
  sizeLabel: string;
  imageUrl: string | null;
  unitPrice: number;
  compareAtPrice: number | null;
  quantity: number;
  lineTotal: number;
  maxQuantity: number;
  stock: StockStatus;
  issue: CartLineIssue | null;
  message: string | null;
}

export interface Cart {
  lines: CartLine[];
  itemCount: number;
  subtotal: number;
  freeShippingThreshold: number | null;
  freeShippingRemaining: number | null;
  hasIssues: boolean;
  /** The entered coupon and whether it applies now (Batch 8). */
  coupon: CartCoupon | null;
  discount: number;
}

export interface CartCoupon {
  code: string;
  description: string;
  applies: boolean;
  /** Why it does not apply (when it does not). */
  message: string | null;
  discount: number;
  freeShipping: boolean;
}

export const EMPTY_CART: Cart = {
  lines: [], itemCount: 0, subtotal: 0, freeShippingThreshold: null, freeShippingRemaining: null, hasIssues: false, coupon: null, discount: 0,
};

export interface WishlistItem {
  productId: string;
  name: string;
  addedAt: string;
  /** Null when the product is no longer sold. */
  product: ProductCard | null;
}

export interface Region {
  code: string;
  name: string;
}

export const NCR = 'NCR';
/** Philippine postal codes: 4 digits. */
export const POSTAL_CODE_PATTERN = /^[0-9]{4}$/;
export const MAX_ADDRESSES = 10;

export interface Address {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2: string;
  barangay: string;
  city: string;
  province: string;
  region: string;
  regionName: string;
  postalCode: string;
  isDefault: boolean;
}

export interface SaveAddress {
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2: string;
  barangay: string;
  city: string;
  province: string;
  region: string;
  postalCode: string;
  isDefault: boolean;
}

/** One-line address for lists: "Unit 5B, 123 Rizal St., Brgy San Antonio, Taguig City, Metro Manila 1630". */
export function formatAddress(a: Pick<Address, 'line1' | 'line2' | 'barangay' | 'city' | 'province' | 'regionName' | 'postalCode'>): string {
  return [a.line1, a.line2, a.barangay, a.city, a.province || a.regionName].filter((part) => part.trim() !== '').join(', ') + ` ${a.postalCode}`;
}
