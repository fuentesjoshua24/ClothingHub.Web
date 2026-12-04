import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AccountStatus, AccountStatuses, formatPhone } from '../../../core/auth/auth.models';
import { formatPeso } from '../../../core/catalog/catalog.models';
import { apiErrorMessage } from '../../../core/http/api-error';
import { CustomerListItem } from '../../../core/orders/orders.models';
import { CustomersService } from '../../../core/orders/orders.service';

const PAGE_SIZE = 25;

/** Customers (CUSTOMER_VIEW): search by name, email or phone; orders and lifetime spend at a glance. */
@Component({
  selector: 'app-admin-customers',
  imports: [DatePipe, ReactiveFormsModule, RouterLink],
  templateUrl: './admin-customers.html',
  styleUrl: '../orders/admin-orders.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminCustomers implements OnInit {
  private readonly customers = inject(CustomersService);

  readonly statuses = AccountStatuses;
  readonly formatPeso = formatPeso;
  readonly formatPhone = formatPhone;
  readonly items = signal<CustomerListItem[]>([]);
  readonly page = signal(1);
  readonly totalCount = signal(0);
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.totalCount() / PAGE_SIZE)));
  readonly loading = signal(false);
  readonly error = signal('');

  readonly filters = new FormGroup({
    search: new FormControl('', { nonNullable: true }),
    status: new FormControl<AccountStatus | ''>('', { nonNullable: true }),
  });

  ngOnInit(): void {
    void this.load(1);
  }

  async load(page: number): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const { search, status } = this.filters.getRawValue();
      const result = await firstValueFrom(this.customers.list(page, PAGE_SIZE, search, status));
      this.items.set(result.items);
      this.totalCount.set(result.totalCount);
      this.page.set(result.page);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load customers.', { 403: 'You do not have access to customers.' }));
    } finally {
      this.loading.set(false);
    }
  }

  statusClass(status: AccountStatus): string {
    return status === 'Active' ? 'badge-success' : status === 'Suspended' ? 'badge-warning' : 'badge-danger';
  }
}
