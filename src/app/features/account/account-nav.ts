import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { NotificationsService } from '../../core/engagement/engagement.service';

/** Tabs between the customer account pages, plus Sign out (on phones the header has no room for it). */
@Component({
  selector: 'app-account-nav',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav class="account-nav" aria-label="Account">
      <a routerLink="/account" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }" ariaCurrentWhenActive="page">Profile</a>
      <a routerLink="/account/orders" routerLinkActive="active" ariaCurrentWhenActive="page">Orders</a>
      <a routerLink="/account/returns" routerLinkActive="active" ariaCurrentWhenActive="page">Returns</a>
      <a routerLink="/account/reviews" routerLinkActive="active" ariaCurrentWhenActive="page">Reviews</a>
      <a routerLink="/account/notifications" routerLinkActive="active" ariaCurrentWhenActive="page">Notifications@if (unread()) { <span class="count"> ({{ unread() }})</span> }</a>
      <a routerLink="/account/addresses" routerLinkActive="active" ariaCurrentWhenActive="page">Addresses</a>
      <a routerLink="/account/wishlist" routerLinkActive="active" ariaCurrentWhenActive="page">Wishlist</a>
      <button class="sign-out" type="button" [disabled]="signingOut()" (click)="signOut()">Sign out</button>
    </nav>
    @if (error()) { <p class="alert" role="alert">{{ error() }}</p> }
  `,
  styles: `
    .account-nav { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 20px; margin: 0 0 20px; border-bottom: 1px solid var(--color-border); }
    a { padding: 10px 0; border-bottom: 2px solid transparent; color: var(--color-muted); font-size: 14px; font-weight: 600; text-decoration: none; }
    a:hover { color: var(--color-ink); }
    a.active { color: var(--color-ink); border-bottom-color: var(--color-ink); }
    .sign-out { margin-left: auto; padding: 10px 0; border: 0; color: var(--color-muted); background: transparent; font: inherit; font-size: 14px; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; }
    .sign-out:hover { color: var(--color-ink); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountNav {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly unread = inject(NotificationsService).unreadCount;
  readonly signingOut = signal(false);
  readonly error = signal('');

  async signOut(): Promise<void> {
    this.signingOut.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.auth.logout());
      this.auth.clearSession();
      await this.router.navigate(['/'], { replaceUrl: true });
    } catch {
      this.error.set('Unable to sign out. Please check your connection and try again.');
    } finally {
      this.signingOut.set(false);
    }
  }
}
