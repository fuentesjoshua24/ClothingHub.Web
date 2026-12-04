import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { formatPhone } from '../../core/auth/auth.models';
import { apiErrorMessage } from '../../core/http/api-error';
import { AddressService } from '../../core/shopping/address.service';
import { Address, formatAddress, MAX_ADDRESSES, Region } from '../../core/shopping/shopping.models';
import { AddressFields, addressProblem, addressValue, createAddressForm } from '../../shared/address/address-fields';
import { AccountNav } from './account-nav';

/**
 * Address book (PRD §6.6): up to 10 Philippine addresses, one default. Region comes from the API's list (it drives
 * shipping rates); province is needed outside Metro Manila. The API validates and normalizes everything.
 */
@Component({
  selector: 'app-account-addresses',
  imports: [ReactiveFormsModule, AccountNav, AddressFields],
  templateUrl: './account-addresses.html',
  styleUrl: './account.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountAddresses implements OnInit {
  private readonly addresses = inject(AddressService);

  readonly formatAddress = formatAddress;
  readonly formatPhone = formatPhone;
  readonly max = MAX_ADDRESSES;
  readonly list = signal<Address[]>([]);
  readonly regions = signal<Region[]>([]);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly formError = signal('');
  readonly message = signal('');
  /** null = form closed, '' = new address, otherwise the id being edited. */
  readonly editing = signal<string | null>(null);

  readonly form = new FormGroup({
    label: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(30)] }),
    isDefault: new FormControl(false, { nonNullable: true }),
    address: createAddressForm(),
  });

  async ngOnInit(): Promise<void> {
    try {
      const [regions, list] = await Promise.all([firstValueFrom(this.addresses.regions()), firstValueFrom(this.addresses.list())]);
      this.regions.set(regions);
      this.list.set(list);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load your addresses.'));
    } finally {
      this.loading.set(false);
    }
  }

  open(address?: Address): void {
    this.message.set('');
    this.formError.set('');
    this.editing.set(address?.id ?? '');
    this.form.reset(
      address
        ? {
            label: address.label,
            isDefault: address.isDefault,
            address: {
              recipientName: address.recipientName, phone: address.phone, line1: address.line1, line2: address.line2,
              barangay: address.barangay, city: address.city, province: address.province, region: address.region,
              postalCode: address.postalCode,
            },
          }
        : { isDefault: this.list().length === 0 },
    );
  }

  close(): void {
    this.editing.set(null);
  }

  async save(): Promise<void> {
    const problem = addressProblem(this.form.controls.address) ||
      (this.form.controls.label.invalid ? 'The label can be at most 30 characters.' : '');
    if (problem) {
      this.form.markAllAsTouched();
      this.formError.set(problem);
      return;
    }
    const { label, isDefault } = this.form.getRawValue();
    await this.run(async () => {
      const saved = await firstValueFrom(
        this.addresses.save(addressValue(this.form.controls.address, { label, isDefault }), this.editing() || undefined),
      );
      this.editing.set(null);
      return `Address for ${saved.recipientName} saved.`;
    });
  }

  async makeDefault(address: Address): Promise<void> {
    await this.run(async () => {
      await firstValueFrom(this.addresses.makeDefault(address.id));
      return `${address.label || address.recipientName} is now your default address.`;
    });
  }

  async remove(address: Address): Promise<void> {
    if (!globalThis.confirm?.(`Delete the address for ${address.recipientName}?`)) return;
    await this.run(async () => {
      await firstValueFrom(this.addresses.delete(address.id));
      return 'Address deleted.';
    });
  }

  private async run(call: () => Promise<string>): Promise<void> {
    this.busy.set(true);
    this.formError.set('');
    this.error.set('');
    this.message.set('');
    try {
      const message = await call();
      this.list.set(await firstValueFrom(this.addresses.list())); // defaults may have moved
      this.message.set(message);
    } catch (error: unknown) {
      const text = apiErrorMessage(error, 'Unable to save the address.');
      if (this.editing() !== null) this.formError.set(text);
      else this.error.set(text);
    } finally {
      this.busy.set(false);
    }
  }
}
