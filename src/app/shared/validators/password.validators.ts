import { AbstractControl, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';

/** Mirrors the API's PasswordPolicyAttribute. The API remains the authority. */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 100;

export const passwordPolicy: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const value = control.value as string;
  if (!value) return null;
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) return { passwordComplexity: true };
  if (value.trim() !== value) return { passwordWhitespace: true };
  return null;
};

export const newPasswordValidators: ValidatorFn[] = [
  Validators.required,
  Validators.minLength(PASSWORD_MIN_LENGTH),
  Validators.maxLength(PASSWORD_MAX_LENGTH),
  passwordPolicy,
];

/** Group validator: `passwordKey` and `confirmKey` must match. */
export function matchFields(passwordKey: string, confirmKey: string): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null =>
    group.get(passwordKey)?.value === group.get(confirmKey)?.value ? null : { passwordMismatch: true };
}

/** First validation message for a new-password control, or '' when valid / untouched. */
export function newPasswordError(control: AbstractControl): string {
  if (!control.touched || control.valid) return '';
  if (control.hasError('required')) return 'Password is required.';
  if (control.hasError('minlength')) return `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`;
  if (control.hasError('maxlength')) return `Password must be at most ${PASSWORD_MAX_LENGTH} characters.`;
  if (control.hasError('passwordComplexity')) return 'Password must contain at least one letter and one number.';
  if (control.hasError('passwordWhitespace')) return 'Password cannot start or end with spaces.';
  return '';
}
