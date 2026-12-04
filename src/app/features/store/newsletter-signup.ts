import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { NewsletterService } from '../../core/engagement/engagement.service';
import { apiErrorMessage } from '../../core/http/api-error';

/**
 * Footer newsletter sign-up (PRD §10): explicit consent box (RA 10173). The API answers the same way whether or not the
 * address was already on the list, so the page never reveals who is subscribed.
 */
@Component({
  selector: 'app-newsletter-signup',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <form class="newsletter" [formGroup]="form" (ngSubmit)="submit()" aria-labelledby="newsletter-title" novalidate>
      <h2 id="newsletter-title">Newsletter</h2>
      <p class="hint">New arrivals and offers, now and then. Unsubscribe any time.</p>
      @if (done()) {
        <p class="alert alert-success" role="status">Thanks! You're on the list.</p>
      } @else {
        <div class="row">
          <label class="sr-only" for="newsletter-email">Email address</label>
          <input id="newsletter-email" type="email" formControlName="email" autocomplete="email" placeholder="Email address" maxlength="256"
            [attr.aria-invalid]="submitted() && form.controls.email.invalid" />
          <button class="btn btn-primary btn-sm" type="submit" [disabled]="busy()">Subscribe</button>
        </div>
        <label class="checkbox-field consent">
          <input type="checkbox" formControlName="consent" />
          <span>I agree to receive marketing emails from ClothingHub (see <a routerLink="/terms">Terms &amp; Privacy</a>).</span>
        </label>
        @if (error()) { <p class="alert" role="alert">{{ error() }}</p> }
      }
    </form>
  `,
  styles: `
    .newsletter { display: grid; gap: 8px; max-width: 420px; }
    h2 { margin: 0; color: var(--color-heading); font-size: 12px; font-weight: 600; letter-spacing: 0.14em; text-transform: uppercase; }
    .hint { margin: 0; }
    .row { display: flex; gap: 8px; }
    input[type='email'] {
      flex: 1; min-width: 0; height: 36px; padding: 0 10px; border: 1px solid var(--color-input-border); border-radius: var(--radius);
      color: var(--color-text); background: var(--color-surface); font: inherit; font-size: 16px;
    }
    .consent { font-size: 12px; color: var(--color-muted); }
    .alert { margin: 0; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewsletterSignup {
  private readonly newsletter = inject(NewsletterService);

  readonly busy = signal(false);
  readonly done = signal(false);
  readonly submitted = signal(false);
  readonly error = signal('');
  readonly form = new FormGroup({
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email, Validators.maxLength(256)] }),
    consent: new FormControl(false, { nonNullable: true }),
  });

  async submit(): Promise<void> {
    this.submitted.set(true);
    this.error.set('');
    const { email, consent } = this.form.getRawValue();
    if (this.form.controls.email.invalid) {
      this.error.set('Enter a valid email address.');
      return;
    }
    if (!consent) {
      this.error.set('Tick the box to agree to receive our newsletter.');
      return;
    }
    this.busy.set(true);
    try {
      await firstValueFrom(this.newsletter.subscribe(email.trim(), true));
      this.done.set(true);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to subscribe right now. Please try again.'));
    } finally {
      this.busy.set(false);
    }
  }
}
