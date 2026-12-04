import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { apiErrorMessage } from '../../core/http/api-error';
import { WishlistItem } from '../../core/shopping/shopping.models';
import { WishlistService } from '../../core/shopping/wishlist.service';
import { ProductCard } from '../store/product-card';
import { AccountNav } from './account-nav';

/** Saved products (PRD §6.6). Products that stopped selling stay listed by name so they can be removed. */
@Component({
  selector: 'app-account-wishlist',
  imports: [RouterLink, ProductCard, AccountNav],
  templateUrl: './account-wishlist.html',
  styleUrl: './account.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountWishlist implements OnInit {
  private readonly wishlist = inject(WishlistService);

  readonly items = this.wishlist.items;
  readonly live = computed(() => this.items().filter((i) => i.product !== null));
  readonly gone = computed(() => this.items().filter((i) => i.product === null));
  readonly loading = signal(true);
  readonly busy = signal<string | null>(null);
  readonly error = signal('');
  readonly message = signal('');

  async ngOnInit(): Promise<void> {
    try {
      await this.wishlist.load();
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load your wishlist.'));
    } finally {
      this.loading.set(false);
    }
  }

  async remove(item: WishlistItem): Promise<void> {
    this.busy.set(item.productId);
    this.error.set('');
    this.message.set('');
    try {
      await this.wishlist.remove(item.productId);
      this.message.set(`Removed ${item.name} from your wishlist.`);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to update your wishlist.'));
    } finally {
      this.busy.set(null);
    }
  }
}
