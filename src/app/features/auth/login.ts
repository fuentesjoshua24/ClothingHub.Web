import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { EMAIL_MAX_LENGTH, isStaff, NAME_MAX_LENGTH } from '../../core/auth/auth.models';
import { philippineMobile } from '../../shared/validators/phone.validators';
import { AuthService } from '../../core/auth/auth.service';
import { API_UNREACHABLE_MESSAGE, apiErrorMessage } from '../../core/http/api-error';
import {
  matchFields,
  newPasswordError,
  newPasswordValidators,
  PASSWORD_MAX_LENGTH,
} from '../../shared/validators/password.validators';

export type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

const emailValidators = [Validators.required, Validators.email, Validators.maxLength(EMAIL_MAX_LENGTH)];
const nameValidators = [Validators.required, Validators.maxLength(NAME_MAX_LENGTH), Validators.pattern(/\S/)];

const SESSION_MESSAGES: Record<string, string> = {
  idle: 'You were signed out after 10 minutes of inactivity.',
  'other-tab': 'You were signed out in another tab.',
  revoked: 'Your session has ended. Please sign in again.',
};

/** Reads `email` and `token` from the reset link fragment (#email=...&token=...). */
export function parseResetPasswordFragment(fragment: string): { email: string; token: string } | null {
  const parameters = new URLSearchParams(fragment.replace(/^#/, ''));
  const email = parameters.get('email');
  const token = parameters.get('token');
  return email && token ? { email, token } : null;
}

/** Only same-app paths are accepted as post-login redirects (prevents open redirects). */
export function safeReturnUrl(value: string | null, fallback = '/'): string {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : fallback;
}

/** Sign in, register, forgot password and reset password in one card. */
@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, NgTemplateOutlet, RouterLink],
  templateUrl: './login.html',
  styleUrl: './login.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly mode = signal<AuthMode>('login');
  readonly errorMessage = signal('');
  readonly successMessage = signal('');
  readonly showPassword = signal(false);
  readonly isSubmitting = signal(false);
  readonly newPasswordError = newPasswordError;

  readonly loginForm = new FormGroup({
    email: new FormControl('', { nonNullable: true, validators: emailValidators }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(PASSWORD_MAX_LENGTH)],
    }),
  });

  readonly registerForm = new FormGroup(
    {
      firstName: new FormControl('', { nonNullable: true, validators: nameValidators }),
      lastName: new FormControl('', { nonNullable: true, validators: nameValidators }),
      email: new FormControl('', { nonNullable: true, validators: emailValidators }),
      phoneNumber: new FormControl('', { nonNullable: true, validators: [philippineMobile] }),
      password: new FormControl('', { nonNullable: true, validators: newPasswordValidators }),
      confirmPassword: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
      marketingOptIn: new FormControl(false, { nonNullable: true }),
      acceptTerms: new FormControl(false, { nonNullable: true, validators: [Validators.requiredTrue] }),
    },
    { validators: matchFields('password', 'confirmPassword') },
  );

  readonly forgotForm = new FormGroup({
    email: new FormControl('', { nonNullable: true, validators: emailValidators }),
  });

  readonly resetForm = new FormGroup(
    {
      email: new FormControl('', { nonNullable: true, validators: emailValidators }),
      token: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
      newPassword: new FormControl('', { nonNullable: true, validators: newPasswordValidators }),
      confirmPassword: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    },
    { validators: matchFields('newPassword', 'confirmPassword') },
  );

  constructor() {
    const query = this.route.snapshot.queryParamMap;
    if (query.get('apiUnavailable') === 'true') {
      this.errorMessage.set(API_UNREACHABLE_MESSAGE);
    } else if (this.auth.sessionError()) {
      this.errorMessage.set(this.auth.sessionError());
    } else {
      this.errorMessage.set(SESSION_MESSAGES[query.get('sessionExpired') ?? ''] ?? '');
    }
    if (query.get('passwordChanged') === 'true') {
      this.successMessage.set('Your password has been updated. Sign in with your new password.');
    }
    if (query.get('mode') === 'register') this.mode.set('register');

    const resetDetails = parseResetPasswordFragment(globalThis.location?.hash ?? '');
    if (resetDetails) {
      this.resetForm.patchValue(resetDetails);
      this.mode.set('reset');
      // Remove the token from the address bar and history once it has been read.
      globalThis.history?.replaceState(null, '', globalThis.location.pathname);
    }
  }

  setMode(mode: AuthMode): void {
    this.mode.set(mode);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.showPassword.set(false);
  }

  togglePassword(): void {
    this.showPassword.update((visible) => !visible);
  }

  submitLogin(): Promise<void> {
    return this.submit(this.loginForm, 'Sign-in failed. Please try again.', async () => {
      const { email, password } = this.loginForm.getRawValue();
      const response = await firstValueFrom(this.auth.login(email, password));
      this.auth.setAuthenticatedSession(response.user);
      // Staff land in the back office, customers back on the store, unless a page asked for sign-in.
      const fallback = isStaff(response.user.roles) ? '/admin' : '/';
      await this.router.navigateByUrl(safeReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl'), fallback), {
        replaceUrl: true,
      });
    }, { 401: 'Incorrect email or password. Please try again.' });
  }

  submitRegister(): Promise<void> {
    return this.submit(this.registerForm, 'Registration failed. Please check your details and try again.', async () => {
      const { firstName, lastName, email, phoneNumber, password, marketingOptIn, acceptTerms } =
        this.registerForm.getRawValue();
      const response = await firstValueFrom(
        this.auth.register({ firstName, lastName, email, phoneNumber, password, marketingOptIn, acceptTerms }),
      );
      this.auth.setAuthenticatedSession(response.user);
      await this.router.navigateByUrl(safeReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl'), '/account'), {
        replaceUrl: true,
      });
    });
  }

  submitForgotPassword(): Promise<void> {
    return this.submit(this.forgotForm, 'Unable to submit the password reset request.', async () => {
      const response = await firstValueFrom(this.auth.forgotPassword(this.forgotForm.getRawValue().email));
      this.successMessage.set(response.message);
    });
  }

  submitResetPassword(): Promise<void> {
    return this.submit(this.resetForm, 'Unable to reset your password. Request a new reset link and try again.', async () => {
      const { email, token, newPassword } = this.resetForm.getRawValue();
      const response = await firstValueFrom(this.auth.resetPassword(email, token, newPassword));
      this.resetForm.reset();
      this.setMode('login');
      this.successMessage.set(response.message);
    });
  }

  private async submit(
    form: FormGroup,
    fallbackMessage: string,
    action: () => Promise<void>,
    overrides: Partial<Record<number, string>> = {},
  ): Promise<void> {
    this.errorMessage.set('');
    this.successMessage.set('');
    if (form.invalid) {
      form.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);
    try {
      await action();
    } catch (error: unknown) {
      this.errorMessage.set(apiErrorMessage(error, fallbackMessage, overrides));
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
