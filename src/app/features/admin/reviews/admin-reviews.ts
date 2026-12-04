import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import {
  AdminReview, FIT_LABELS, REVIEW_STATUS_LABELS, ReviewStatus, reviewStatusClass,
} from '../../../core/engagement/engagement.models';
import { ReviewsService } from '../../../core/engagement/engagement.service';
import { apiErrorMessage } from '../../../core/http/api-error';
import { StarRating } from '../../../shared/rating/star-rating';

const PAGE_SIZE = 20;

/** Words for the moderation buttons; the API's nextStatuses decides which appear. */
const ACTION_LABELS: Record<ReviewStatus, string> = { Approved: 'Publish', Rejected: 'Reject', Hidden: 'Take down', Pending: '' };

/**
 * Review moderation (PRD §9, REVIEW_MODERATE). Pending reviews come first, oldest first. Publishing, rejecting and taking
 * down go through the API's moderation rules (a reason is required to reject or take down and is sent to the
 * customer); the store reply is public.
 */
@Component({
  selector: 'app-admin-reviews',
  imports: [DatePipe, ReactiveFormsModule, StarRating],
  templateUrl: './admin-reviews.html',
  styleUrl: './admin-reviews.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminReviews implements OnInit {
  private readonly reviews = inject(ReviewsService);

  readonly statusLabels = REVIEW_STATUS_LABELS;
  readonly statusClass = reviewStatusClass;
  readonly actionLabels = ACTION_LABELS;
  readonly fitLabels = FIT_LABELS;
  readonly statuses = Object.keys(REVIEW_STATUS_LABELS) as ReviewStatus[];

  readonly items = signal<AdminReview[]>([]);
  readonly page = signal(1);
  readonly totalCount = signal(0);
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.totalCount() / PAGE_SIZE)));
  readonly loading = signal(false);
  readonly busyId = signal<string | null>(null);
  readonly error = signal('');
  readonly message = signal('');
  /** Review id → the action waiting for a reason (reject / take down). */
  readonly noteFor = signal<{ id: string; status: ReviewStatus } | null>(null);
  readonly replyFor = signal<string | null>(null);
  readonly note = new FormControl('', { nonNullable: true });
  readonly reply = new FormControl('', { nonNullable: true });
  readonly filters = new FormGroup({
    status: new FormControl<ReviewStatus | ''>('Pending', { nonNullable: true }),
    rating: new FormControl<string>('', { nonNullable: true }),
    search: new FormControl('', { nonNullable: true }),
  });

  ngOnInit(): void {
    void this.load(1);
  }

  async load(page: number): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const { status, rating, search } = this.filters.getRawValue();
      const result = await firstValueFrom(this.reviews.list(page, PAGE_SIZE, { status, rating: rating ? Number(rating) : null, search }));
      this.items.set(result.items);
      this.totalCount.set(result.totalCount);
      this.page.set(result.page);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load reviews.', { 403: 'You do not have access to reviews.' }));
    } finally {
      this.loading.set(false);
    }
  }

  async act(review: AdminReview, status: ReviewStatus): Promise<void> {
    if (status === 'Rejected' || status === 'Hidden') {
      this.replyFor.set(null);
      this.note.reset();
      this.noteFor.set({ id: review.id, status });
      return;
    }
    await this.moderate(review, status, null);
  }

  async confirmNote(review: AdminReview): Promise<void> {
    const pending = this.noteFor();
    if (!pending) return;
    if (!this.note.value.trim()) {
      this.error.set('Tell the customer why.');
      return;
    }
    await this.moderate(review, pending.status, this.note.value.trim());
  }

  openReply(review: AdminReview): void {
    this.noteFor.set(null);
    this.reply.setValue(review.staffReply ?? '');
    this.replyFor.set(review.id);
  }

  async saveReply(review: AdminReview): Promise<void> {
    await this.run(review, async () => {
      const saved = await firstValueFrom(this.reviews.reply(review.id, this.reply.value.trim()));
      this.replyFor.set(null);
      return [saved, saved.staffReply ? 'Reply saved.' : 'Reply removed.'];
    });
  }

  private async moderate(review: AdminReview, status: ReviewStatus, note: string | null): Promise<void> {
    await this.run(review, async () => {
      const saved = await firstValueFrom(this.reviews.moderate(review.id, status, note));
      this.noteFor.set(null);
      return [saved, `“${review.title}” is now ${REVIEW_STATUS_LABELS[saved.status].toLowerCase()}.`];
    });
  }

  private async run(review: AdminReview, call: () => Promise<[AdminReview, string]>): Promise<void> {
    this.busyId.set(review.id);
    this.error.set('');
    this.message.set('');
    try {
      const [saved, message] = await call();
      this.items.update((items) => items.map((r) => (r.id === saved.id ? saved : r)));
      this.message.set(message);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to update the review.'));
      await this.load(this.page()); // show what the server has now
    } finally {
      this.busyId.set(null);
    }
  }
}
