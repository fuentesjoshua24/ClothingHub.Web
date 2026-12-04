import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { Permissions } from '../../../core/auth/permissions';
import { formatPeso } from '../../../core/catalog/catalog.models';
import { apiErrorMessage } from '../../../core/http/api-error';
import { GROUPING_LABELS, lastDays, periodLabel, ReportGrouping, ReportRange, SalesReport } from '../../../core/reports/reports.models';
import { ExportKind, ReportsService } from '../../../core/reports/reports.service';
import { BarChart, BarPoint } from '../../../shared/charts/bar-chart';

const MAX_DAYS = 366;

/**
 * Reports (PRD §12, REPORT_VIEW): sales by day, week or month for a Philippine date range (at most 366 days), with CSV
 * exports. Exports need REPORT_EXPORT, plus INVENTORY_VIEW for stock and CUSTOMER_VIEW for the customer list; each export
 * is recorded in the audit log.
 */
@Component({
  selector: 'app-admin-reports',
  imports: [ReactiveFormsModule, BarChart],
  templateUrl: './admin-reports.html',
  styleUrl: './admin-reports.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminReports implements OnInit {
  private readonly reports = inject(ReportsService);
  private readonly auth = inject(AuthService);

  readonly formatPeso = formatPeso;
  readonly groupings = Object.keys(GROUPING_LABELS) as ReportGrouping[];
  readonly groupingLabels = GROUPING_LABELS;
  readonly report = signal<SalesReport | null>(null);
  readonly loading = signal(false);
  readonly exporting = signal<ExportKind | null>(null);
  readonly error = signal('');
  readonly message = signal('');
  readonly form = new FormGroup({
    from: new FormControl(lastDays(30).from, { nonNullable: true }),
    to: new FormControl(lastDays(30).to, { nonNullable: true }),
    grouping: new FormControl<ReportGrouping>('Day', { nonNullable: true }),
  });

  private readonly can = (code: string) => computed(() => {
    this.auth.currentUser();
    return this.auth.hasPermission(code);
  });
  readonly canExport = this.can(Permissions.ReportExport);
  private readonly canViewInventory = this.can(Permissions.InventoryView);
  private readonly canViewCustomers = this.can(Permissions.CustomerView);
  readonly canExportInventory = computed(() => this.canExport() && this.canViewInventory());
  readonly canExportCustomers = computed(() => this.canExport() && this.canViewCustomers());

  readonly points = computed<BarPoint[]>(() => {
    const r = this.report();
    if (!r) return [];
    return r.rows.map((row) => {
      const label = periodLabel(row.period, r.grouping);
      return { label, value: row.sales, description: `${label}: ${formatPeso(row.sales)} (${row.orders} order${row.orders === 1 ? '' : 's'})` };
    });
  });

  ngOnInit(): void {
    void this.load();
  }

  label(period: string): string {
    return periodLabel(period, this.report()?.grouping ?? 'Day');
  }

  /** Mirrors the API's range rules so the form explains a mistake before asking. */
  problem(): string {
    const { from, to } = this.form.getRawValue();
    if (!from || !to) return 'Choose both dates.';
    if (from > to) return 'The start date must be on or before the end date.';
    if ((Date.parse(to) - Date.parse(from)) / 86_400_000 + 1 > MAX_DAYS) return `Choose at most ${MAX_DAYS} days.`;
    return '';
  }

  async load(): Promise<void> {
    const problem = this.problem();
    this.error.set(problem);
    this.message.set('');
    if (problem) return;
    this.loading.set(true);
    try {
      this.report.set(await firstValueFrom(this.reports.sales(this.range())));
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load the sales report.', { 403: 'You do not have access to reports.' }));
    } finally {
      this.loading.set(false);
    }
  }

  async export(kind: ExportKind): Promise<void> {
    if (kind === 'sales' && this.problem()) {
      this.error.set(this.problem());
      return;
    }
    this.exporting.set(kind);
    this.error.set('');
    this.message.set('');
    try {
      const blob = await firstValueFrom(this.reports.export(kind, kind === 'sales' ? this.range() : undefined));
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = kind === 'sales' ? `sales-${this.form.controls.from.value}-to-${this.form.controls.to.value}.csv` : `${kind}-${lastDays(1).to}.csv`;
      link.click();
      URL.revokeObjectURL(url);
      this.message.set('Download started. Exports are recorded in the audit log.');
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to export.', { 403: 'You do not have permission for this export.' }));
    } finally {
      this.exporting.set(null);
    }
  }

  private range(): ReportRange {
    return this.form.getRawValue();
  }
}
