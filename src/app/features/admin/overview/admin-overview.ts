import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { fullName, primaryRoleLabel } from '../../../core/auth/auth.models';
import { AuthService } from '../../../core/auth/auth.service';
import { Permissions } from '../../../core/auth/permissions';
import { apiErrorMessage } from '../../../core/http/api-error';
import { InventorySummary, STOCK_STATUS_LABELS, stockBadgeClass } from '../../../core/inventory/inventory.models';
import { InventoryService } from '../../../core/inventory/inventory.service';
import { Dashboard, lastDays } from '../../../core/reports/reports.models';
import { ReportsService } from '../../../core/reports/reports.service';
import { DashboardPanel, DashboardPeriod } from './dashboard-panel';
import { ADMIN_NAV_ITEMS } from '../../../layout/navigation';

/** "PRODUCT_VIEW" → "Product view". */
export function permissionLabel(code: string): string {
  const words = code.toLowerCase().split('_');
  return [words[0].charAt(0).toUpperCase() + words[0].slice(1), ...words.slice(1)].join(' ');
}

/**
 * Back-office landing page: the dashboard for DASHBOARD_VIEW (sales, orders, returns and stock sections as the API
 * allows; PRD §12), a live stock widget for INVENTORY_VIEW, the pages the staff member can open, and their permissions.
 * Every figure comes from the API; never show sample figures here.
 */
@Component({
  selector: 'app-admin-overview',
  imports: [RouterLink, DashboardPanel],
  templateUrl: './admin-overview.html',
  styleUrl: './admin-overview.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminOverview implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly inventory = inject(InventoryService);
  private readonly reports = inject(ReportsService);

  readonly user = this.auth.currentUser;
  readonly fullName = fullName;
  readonly roleLabel = primaryRoleLabel;
  readonly permissionLabel = permissionLabel;
  readonly statusLabels = STOCK_STATUS_LABELS;
  readonly badgeClass = stockBadgeClass;

  readonly pages = computed(() => {
    this.user();
    return ADMIN_NAV_ITEMS.filter((item) => !item.exact && this.auth.hasAnyPermission(item.permissions));
  });
  readonly canViewStock = computed(() => {
    this.user();
    return this.auth.hasPermission(Permissions.InventoryView);
  });
  readonly canViewDashboard = computed(() => {
    this.user();
    return this.auth.hasPermission(Permissions.DashboardView);
  });
  readonly stock = signal<InventorySummary | null>(null);
  readonly stockError = signal('');
  readonly dashboard = signal<Dashboard | null>(null);
  readonly dashboardError = signal('');
  readonly days = signal<DashboardPeriod>(30);

  async ngOnInit(): Promise<void> {
    if (this.canViewDashboard()) {
      await this.loadDashboard(this.days()); // includes the stock summary for INVENTORY_VIEW
      return;
    }
    if (!this.canViewStock()) return;
    try {
      this.stock.set(await firstValueFrom(this.inventory.summary()));
    } catch (error: unknown) {
      this.stockError.set(apiErrorMessage(error, 'Unable to load stock levels.'));
    }
  }

  async loadDashboard(days: DashboardPeriod): Promise<void> {
    this.days.set(days);
    this.dashboardError.set('');
    try {
      const { from, to } = lastDays(days);
      const dashboard = await firstValueFrom(this.reports.dashboard(from, to));
      this.dashboard.set(dashboard);
      this.stock.set(dashboard.stock);
    } catch (error: unknown) {
      this.dashboardError.set(apiErrorMessage(error, 'Unable to load the dashboard.'));
      this.stockError.set(this.canViewStock() ? 'Unable to load stock levels.' : '');
    }
  }
}
