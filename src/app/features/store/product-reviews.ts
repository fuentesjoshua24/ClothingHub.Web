import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import {
  FIT_LABELS, FitFeedback, ProductReviews as ReviewsData, Review, REVIEW_BODY_MAX, REVIEW_BODY_MIN, REVIEW_SORTS, REVIEW_STATUS_LABELS,
  REVIEW_TITLE_MAX, ReviewSort,
} from '../../core/engagement/engagement.models';
import { ReviewsService } from '../../core/engagement/engagement.service';
import { apiErrorMessage } from '../../core/http/api-error';
import { StarRating } from '../../shared/rating/star-rating';

/**
 * Reviews on the product page (PRD §9): summary (average, star distribution, fit), approved reviews with store replies
 * and helpful votes, and the write form for customers who received the product. The API decides who may review; new
 * reviews wait for moderation.
 */
@Component({
  selector: 'app-product-reviews',
  imports: [DatePipe, ReactiveFormsModule, RouterLink, StarRating],
  templateUrl: './product-reviews.html',
  styleUrl: './product-reviews.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductReviews {
  private readonly reviewsService = inject(ReviewsService);
  private readonly auth = inject(AuthService);

  readonly productId = input.required<string>();
  readonly slug = input.required<string>();

  readonly fitLabels = FIT_LABELS;
  readonly fits = Object.keys(FIT_LABELS) as FitFeedback[];
  readonly sorts = REVIEW_SORTS;
  readonly statusLabels = REVIEW_STATUS_LABELS;
  readonly titleMax = REVIEW_TITLE_MAX;
  readonly bodyMax = REVIEW_BODY_MAX;

  readonly data = signal<ReviewsData | null>(null);
  readonly items = signal<Review[]>([]);
  readonly sort = signal<ReviewSort>('newest');
  readonly page = signal(1);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly writing = signal(false);
  readonly busy = signal(false);
  readonly formError = signal('');
  readonly message = signal('');
  readonly voteError = signal('');
  readonly hasMore = computed(() => this.items().length < (this.data()?.reviews.totalCount ?? 0));
  readonly bars = computed(() => {
    const summary = this.data()?.summary;
    if (!summary) return [];
    return summary.distribution.map((count, i) => ({ stars: 5 - i, count, percent: summary.count ? Math.round((count / summary.count) * 100) : 0 }));
  });
  /** "Most say: true to size (3 of 4)", or null without fit feedback. */
  readonly fitSummary = computed(() => {
    const s = this.data()?.summary;
    if (!s) return null;
    const counts: [FitFeedback, number][] = [['RunsSmall', s.runsSmall], ['TrueToSize', s.trueToSize], ['RunsLarge', s.runsLarge]];
    const total = counts.reduce((sum, [, n]) => sum + n, 0);
    if (!total) return null;
    const [fit, n] = counts.reduce((best, c) => (c[1] > best[1] ? c : best));
    return `${FIT_LABELS[fit].toLowerCase()} (${n} of ${total})`;
  });

  readonly form = new FormGroup({
    rating: new FormControl<number | null>(null, { validators: [Validators.required, Validators.min(1), Validators.max(5)] }),
    title: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(REVIEW_TITLE_MAX)] }),
    body: new FormControl('', {
      nonNullable: true, validators: [Validators.required, Validators.minLength(REVIEW_BODY_MIN), Validators.maxLength(REVIEW_BODY_MAX)],
    }),
    fit: new FormControl<FitFeedback | ''>('', { nonNullable: true }),
  });

  constructor() {
    // Reload when the product or the signed-in user changes (eligibility and "voted" depend on the user).
    effect(() => {
      this.slug();
      this.auth.currentUser();
      untracked(() => void this.load(1, false));
    });
  }

  async load(page: number, append: boolean): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const data = await firstValueFrom(this.reviewsService.forProduct(this.slug(), page, this.sort()));
      this.data.set(data);
      this.items.set(append ? [...this.items(), ...data.reviews.items] : data.reviews.items);
      this.page.set(page);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Reviews could not be loaded.'));
    } finally {
      this.loading.set(false);
    }
  }

  changeSort(event: Event): void {
    this.sort.set((event.target as HTMLSelectElement).value as ReviewSort);
    void this.load(1, false);
  }

  setRating(rating: number): void {
    this.form.controls.rating.setValue(rating);
  }

  async submit(): Promise<void> {
    this.formError.set('');
    const v = this.form.getRawValue();
    if (!v.rating) return this.formError.set('Choose a rating from 1 to 5 stars.');
    if (!v.title.trim()) return this.formError.set('Give your review a title.');
    if (v.body.trim().length < REVIEW_BODY_MIN) return this.formError.set(`Write at least ${REVIEW_BODY_MIN} characters about the product.`);
    this.busy.set(true);
    try {
      await firstValueFrom(this.reviewsService.write({
        productId: this.productId(), rating: v.rating, title: v.title.trim(), body: v.body.trim(), fit: v.fit || null,
      }));
      this.writing.set(false);
      this.form.reset({ rating: null, title: '', body: '', fit: '' });
      this.message.set('Thank you! Your review will appear once we have checked it.');
      await this.load(1, false);
    } catch (error: unknown) {
      this.formError.set(apiErrorMessage(error, 'Unable to send your review.'));
    } finally {
      this.busy.set(false);
    }
  }

  async helpful(review: Review): Promise<void> {
    this.voteError.set('');
    try {
      const { helpfulCount } = await firstValueFrom(this.reviewsService.helpful(review.id));
      this.items.update((items) => items.map((r) => (r.id === review.id ? { ...r, helpfulCount, votedByMe: true } : r)));
    } catch (error: unknown) {
      this.voteError.set(apiErrorMessage(error, 'Unable to record your vote.'));
    }
  }
}
