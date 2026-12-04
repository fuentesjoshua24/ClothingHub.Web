import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { formatPeso, mediaUrl } from '../../core/catalog/catalog.models';
import { apiErrorMessage } from '../../core/http/api-error';
import { CartService } from '../../core/shopping/cart.service';
import { CartLine } from '../../core/shopping/shopping.models';

/**
 * The bag (PRD §6.4): lines re-priced and stock-checked by the API on every load, quantity changes, removal,
 * coupon code (checked by the API), subtotal, discount and progress to free shipping. Checkout is blocked while a line
 * is sold out or unavailable.
 */
@Component({
  selector: 'app-cart-page',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './cart-page.html',
  styleUrl: './cart-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CartPage implements OnInit {
  private readonly cartService = inject(CartService);

  readonly formatPeso = formatPeso;
  readonly mediaUrl = mediaUrl;
  readonly cart = this.cartService.cart;
  readonly notice = (lineId: string) => this.cartService.notice(lineId);
  readonly loading = signal(true);
  readonly busyLine = signal<string | null>(null);
  readonly error = signal('');
  readonly message = signal('');
  readonly couponCode = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^\s*[A-Za-z0-9-]{3,30}\s*$/)] });
  readonly couponBusy = signal(false);
  readonly couponError = signal('');
  readonly freeShippingPercent = computed(() => {
    const { freeShippingThreshold: threshold, freeShippingRemaining: remaining } = this.cart();
    return threshold && remaining !== null ? Math.round(((threshold - remaining) / threshold) * 100) : 0;
  });

  async ngOnInit(): Promise<void> {
    try {
      await this.cartService.load();
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load your bag.'));
    } finally {
      this.loading.set(false);
    }
  }

  options(line: CartLine): number[] {
    const max = Math.max(line.maxQuantity, line.quantity);
    return Array.from({ length: max }, (_, i) => i + 1);
  }

  async setQuantity(line: CartLine, event: Event): Promise<void> {
    const quantity = Number((event.target as HTMLSelectElement).value);
    if (quantity === line.quantity) return;
    await this.run(line, () => this.cartService.update(line.id, quantity), '');
  }

  async remove(line: CartLine): Promise<void> {
    await this.run(line, () => this.cartService.remove(line.id), `Removed ${line.productName} (${line.colorName} / ${line.sizeLabel}).`);
  }

  async applyCoupon(): Promise<void> {
    if (this.couponCode.invalid) {
      this.couponError.set('Enter a code (letters, numbers and hyphens).');
      return;
    }
    await this.couponRun(async () => {
      await this.cartService.applyCoupon(this.couponCode.value.trim());
      this.couponCode.reset();
    }, 'Unable to apply this code.');
  }

  async removeCoupon(): Promise<void> {
    await this.couponRun(() => this.cartService.removeCoupon().then(() => undefined), 'Unable to remove the code.');
  }

  private async couponRun(call: () => Promise<void>, fallback: string): Promise<void> {
    this.couponBusy.set(true);
    this.couponError.set('');
    try {
      await call();
    } catch (error: unknown) {
      this.couponError.set(apiErrorMessage(error, fallback));
    } finally {
      this.couponBusy.set(false);
    }
  }

  private async run(line: CartLine, call: () => Promise<unknown>, message: string): Promise<void> {
    this.busyLine.set(line.id);
    this.error.set('');
    this.message.set('');
    try {
      await call();
      this.message.set(message);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to update your bag.'));
      await this.cartService.load().catch(() => undefined); // show what the server has now
    } finally {
      this.busyLine.set(null);
    }
  }
}
