import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiUser, formatPhone, NAME_MAX_LENGTH, primaryRoleLabel } from '../../core/auth/auth.models';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/http/api-error';
import { AccountNav } from './account-nav';
import { philippineMobile } from '../../shared/validators/phone.validators';
import {
  matchFields,
  newPasswordError,
  newPasswordValidators,
  PASSWORD_MAX_LENGTH,
} from '../../shared/validators/password.validators';

const nameValidators = [Validators.required, Validators.maxLength(NAME_MAX_LENGTH), Validators.pattern(/\S/)];

/**
 * Customer account: personal details (name, mobile, marketing consent), email verification and password change.
 * Addresses and the wishlist have their own pages (Batch 5); orders and returns come later (PRD §6.6).
 */
@Component({
  selector: 'app-account',
  imports: [ReactiveFormsModule, DatePipe, AccountNav],
  templateUrl: './account.html',
  styleUrl: './account.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Account implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly user = this.auth.currentUser;
  readonly roleLabel = primaryRoleLabel;
  readonly newPasswordError = newPasswordError;

  readonly profileError = signal('');
  readonly profileSaved = signal(false);
  readonly isSavingProfile = signal(false);

  readonly emailDeliveryEnabled = signal(false);
  readonly verificationMessage = signal('');
  readonly verificationError = signal('');
  readonly isResending = signal(false);

  readonly error = signal('');
  readonly isSubmitting = signal(false);

  readonly profileForm = new FormGroup({
    firstName: new FormControl('', { nonNullable: true, validators: nameValidators }),
    lastName: new FormControl('', { nonNullable: true, validators: nameValidators }),
    phoneNumber: new FormControl('', { nonNullable: true, validators: [philippineMobile] }),
    marketingOptIn: new FormControl(false, { nonNullable: true }),
  });

  readonly form = new FormGroup(
    {
      currentPassword: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, Validators.maxLength(PASSWORD_MAX_LENGTH)],
      }),
      newPassword: new FormControl('', { nonNullable: true, validators: newPasswordValidators }),
      confirmPassword: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    },
    { validators: matchFields('newPassword', 'confirmPassword') },
  );

  async ngOnInit(): Promise<void> {
    const user = this.user();
    if (user) this.fillProfile(user);
    try {
      this.emailDeliveryEnabled.set((await firstValueFrom(this.auth.getSettings())).emailDeliveryEnabled);
    } catch {
      this.emailDeliveryEnabled.set(false);
    }
  }

  async saveProfile(): Promise<void> {
    this.profileError.set('');
    this.profileSaved.set(false);
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }

    this.isSavingProfile.set(true);
    try {
      const { firstName, lastName, phoneNumber, marketingOptIn } = this.profileForm.getRawValue();
      const updated = await firstValueFrom(
        this.auth.updateProfile({ firstName, lastName, phoneNumber: phoneNumber || null, marketingOptIn }),
      );
      this.auth.currentUser.set(updated);
      this.fillProfile(updated);
      this.profileSaved.set(true);
    } catch (error: unknown) {
      this.profileError.set(apiErrorMessage(error, 'Unable to save your details. Please try again.'));
    } finally {
      this.isSavingProfile.set(false);
    }
  }

  async resendVerification(): Promise<void> {
    this.verificationMessage.set('');
    this.verificationError.set('');
    this.isResending.set(true);
    try {
      const email = this.user()?.email;
      if (!email) return;
      this.verificationMessage.set((await firstValueFrom(this.auth.resendVerification(email))).message);
    } catch (error: unknown) {
      this.verificationError.set(apiErrorMessage(error, 'Unable to send a verification email.'));
    } finally {
      this.isResending.set(false);
    }
  }

  async changePassword(): Promise<void> {
    this.error.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);
    try {
      const { currentPassword, newPassword } = this.form.getRawValue();
      await firstValueFrom(this.auth.changePassword(currentPassword, newPassword));
      // The API revoked every session for this account, including this one.
      this.form.reset();
      this.auth.clearSession();
      await this.router.navigate(['/login'], { replaceUrl: true, queryParams: { passwordChanged: 'true' } });
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to update your password. Please try again.'));
    } finally {
      this.isSubmitting.set(false);
    }
  }

  private fillProfile(user: ApiUser): void {
    this.profileForm.setValue({
      firstName: user.firstName,
      lastName: user.lastName,
      phoneNumber: formatPhone(user.phoneNumber),
      marketingOptIn: user.marketingOptIn,
    });
  }
}
