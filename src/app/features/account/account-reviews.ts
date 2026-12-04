import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { mediaUrl } from '../../core/catalog/catalog.models';
import { FIT_LABELS, MyReview, REVIEW_STATUS_LABELS, reviewStatusClass } from '../../core/engagement/engagement.models';
import { ReviewsService } from '../../core/engagement/engagement.service';
import { apiErrorMessage } from '../../core/http/api-error';
import { StarRating } from '../../shared/rating/star-rating';
import { AccountNav } from './account-nav';

/** The customer's reviews and their moderation status (PRD §9). Reviews are written from the product page. */
@Component({
  selector: 'app-account-reviews',
  imports: [DatePipe, RouterLink, AccountNav, StarRating],
  template: `
    <div class="account-page">
      <header class="page-header">
        <p class="eyebrow">My account</p>
        <h1>Reviews</h1>
        <p>Review products you received from their product page. Reviews appear once we have checked them.</p>
      </header>
      <app-account-nav />
      @if (message()) { <p class="alert alert-success" role="status">{{ message() }}</p> }
      @if (error()) { <p class="alert" role="alert">{{ error() }}</p> }
      @if (loading()) {
        <p class="hint" role="status">Loading…</p>
      } @else if (!items().length) {
        <p class="hint">You have not reviewed anything yet.</p>
      } @else {
        <ul class="order-list">
          @for (r of items(); track r.id) {
            <li class="panel"><div class="panel-body review">
              @if (r.imageUrl; as url) { <img [src]="mediaUrl(url)" alt="" /> }
              <div class="review-text">
                <p><a [routerLink]="['/p', r.productSlug]"><strong>{{ r.productName }}</strong></a>
                  <span class="badge" [class]="statusClass(r.status)">{{ statusLabels[r.status] }}</span></p>
                <app-star-rating [rating]="r.rating" />
                <p><strong>{{ r.title }}</strong></p>
                <p class="body">{{ r.body }}</p>
                <p class="hint">{{ r.createdAt | date: 'MMM d, y' : '+0800' }}@if (r.fit) { · {{ fitLabels[r.fit] }} }</p>
                @if (r.moderationNote) { <p class="hint">Note from us: {{ r.moderationNote }}</p> }
                @if (r.staffReply) { <p class="hint">Our reply: {{ r.staffReply }}</p> }
                <button class="link-button" type="button" [disabled]="busy()" (click)="remove(r)">Delete review</button>
              </div>
            </div></li>
          }
        </ul>
      }
    </div>
  `,
  styleUrl: './account.scss',
  styles: `
    .review { display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: 14px; align-items: start; }
    .review img { width: 64px; aspect-ratio: 3 / 4; object-fit: cover; background: var(--color-accent-soft); }
    .review-text { display: grid; gap: 6px; grid-column: 2; justify-items: start; }
    .review-text p { margin: 0; }
    .body { font-size: 14px; white-space: pre-line; overflow-wrap: anywhere; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountReviews implements OnInit {
  private readonly reviews = inject(ReviewsService);

  readonly mediaUrl = mediaUrl;
  readonly fitLabels = FIT_LABELS;
  readonly statusLabels = REVIEW_STATUS_LABELS;
  readonly statusClass = reviewStatusClass;
  readonly items = signal<MyReview[]>([]);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');

  async ngOnInit(): Promise<void> {
    try {
      this.items.set(await firstValueFrom(this.reviews.mine()));
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load your reviews.'));
    } finally {
      this.loading.set(false);
    }
  }

  async remove(review: MyReview): Promise<void> {
    if (!globalThis.confirm?.(`Delete your review of ${review.productName}?`)) return;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await firstValueFrom(this.reviews.deleteMine(review.id));
      this.items.update((items) => items.filter((r) => r.id !== review.id));
      this.message.set(`Your review of ${review.productName} was deleted.`);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to delete the review.'));
    } finally {
      this.busy.set(false);
    }
  }
}
