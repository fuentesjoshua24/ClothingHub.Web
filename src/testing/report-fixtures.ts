import { Dashboard, DashboardSales, SalesPoint, SalesReport } from '../app/core/reports/reports.models';

export function salesPoint(overrides: Partial<SalesPoint> = {}): SalesPoint {
  return { period: '2026-12-02', orders: 0, units: 0, sales: 0, discounts: 0, shipping: 0, refunds: 0, net: 0, ...overrides };
}

export function salesReport(overrides: Partial<SalesReport> = {}): SalesReport {
  const rows = [
    salesPoint({ period: '2026-12-01', orders: 1, units: 2, sales: 1697, shipping: 99, net: 1697 }),
    salesPoint({ period: '2026-12-02', orders: 2, units: 3, sales: 2428, discounts: 150, shipping: 279, refunds: 675, net: 1753 }),
  ];
  return {
    from: '2026-12-01', to: '2026-12-02', grouping: 'Day', rows,
    totals: salesPoint({ period: '2026-12-01', orders: 3, units: 5, sales: 4125, discounts: 150, shipping: 378, refunds: 675, net: 3450 }),
    averageOrderValue: 1375, ...overrides,
  };
}

export function dashboardSales(overrides: Partial<DashboardSales> = {}): DashboardSales {
  return {
    report: salesReport(),
    bestSellers: [{ productId: 'p-1', name: 'Oversized Tee', slug: 'oversized-tee', units: 4, sales: 3196 }],
    byCategory: [{ category: 'Men', units: 4, sales: 3000 }, { category: 'Women', units: 1, sales: 1000 }],
    paymentStatuses: [{ status: 'Paid', count: 2 }, { status: 'Pending', count: 1 }],
    ...overrides,
  };
}

export function dashboard(overrides: Partial<Dashboard> = {}): Dashboard {
  return { from: '2026-11-03', to: '2026-12-02', sales: null, orders: null, openReturns: null, stock: null, ...overrides };
}
