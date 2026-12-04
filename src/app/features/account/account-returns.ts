import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { formatPeso } from '../../core/catalog/catalog.models';
import { RETURN_REASON_LABELS, RETURN_STATUS_LABELS, returnStatusClass, ReturnSummary } from '../../core/checkout/checkout.models';
import { apiErrorMessage } from '../../core/http/api-error';
import { ReturnsService } from '../../core/promotions/promotions.service';
import { AccountNav } from './account-nav';

/** The customer's return requests and their progress (PRD §6.6). Returns are requested from the order page. */
@Component({
  selector: 'app-account-returns',
  imports: [DatePipe, RouterLink, AccountNav],
  template: `
    <div class="account-page">
      <header class="page-header">
        <p class="eyebrow">My account</p>
        <h1>Returns</h1>
        <p>To return something, open the order and choose “Return items” (within the return window after delivery).</p>
      </header>
      <app-account-nav />
      @if (error()) { <p class="alert" role="alert">{{ error() }}</p> }
      @if (loading()) {
        <p class="hint" role="status">Loading…</p>
      } @else if (!items().length) {
        <p class="hint">You have no returns.</p>
      } @else {
        <ul class="order-list">
          @for (r of items(); track r.number) {
            <li class="panel"><div class="panel-body">
              <p><strong>{{ r.number }}</strong>
                <span class="badge" [class]="statusClass(r.status)">{{ statusLabels[r.status] }}</span></p>
              <p class="hint">Order <a [routerLink]="['/orders', r.orderNumber]">{{ r.orderNumber }}</a> · {{ r.requestedAt | date: 'MMM d, y' : '+0800' }} · {{ reasonLabels[r.reason] }}</p>
              <p class="hint">@for (i of r.items; track i.id) { {{ i.quantity }} × {{ i.productName }} ({{ i.colorName }} / {{ i.sizeLabel }})@if (!$last) {, } }</p>
              @if (r.staffNote) { <p class="hint">Note from us: {{ r.staffNote }}</p> }
              @if (r.status === 'Refunded') { <p>Refunded {{ formatPeso(r.refundAmount) }}</p> }
            </div></li>
          }
        </ul>
      }
    </div>
  `,
  styleUrl: './account.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountReturns implements OnInit {
  private readonly returns = inject(ReturnsService);

  readonly formatPeso = formatPeso;
  readonly statusLabels = RETURN_STATUS_LABELS;
  readonly reasonLabels = RETURN_REASON_LABELS;
  readonly statusClass = returnStatusClass;
  readonly items = signal<ReturnSummary[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');

  async ngOnInit(): Promise<void> {
    try {
      this.items.set(await firstValueFrom(this.returns.mine()));
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load your returns.'));
    } finally {
      this.loading.set(false);
    }
  }
}
