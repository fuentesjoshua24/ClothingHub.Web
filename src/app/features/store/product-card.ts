import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatPeso, mediaUrl } from '../../core/catalog/catalog.models';
import { ProductCard as Card } from '../../core/store/store.models';
import { StarRating } from '../../shared/rating/star-rating';

/** Grid card: image (second image on hover), badges, name, price (from … when variants differ), rating and swatches. */
@Component({
  selector: 'app-product-card',
  imports: [RouterLink, StarRating],
  template: `
    <a class="card" [routerLink]="['/p', product().slug]">
      <div class="media" [class.unavailable]="!product().inStock">
        @if (product().imageUrl; as url) {
          <img class="primary" [src]="mediaUrl(url)" [alt]="product().name" loading="lazy" />
          @if (product().hoverImageUrl; as hover) { <img class="hover" [src]="mediaUrl(hover)" alt="" loading="lazy" aria-hidden="true" /> }
        }
        <div class="badges">
          @if (!product().inStock) { <span class="badge sold-out">Sold out</span> }
          @if (onSale()) { <span class="badge badge-danger">Sale</span> }
          @if (product().isNew) { <span class="badge badge-primary">New</span> }
          @if (product().isBestSeller) { <span class="badge">Best seller</span> }
        </div>
      </div>
      <div class="info">
        @if (product().brandName) { <p class="brand">{{ product().brandName }}</p> }
        <h3>{{ product().name }}</h3>
        <p class="price">
          @if (product().price !== product().maxPrice) { <span class="from">From</span> }
          <span [class.sale]="onSale()">{{ formatPeso(product().price) }}</span>
          @if (product().compareAtPrice; as was) { <s><span class="sr-only">Was </span>{{ formatPeso(was) }}</s> }
        </p>
        @if (product().rating; as rating) { <app-star-rating [rating]="rating" [count]="product().reviewCount" /> }
        @if (product().colors.length > 1) {
          <p class="swatches" [attr.aria-label]="product().colors.length + ' colours'">
            @for (color of product().colors.slice(0, 6); track color.code) {
              <span class="swatch" [style.background]="color.hex" [title]="color.name"></span>
            }
            @if (product().colors.length > 6) { <span class="more">+{{ product().colors.length - 6 }}</span> }
          </p>
        }
      </div>
    </a>
  `,
  styles: `
    :host { display: block; }
    .card { display: grid; gap: 10px; color: var(--color-ink); text-decoration: none; }
    .media { position: relative; aspect-ratio: 3 / 4; overflow: hidden; background: var(--color-accent-soft); }
    .media img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transition: opacity 0.25s; }
    .media .hover { opacity: 0; }
    .card:hover .media .hover, .card:focus-visible .media .hover { opacity: 1; }
    .unavailable img { filter: grayscale(0.6); opacity: 0.7; }
    .sold-out { color: var(--color-surface); background: var(--color-ink); border-color: var(--color-ink); }
    .badges { position: absolute; top: 8px; left: 8px; display: flex; flex-wrap: wrap; gap: 4px; }
    .info { display: grid; gap: 4px; }
    .brand { margin: 0; color: var(--color-muted); font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; }
    h3 { margin: 0; font-size: 14px; font-weight: 500; line-height: 1.35; }
    .card:hover h3 { text-decoration: underline; text-underline-offset: 3px; }
    .price { margin: 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px; font-size: 14px; font-variant-numeric: tabular-nums; }
    .from { color: var(--color-muted); font-size: 12px; }
    .sale { color: var(--color-danger); font-weight: 600; }
    s { color: var(--color-muted); font-size: 12px; }
    .swatches { margin: 2px 0 0; display: flex; align-items: center; gap: 4px; }
    .swatch { width: 12px; height: 12px; border: 1px solid var(--color-input-border); border-radius: 50%; }
    .more { color: var(--color-muted); font-size: 11px; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductCard {
  readonly product = input.required<Card>();
  readonly onSale = computed(() => this.product().compareAtPrice !== null);
  readonly formatPeso = formatPeso;
  readonly mediaUrl = mediaUrl;
}
