import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { StoreCollection } from '../../core/store/store.models';
import { StoreService } from '../../core/store/store.service';
import { ProductCard } from './product-card';

/** A curated collection (PRD §10): its live products in the order staff chose. */
@Component({
  selector: 'app-collection-page',
  imports: [RouterLink, ProductCard],
  template: `
    <div class="store-page">
      @if (loading()) {
        <p class="hint" role="status">Loading…</p>
      } @else if (collection(); as c) {
        <header class="page-header">
          <p class="eyebrow">Collection</p>
          <h1>{{ c.name }}</h1>
          @if (c.description) { <p>{{ c.description }}</p> }
        </header>
        @if (c.products.length) {
          <ul class="product-grid">
            @for (product of c.products; track product.id) { <li><app-product-card [product]="product" /></li> }
          </ul>
        } @else {
          <p class="hint">Nothing from this collection is available right now. <a routerLink="/shop">Shop all</a></p>
        }
      } @else {
        <header class="page-header">
          <h1>{{ notFound() ? 'Collection not found' : 'Something went wrong' }}</h1>
          <p>@if (notFound()) { This collection is no longer available. } @else { The collection could not be loaded. Please try again. }</p>
        </header>
        <a class="btn btn-secondary" routerLink="/shop">Shop all</a>
      }
    </div>
  `,
  styleUrl: './content-pages.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CollectionPage {
  private readonly store = inject(StoreService);
  private readonly title = inject(Title);

  readonly collection = signal<StoreCollection | null>(null);
  readonly loading = signal(true);
  readonly notFound = signal(false);

  constructor() {
    inject(ActivatedRoute).paramMap.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe((params) => {
      void this.load(params.get('slug') ?? '');
    });
  }

  async load(slug: string): Promise<void> {
    this.loading.set(true);
    this.notFound.set(false);
    try {
      const collection = await firstValueFrom(this.store.collection(slug));
      this.collection.set(collection);
      this.title.setTitle(`${collection.name} · ClothingHub`);
    } catch (error: unknown) {
      this.collection.set(null);
      this.notFound.set(error instanceof HttpErrorResponse && error.status === 404);
    } finally {
      this.loading.set(false);
    }
  }
}
