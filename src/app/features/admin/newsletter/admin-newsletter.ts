import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { Permissions } from '../../../core/auth/permissions';
import { Subscriber, SubscriberStatus } from '../../../core/engagement/engagement.models';
import { NewsletterService } from '../../../core/engagement/engagement.service';
import { apiErrorMessage } from '../../../core/http/api-error';

const PAGE_SIZE = 50;

/**
 * Newsletter subscribers (PRD §10): PROMOTION_VIEW lists them; PROMOTION_MANAGE exports current subscribers as CSV and
 * unsubscribes an address on request. No newsletter is sent from the store yet (SMTP is not configured).
 */
@Component({
  selector: 'app-admin-newsletter',
  imports: [DatePipe, ReactiveFormsModule],
  template: `
    <header class="page-header heading-row">
      <div>
        <p class="eyebrow">Marketing</p>
        <h1>Newsletter</h1>
        <p>People who signed up in the store footer (with consent). Each welcome email carries an unsubscribe link once email is set up.</p>
      </div>
      @if (canManage()) { <button class="btn btn-secondary" type="button" [disabled]="busy()" (click)="export()">Export subscribers (CSV)</button> }
    </header>

    @if (message()) { <p class="alert alert-success" role="status">{{ message() }}</p> }
    @if (error()) { <p class="alert" role="alert">{{ error() }}</p> }

    <article class="panel">
      <div class="panel-header">
        <form class="filters" [formGroup]="filters" (ngSubmit)="load(1)" role="search" aria-label="Filter subscribers">
          <div class="form-field grow">
            <label for="nl-search">Search</label>
            <input id="nl-search" type="search" formControlName="search" placeholder="Email address" maxlength="100" />
          </div>
          <div class="form-field">
            <label for="nl-status">Status</label>
            <select id="nl-status" formControlName="status">
              <option value="">Any status</option>
              <option value="Subscribed">Subscribed</option>
              <option value="Unsubscribed">Unsubscribed</option>
            </select>
          </div>
          <button class="btn btn-secondary" type="submit" [disabled]="loading()">Filter</button>
        </form>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th scope="col">Email</th><th scope="col">Status</th><th scope="col">Subscribed</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>
          <tbody>
            @for (s of items(); track s.id) {
              <tr>
                <td data-label="Email">{{ s.email }}@if (s.hasAccount) { <small>Has an account</small> }</td>
                <td data-label="Status"><span class="badge" [class.badge-success]="s.status === 'Subscribed'">{{ s.status }}</span>
                  @if (s.unsubscribedAt) { <small>{{ s.unsubscribedAt | date: 'MMM d, y' : '+0800' }}</small> }</td>
                <td data-label="Subscribed">{{ s.subscribedAt | date: 'MMM d, y, h:mm a' : '+0800' }}</td>
                <td class="actions-cell">
                  @if (canManage() && s.status === 'Subscribed') {
                    <button class="btn btn-secondary btn-sm" type="button" [disabled]="busy()" (click)="unsubscribe(s)">Unsubscribe</button>
                  }
                </td>
              </tr>
            } @empty {
              <tr><td colspan="4" class="empty">{{ loading() ? 'Loading…' : 'No subscribers match.' }}</td></tr>
            }
          </tbody>
        </table>
      </div>
      @if (totalPages() > 1) {
        <nav class="pager" aria-label="Pagination">
          <button class="btn btn-secondary btn-sm" type="button" [disabled]="page() <= 1 || loading()" (click)="load(page() - 1)">Previous</button>
          <span>Page {{ page() }} of {{ totalPages() }} ({{ totalCount() }})</span>
          <button class="btn btn-secondary btn-sm" type="button" [disabled]="page() >= totalPages() || loading()" (click)="load(page() + 1)">Next</button>
        </nav>
      }
    </article>
  `,
  styleUrl: '../content/content.scss',
  styles: `
    .filters { flex: 1; display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px; }
    .filters .form-field { min-width: 160px; flex: 0 1 200px; }
    .filters .grow { flex: 1 1 220px; }
    td { overflow-wrap: anywhere; }
    .pager { display: flex; align-items: center; justify-content: center; gap: 12px; padding: 14px; border-top: 1px solid var(--color-border); font-size: 13px; color: var(--color-muted); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminNewsletter implements OnInit {
  private readonly newsletter = inject(NewsletterService);
  private readonly auth = inject(AuthService);

  readonly items = signal<Subscriber[]>([]);
  readonly page = signal(1);
  readonly totalCount = signal(0);
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.totalCount() / PAGE_SIZE)));
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly canManage = computed(() => {
    this.auth.currentUser();
    return this.auth.hasPermission(Permissions.PromotionManage);
  });
  readonly filters = new FormGroup({
    search: new FormControl('', { nonNullable: true }),
    status: new FormControl<SubscriberStatus | ''>('', { nonNullable: true }),
  });

  ngOnInit(): void {
    void this.load(1);
  }

  async load(page: number): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const { search, status } = this.filters.getRawValue();
      const result = await firstValueFrom(this.newsletter.list(page, PAGE_SIZE, search, status));
      this.items.set(result.items);
      this.totalCount.set(result.totalCount);
      this.page.set(result.page);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load subscribers.', { 403: 'You do not have access to the newsletter list.' }));
    } finally {
      this.loading.set(false);
    }
  }

  async export(): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      const blob = await firstValueFrom(this.newsletter.exportCsv());
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `newsletter-subscribers-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to export subscribers.'));
    } finally {
      this.busy.set(false);
    }
  }

  async unsubscribe(s: Subscriber): Promise<void> {
    if (!globalThis.confirm?.(`Unsubscribe ${s.email} from the newsletter?`)) return;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await firstValueFrom(this.newsletter.unsubscribeByStaff(s.id));
      this.message.set(`${s.email} is unsubscribed.`);
      await this.load(this.page());
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to unsubscribe this address.'));
    } finally {
      this.busy.set(false);
    }
  }
}
