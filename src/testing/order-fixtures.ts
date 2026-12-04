import { Order } from '../app/core/checkout/checkout.models';
import { AdminOrder, AdminOrderListItem, CustomerDetail } from '../app/core/orders/orders.models';

/** A COD order for 2 × ₱799 + ₱99 to Cebu, as the API returns it. */
export function order(overrides: Partial<Order> = {}): Order {
  return {
    number: 'CH-261201-ABCDE', status: 'Confirmed', paymentMethod: 'CashOnDelivery', paymentStatus: 'Pending', placedAt: '2026-12-01T03:00:00Z',
    email: 'guest@example.test', phone: '+639187654321',
    items: [{ variantId: 'v2', productName: 'Oversized Tee', productSlug: 'oversized-tee', sku: 'TS001-BLK-M', colorName: 'Black', sizeLabel: 'M',
      imageUrl: null, unitPrice: 799, quantity: 2, lineTotal: 1598, id: 'oi-1', discount: 0, returnableQuantity: 0 }],
    shippingAddress: { recipientName: 'Ana Reyes', phone: '+639187654321', line1: '45 Osmeña Blvd.', line2: '', barangay: 'Lahug', city: 'Cebu City',
      province: 'Cebu', region: 'VII', regionName: 'Central Visayas (Region VII)', postalCode: '6000' },
    shippingMethodName: 'Standard', deliveryEstimate: '2–4 days', subtotal: 1598, discount: 0, shippingFee: 99, total: 1697,
    history: [{ from: null, to: 'Confirmed', note: 'Order placed (cash on delivery).', createdAt: '2026-12-01T03:00:00Z', by: null }],
    shipment: null, canCancel: true, couponCode: null, returnDeadline: null, returns: [], ...overrides,
  };
}

export function adminOrder(overrides: Partial<AdminOrder> = {}): AdminOrder {
  return {
    order: order({ history: [{ from: null, to: 'Confirmed', note: 'Order placed (cash on delivery).', createdAt: '2026-12-01T03:00:00Z', by: 'Customer / system' }] }),
    customerId: 'u-1', customerName: 'Maria Santos',
    payments: [{ method: 'CashOnDelivery', provider: 'Cash', providerReference: null, amount: 1697, status: 'Pending', createdAt: '2026-12-01T03:00:00Z', paidAt: null }],
    nextStatuses: ['Processing'], canShip: false, canCancel: true, ...overrides,
  };
}

export function orderRow(overrides: Partial<AdminOrderListItem> = {}): AdminOrderListItem {
  return {
    number: 'CH-261201-ABCDE', placedAt: '2026-12-01T03:00:00Z', recipientName: 'Ana Reyes', email: 'guest@example.test', phone: '+639187654321',
    isGuest: false, status: 'Confirmed', paymentMethod: 'CashOnDelivery', paymentStatus: 'Pending', itemCount: 2, total: 1697, ...overrides,
  };
}

export function customerDetail(overrides: Partial<CustomerDetail> = {}): CustomerDetail {
  return {
    customer: {
      id: 'u-1', firstName: 'Maria', lastName: 'Santos', email: 'customer@example.test', phoneNumber: '+639171234567', status: 'Active',
      suspendedUntil: null, isStaff: false, createdAt: '2026-11-01T00:00:00Z', orderCount: 2, lifetimeSpend: 3394, lastOrderAt: '2026-12-01T03:00:00Z',
    },
    emailVerified: true, marketingOptIn: false, roles: ['Customer'], addresses: [], recentOrders: [orderRow()],
    notes: [{ id: 'n-1', text: 'Prefers afternoon delivery', authorName: 'Ines Reyes', createdAt: '2026-12-01T05:00:00Z' }], ...overrides,
  };
}
