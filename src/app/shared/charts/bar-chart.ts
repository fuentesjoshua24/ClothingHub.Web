import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export interface BarPoint {
  label: string;
  value: number;
  /** Shown on hover and read by screen readers, e.g. "Dec 2: ₱1,530.00 (2 orders)". */
  description: string;
}

/**
 * Small column chart drawn with CSS (no chart library). Screen readers get the values as a list; colour is never the
 * only signal (every bar has a text description, and the largest value is labelled on the axis).
 */
@Component({
  selector: 'app-bar-chart',
  template: `
    <figure class="chart">
      <figcaption class="sr-only">{{ caption() }}</figcaption>
      <div class="axis" aria-hidden="true"><span>{{ maxLabel() }}</span><span>0</span></div>
      <ol class="bars" [style.--count]="points().length" aria-hidden="true">
        @for (p of points(); track $index) {
          <li [title]="p.description">
            <span class="bar" [style.height.%]="height(p.value)"></span>
            @if (showLabel($index)) { <span class="label">{{ p.label }}</span> }
          </li>
        }
      </ol>
      <ul class="sr-only">@for (p of points(); track $index) { <li>{{ p.description }}</li> }</ul>
    </figure>
  `,
  styles: `
    .chart { margin: 0; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 8px; }
    .axis { display: flex; flex-direction: column; justify-content: space-between; height: 160px; color: var(--color-muted); font-size: 11px;
      text-align: right; font-variant-numeric: tabular-nums; }
    .bars { margin: 0; padding: 0 0 20px; list-style: none; display: grid; grid-template-columns: repeat(var(--count), minmax(0, 1fr));
      gap: 2px; align-items: end; height: 180px; border-bottom: 1px solid var(--color-border); position: relative; }
    .bars li { position: relative; height: 160px; display: flex; align-items: flex-end; }
    .bar { width: 100%; min-height: 1px; background: var(--color-ink); border-radius: 2px 2px 0 0; }
    .bars li:hover .bar { background: var(--color-accent-strong); }
    .label { position: absolute; top: calc(100% + 4px); left: 0; color: var(--color-muted); font-size: 10px; white-space: nowrap; }
    @media (prefers-reduced-motion: no-preference) { .bar { transition: height 0.3s; } }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BarChart {
  readonly points = input.required<BarPoint[]>();
  readonly caption = input('');
  /** Formats the axis maximum (e.g. as pesos). */
  readonly format = input<(value: number) => string>((v) => String(v));

  readonly max = computed(() => Math.max(0, ...this.points().map((p) => p.value)));
  readonly maxLabel = computed(() => this.format()(this.max()));

  height(value: number): number {
    return this.max() > 0 ? Math.max(0, (value / this.max()) * 100) : 0;
  }

  /** Labels every few bars so they never overlap (about six labels). */
  showLabel(index: number): boolean {
    const step = Math.max(1, Math.ceil(this.points().length / 6));
    return index % step === 0;
  }
}
