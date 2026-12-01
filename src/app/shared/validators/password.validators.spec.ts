import { FormControl, FormGroup } from '@angular/forms';
import { matchFields, newPasswordError, newPasswordValidators } from './password.validators';

describe('password validators', () => {
  const control = (value: string) => {
    const c = new FormControl(value, { nonNullable: true, validators: newPasswordValidators });
    c.markAsTouched();
    return c;
  };

  it('accepts a password with letters and digits', () => {
    expect(control('Secret123').valid).toBe(true);
  });

  it('mirrors the API policy', () => {
    expect(newPasswordError(control(''))).toBe('Password is required.');
    expect(newPasswordError(control('abc1'))).toContain('at least 8');
    expect(newPasswordError(control('password'))).toContain('letter and one number');
    expect(newPasswordError(control(' Secret123'))).toContain('spaces');
  });

  it('flags mismatched confirmation fields', () => {
    const group = new FormGroup(
      { a: new FormControl('Secret123'), b: new FormControl('Secret124') },
      { validators: matchFields('a', 'b') },
    );
    expect(group.hasError('passwordMismatch')).toBe(true);
  });
});
