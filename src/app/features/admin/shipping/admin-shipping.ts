import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { formatPeso } from '../../../core/catalog/catalog.models';
import { ShippingRate } from '../../../core/checkout/checkout.models';
import { CheckoutService } from '../../../core/checkout/checkout.service';
import { apiErrorMessage } from '../../../core/http/api-error';
import { AddressService } from '../../../core/shopping/address.service';
import { Region } from '../../../core/shopping/shopping.models';

/**
 * Delivery options shown at checkout (SETTINGS_MANAGE): name, fee, optional free-over amount and the regions served
 * (none = nationwide). The store-wide free-shipping threshold is a separate setting. Rates used by orders cannot be
 * deleted, only deactivated.
 */
@Component({
  selector: 'app-admin-shipping',
  imports: [ReactiveFormsModule],
  templateUrl: './admin-shipping.html',
  styleUrl: './admin-shipping.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminShipping implements OnInit {
  private readonly checkout = inject(CheckoutService);
  private readonly addresses = inject(AddressService);

  readonly formatPeso = formatPeso;
  readonly rates = signal<ShippingRate[]>([]);
  readonly regions = signal<Region[]>([]);
  readonly selectedRegions = signal<ReadonlySet<string>>(new Set());
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly formError = signal('');
  readonly message = signal('');
  /** null = closed, '' = new, otherwise the id being edited. */
  readonly editing = signal<string | null>(null);

  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(80)] }),
    deliveryEstimate: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(60)] }),
    fee: new FormControl<number | null>(null, { validators: [Validators.required, Validators.min(0), Validators.max(100000)] }),
    freeOver: new FormControl<number | null>(null, { validators: [Validators.min(0), Validators.max(1000000)] }),
    isActive: new FormControl(true, { nonNullable: true }),
    sortOrder: new FormControl(0, { nonNullable: true, validators: [Validators.min(0), Validators.max(1000)] }),
  });

  async ngOnInit(): Promise<void> {
    try {
      const [rates, regions] = await Promise.all([firstValueFrom(this.checkout.shippingRates()), firstValueFrom(this.addresses.regions())]);
      this.rates.set(rates);
      this.regions.set(regions);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load shipping rates.', { 403: 'You do not have access to shipping settings.' }));
    } finally {
      this.loading.set(false);
    }
  }

  regionNames(codes: string[]): string {
    if (!codes.length) return 'Nationwide';
    return codes.map((c) => this.regions().find((r) => r.code === c)?.name ?? c).join(', ');
  }

  open(rate?: ShippingRate): void {
    this.message.set('');
    this.formError.set('');
    this.editing.set(rate?.id ?? '');
    this.selectedRegions.set(new Set(rate?.regions ?? []));
    this.form.reset(rate
      ? { name: rate.name, deliveryEstimate: rate.deliveryEstimate, fee: rate.fee, freeOver: rate.freeOver, isActive: rate.isActive, sortOrder: rate.sortOrder }
      : { isActive: true, sortOrder: this.rates().length });
  }

  close(): void {
    this.editing.set(null);
  }

  toggleRegion(code: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.selectedRegions.update((current) => {
      const next = new Set(current);
      if (checked) next.add(code);
      else next.delete(code);
      return next;
    });
  }

  async save(): Promise<void> {
    const v = this.form.getRawValue();
    const amountOk = (n: number | null) => n === null || Math.round(n * 100) === n * 100;
    if (this.form.invalid || v.fee === null || !amountOk(v.fee) || !amountOk(v.freeOver)) {
      this.form.markAllAsTouched();
      this.formError.set('Enter a name, a delivery estimate and a fee (₱0 or more, at most 2 decimals).');
      return;
    }
    await this.run(async () => {
      const saved = await firstValueFrom(this.checkout.saveShippingRate({
        name: v.name.trim(), deliveryEstimate: v.deliveryEstimate.trim(), fee: v.fee!, freeOver: v.freeOver,
        regions: this.regions().map((r) => r.code).filter((c) => this.selectedRegions().has(c)), isActive: v.isActive, sortOrder: v.sortOrder,
      }, this.editing() || undefined));
      this.editing.set(null);
      return `Shipping rate "${saved.name}" saved.`;
    });
  }

  async remove(rate: ShippingRate): Promise<void> {
    if (!globalThis.confirm?.(`Delete the shipping rate "${rate.name}"?`)) return;
    await this.run(async () => {
      await firstValueFrom(this.checkout.deleteShippingRate(rate.id));
      return `Shipping rate "${rate.name}" deleted.`;
    });
  }

  private async run(call: () => Promise<string>): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    this.formError.set('');
    this.message.set('');
    try {
      const message = await call();
      this.rates.set(await firstValueFrom(this.checkout.shippingRates()));
      this.message.set(message);
    } catch (error: unknown) {
      const text = apiErrorMessage(error, 'Unable to save the shipping rate.');
      if (this.editing() !== null) this.formError.set(text);
      else this.error.set(text);
    } finally {
      this.busy.set(false);
    }
  }
}
