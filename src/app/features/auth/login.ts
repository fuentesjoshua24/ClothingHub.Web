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

export type AuthMode =
  | 'login'
  | 'register'
  | 'forgot'
  | 'resend-verification'
  | 'reset-code'
  | 'reset'
  | 'invitation';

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

  readonly resendVerificationForm = new FormGroup({
    email: new FormControl('', { nonNullable: true, validators: emailValidators }),
  });

  readonly resetCodeForm = new FormGroup({
    email: new FormControl('', { nonNullable: true, validators: emailValidators }),
    code: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^\d{6}$/)] }),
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

  readonly invitationForm = new FormGroup(
    {
      email: new FormControl('', { nonNullable: true, validators: emailValidators }),
      code: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^\d{6}$/)] }),
      newPassword: new FormControl('', { nonNullable: true, validators: newPasswordValidators }),
      confirmPassword: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
      acceptTerms: new FormControl(false, { nonNullable: true, validators: [Validators.requiredTrue] }),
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
    if (this.route.snapshot.routeConfig?.path === 'accept-invitation') {
      this.invitationForm.controls.email.setValue(query.get('email') ?? '');
      this.mode.set('invitation');
    }

    const resetDetails = parseResetPasswordFragment(globalThis.location?.hash ?? '');
    if (resetDetails) {
      this.resetForm.patchValue(resetDetails);
      this.mode.set('reset');
      // Remove the token from the address bar and history once it has been read.
      globalThis.history?.replaceState(null, '', globalThis.location.pathname);
    }
  }

  setMode(mode: AuthMode): void {
    if (mode === 'resend-verification' && !this.resendVerificationForm.controls.email.value) {
      this.resendVerificationForm.controls.email.setValue(this.loginForm.controls.email.value.trim());
    }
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
      const fallback = isStaff(response.user) ? '/admin' : '/';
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
      this.successMessage.set(response.message);
      // If the code cannot be emailed the API creates no account and answers 503; submit() shows that message here,
      // on the registration form, with the details still filled in.
      await this.router.navigate(['/verify-email'], { queryParams: { email }, replaceUrl: true });
    });
  }

  submitForgotPassword(): Promise<void> {
    return this.submit(this.forgotForm, 'Unable to submit the password reset request.', async () => {
      const response = await firstValueFrom(this.auth.forgotPassword(this.forgotForm.getRawValue().email));
      this.resetCodeForm.controls.email.setValue(this.forgotForm.getRawValue().email.trim());
      this.mode.set('reset-code');
      this.successMessage.set(response.message);
    });
  }

  submitResendVerification(): Promise<void> {
    return this.submit(
      this.resendVerificationForm,
      'Unable to request a verification code. Please try again.',
      async () => {
        const { email } = this.resendVerificationForm.getRawValue();
        const response = await firstValueFrom(this.auth.resendVerification(email));
        this.successMessage.set(response.message);
      },
    );
  }

  continueToEmailVerification(): Promise<boolean> {
    const email = this.resendVerificationForm.controls.email.value.trim();
    return this.router.navigate(['/verify-email'], { queryParams: { email } });
  }

  submitResetCode(): Promise<void> {
    return this.submit(this.resetCodeForm, 'Unable to verify that code. Request a new one and try again.', async () => {
      const { email, code } = this.resetCodeForm.getRawValue();
      const grant = await firstValueFrom(this.auth.verifyPasswordResetCode(email, code));
      this.resetForm.patchValue({ email, token: grant.token });
      this.mode.set('reset');
      this.successMessage.set('Code verified. Choose a new password.');
    });
  }

  submitResetPassword(): Promise<void> {
    return this.submit(this.resetForm, 'Unable to reset your password. Request a new reset code and try again.', async () => {
      const { email, token, newPassword } = this.resetForm.getRawValue();
      const response = await firstValueFrom(this.auth.resetPassword(email, token, newPassword));
      this.resetForm.reset();
      this.setMode('login');
      this.successMessage.set(response.message);
    });
  }

  submitInvitation(): Promise<void> {
    return this.submit(this.invitationForm, 'Unable to accept this invitation. Check the code and try again.', async () => {
      const { email, code, newPassword, acceptTerms } = this.invitationForm.getRawValue();
      const response = await firstValueFrom(this.auth.acceptInvitation({ email, code, newPassword, acceptTerms }));
      this.invitationForm.reset();
      this.mode.set('login');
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
