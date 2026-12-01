import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { isStaff } from '../../core/auth/auth.models';
import { AuthService } from '../../core/auth/auth.service';

/**
 * Public storefront layout: header (wordmark, account, back office link for staff) and footer.
 * Category navigation, search, wishlist and cart are added by the catalogue and cart batches (PRD §23);
 * nothing is shown for them until they exist.
 */
@Component({
  selector: 'app-store-layout',
  imports: [RouterOutlet, RouterLink],
  templateUrl: './store-layout.html',
  styleUrl: './store-layout.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StoreLayout implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly user = this.auth.currentUser;
  readonly sessionError = this.auth.sessionError;
  readonly showAdminLink = computed(() => isStaff(this.user()?.roles ?? []));
  readonly logoutError = signal('');
  readonly year = new Date().getFullYear();

  ngOnInit(): void {
    // Guests browse freely; restore an existing session so the header shows the account. Failure to reach
    // the API is surfaced through sessionError, not by blocking the page.
    this.auth.ensureSession().catch(() => undefined);
  }

  async logout(): Promise<void> {
    this.logoutError.set('');
    try {
      await firstValueFrom(this.auth.logout());
      this.auth.clearSession();
      await this.router.navigate(['/'], { replaceUrl: true });
    } catch {
      this.logoutError.set('Unable to sign out. Please check your connection and try again.');
    }
  }
}
