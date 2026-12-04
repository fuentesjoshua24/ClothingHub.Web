import type { AccountStatus } from '../auth/auth.models';
import type { Order, OrderStatus, PaymentMethod, PaymentStatus } from '../checkout/checkout.models';
import type { Address } from '../shopping/shopping.models';

/** Back-office orders and customers (Batch 7), mirroring the API's OrderAdminDtos. */
export interface AdminOrderListItem {
  number: string;
  placedAt: string;
  recipientName: string;
  email: string;
  phone: string;
  isGuest: boolean;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  itemCount: number;
  total: number;
}

export interface OrderFilter {
  search?: string;
  status?: OrderStatus | '';
  paymentStatus?: PaymentStatus | '';
  /** yyyy-MM-dd, Philippine date. */
  from?: string;
  to?: string;
}

export interface PaymentRecord {
  method: PaymentMethod;
  provider: string;
  providerReference: string | null;
  amount: number;
  status: PaymentStatus;
  createdAt: string;
  paidAt: string | null;
}

export interface AdminOrder {
  order: Order;
  customerId: string | null;
  customerName: string | null;
  payments: PaymentRecord[];
  /** Statuses reachable with a plain status change now. */
  nextStatuses: OrderStatus[];
  canShip: boolean;
  canCancel: boolean;
}

export interface ShipOrder {
  courier: string;
  trackingNumber: string;
  trackingUrl: string | null;
  note: string | null;
}

export interface CustomerListItem {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string | null;
  status: AccountStatus;
  suspendedUntil: string | null;
  isStaff: boolean;
  createdAt: string;
  orderCount: number;
  lifetimeSpend: number;
  lastOrderAt: string | null;
}

export interface CustomerNote {
  id: string;
  text: string;
  authorName: string;
  createdAt: string;
}

export interface CustomerDetail {
  customer: CustomerListItem;
  emailVerified: boolean;
  marketingOptIn: boolean;
  roles: string[];
  addresses: Address[];
  recentOrders: AdminOrderListItem[];
  notes: CustomerNote[];
}

export interface UpdateCustomer {
  firstName: string;
  lastName: string;
  phoneNumber: string | null;
  marketingOptIn: boolean;
}
