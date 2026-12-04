import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { ADMIN_NAV_ITEMS } from '../navigation';

/**
 * Back-office side navigation. Desktop: docked, can be collapsed with the menu button.
 * Mobile (< 900px): off-canvas drawer over a backdrop; closes on navigation, backdrop click or Escape.
 */
@Component({
  selector: 'app-sidebar',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.open]': 'open()',
    '(document:keydown.escape)': 'open() && closed.emit()',
  },
})
export class Sidebar {
  private readonly auth = inject(AuthService);

  readonly open = input(false);
  readonly closed = output<void>();
  readonly logoutRequested = output<void>();

  readonly items = computed(() => {
    this.auth.currentUser(); // re-evaluate when the user (and permissions) change
    return ADMIN_NAV_ITEMS.filter((item) => this.auth.hasAnyPermission(item.permissions));
  });
}
