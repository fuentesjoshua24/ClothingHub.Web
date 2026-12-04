import { ChangeDetectionStrategy, Component, computed, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { formatPhone } from '../../core/auth/auth.models';
import { AuthService } from '../../core/auth/auth.service';
import { formatPeso, mediaUrl } from '../../core/catalog/catalog.models';
import { CheckoutQuote, orderLink, PaymentMethod } from '../../core/checkout/checkout.models';
import { CheckoutService } from '../../core/checkout/checkout.service';
import { apiErrorMessage } from '../../core/http/api-error';
import { AddressService } from '../../core/shopping/address.service';
import { CartService } from '../../core/shopping/cart.service';
import { Address, formatAddress, Region, SaveAddress } from '../../core/shopping/shopping.models';
import { AddressFields, addressProblem, addressValue, createAddressForm } from '../../shared/address/address-fields';

/**
 * Checkout (PRD §6.5) for guests and customers: contact, delivery address (saved or new), delivery option, payment,
 * review. The API prices everything from the server-side cart; the page sends the total it showed, and the API refuses
 * the order if that total is no longer right. One idempotency key per visit makes a double submit harmless.
 */
@Component({
  selector: 'app-checkout-page',
  imports: [ReactiveFormsModule, RouterLink, AddressFields],
  templateUrl: './checkout-page.html',
  styleUrl: './checkout-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CheckoutPage implements OnInit {
  private readonly checkout = inject(CheckoutService);
  private readonly addresses = inject(AddressService);
  private readonly auth = inject(AuthService);
  private readonly cart = inject(CartService);
  private readonly router = inject(Router);
  private readonly idempotencyKey = crypto.randomUUID();

  readonly formatPeso = formatPeso;
  readonly mediaUrl = mediaUrl;
  readonly formatAddress = formatAddress;
  readonly formatPhone = formatPhone;
  readonly user = this.auth.currentUser;

  readonly regions = signal<Region[]>([]);
  readonly saved = signal<Address[]>([]);
  /** A saved address id, or 'new'. */
  readonly addressChoice = signal<string>('new');
  readonly quote = signal<CheckoutQuote | null>(null);
  readonly rateId = signal<string | null>(null);
  readonly payment = signal<PaymentMethod | null>(null);
  readonly loading = signal(true);
  readonly quoting = signal(false);
  readonly placing = signal(false);
  readonly error = signal('');

  readonly email = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email, Validators.maxLength(256)] });
  readonly saveAddress = new FormControl(true, { nonNullable: true });
  readonly addressForm = createAddressForm();
  private readonly newRegion = toSignal(this.addressForm.controls.region.valueChanges, { initialValue: '' });

  readonly chosenSaved = computed(() => this.saved().find((a) => a.id === this.addressChoice()) ?? null);
  readonly region = computed(() => this.chosenSaved()?.region ?? (this.newRegion() || null));
  readonly canPlace = computed(() => {
    const q = this.quote();
    return !!q && q.problems.length === 0 && q.total !== null && this.payment() !== null && !this.placing();
  });

  constructor() {
    // Re-quote whenever the region or the delivery option changes.
    effect(() => {
      const region = this.region();
      const rateId = this.rateId();
      untracked(() => void this.loadQuote(region, rateId));
    });
  }

  async ngOnInit(): Promise<void> {
    try {
      await this.auth.ensureSession().catch(() => null);
      const regions = firstValueFrom(this.addresses.regions());
      if (this.user()) {
        const list = await firstValueFrom(this.addresses.list()).catch(() => [] as Address[]);
        this.saved.set(list);
        const preferred = list.find((a) => a.isDefault) ?? list[0];
        if (preferred) this.addressChoice.set(preferred.id);
        if (this.user()!.phoneNumber) this.addressForm.controls.phone.setValue(this.user()!.phoneNumber!);
        this.addressForm.controls.recipientName.setValue(`${this.user()!.firstName} ${this.user()!.lastName}`.trim());
      }
      this.regions.set(await regions);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load checkout.'));
    } finally {
      this.loading.set(false);
    }
  }

  chooseAddress(choice: string): void {
    this.addressChoice.set(choice);
  }

  chooseRate(id: string): void {
    this.rateId.set(id);
  }

  /** At least one method can be used (online ones are listed greyed out until a gateway exists). */
  hasPayment(): boolean {
    return this.quote()?.paymentMethods.some((p) => p.available) ?? false;
  }

  choosePayment(method: PaymentMethod): void {
    if (!this.quote()?.paymentMethods.some((p) => p.method === method && p.available)) return;
    this.payment.set(method);
  }

  async place(): Promise<void> {
    const quote = this.quote();
    const problem = this.problem();
    if (problem || !quote || quote.total === null) {
      this.error.set(problem || 'Complete the steps above first.');
      return;
    }
    const address: SaveAddress = this.chosenSaved() ? { ...this.chosenSaved()!, label: '', isDefault: false } : addressValue(this.addressForm);
    this.placing.set(true);
    this.error.set('');
    try {
      const placed = await firstValueFrom(this.checkout.place({
        idempotencyKey: this.idempotencyKey,
        email: this.user() ? null : this.email.value.trim(),
        phone: address.phone,
        address,
        saveAddress: !!this.user() && !this.chosenSaved() && this.saveAddress.value,
        shippingRateId: quote.shippingRateId!,
        paymentMethod: this.payment()!,
        expectedTotal: quote.total,
      }));
      this.cart.load().catch(() => undefined); // the bag is now empty
      await this.router.navigateByUrl(orderLink(placed.order.number, placed.guestToken), { state: { placed: true } });
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to place your order. Please try again.'));
      await this.loadQuote(this.region(), this.rateId()); // show what changed
    } finally {
      this.placing.set(false);
    }
  }

  private problem(): string {
    if (!this.user() && this.email.invalid) return 'Enter your email address for the order confirmation.';
    if (!this.chosenSaved()) {
      const problem = addressProblem(this.addressForm);
      if (problem) return problem;
    }
    if (!this.payment()) return 'Choose a payment method.';
    return '';
  }

  private async loadQuote(region: string | null, rateId: string | null): Promise<void> {
    this.quoting.set(true);
    try {
      const quote = await firstValueFrom(this.checkout.quote(region, rateId));
      this.quote.set(quote);
      if (quote.shippingRateId !== rateId && quote.shippingRateId) this.rateId.set(quote.shippingRateId);
      if (!quote.shippingOptions.some((o) => o.id === this.rateId())) this.rateId.set(quote.shippingRateId);
      const methods = quote.paymentMethods.filter((p) => p.available).map((p) => p.method);
      if (!this.payment() || !methods.includes(this.payment()!)) this.payment.set(methods[0] ?? null);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to price your order.'));
    } finally {
      this.quoting.set(false);
    }
  }
}
