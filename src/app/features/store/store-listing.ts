import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { combineLatest, firstValueFrom } from 'rxjs';
import { Fits, formatPeso, Genders } from '../../core/catalog/catalog.models';
import {
  activeFilterCount,
  EMPTY_FILTER,
  filterFromParams,
  filterToParams,
  ProductCard as Card,
  SORTS,
  StoreCategory,
  StoreFilter,
  StoreProductList,
} from '../../core/store/store.models';
import { StoreService } from '../../core/store/store.service';
import { ProductCard } from './product-card';

type ListFilterKey = 'colors' | 'sizes' | 'brands';

/**
 * Product listing (PRD §6.2): /shop, /c/:slug and /search?q=. Filters live in the URL so results can be shared and
 * the back button works. Facet counts come from the API and describe the category/search before other filters.
 */
@Component({
  selector: 'app-store-listing',
  imports: [RouterLink, ProductCard],
  templateUrl: './store-listing.html',
  styleUrl: './store-listing.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StoreListing {
  private readonly store = inject(StoreService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly title = inject(Title);

  readonly sorts = SORTS;
  readonly genders = Genders;
  readonly fits = Fits;
  readonly formatPeso = formatPeso;

  readonly slug = signal<string | null>(null);
  readonly filter = signal<StoreFilter>(EMPTY_FILTER);
  readonly result = signal<StoreProductList | null>(null);
  readonly items = signal<Card[]>([]);
  readonly categories = signal<StoreCategory[]>([]);
  readonly loading = signal(true);
  readonly loadingMore = signal(false);
  readonly notFound = signal(false);
  readonly error = signal('');
  readonly filtersOpen = signal(false);

  readonly activeCount = computed(() => activeFilterCount(this.filter()));
  readonly heading = computed(() => {
    const category = this.result()?.category;
    if (category) return category.name;
    return this.filter().q ? `Results for “${this.filter().q}”` : 'Shop all';
  });
  /** Subcategories of the current main category, for quick links. */
  readonly subcategories = computed(() => {
    const category = this.result()?.category;
    return category && !category.parentId
      ? this.categories().filter((c) => c.parentId === category.id && c.productCount > 0)
      : [];
  });
  readonly hasMore = computed(() => this.items().length < (this.result()?.totalCount ?? 0));

  private loadId = 0;

  constructor() {
    combineLatest([this.route.paramMap, this.route.queryParamMap])
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(([params, query]) => {
        this.slug.set(params.get('slug'));
        this.filter.set(filterFromParams(query));
        void this.load();
      });
    void firstValueFrom(this.store.categories()).then((c) => this.categories.set(c), () => undefined);
  }

  async load(): Promise<void> {
    const id = ++this.loadId;
    this.loading.set(true);
    this.notFound.set(false);
    this.error.set('');
    try {
      const result = await firstValueFrom(this.store.products(this.filter(), 1, this.slug() ?? undefined));
      if (id !== this.loadId) return; // a newer filter change won
      this.result.set(result);
      this.items.set(result.items);
      this.title.setTitle(`${this.heading()} · ClothingHub`);
    } catch (error: unknown) {
      if (id !== this.loadId) return;
      this.result.set(null);
      this.items.set([]);
      if (error instanceof HttpErrorResponse && error.status === 404) this.notFound.set(true);
      else this.error.set('The products could not be loaded. Please try again.');
    } finally {
      if (id === this.loadId) this.loading.set(false);
    }
  }

  async loadMore(): Promise<void> {
    const result = this.result();
    if (!result || this.loadingMore()) return;
    this.loadingMore.set(true);
    try {
      const next = await firstValueFrom(this.store.products(this.filter(), result.page + 1, this.slug() ?? undefined));
      this.result.set(next);
      this.items.update((items) => [...items, ...next.items.filter((n) => !items.some((i) => i.id === n.id))]);
    } catch {
      this.error.set('More products could not be loaded. Please try again.');
    } finally {
      this.loadingMore.set(false);
    }
  }

  has(key: ListFilterKey, value: string): boolean {
    return this.filter()[key].includes(value);
  }

  toggle(key: ListFilterKey, value: string): void {
    const current = this.filter()[key];
    this.apply({ [key]: current.includes(value) ? current.filter((v) => v !== value) : [...current, value] });
  }

  setSelect(key: 'gender' | 'fit' | 'sort', event: Event): void {
    this.apply({ [key]: (event.target as HTMLSelectElement).value } as Partial<StoreFilter>);
  }

  setPrice(key: 'minPrice' | 'maxPrice', event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    const value = raw === '' ? null : Number(raw);
    this.apply({ [key]: value !== null && Number.isFinite(value) && value >= 0 ? value : null });
  }

  setOnSale(event: Event): void {
    this.apply({ onSale: (event.target as HTMLInputElement).checked });
  }

  setInStock(event: Event): void {
    this.apply({ inStock: (event.target as HTMLInputElement).checked });
  }

  clear(): void {
    this.apply({ ...EMPTY_FILTER, q: this.filter().q, sort: this.filter().sort });
  }

  private apply(change: Partial<StoreFilter>): void {
    const next = { ...this.filter(), ...change };
    void this.router.navigate([], { relativeTo: this.route, queryParams: filterToParams(next) });
  }
}
