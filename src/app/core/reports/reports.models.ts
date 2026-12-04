import { InventorySummary } from '../inventory/inventory.models';
import { AdminOrderListItem } from '../orders/orders.models';

/** Dashboard and reports (PRD §12), mirroring the API's ReportDtos. Every figure comes from the API. */

export type ReportGrouping = 'Day' | 'Week' | 'Month';

export const GROUPING_LABELS: Record<ReportGrouping, string> = { Day: 'By day', Week: 'By week', Month: 'By month' };

export interface SalesPoint {
  /** First Philippine date of the period (yyyy-MM-dd). */
  period: string;
  orders: number;
  units: number;
  sales: number;
  discounts: number;
  shipping: number;
  refunds: number;
  net: number;
}

export interface SalesReport {
  from: string;
  to: string;
  grouping: ReportGrouping;
  rows: SalesPoint[];
  totals: SalesPoint;
  averageOrderValue: number;
}

export interface DashboardSales {
  report: SalesReport;
  bestSellers: { productId: string; name: string; slug: string; units: number; sales: number }[];
  byCategory: { category: string; units: number; sales: number }[];
  paymentStatuses: { status: string; count: number }[];
}

/** Sections are null when the staff member lacks the permission for that data. */
export interface Dashboard {
  from: string;
  to: string;
  sales: DashboardSales | null;
  orders: { pending: number; recent: AdminOrderListItem[] } | null;
  openReturns: number | null;
  stock: InventorySummary | null;
}

export interface ReportRange {
  from: string;
  to: string;
  grouping: ReportGrouping;
}

/** Today's date in the Philippines (yyyy-MM-dd); reports work in Philippine days. */
export function phToday(now = new Date()): string {
  return new Date(now.getTime() + 8 * 3_600_000).toISOString().slice(0, 10);
}

/** yyyy-MM-dd shifted by whole days. */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** The last N Philippine days ending today. */
export function lastDays(days: number, now = new Date()): { from: string; to: string } {
  const to = phToday(now);
  return { from: addDays(to, -(days - 1)), to };
}

/** Short period label for charts and tables: "Dec 2", "Week of Nov 30", "Dec 2026". */
export function periodLabel(period: string, grouping: ReportGrouping): string {
  const date = new Date(`${period}T00:00:00Z`);
  if (grouping === 'Month') return date.toLocaleDateString('en-PH', { month: 'short', year: 'numeric', timeZone: 'UTC' });
  const day = date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  return grouping === 'Week' ? `Week of ${day}` : day;
}
