import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { Router, RouterOutlet } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { fullName, primaryRoleLabel } from '../../core/auth/auth.models';
import { AuthService } from '../../core/auth/auth.service';
import { MenuButton } from '../menu-button/menu-button';
import { Sidebar } from '../sidebar/sidebar';

const DESKTOP_QUERY = '(min-width: 900px)';

/** Back-office layout (staff only): sidebar + top bar + routed page. */
@Component({
  selector: 'app-admin-shell',
  imports: [RouterOutlet, Sidebar, MenuButton],
  templateUrl: './admin-shell.html',
  styleUrl: './admin-shell.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminShell {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly media = inject(DOCUMENT).defaultView?.matchMedia(DESKTOP_QUERY);

  readonly user = this.auth.currentUser;
  readonly sessionError = this.auth.sessionError;
  readonly isDesktop = signal(this.media?.matches ?? true);
  /** Desktop: docked by default. Mobile: closed by default. */
  readonly sidebarOpen = signal(this.isDesktop());
  readonly logoutError = signal('');
  readonly roleLabel = primaryRoleLabel;
  readonly fullName = fullName;

  constructor() {
    const onChange = (event: MediaQueryListEvent) => {
      this.isDesktop.set(event.matches);
      this.sidebarOpen.set(event.matches);
    };
    this.media?.addEventListener('change', onChange);
    inject(DestroyRef).onDestroy(() => this.media?.removeEventListener('change', onChange));
  }

  toggleSidebar(): void {
    this.sidebarOpen.update((open) => !open);
  }

  /** Navigation and Escape close the drawer on mobile only; the docked desktop sidebar stays. */
  closeSidebarOnMobile(): void {
    if (!this.isDesktop()) this.sidebarOpen.set(false);
  }

  initials(firstName: string, lastName: string): string {
    return (firstName.charAt(0) + lastName.charAt(0)).toUpperCase();
  }

  async logout(): Promise<void> {
    this.logoutError.set('');
    try {
      await firstValueFrom(this.auth.logout());
      this.auth.clearSession();
      await this.router.navigate(['/login'], { replaceUrl: true });
    } catch {
      this.logoutError.set('Unable to sign out. Please check your connection and try again.');
    }
  }
}
