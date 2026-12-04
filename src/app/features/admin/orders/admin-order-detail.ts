import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { formatPhone } from '../../../core/auth/auth.models';
import { AuthService } from '../../../core/auth/auth.service';
import { Permissions } from '../../../core/auth/permissions';
import { formatPeso, mediaUrl } from '../../../core/catalog/catalog.models';
import {
  ORDER_STATUS_LABELS, OrderStatus, orderStatusClass, PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS,
} from '../../../core/checkout/checkout.models';
import { apiErrorMessage } from '../../../core/http/api-error';
import { AdminOrder } from '../../../core/orders/orders.models';
import { OrdersService } from '../../../core/orders/orders.service';

/**
 * One order for staff (ORDER_VIEW): items, delivery, payment, timeline, and only the actions valid now (from the API):
 * next status (ORDER_UPDATE_STATUS), ship with tracking, cancel with a reason (ORDER_CANCEL), print documents.
 */
@Component({
  selector: 'app-admin-order-detail',
  imports: [DatePipe, ReactiveFormsModule, RouterLink],
  templateUrl: './admin-order-detail.html',
  styleUrl: './admin-order-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminOrderDetail implements OnInit {
  private readonly orders = inject(OrdersService);
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthService);

  readonly formatPeso = formatPeso;
  readonly formatPhone = formatPhone;
  readonly mediaUrl = mediaUrl;
  readonly statusLabels = ORDER_STATUS_LABELS;
  readonly paymentLabels = PAYMENT_STATUS_LABELS;
  readonly methodLabels = PAYMENT_METHOD_LABELS;
  readonly statusClass = orderStatusClass;

  readonly data = signal<AdminOrder | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly actionError = signal('');
  readonly message = signal('');
  /** Which action form is open. */
  readonly panel = signal<'ship' | 'cancel' | null>(null);

  private readonly can = computed(() => {
    this.auth.currentUser();
    return { update: this.auth.hasPermission(Permissions.OrderUpdateStatus), cancel: this.auth.hasPermission(Permissions.OrderCancel) };
  });
  readonly nextStatuses = computed(() => (this.can().update ? this.data()?.nextStatuses ?? [] : []));
  readonly canShip = computed(() => this.can().update && !!this.data()?.canShip);
  readonly canCancel = computed(() => this.can().cancel && !!this.data()?.canCancel);

  readonly note = new FormControl('', { nonNullable: true, validators: [Validators.maxLength(500)] });
  readonly shipForm = new FormGroup({
    courier: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(60)] }),
    trackingNumber: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(60)] }),
    trackingUrl: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(300), Validators.pattern(/^(https:\/\/\S+)?$/)] }),
  });
  readonly reason = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(500)] });

  private get number(): string {
    return this.route.snapshot.paramMap.get('number') ?? '';
  }

  async ngOnInit(): Promise<void> {
    try {
      this.data.set(await firstValueFrom(this.orders.get(this.number)));
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load the order.', { 404: 'This order does not exist.' }));
    } finally {
      this.loading.set(false);
    }
  }

  open(panel: 'ship' | 'cancel'): void {
    this.actionError.set('');
    this.panel.set(this.panel() === panel ? null : panel);
  }

  async setStatus(status: OrderStatus): Promise<void> {
    await this.run(() => this.orders.changeStatus(this.number, status, this.note.value.trim() || null), `Marked ${ORDER_STATUS_LABELS[status].toLowerCase()}.`,
      () => this.note.reset());
  }

  async ship(): Promise<void> {
    if (this.shipForm.invalid) {
      this.shipForm.markAllAsTouched();
      this.actionError.set(this.shipForm.controls.trackingUrl.invalid
        ? 'The tracking link must start with https://.' : 'Enter the courier and the tracking number.');
      return;
    }
    const v = this.shipForm.getRawValue();
    await this.run(() => this.orders.ship(this.number, {
      courier: v.courier.trim(), trackingNumber: v.trackingNumber.trim(), trackingUrl: v.trackingUrl.trim() || null, note: this.note.value.trim() || null,
    }), 'Marked shipped.', () => { this.shipForm.reset(); this.note.reset(); });
  }

  async cancel(): Promise<void> {
    if (this.reason.invalid) {
      this.actionError.set('Give a reason for cancelling.');
      return;
    }
    await this.run(() => this.orders.cancel(this.number, this.reason.value.trim()), 'Order cancelled. The stock is back on hand.',
      () => this.reason.reset());
  }

  private async run(call: () => ReturnType<OrdersService['get']>, message: string, after: () => void): Promise<void> {
    this.busy.set(true);
    this.actionError.set('');
    this.message.set('');
    try {
      this.data.set(await firstValueFrom(call()));
      after();
      this.panel.set(null);
      this.message.set(message);
    } catch (error: unknown) {
      this.actionError.set(apiErrorMessage(error, 'Unable to update the order.'));
      try {
        this.data.set(await firstValueFrom(this.orders.get(this.number))); // show what changed
      } catch {
        /* keep the last view */
      }
    } finally {
      this.busy.set(false);
    }
  }
}
