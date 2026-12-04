import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ratingLabel, starSlots } from '../../core/engagement/engagement.models';

/** Read-only stars (to the nearest half) with a text label for screen readers; optional "(12)" count. */
@Component({
  selector: 'app-star-rating',
  template: `
    <span class="stars" role="img" [attr.aria-label]="label()">
      @for (slot of slots(); track $index) {
        <svg viewBox="0 0 24 24" aria-hidden="true" [class]="slot">
          <defs><linearGradient [attr.id]="gradientId + $index"><stop offset="50%" stop-color="currentColor" /><stop offset="50%" stop-color="transparent" /></linearGradient></defs>
          <path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9L12 2.5Z"
            [attr.fill]="slot === 'full' ? 'currentColor' : slot === 'half' ? 'url(#' + gradientId + $index + ')' : 'none'" />
        </svg>
      }
    </span>
    @if (count() !== null) { <span class="count" aria-hidden="true">({{ count() }})</span> }
  `,
  styles: `
    :host { display: inline-flex; align-items: center; gap: 4px; color: var(--color-ink); }
    .stars { display: inline-flex; gap: 1px; }
    svg { width: var(--star-size, 14px); height: var(--star-size, 14px); stroke: currentColor; stroke-width: 1.5; }
    .count { color: var(--color-muted); font-size: 12px; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StarRating {
  private static next = 0;

  readonly rating = input.required<number>();
  /** Shown after the stars when given. */
  readonly count = input<number | null>(null);
  readonly slots = computed(() => starSlots(this.rating()));
  readonly label = computed(() => ratingLabel(this.rating(), this.count() ?? undefined));
  /** Unique per instance so half-star gradients never clash on one page. */
  readonly gradientId = `star-half-${StarRating.next++}-`;
}
