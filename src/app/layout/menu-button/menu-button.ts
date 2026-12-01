import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** Hamburger button that opens/closes the sidebar. Purely presentational; the shell owns the state. */
@Component({
  selector: 'app-menu-button',
  template: `
    <button
      type="button"
      class="menu-button"
      [attr.aria-expanded]="expanded()"
      [attr.aria-controls]="controls()"
      [attr.aria-label]="expanded() ? 'Close navigation menu' : 'Open navigation menu'"
      (click)="toggled.emit()"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        @if (expanded()) {
          <path d="M18.3 5.7 12 12l6.3 6.3-1.4 1.4L10.6 13.4 4.3 19.7l-1.4-1.4L9.2 12 2.9 5.7l1.4-1.4 6.3 6.3 6.3-6.3 1.4 1.4Z" />
        } @else {
          <path d="M3 6h18v2H3V6Zm0 5h18v2H3v-2Zm0 5h18v2H3v-2Z" />
        }
      </svg>
    </button>
  `,
  // Colours come from the design tokens (the template hard-coded them).
  styles: `
    .menu-button {
      width: 40px; height: 40px; display: grid; place-items: center; border: 0; border-radius: var(--radius);
      background: transparent; cursor: pointer;
    }
    .menu-button:hover { background: var(--color-surface-2); }
    svg { width: 22px; fill: var(--color-muted); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenuButton {
  readonly expanded = input(false);
  readonly controls = input('app-sidebar');
  readonly toggled = output<void>();
}
