import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * Plain-language summary of what customers accept at registration.
 * DRAFT: must be replaced by reviewed Terms of Service and a Privacy Policy (RA 10173) before launch (PRD Q8).
 */
@Component({
  selector: 'app-terms',
  imports: [RouterLink],
  templateUrl: './terms.html',
  styles: `
    ol { display: grid; gap: 12px; margin: 0; padding-left: 20px; color: var(--color-text); font-size: 14px; line-height: 1.6; }
    strong { color: var(--color-heading); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Terms {}
