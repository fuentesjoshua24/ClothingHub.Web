import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { formatPeso } from '../../../core/catalog/catalog.models';
import { RETURN_REASON_LABELS, RETURN_STATUS_LABELS, ReturnStatus, returnStatusClass } from '../../../core/checkout/checkout.models';
import { apiErrorMessage } from '../../../core/http/api-error';
import { AdminReturnListItem } from '../../../core/promotions/promotions.models';
import { ReturnsService } from '../../../core/promotions/promotions.service';

const PAGE_SIZE = 25;

/** Return requests (RETURN_VIEW), newest first, filterable by status; open one to decide, inspect or refund. */
@Component({
  selector: 'app-admin-returns',
  imports: [DatePipe, ReactiveFormsModule, RouterLink],
  template: `
    <header class="page-header">
      <p class="eyebrow">Sales</p>
      <h1>Returns</h1>
      <p>Requested → approved (or not) → received and inspected → refunded. Dates are Philippine time.</p>
    </header>
    <article class="panel">
      <div class="panel-header">
        <form class="filters" [formGroup]="filters" (ngSubmit)="load(1)" role="search" aria-label="Filter returns">
          <div class="form-field grow">
            <label for="ret-search">Search</label>
            <input id="ret-search" type="search" formControlName="search" placeholder="Return or order number" maxlength="30" />
          </div>
          <div class="form-field">
            <label for="ret-status">Status</label>
            <select id="ret-status" formControlName="status">
              <option value="">Any status</option>
              @for (s of statuses; track s) { <option [value]="s">{{ statusLabels[s] }}</option> }
            </select>
          </div>
          <button class="btn btn-secondary" type="submit" [disabled]="loading()">Filter</button>
        </form>
      </div>
      @if (error()) { <p class="alert table-alert" role="alert">{{ error() }}</p> }
      <div class="table-wrap">
        <table>
          <thead><tr><th scope="col">Return</th><th scope="col">Order</th><th scope="col">Status</th><th scope="col">Reason</th>
            <th scope="col" class="num">Units</th><th scope="col" class="num">Refund</th></tr></thead>
          <tbody>
            @for (r of items(); track r.number) {
              <tr>
                <td data-label="Return"><a class="order-link" [routerLink]="['/admin/returns', r.number]"><strong>{{ r.number }}</strong></a>
                  <small>{{ r.requestedAt | date: 'MMM d, y, h:mm a' : '+0800' }}</small></td>
                <td data-label="Order">{{ r.orderNumber }}<small>{{ r.customerName }}</small></td>
                <td data-label="Status"><span class="badge" [class]="statusClass(r.status)">{{ statusLabels[r.status] }}</span></td>
                <td data-label="Reason">{{ reasonLabels[r.reason] }}</td>
                <td data-label="Units" class="num">{{ r.itemCount }}</td>
                <td data-label="Refund" class="num">{{ r.refundAmount ? formatPeso(r.refundAmount) : '—' }}</td>
              </tr>
            } @empty {
              <tr><td colspan="6" class="empty">{{ loading() ? 'Loading…' : 'No returns match.' }}</td></tr>
            }
          </tbody>
        </table>
      </div>
      @if (totalPages() > 1) {
        <nav class="pager" aria-label="Pagination">
          <button class="btn btn-secondary btn-sm" type="button" [disabled]="page() <= 1 || loading()" (click)="load(page() - 1)">Previous</button>
          <span>Page {{ page() }} of {{ totalPages() }}</span>
          <button class="btn btn-secondary btn-sm" type="button" [disabled]="page() >= totalPages() || loading()" (click)="load(page() + 1)">Next</button>
        </nav>
      }
    </article>
  `,
  styleUrl: '../orders/admin-orders.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminReturns implements OnInit {
  private readonly returns = inject(ReturnsService);

  readonly formatPeso = formatPeso;
  readonly statusLabels = RETURN_STATUS_LABELS;
  readonly reasonLabels = RETURN_REASON_LABELS;
  readonly statusClass = returnStatusClass;
  readonly statuses = Object.keys(RETURN_STATUS_LABELS) as ReturnStatus[];
  readonly items = signal<AdminReturnListItem[]>([]);
  readonly page = signal(1);
  readonly totalCount = signal(0);
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.totalCount() / PAGE_SIZE)));
  readonly loading = signal(false);
  readonly error = signal('');
  readonly filters = new FormGroup({
    search: new FormControl('', { nonNullable: true }),
    status: new FormControl<ReturnStatus | ''>('', { nonNullable: true }),
  });

  ngOnInit(): void {
    void this.load(1);
  }

  async load(page: number): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const { search, status } = this.filters.getRawValue();
      const result = await firstValueFrom(this.returns.list(page, PAGE_SIZE, search, status));
      this.items.set(result.items);
      this.totalCount.set(result.totalCount);
      this.page.set(result.page);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load returns.', { 403: 'You do not have access to returns.' }));
    } finally {
      this.loading.set(false);
    }
  }
}
