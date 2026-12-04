import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { formatPeso, mediaUrl } from '../../core/catalog/catalog.models';
import { CustomerOrderListItem, ORDER_STATUS_LABELS, orderStatusClass } from '../../core/checkout/checkout.models';
import { apiErrorMessage } from '../../core/http/api-error';
import { OrdersService } from '../../core/orders/orders.service';
import { AccountNav } from './account-nav';

/** The customer's order history (PRD §6.6), newest first, ten per page; each opens the order and its tracking. */
@Component({
  selector: 'app-account-orders',
  imports: [DatePipe, RouterLink, AccountNav],
  templateUrl: './account-orders.html',
  styleUrl: './account.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountOrders implements OnInit {
  private readonly orders = inject(OrdersService);

  readonly formatPeso = formatPeso;
  readonly mediaUrl = mediaUrl;
  readonly statusLabels = ORDER_STATUS_LABELS;
  readonly statusClass = orderStatusClass;
  readonly items = signal<CustomerOrderListItem[]>([]);
  readonly page = signal(1);
  readonly totalCount = signal(0);
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.totalCount() / 10)));
  readonly loading = signal(true);
  readonly error = signal('');

  ngOnInit(): void {
    void this.load(1);
  }

  async load(page: number): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const result = await firstValueFrom(this.orders.myOrders(page));
      this.items.set(result.items);
      this.totalCount.set(result.totalCount);
      this.page.set(result.page);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load your orders.'));
    } finally {
      this.loading.set(false);
    }
  }
}
