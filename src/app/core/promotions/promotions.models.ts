import type { ReturnSummary, PaymentMethod, RefundMethod, ReturnStatus, ReturnReason } from '../checkout/checkout.models';

/** Coupons and returns in the back office (Batch 8), mirroring the API's DTOs. */
export type CouponType = 'Percentage' | 'FixedAmount' | 'FreeShipping';
export type CouponEligibility = 'All' | 'NewCustomers' | 'Categories' | 'Products';

export const COUPON_TYPE_LABELS: Record<CouponType, string> = { Percentage: '% off', FixedAmount: '₱ off', FreeShipping: 'Free shipping' };
export const ELIGIBILITY_LABELS: Record<CouponEligibility, string> = {
  All: 'Everyone, every item', NewCustomers: 'New customers (first order)', Categories: 'Items in chosen categories', Products: 'Chosen products',
};
/** 3–30 letters, numbers or hyphens (stored upper case). */
export const COUPON_CODE_PATTERN = /^[A-Za-z0-9-]{3,30}$/;

export interface Coupon {
  id: string;
  code: string;
  description: string;
  type: CouponType;
  value: number;
  maxDiscount: number | null;
  minSubtotal: number | null;
  startsAt: string | null;
  endsAt: string | null;
  usageLimit: number | null;
  perCustomerLimit: number | null;
  eligibility: CouponEligibility;
  categoryIds: string[];
  productIds: string[];
  isActive: boolean;
  timesUsed: number;
}

export type SaveCoupon = Omit<Coupon, 'id' | 'timesUsed'>;

export interface AdminReturnListItem {
  number: string;
  orderNumber: string;
  customerName: string;
  status: ReturnStatus;
  reason: ReturnReason;
  itemCount: number;
  refundAmount: number;
  requestedAt: string;
}

export interface RefundRecord {
  amount: number;
  method: RefundMethod;
  reference: string;
  staffName: string;
  createdAt: string;
}

export interface AdminReturn {
  return: ReturnSummary;
  customerName: string;
  email: string;
  phone: string;
  paymentMethod: PaymentMethod;
  refunds: RefundRecord[];
  decidedAt: string | null;
  inspectedAt: string | null;
  canDecide: boolean;
  canInspect: boolean;
  canRefund: boolean;
}
