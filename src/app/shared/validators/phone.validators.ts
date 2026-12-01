import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { isPhilippineMobile } from '../../core/auth/auth.models';

/** Optional Philippine mobile number; empty passes (the field is optional). The API remains the authority. */
export const philippineMobile: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const value = (control.value as string | null) ?? '';
  return !value.trim() || isPhilippineMobile(value) ? null : { philippineMobile: true };
};
