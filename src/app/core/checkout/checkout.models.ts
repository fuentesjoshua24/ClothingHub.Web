import type { CartCoupon, CartLine, SaveAddress } from '../shopping/shopping.models';

/** Mirrors the API's OrderDtos (Batch 6). The API prices everything; the web app only shows and sends choices. */
export type OrderStatus =
  | 'PendingPayment' | 'Confirmed' | 'Processing' | 'Packed' | 'Shipped' | 'OutForDelivery' | 'Delivered' | 'Cancelled'
  | 'PartiallyReturned' | 'Returned';
export type PaymentMethod = 'CashOnDelivery' | 'GCash' | 'Maya' | 'Card' | 'OnlineBanking';
export type PaymentStatus = 'Pending' | 'Authorized' | 'Paid' | 'Failed' | 'Refunded' | 'PartiallyRefunded' | 'Cancelled';
export const ORDER_STATUSES: readonly OrderStatus[] = [
  'PendingPayment', 'Confirmed', 'Processing', 'Packed', 'Shipped', 'OutForDelivery', 'Delivered', 'Cancelled', 'PartiallyReturned', 'Returned',
];
export const PAYMENT_STATUSES: readonly PaymentStatus[] = ['Pending', 'Authorized', 'Paid', 'Failed', 'Refunded', 'PartiallyRefunded', 'Cancelled'];
export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  Pending: 'Pending', Authorized: 'Authorized', Paid: 'Paid', Failed: 'Failed', Refunded: 'Refunded', PartiallyRefunded: 'Partly refunded',
  Cancelled: 'Cancelled',
};

/** Badge colour for an order status (text always accompanies it). */
export function orderStatusClass(status: OrderStatus): string {
  if (status === 'Cancelled' || status === 'Returned') return 'badge-danger';
  if (status === 'Delivered') return 'badge-success';
  if (status === 'PendingPayment' || status === 'PartiallyReturned') return 'badge-warning';
  return 'badge-primary';
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PendingPayment: 'Waiting for payment',
  Confirmed: 'Confirmed',
  Processing: 'Processing',
  Packed: 'Packed',
  Shipped: 'Shipped',
  OutForDelivery: 'Out for delivery',
  Delivered: 'Delivered',
  Cancelled: 'Cancelled',
  PartiallyReturned: 'Partly returned',
  Returned: 'Returned',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CashOnDelivery: 'Cash on delivery',
  GCash: 'GCash',
  Maya: 'Maya',
  Card: 'Card',
  OnlineBanking: 'Online banking',
};

export interface ShippingOption {
  id: string;
  name: string;
  deliveryEstimate: string;
  fee: number;
  baseFee: number;
  isFree: boolean;
}

/** Every method is listed; only available ones can be chosen (the API refuses the others). */
export interface PaymentOption {
  method: PaymentMethod;
  name: string;
  description: string;
  available: boolean;
  /** e.g. "Coming soon" for online methods until a payment gateway is connected. */
  unavailableReason: string | null;
}

export interface CheckoutQuote {
  lines: CartLine[];
  itemCount: number;
  subtotal: number;
  discount: number;
  shippingOptions: ShippingOption[];
  shippingRateId: string | null;
  shippingFee: number | null;
  total: number | null;
  paymentMethods: PaymentOption[];
  problems: string[];
  coupon: CartCoupon | null;
}

export interface PlaceOrder {
  idempotencyKey: string;
  email: string | null;
  phone: string;
  address: SaveAddress;
  saveAddress: boolean;
  shippingRateId: string;
  paymentMethod: PaymentMethod;
  expectedTotal: number;
}

export interface OrderItem {
  variantId: string;
  productName: string;
  productSlug: string;
  sku: string;
  colorName: string;
  sizeLabel: string;
  imageUrl: string | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  /** Order item id (for return requests). */
  id: string;
  discount: number;
  /** Units the customer can still return (0 outside the window). */
  returnableQuantity: number;
}

export interface OrderAddress {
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
}

export interface Order {
  number: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  placedAt: string;
  email: string;
  phone: string;
  items: OrderItem[];
  shippingAddress: OrderAddress;
  shippingMethodName: string;
  deliveryEstimate: string;
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  /** `by` is a staff name in the back office; null for customers. */
  history: { from: OrderStatus | null; to: OrderStatus; note: string; createdAt: string; by: string | null }[];
  shipment: Shipment | null;
  /** The customer may still cancel online (before processing starts). */
  canCancel: boolean;
  couponCode: string | null;
  /** Last moment to request a return; null until delivered. */
  returnDeadline: string | null;
  returns: ReturnSummary[];
}

export type ReturnStatus = 'Requested' | 'Approved' | 'Rejected' | 'Inspected' | 'Refunded';
export type ReturnReason = 'WrongSize' | 'Defective' | 'NotAsDescribed' | 'WrongItem' | 'ChangedMind' | 'Other';
export type ReturnItemCondition = 'Restock' | 'Damaged';
export type RefundMethod = 'Cash' | 'BankTransfer' | 'EWallet' | 'Gateway';

export const RETURN_STATUS_LABELS: Record<ReturnStatus, string> = {
  Requested: 'Requested', Approved: 'Approved – send it back', Rejected: 'Not approved', Inspected: 'Received and inspected', Refunded: 'Refunded',
};
export const RETURN_REASON_LABELS: Record<ReturnReason, string> = {
  WrongSize: 'Wrong size or fit', Defective: 'Damaged or defective', NotAsDescribed: 'Not as described', WrongItem: 'Received the wrong item',
  ChangedMind: 'Changed my mind', Other: 'Other',
};
export const RETURN_REASONS = Object.keys(RETURN_REASON_LABELS) as ReturnReason[];
/** Reasons that need a description (the API requires one). */
export const REASONS_NEEDING_NOTE: readonly ReturnReason[] = ['Defective', 'Other'];

export function returnStatusClass(status: ReturnStatus): string {
  return status === 'Rejected' ? 'badge-danger' : status === 'Refunded' ? 'badge-success' : status === 'Requested' ? 'badge-warning' : 'badge-primary';
}

export interface ReturnItem {
  id: string;
  orderItemId: string;
  productName: string;
  sku: string;
  colorName: string;
  sizeLabel: string;
  imageUrl: string | null;
  quantity: number;
  unitPrice: number;
  condition: ReturnItemCondition | null;
  refundAmount: number;
}

export interface ReturnSummary {
  number: string;
  orderNumber: string;
  status: ReturnStatus;
  reason: ReturnReason;
  customerNote: string;
  staffNote: string;
  items: ReturnItem[];
  refundAmount: number;
  requestedAt: string;
  refundedAt: string | null;
}

export interface CreateReturn {
  items: { orderItemId: string; quantity: number }[];
  reason: ReturnReason;
  note: string | null;
}

export interface Shipment {
  courier: string;
  trackingNumber: string;
  trackingUrl: string | null;
  shippedAt: string;
  deliveredAt: string | null;
}

export interface CustomerOrderListItem {
  number: string;
  placedAt: string;
  status: OrderStatus;
  itemCount: number;
  total: number;
  imageUrl: string | null;
}

export interface PlacedOrder {
  order: Order;
  /** Guests only: the secret for the order link (/orders/{number}#token=…), shown once. */
  guestToken: string | null;
  addressSaved: boolean;
}

export interface ShippingRate {
  id: string;
  name: string;
  deliveryEstimate: string;
  regions: string[];
  fee: number;
  freeOver: number | null;
  isActive: boolean;
  sortOrder: number;
  orderCount: number;
}

export interface SaveShippingRate {
  name: string;
  deliveryEstimate: string;
  regions: string[];
  fee: number;
  freeOver: number | null;
  isActive: boolean;
  sortOrder: number;
}

/** "/orders/CH-…#token=…" for guests; the token stays in the fragment so it never reaches a server log. */
export function orderLink(number: string, guestToken: string | null): string {
  return `/orders/${number}` + (guestToken ? `#token=${guestToken}` : '');
}

/** The token from "#token=…" (or null). */
export function tokenFromFragment(fragment: string | null): string | null {
  const token = new URLSearchParams(fragment ?? '').get('token');
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : null;
}
