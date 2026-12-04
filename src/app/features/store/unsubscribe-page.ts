import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { NewsletterService } from '../../core/engagement/engagement.service';

/**
 * Target of the newsletter unsubscribe link (/newsletter/unsubscribe#token=…). The token is in the URL fragment, which
 * browsers never send to servers; the customer confirms with a button so link scanners cannot unsubscribe them.
 */
@Component({
  selector: 'app-unsubscribe-page',
  imports: [RouterLink],
  template: `
    <div class="store-page narrow">
      <header class="page-header">
        <p class="eyebrow">Newsletter</p>
        <h1>Unsubscribe</h1>
      </header>
      @if (state() === 'done') {
        <p class="alert alert-success" role="status">You are unsubscribed. You will not receive our newsletter any more.</p>
        <a class="btn btn-secondary" routerLink="/">Back to the shop</a>
      } @else if (!token) {
        <p class="alert" role="alert">This unsubscribe link is incomplete. Please use the full link from our email.</p>
      } @else {
        <p>Stop receiving the ClothingHub newsletter at this address?</p>
        @if (error()) { <p class="alert" role="alert">{{ error() }}</p> }
        <button class="btn btn-primary" type="button" [disabled]="state() === 'busy'" (click)="confirm()">Unsubscribe</button>
      }
    </div>
  `,
  styleUrl: './content-pages.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UnsubscribePage implements OnInit {
  private readonly newsletter = inject(NewsletterService);
  private readonly route = inject(ActivatedRoute);

  token = '';
  readonly state = signal<'idle' | 'busy' | 'done'>('idle');
  readonly error = signal('');

  ngOnInit(): void {
    this.token = new URLSearchParams(this.route.snapshot.fragment ?? '').get('token') ?? '';
  }

  async confirm(): Promise<void> {
    this.state.set('busy');
    this.error.set('');
    try {
      await firstValueFrom(this.newsletter.unsubscribe(this.token));
      this.state.set('done');
    } catch (error: unknown) {
      this.state.set('idle');
      this.error.set(error instanceof HttpErrorResponse && error.status === 404
        ? 'This unsubscribe link is not valid. It may have been replaced by a newer email.'
        : 'Unable to unsubscribe right now. Please try again.');
    }
  }
}
