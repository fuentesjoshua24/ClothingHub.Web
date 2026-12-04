import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { formatPeso, mediaUrl } from '../../core/catalog/catalog.models';
import { StockStatus } from '../../core/inventory/inventory.models';
import { StoreProduct as Product } from '../../core/store/store.models';
import { StoreService } from '../../core/store/store.service';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/http/api-error';
import { CartService } from '../../core/shopping/cart.service';
import { MAX_PER_LINE } from '../../core/shopping/shopping.models';
import { WishlistService } from '../../core/shopping/wishlist.service';
import { StarRating } from '../../shared/rating/star-rating';
import { ProductCard } from './product-card';
import { ProductReviews } from './product-reviews';

/**
 * Product page (PRD §6.3): gallery that follows the chosen colour, colour swatches, size buttons (sizes not sold in
 * the chosen colour or sold out are disabled, struck through and labelled, never hidden; "Only N left" when the API
 * says stock is low), size guide, details and related products. Add to bag is enabled once a size in stock is chosen
 * (the API re-checks stock and the per-line limit); the wishlist button sends guests to sign in. Verified reviews
 * (Batch 9) follow the details.
 */
@Component({
  selector: 'app-store-product',
  imports: [RouterLink, ProductCard, ProductReviews, StarRating],
  templateUrl: './store-product.html',
  styleUrl: './store-product.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'sizeGuideOpen.set(false)' },
})
export class StoreProduct {
  private readonly store = inject(StoreService);
  private readonly title = inject(Title);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly cart = inject(CartService);
  private readonly wishlist = inject(WishlistService);

  readonly formatPeso = formatPeso;
  readonly mediaUrl = mediaUrl;
  readonly product = signal<Product | null>(null);
  readonly loading = signal(true);
  readonly notFound = signal(false);
  readonly error = signal('');
  readonly colorId = signal<string | null>(null);
  readonly sizeId = signal<string | null>(null);
  readonly imageIndex = signal(0);
  readonly sizeGuideOpen = signal(false);
  readonly quantity = signal(1);
  readonly adding = signal(false);
  readonly saving = signal(false);
  readonly bagMessage = signal('');
  readonly bagError = signal('');

  readonly color = computed(() => this.product()?.colors.find((c) => c.id === this.colorId()) ?? null);
  readonly sizeLabel = computed(() => this.product()?.sizes.find((s) => s.id === this.sizeId())?.label ?? null);
  /** Images of the chosen colour plus colour-neutral ones; all images when none are tagged for it. */
  readonly images = computed(() => {
    const product = this.product();
    if (!product) return [];
    const forColor = product.images.filter((i) => i.colorId === null || i.colorId === this.colorId());
    return forColor.length ? forColor : product.images;
  });
  readonly image = computed(() => this.images()[Math.min(this.imageIndex(), this.images().length - 1)] ?? null);
  readonly variant = computed(
    () => this.product()?.variants.find((v) => v.colorId === this.colorId() && v.sizeId === this.sizeId()) ?? null,
  );
  readonly onSale = computed(() => this.product()?.compareAtPrice != null);
  readonly canBuy = computed(() => {
    const v = this.variant();
    return v !== null && v.stock !== 'Out';
  });
  readonly buyLabel = computed(() => (this.soldOut() ? 'Sold out' : this.variant() ? 'Add to bag' : 'Choose a size'));
  /** 1…min(10, left when low); the API has the final say. */
  readonly quantityOptions = computed(() => {
    const max = Math.min(MAX_PER_LINE, this.variant()?.left ?? MAX_PER_LINE);
    return Array.from({ length: Math.max(1, max) }, (_, i) => i + 1);
  });
  readonly saved = computed(() => !!this.product() && this.wishlist.ids().has(this.product()!.id));
  /** Every variant is out of stock (the API decides; the page only reads its status). */
  readonly soldOut = computed(() => !!this.product() && this.product()!.variants.every((v) => v.stock === 'Out'));
  /** Sizes made in the chosen colour but sold out, for the hint under the size buttons. */
  readonly soldOutSizes = computed(() =>
    (this.product()?.sizes ?? []).filter((s) => this.sizeState(s.id) === 'Out').map((s) => s.label),
  );

  constructor() {
    inject(ActivatedRoute).paramMap.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe((params) => {
      void this.load(params.get('slug') ?? '');
    });
  }

  async load(slug: string): Promise<void> {
    this.loading.set(true);
    this.notFound.set(false);
    this.error.set('');
    try {
      const product = await firstValueFrom(this.store.product(slug));
      this.product.set(product);
      // Start on a colour that can be bought, when there is one.
      const firstInStock = product.colors.find((c) => product.variants.some((v) => v.colorId === c.id && v.stock !== 'Out'));
      this.colorId.set((firstInStock ?? product.colors[0])?.id ?? null);
      this.sizeId.set(null);
      this.quantity.set(1);
      this.bagMessage.set('');
      this.bagError.set('');
      this.imageIndex.set(0);
      this.title.setTitle(`${product.name} · ClothingHub`);
    } catch (error: unknown) {
      this.product.set(null);
      if (error instanceof HttpErrorResponse && error.status === 404) this.notFound.set(true);
      else this.error.set('This product could not be loaded. Please try again.');
    } finally {
      this.loading.set(false);
    }
  }

  /** "none" when the size is not made in the chosen colour; otherwise the variant's stock status. */
  sizeState(sizeId: string): 'none' | StockStatus {
    return this.product()?.variants.find((v) => v.colorId === this.colorId() && v.sizeId === sizeId)?.stock ?? 'none';
  }

  /** The size can be chosen: made in this colour and not sold out. */
  sold(sizeId: string): boolean {
    const state = this.sizeState(sizeId);
    return state !== 'none' && state !== 'Out';
  }

  sizeLabelFor(size: { id: string; label: string }): string {
    const state = this.sizeState(size.id);
    if (state === 'none') return `${size.label}, not available in ${this.color()?.name ?? 'this colour'}`;
    if (state === 'Out') return `${size.label}, sold out`;
    return size.label;
  }

  colorSoldOut(colorId: string): boolean {
    const variants = this.product()?.variants.filter((v) => v.colorId === colorId) ?? [];
    return variants.length > 0 && variants.every((v) => v.stock === 'Out');
  }

  chooseColor(colorId: string): void {
    this.colorId.set(colorId);
    this.imageIndex.set(0);
    if (this.sizeId() && !this.sold(this.sizeId()!)) this.sizeId.set(null); // keep the size only if still sold
  }

  chooseSize(sizeId: string): void {
    if (this.sold(sizeId)) this.sizeId.set(this.sizeId() === sizeId ? null : sizeId);
    this.quantity.set(1);
    this.bagMessage.set('');
    this.bagError.set('');
  }

  setQuantity(event: Event): void {
    this.quantity.set(Number((event.target as HTMLSelectElement).value));
  }

  async addToBag(): Promise<void> {
    const variant = this.variant();
    if (!variant || !this.canBuy()) return;
    this.adding.set(true);
    this.bagMessage.set('');
    this.bagError.set('');
    try {
      await this.cart.add(variant.id, this.quantity());
      this.bagMessage.set(`Added ${this.quantity()} × ${this.color()?.name} / ${this.sizeLabel()} to your bag.`);
      this.quantity.set(1);
    } catch (error: unknown) {
      this.bagError.set(apiErrorMessage(error, 'Unable to add this item. Please try again.', { 404: 'This item is no longer available.' }));
    } finally {
      this.adding.set(false);
    }
  }

  scrollToReviews(): void {
    const target = document.getElementById('reviews-title');
    const smooth = !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    target?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
  }

  async toggleWishlist(): Promise<void> {
    const product = this.product();
    if (!product) return;
    if (!this.auth.currentUser()) {
      await this.router.navigate(['/login'], { queryParams: { returnUrl: `/p/${product.slug}` } });
      return;
    }
    this.saving.set(true);
    this.bagError.set('');
    try {
      if (this.saved()) await this.wishlist.remove(product.id);
      else await this.wishlist.add(product.id);
    } catch (error: unknown) {
      this.bagError.set(apiErrorMessage(error, 'Unable to update your wishlist.'));
    } finally {
      this.saving.set(false);
    }
  }

  showImage(index: number): void {
    this.imageIndex.set(index);
  }
}
