import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/http/api-error';
import { parseResetPasswordFragment } from './login';

type VerifyState = 'working' | 'done' | 'failed';

/** Landing page of the emailed verification link (/verify-email#email=...&token=...). */
@Component({
  selector: 'app-verify-email',
  imports: [RouterLink],
  templateUrl: './verify-email.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VerifyEmail implements OnInit {
  private readonly auth = inject(AuthService);

  readonly state = signal<VerifyState>('working');
  readonly message = signal('');

  async ngOnInit(): Promise<void> {
    // Same fragment format as the reset link: email + token.
    const details = parseResetPasswordFragment(globalThis.location?.hash ?? '');
    // Remove the token from the address bar and history once it has been read.
    globalThis.history?.replaceState(null, '', globalThis.location?.pathname ?? '/verify-email');

    if (!details) {
      this.fail('This verification link is incomplete. Open the link from your email again.');
      return;
    }

    try {
      const response = await firstValueFrom(this.auth.verifyEmail(details.email, details.token));
      this.message.set(response.message);
      this.state.set('done');
      const user = this.auth.currentUser();
      if (user && user.email === details.email.trim().toLowerCase()) {
        this.auth.currentUser.set({ ...user, emailVerified: true });
      }
    } catch (error: unknown) {
      this.fail(apiErrorMessage(error, 'Unable to verify your email address. Request a new link and try again.'));
    }
  }

  private fail(message: string): void {
    this.message.set(message);
    this.state.set('failed');
  }
}
