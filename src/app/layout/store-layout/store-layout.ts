import { ChangeDetectionStrategy, Component, computed, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { isStaff } from '../../core/auth/auth.models';
import { AuthService } from '../../core/auth/auth.service';
import { NotificationsService } from '../../core/engagement/engagement.service';
import { CartService } from '../../core/shopping/cart.service';
import { WishlistService } from '../../core/shopping/wishlist.service';
import { StoreCategory, StoreContent } from '../../core/store/store.models';
import { NewsletterSignup } from '../../features/store/newsletter-signup';
import { StoreService } from '../../core/store/store.service';

/**
 * Public storefront layout: header (wordmark, category navigation, search, account, back office link for staff)
 * and footer, with the bag (item count) and, when signed in, the wishlist. Only main categories with live products are
 * listed. The bag and wishlist reload whenever the signed-in user changes (sign-in merges the guest bag). Batch 9 adds the
 * announcement bar, published footer pages, the newsletter sign-up and the notifications bell with its unread count.
 */
@Component({
  selector: 'app-store-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NewsletterSignup],
  templateUrl: './store-layout.html',
  styleUrl: './store-layout.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StoreLayout implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly store = inject(StoreService);
  private readonly router = inject(Router);
  private readonly cart = inject(CartService);
  private readonly wishlist = inject(WishlistService);
  private readonly notifications = inject(NotificationsService);

  readonly user = this.auth.currentUser;
  readonly sessionError = this.auth.sessionError;
  readonly showAdminLink = computed(() => isStaff(this.user()));
  readonly logoutError = signal('');
  readonly year = new Date().getFullYear();
  readonly categories = signal<StoreCategory[]>([]);
  readonly mainCategories = computed(() => this.categories().filter((c) => c.parentId === null && c.productCount > 0));
  readonly searchOpen = signal(false);
  readonly content = signal<StoreContent>({ announcement: '', footerPages: [] });
  readonly unread = this.notifications.unreadCount;
  readonly notificationsLabel = computed(() => (this.unread() ? `Notifications, ${this.unread()} unread` : 'Notifications'));
  readonly bagCount = this.cart.count;
  readonly bagLabel = computed(() => `Bag, ${this.bagCount()} item${this.bagCount() === 1 ? '' : 's'}`);
  private readonly userId = computed(() => this.user()?.id ?? null);

  constructor() {
    effect(() => {
      const userId = this.userId();
      untracked(() => {
        this.cart.load().catch(() => undefined); // the badge simply stays as it was
        if (userId) {
          this.wishlist.load().catch(() => undefined);
          this.notifications.refreshCount().catch(() => undefined);
        } else {
          this.wishlist.clear();
          this.notifications.clear();
        }
      });
    });
  }

  ngOnInit(): void {
    // Guests browse freely; restore an existing session so the header shows the account. Failure to reach
    // the API is surfaced through sessionError, not by blocking the page.
    this.auth.ensureSession().catch(() => undefined);
    firstValueFrom(this.store.categories()).then(
      (categories) => this.categories.set(categories),
      () => this.categories.set([]), // navigation simply stays empty
    );
    firstValueFrom(this.store.content()).then(
      (content) => this.content.set(content),
      () => undefined, // no announcement or footer pages
    );
  }

  search(form: HTMLFormElement, input: HTMLInputElement): void {
    const q = input.value.trim();
    if (!q) return;
    form.reset();
    this.searchOpen.set(false);
    void this.router.navigate(['/search'], { queryParams: { q } });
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
