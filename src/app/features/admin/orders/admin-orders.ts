import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { formatPeso } from '../../../core/catalog/catalog.models';
import {
  ORDER_STATUS_LABELS, ORDER_STATUSES, OrderStatus, orderStatusClass, PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS, PAYMENT_STATUSES, PaymentStatus,
} from '../../../core/checkout/checkout.models';
import { apiErrorMessage } from '../../../core/http/api-error';
import { AdminOrderListItem } from '../../../core/orders/orders.models';
import { OrdersService } from '../../../core/orders/orders.service';

const PAGE_SIZE = 25;

/** Orders (ORDER_VIEW): search by number, email, phone or recipient; filter by status, payment and date; CSV export. */
@Component({
  selector: 'app-admin-orders',
  imports: [DatePipe, ReactiveFormsModule, RouterLink],
  templateUrl: './admin-orders.html',
  styleUrl: './admin-orders.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminOrders implements OnInit {
  private readonly orders = inject(OrdersService);
  private readonly route = inject(ActivatedRoute);

  readonly statuses = ORDER_STATUSES;
  readonly paymentStatuses = PAYMENT_STATUSES;
  readonly statusLabels = ORDER_STATUS_LABELS;
  readonly paymentLabels = PAYMENT_STATUS_LABELS;
  readonly methodLabels = PAYMENT_METHOD_LABELS;
  readonly statusClass = orderStatusClass;
  readonly formatPeso = formatPeso;
  readonly items = signal<AdminOrderListItem[]>([]);
  readonly page = signal(1);
  readonly totalCount = signal(0);
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.totalCount() / PAGE_SIZE)));
  readonly loading = signal(false);
  readonly exporting = signal(false);
  readonly error = signal('');

  readonly filters = new FormGroup({
    search: new FormControl('', { nonNullable: true }),
    status: new FormControl<OrderStatus | ''>('', { nonNullable: true }),
    paymentStatus: new FormControl<PaymentStatus | ''>('', { nonNullable: true }),
    from: new FormControl('', { nonNullable: true }),
    to: new FormControl('', { nonNullable: true }),
  });

  ngOnInit(): void {
    const status = this.route.snapshot.queryParamMap.get('status');
    if (status && (ORDER_STATUSES as readonly string[]).includes(status)) this.filters.controls.status.setValue(status as OrderStatus);
    void this.load(1);
  }

  async load(page: number): Promise<void> {
    if (this.dateProblem()) return;
    this.loading.set(true);
    this.error.set('');
    try {
      const result = await firstValueFrom(this.orders.list(page, PAGE_SIZE, this.filters.getRawValue()));
      this.items.set(result.items);
      this.totalCount.set(result.totalCount);
      this.page.set(result.page);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load orders.', { 403: 'You do not have access to orders.' }));
    } finally {
      this.loading.set(false);
    }
  }

  async export(): Promise<void> {
    if (this.dateProblem()) return;
    this.exporting.set(true);
    this.error.set('');
    try {
      const blob = await firstValueFrom(this.orders.export(this.filters.getRawValue()));
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `orders-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to export orders.'));
    } finally {
      this.exporting.set(false);
    }
  }

  private dateProblem(): boolean {
    const { from, to } = this.filters.getRawValue();
    if (from && to && from > to) {
      this.error.set('The “from” date must be on or before the “to” date.');
      return true;
    }
    return false;
  }
}
