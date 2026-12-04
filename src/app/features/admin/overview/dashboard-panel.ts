import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { formatPeso } from '../../../core/catalog/catalog.models';
import { ORDER_STATUS_LABELS, orderStatusClass, PAYMENT_STATUS_LABELS, PaymentStatus } from '../../../core/checkout/checkout.models';
import { Dashboard, periodLabel } from '../../../core/reports/reports.models';
import { BarChart, BarPoint } from '../../../shared/charts/bar-chart';

export const DASHBOARD_PERIODS = [7, 30, 90] as const;
export type DashboardPeriod = (typeof DASHBOARD_PERIODS)[number];

/**
 * Dashboard sections (PRD §12). The API leaves out sections the staff member may not see (sales need REPORT_VIEW,
 * orders ORDER_VIEW, returns RETURN_VIEW); this component shows what it receives and never invents figures.
 */
@Component({
  selector: 'app-dashboard-panel',
  imports: [DatePipe, RouterLink, BarChart],
  template: `
    @let d = dashboard();
    <div class="period">
      <span id="dash-period">Period</span>
      <div class="segments" role="group" aria-labelledby="dash-period">
        @for (p of periods; track p) {
          <button type="button" class="btn btn-sm" [class.btn-primary]="p === days()" [class.btn-secondary]="p !== days()"
            [attr.aria-pressed]="p === days()" (click)="daysChange.emit(p)">Last {{ p }} days</button>
        }
      </div>
      <span class="hint">{{ d.from | date: 'MMM d' : 'UTC' }} – {{ d.to | date: 'MMM d, y' : 'UTC' }} (Philippine time)</span>
    </div>

    <ul class="kpis">
      @if (d.sales; as s) {
        <li><span>Sales</span><strong>{{ formatPeso(s.report.totals.sales) }}</strong><small>orders not cancelled</small></li>
        <li><span>Orders</span><strong>{{ s.report.totals.orders }}</strong><small>{{ s.report.totals.units }} items</small></li>
        <li><span>Average order</span><strong>{{ formatPeso(s.report.averageOrderValue) }}</strong></li>
        <li><span>Refunds</span><strong>{{ formatPeso(s.report.totals.refunds) }}</strong><small>net {{ formatPeso(s.report.totals.net) }}</small></li>
      }
      @if (d.orders; as o) {
        <li><a routerLink="/admin/orders"><span>Orders to fulfil</span><strong>{{ o.pending }}</strong><small>not shipped yet</small></a></li>
      }
      @if (d.openReturns !== null) {
        <li><a routerLink="/admin/returns"><span>Open returns</span><strong>{{ d.openReturns }}</strong><small>not refunded or rejected</small></a></li>
      }
      @if (d.stock; as st) {
        <li><a routerLink="/admin/inventory" [queryParams]="{ status: 'Low' }"><span>Low or out of stock</span>
          <strong>{{ st.lowStock + st.outOfStock }}</strong><small>{{ st.outOfStock }} out of stock</small></a></li>
      }
    </ul>

    @if (d.sales; as s) {
      <div class="grid">
        <article class="panel wide" aria-labelledby="dash-sales">
          <div class="panel-header"><div><h2 id="dash-sales">Sales per day</h2><p>Order totals by the Philippine day they were placed.</p></div>
            <a class="btn btn-secondary btn-sm" routerLink="/admin/reports">Reports</a></div>
          <div class="panel-body">
            @if (s.report.totals.orders) {
              <app-bar-chart [points]="salesPoints()" [format]="formatPeso" [caption]="'Sales per day, ' + s.report.from + ' to ' + s.report.to" />
            } @else {
              <p class="hint">No orders in this period.</p>
            }
          </div>
        </article>

        <article class="panel" aria-labelledby="dash-best">
          <div class="panel-header"><div><h2 id="dash-best">Best sellers</h2><p>Items sold in the period.</p></div></div>
          <div class="panel-body">
            @if (s.bestSellers.length) {
              <ol class="ranked">
                @for (b of s.bestSellers; track b.productId) {
                  <li><a [href]="'/p/' + b.slug" target="_blank" rel="noopener">{{ b.name }}</a><span>{{ b.units }} sold · {{ formatPeso(b.sales) }}</span></li>
                }
              </ol>
            } @else { <p class="hint">Nothing sold in this period.</p> }
          </div>
        </article>

        <article class="panel" aria-labelledby="dash-cat">
          <div class="panel-header"><div><h2 id="dash-cat">Sales by category</h2><p>Main categories, after discounts.</p></div></div>
          <div class="panel-body">
            @if (s.byCategory.length) {
              <ul class="shares">
                @for (c of s.byCategory; track c.category) {
                  <li>
                    <span class="share-label">{{ c.category }}</span>
                    <span class="share-bar" aria-hidden="true"><span [style.width.%]="share(c.sales)"></span></span>
                    <span class="share-value">{{ formatPeso(c.sales) }} · {{ share(c.sales) }}%</span>
                  </li>
                }
              </ul>
            } @else { <p class="hint">Nothing sold in this period.</p> }
          </div>
        </article>

        <article class="panel" aria-labelledby="dash-pay">
          <div class="panel-header"><div><h2 id="dash-pay">Payment status</h2><p>Orders placed in the period.</p></div></div>
          <div class="panel-body">
            @if (s.paymentStatuses.length) {
              <ul class="statuses">
                @for (p of s.paymentStatuses; track p.status) { <li><span>{{ paymentLabel(p.status) }}</span><strong>{{ p.count }}</strong></li> }
              </ul>
            } @else { <p class="hint">No orders in this period.</p> }
          </div>
        </article>
      </div>
    }

    @if (d.orders; as o) {
      <article class="panel" aria-labelledby="dash-recent">
        <div class="panel-header"><div><h2 id="dash-recent">Recent orders</h2></div>
          <a class="btn btn-secondary btn-sm" routerLink="/admin/orders">All orders</a></div>
        @if (o.recent.length) {
          <ul class="recent">
            @for (r of o.recent; track r.number) {
              <li>
                <a [routerLink]="['/admin/orders', r.number]"><strong>{{ r.number }}</strong></a>
                <span>{{ r.recipientName }}</span>
                <span class="badge" [class]="statusClass(r.status)">{{ orderLabels[r.status] }}</span>
                <span class="num">{{ formatPeso(r.total) }}</span>
                <small>{{ r.placedAt | date: 'MMM d, h:mm a' : '+0800' }}</small>
              </li>
            }
          </ul>
        } @else { <p class="panel-body hint">No orders yet.</p> }
      </article>
    }
  `,
  styleUrl: './dashboard-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardPanel {
  readonly dashboard = input.required<Dashboard>();
  readonly days = input.required<DashboardPeriod>();
  readonly daysChange = output<DashboardPeriod>();

  readonly periods = DASHBOARD_PERIODS;
  readonly formatPeso = formatPeso;
  readonly orderLabels = ORDER_STATUS_LABELS;
  readonly statusClass = orderStatusClass;

  readonly salesPoints = computed<BarPoint[]>(() =>
    (this.dashboard().sales?.report.rows ?? []).map((r) => {
      const label = periodLabel(r.period, 'Day');
      return { label, value: r.sales, description: `${label}: ${formatPeso(r.sales)} (${r.orders} order${r.orders === 1 ? '' : 's'})` };
    }),
  );
  private readonly categoryTotal = computed(() => (this.dashboard().sales?.byCategory ?? []).reduce((sum, c) => sum + c.sales, 0));

  share(sales: number): number {
    return this.categoryTotal() ? Math.round((sales / this.categoryTotal()) * 100) : 0;
  }

  paymentLabel(status: string): string {
    return PAYMENT_STATUS_LABELS[status as PaymentStatus] ?? status;
  }
}
