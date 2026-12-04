import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { formatPhone } from '../../../core/auth/auth.models';
import { formatPeso } from '../../../core/catalog/catalog.models';
import { ORDER_STATUS_LABELS, PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS } from '../../../core/checkout/checkout.models';
import { apiErrorMessage } from '../../../core/http/api-error';
import { AdminOrder } from '../../../core/orders/orders.models';
import { OrdersService } from '../../../core/orders/orders.service';

/**
 * Printable invoice or packing slip for one order (ORDER_VIEW), on a bare page so only the document prints.
 * The invoice is the store's own document, not a BIR-registered official receipt.
 */
@Component({
  selector: 'app-order-print',
  imports: [DatePipe],
  templateUrl: './order-print.html',
  styleUrl: './order-print.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderPrint implements OnInit {
  private readonly orders = inject(OrdersService);
  private readonly route = inject(ActivatedRoute);

  readonly formatPeso = formatPeso;
  readonly formatPhone = formatPhone;
  readonly statusLabels = ORDER_STATUS_LABELS;
  readonly methodLabels = PAYMENT_METHOD_LABELS;
  readonly paymentLabels = PAYMENT_STATUS_LABELS;
  readonly packingSlip = this.route.snapshot.paramMap.get('doc') === 'packing-slip';
  readonly data = signal<AdminOrder | null>(null);
  readonly error = signal('');

  async ngOnInit(): Promise<void> {
    try {
      this.data.set(await firstValueFrom(this.orders.get(this.route.snapshot.paramMap.get('number') ?? '')));
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load the order.', { 404: 'This order does not exist.' }));
    }
  }

  print(): void {
    globalThis.print?.();
  }
}
