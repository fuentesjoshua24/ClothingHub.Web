import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/http/api-error';

type VerifyState = 'ready' | 'working' | 'done' | 'failed';

/** Six-digit email verification form for registration. */
@Component({
  selector: 'app-verify-email',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './verify-email.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VerifyEmail implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);

  readonly email = signal('');
  readonly emailUnavailable = signal(false);
  readonly state = signal<VerifyState>('ready');
  readonly message = signal('');
  readonly code = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.pattern(/^\d{6}$/)],
  });

  ngOnInit(): void {
    const query = this.route.snapshot.queryParamMap;
    this.email.set(query.get('email')?.trim() ?? '');
    this.emailUnavailable.set(query.get('emailUnavailable') === 'true');
  }

  async verify(): Promise<void> {
    this.message.set('');
    if (!this.email() || this.code.invalid) {
      this.code.markAsTouched();
      this.state.set('failed');
      this.message.set(this.email() ? 'Enter the six-digit code from your email.' : 'The verification email is missing.');
      return;
    }

    this.state.set('working');
    try {
      const response = await firstValueFrom(this.auth.verifyEmail(this.email(), this.code.value));
      this.message.set(response.message);
      this.state.set('done');
      const user = this.auth.currentUser();
      if (user && user.email === this.email().toLowerCase()) {
        this.auth.currentUser.set({ ...user, emailVerified: true });
      }
    } catch (error: unknown) {
      this.message.set(apiErrorMessage(error, 'Unable to verify your email. Request a new code and try again.'));
      this.state.set('failed');
    }
  }

  async resend(): Promise<void> {
    this.message.set('');
    this.state.set('working');
    try {
      const response = await firstValueFrom(this.auth.resendVerification(this.email()));
      this.message.set(response.message);
      this.state.set('ready');
    } catch (error: unknown) {
      this.message.set(apiErrorMessage(error, 'Unable to send a new verification code.'));
      this.state.set('failed');
    }
  }
}
