import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { formatPhone } from '../../../core/auth/auth.models';
import { AuthService } from '../../../core/auth/auth.service';
import { Permissions } from '../../../core/auth/permissions';
import { formatPeso, mediaUrl } from '../../../core/catalog/catalog.models';
import {
  PAYMENT_METHOD_LABELS, RefundMethod, RETURN_REASON_LABELS, RETURN_STATUS_LABELS, ReturnItemCondition, returnStatusClass,
} from '../../../core/checkout/checkout.models';
import { apiErrorMessage } from '../../../core/http/api-error';
import { AdminReturn } from '../../../core/promotions/promotions.models';
import { ReturnsService } from '../../../core/promotions/promotions.service';

export const REFUND_METHOD_LABELS: Record<RefundMethod, string> = {
  Cash: 'Cash', BankTransfer: 'Bank transfer', EWallet: 'GCash / Maya transfer', Gateway: 'Payment gateway',
};
/** Methods staff can record by hand (no payment gateway yet). */
const MANUAL_METHODS: RefundMethod[] = ['Cash', 'BankTransfer', 'EWallet'];

/**
 * One return (RETURN_VIEW) with the step valid now: approve or reject (RETURN_DECIDE), record each item's condition when
 * the parcel arrives (INVENTORY_ADJUST; resellable items go back into stock), record the refund (ORDER_REFUND). Refunds
 * are manual until a payment gateway is set up.
 */
@Component({
  selector: 'app-admin-return-detail',
  imports: [DatePipe, ReactiveFormsModule, RouterLink],
  templateUrl: './admin-return-detail.html',
  styleUrl: '../orders/admin-order-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminReturnDetail implements OnInit {
  private readonly returns = inject(ReturnsService);
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthService);

  readonly formatPeso = formatPeso;
  readonly formatPhone = formatPhone;
  readonly mediaUrl = mediaUrl;
  readonly statusLabels = RETURN_STATUS_LABELS;
  readonly reasonLabels = RETURN_REASON_LABELS;
  readonly statusClass = returnStatusClass;
  readonly paymentLabels = PAYMENT_METHOD_LABELS;
  readonly refundMethods = MANUAL_METHODS;
  readonly refundLabels = REFUND_METHOD_LABELS;

  readonly data = signal<AdminReturn | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly actionError = signal('');
  readonly message = signal('');
  readonly conditions = signal<Record<string, ReturnItemCondition>>({});

  private readonly can = computed(() => {
    this.auth.currentUser();
    return {
      decide: this.auth.hasPermission(Permissions.ReturnDecide),
      inspect: this.auth.hasPermission(Permissions.InventoryAdjust),
      refund: this.auth.hasPermission(Permissions.OrderRefund),
      orders: this.auth.hasPermission(Permissions.OrderView),
    };
  });
  readonly showDecide = computed(() => this.can().decide && !!this.data()?.canDecide);
  readonly showInspect = computed(() => this.can().inspect && !!this.data()?.canInspect);
  readonly showRefund = computed(() => this.can().refund && !!this.data()?.canRefund);
  readonly canViewOrders = computed(() => this.can().orders);

  readonly decisionNote = new FormControl('', { nonNullable: true, validators: [Validators.maxLength(500)] });
  readonly refundMethod = new FormControl<RefundMethod>('Cash', { nonNullable: true });
  readonly refundReference = new FormControl('', { nonNullable: true, validators: [Validators.maxLength(100)] });

  private get number(): string {
    return this.route.snapshot.paramMap.get('number') ?? '';
  }

  async ngOnInit(): Promise<void> {
    try {
      this.data.set(await firstValueFrom(this.returns.get(this.number)));
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load the return.', { 404: 'This return does not exist.' }));
    } finally {
      this.loading.set(false);
    }
  }

  setCondition(itemId: string, condition: ReturnItemCondition): void {
    this.conditions.update((c) => ({ ...c, [itemId]: condition }));
  }

  async decide(approve: boolean): Promise<void> {
    const note = this.decisionNote.value.trim();
    if (!approve && !note) {
      this.actionError.set('Give the customer a reason for not approving.');
      return;
    }
    await this.run(() => this.returns.decide(this.number, approve, note || null), approve ? 'Return approved.' : 'Return not approved.');
  }

  async inspect(): Promise<void> {
    const items = this.data()!.return.items;
    const conditions = this.conditions();
    if (items.some((i) => !conditions[i.id])) {
      this.actionError.set('Record the condition of every item.');
      return;
    }
    await this.run(() => this.returns.inspect(this.number, items.map((i) => ({ returnItemId: i.id, condition: conditions[i.id] }))),
      'Inspection saved. Resellable items are back in stock.');
  }

  async refund(): Promise<void> {
    const method = this.refundMethod.value;
    const reference = this.refundReference.value.trim();
    if (method !== 'Cash' && !reference) {
      this.actionError.set('Enter the transfer reference number.');
      return;
    }
    await this.run(() => this.returns.refund(this.number, method, reference || null), 'Refund recorded.');
  }

  private async run(call: () => ReturnType<ReturnsService['get']>, message: string): Promise<void> {
    this.busy.set(true);
    this.actionError.set('');
    this.message.set('');
    try {
      this.data.set(await firstValueFrom(call()));
      this.message.set(message);
    } catch (error: unknown) {
      this.actionError.set(apiErrorMessage(error, 'Unable to update the return.'));
    } finally {
      this.busy.set(false);
    }
  }
}
