import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { NCR, POSTAL_CODE_PATTERN, Region, SaveAddress } from '../../core/shopping/shopping.models';
import { philippineMobile } from '../validators/phone.validators';

const required = [Validators.required, Validators.pattern(/\S/)];

export function createAddressForm() {
  return new FormGroup({
    recipientName: new FormControl('', { nonNullable: true, validators: [...required, Validators.maxLength(100)] }),
    phone: new FormControl('', { nonNullable: true, validators: [...required, philippineMobile] }),
    line1: new FormControl('', { nonNullable: true, validators: [...required, Validators.maxLength(150)] }),
    line2: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(150)] }),
    region: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    province: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(80)] }),
    city: new FormControl('', { nonNullable: true, validators: [...required, Validators.maxLength(80)] }),
    barangay: new FormControl('', { nonNullable: true, validators: [...required, Validators.maxLength(80)] }),
    postalCode: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(POSTAL_CODE_PATTERN)] }),
  });
}

export type AddressForm = ReturnType<typeof createAddressForm>;

export function needsProvince(form: AddressForm): boolean {
  const region = form.controls.region.value;
  return region !== '' && region !== NCR;
}

/** First problem in friendly words (mirrors the API, which stays authoritative); '' when the address is complete. */
export function addressProblem(form: AddressForm): string {
  const c = form.controls;
  if (c.recipientName.invalid) return 'Enter the recipient’s name.';
  if (c.phone.invalid) return 'Enter a Philippine mobile number, e.g. 0917 123 4567.';
  if (c.line1.invalid) return 'Enter the house number and street.';
  if (c.region.invalid) return 'Choose a region.';
  if (needsProvince(form) && !c.province.value.trim()) return 'Enter the province.';
  if (c.city.invalid) return 'Enter the city or municipality.';
  if (c.barangay.invalid) return 'Enter the barangay.';
  if (c.postalCode.invalid) return 'Postal code must be 4 digits.';
  if (form.invalid) return 'Some fields are too long.';
  return '';
}

/** The address as the API expects it (province dropped for Metro Manila). */
export function addressValue(form: AddressForm, extra: { label?: string; isDefault?: boolean } = {}): SaveAddress {
  const v = form.getRawValue();
  return { ...v, province: needsProvince(form) ? v.province : '', label: extra.label ?? '', isDefault: extra.isDefault ?? false };
}

/** Philippine address fields (PRD §6.5): region from the API list, province only outside Metro Manila. */
@Component({
  selector: 'app-address-fields',
  imports: [ReactiveFormsModule],
  template: `
    <div class="address-fields" [formGroup]="form()">
      <div class="form-field">
        <label [for]="prefix() + '-name'">Recipient name</label>
        <input [id]="prefix() + '-name'" type="text" formControlName="recipientName" autocomplete="name" maxlength="100" />
      </div>
      <div class="form-field">
        <label [for]="prefix() + '-phone'">Mobile number</label>
        <input [id]="prefix() + '-phone'" type="tel" formControlName="phone" autocomplete="tel" inputmode="tel" placeholder="0917 123 4567" />
      </div>
      <div class="form-field wide">
        <label [for]="prefix() + '-line1'">House / unit number, building, street</label>
        <input [id]="prefix() + '-line1'" type="text" formControlName="line1" autocomplete="address-line1" maxlength="150" />
      </div>
      <div class="form-field wide">
        <label [for]="prefix() + '-line2'">Subdivision, village or landmark <span class="optional">(optional)</span></label>
        <input [id]="prefix() + '-line2'" type="text" formControlName="line2" autocomplete="address-line2" maxlength="150" />
      </div>
      <div class="form-field">
        <label [for]="prefix() + '-region'">Region</label>
        <select [id]="prefix() + '-region'" formControlName="region">
          <option value="">Choose…</option>
          @for (r of regions(); track r.code) { <option [value]="r.code">{{ r.name }}</option> }
        </select>
      </div>
      @if (showProvince()) {
        <div class="form-field">
          <label [for]="prefix() + '-province'">Province</label>
          <input [id]="prefix() + '-province'" type="text" formControlName="province" autocomplete="address-level1" maxlength="80" />
        </div>
      }
      <div class="form-field">
        <label [for]="prefix() + '-city'">City / municipality</label>
        <input [id]="prefix() + '-city'" type="text" formControlName="city" autocomplete="address-level2" maxlength="80" />
      </div>
      <div class="form-field">
        <label [for]="prefix() + '-barangay'">Barangay</label>
        <input [id]="prefix() + '-barangay'" type="text" formControlName="barangay" autocomplete="address-level3" maxlength="80" />
      </div>
      <div class="form-field">
        <label [for]="prefix() + '-postal'">Postal code</label>
        <input [id]="prefix() + '-postal'" type="text" formControlName="postalCode" autocomplete="postal-code" inputmode="numeric" maxlength="4" />
      </div>
    </div>
  `,
  styles: `
    .address-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 16px; }
    .wide { grid-column: 1 / -1; }
    .optional { color: var(--color-muted); font-weight: 400; }
    @media (max-width: 599px) { .address-fields { grid-template-columns: minmax(0, 1fr); } }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddressFields {
  readonly form = input.required<AddressForm>();
  readonly regions = input.required<Region[]>();
  /** Id prefix so two forms can share a page. */
  readonly prefix = input('addr');

  showProvince(): boolean {
    return needsProvince(this.form());
  }
}
