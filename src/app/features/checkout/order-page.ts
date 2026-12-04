import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { formatPhone } from '../../core/auth/auth.models';
import { AuthService } from '../../core/auth/auth.service';
import { formatPeso, mediaUrl } from '../../core/catalog/catalog.models';
import {
  Order, ORDER_STATUS_LABELS, PAYMENT_METHOD_LABELS, REASONS_NEEDING_NOTE, RETURN_REASON_LABELS, RETURN_REASONS, RETURN_STATUS_LABELS, ReturnReason,
  returnStatusClass, tokenFromFragment,
} from '../../core/checkout/checkout.models';
import { ReturnsService } from '../../core/promotions/promotions.service';
import { CheckoutService } from '../../core/checkout/checkout.service';
import { apiErrorMessage } from '../../core/http/api-error';
import { OrdersService } from '../../core/orders/orders.service';
import { CartService } from '../../core/shopping/cart.service';

/**
 * Order confirmation and status (PRD §6.1 /orders/:number). Customers see their own orders; guests need the link
 * token from the URL fragment (sent as a header, never in the query string). Shows tracking once shipped, and lets the
 * customer cancel before processing starts, and request a return of delivered items within the return window.
 */
@Component({
  selector: 'app-order-page',
  imports: [DatePipe, RouterLink],
  templateUrl: './order-page.html',
  styleUrl: './order-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderPage implements OnInit {
  private readonly checkout = inject(CheckoutService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly ordersService = inject(OrdersService);
  private readonly cart = inject(CartService);
  private readonly returnsService = inject(ReturnsService);
  private token: string | null = null;

  readonly formatPeso = formatPeso;
  readonly formatPhone = formatPhone;
  readonly mediaUrl = mediaUrl;
  readonly statusLabels = ORDER_STATUS_LABELS;
  readonly paymentLabels = PAYMENT_METHOD_LABELS;
  readonly order = signal<Order | null>(null);
  readonly loading = signal(true);
  readonly notFound = signal(false);
  readonly error = signal('');
  /** Just placed (navigation state from checkout). */
  readonly justPlaced = signal(false);
  /** Viewing with a guest link: remind them to keep it. */
  readonly guestLink = signal(false);
  readonly signedIn = this.auth.currentUser;
  readonly confirmingCancel = signal(false);
  readonly cancelling = signal(false);
  readonly cancelError = signal('');
  readonly cancelled = signal(false);

  readonly returnStatusLabels = RETURN_STATUS_LABELS;
  readonly returnStatusClass = returnStatusClass;
  readonly reasonLabels = RETURN_REASON_LABELS;
  readonly reasons = RETURN_REASONS;
  readonly returnable = computed(() => (this.order()?.items ?? []).filter((i) => i.returnableQuantity > 0));
  readonly returnOpen = signal(false);
  readonly returnQuantities = signal<Record<string, number>>({});
  readonly returnReason = signal<ReturnReason | ''>('');
  readonly returnNote = signal('');
  readonly returning = signal(false);
  readonly returnError = signal('');
  readonly returnMessage = signal('');

  async ngOnInit(): Promise<void> {
    this.justPlaced.set(this.router.lastSuccessfulNavigation()?.extras.state?.['placed'] === true);
    const number = this.route.snapshot.paramMap.get('number') ?? '';
    const token = (this.token = tokenFromFragment(this.route.snapshot.fragment));
    this.guestLink.set(token !== null);
    try {
      await this.auth.ensureSession().catch(() => null);
      this.order.set(await firstValueFrom(this.checkout.order(number, token)));
    } catch (error: unknown) {
      if (error instanceof HttpErrorResponse && error.status === 404) this.notFound.set(true);
      else this.error.set('This order could not be loaded. Please try again.');
    } finally {
      this.loading.set(false);
    }
  }

  range(max: number): number[] {
    return Array.from({ length: max + 1 }, (_, i) => i);
  }

  setReturnQuantity(itemId: string, event: Event): void {
    const quantity = Number((event.target as HTMLSelectElement).value);
    this.returnQuantities.update((q) => ({ ...q, [itemId]: quantity }));
  }

  setReason(event: Event): void {
    this.returnReason.set((event.target as HTMLSelectElement).value as ReturnReason | '');
  }

  setNote(event: Event): void {
    this.returnNote.set((event.target as HTMLTextAreaElement).value);
  }

  async requestReturn(): Promise<void> {
    const order = this.order();
    if (!order) return;
    const items = Object.entries(this.returnQuantities()).filter(([, q]) => q > 0).map(([orderItemId, quantity]) => ({ orderItemId, quantity }));
    const reason = this.returnReason();
    const note = this.returnNote().trim();
    if (!items.length) return this.returnError.set('Choose how many of each item to return.');
    if (!reason) return this.returnError.set('Choose a reason.');
    if (REASONS_NEEDING_NOTE.includes(reason) && !note) return this.returnError.set('Tell us a little about the problem.');
    this.returning.set(true);
    this.returnError.set('');
    try {
      const created = await firstValueFrom(this.returnsService.request(order.number, { items, reason, note: note || null }, this.token));
      this.order.set(await firstValueFrom(this.checkout.order(order.number, this.token)));
      this.returnOpen.set(false);
      this.returnQuantities.set({});
      this.returnReason.set('');
      this.returnNote.set('');
      this.returnMessage.set(`Return ${created.number} requested. We will review it and let you know.`);
    } catch (error: unknown) {
      this.returnError.set(apiErrorMessage(error, 'Unable to request the return. Please try again.'));
    } finally {
      this.returning.set(false);
    }
  }

  async cancel(): Promise<void> {
    const order = this.order();
    if (!order) return;
    this.cancelling.set(true);
    this.cancelError.set('');
    try {
      this.order.set(await firstValueFrom(this.ordersService.cancelMine(order.number, this.token)));
      this.confirmingCancel.set(false);
      this.justPlaced.set(false);
      this.cancelled.set(true);
      this.cart.load().catch(() => undefined);
    } catch (error: unknown) {
      this.cancelError.set(apiErrorMessage(error, 'Unable to cancel this order. Please try again.'));
    } finally {
      this.cancelling.set(false);
    }
  }
}
