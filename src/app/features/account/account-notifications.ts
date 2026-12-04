import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router } from '@angular/router';
import { AppNotification } from '../../core/engagement/engagement.models';
import { NotificationsService } from '../../core/engagement/engagement.service';
import { apiErrorMessage } from '../../core/http/api-error';
import { AccountNav } from './account-nav';

/** Account notifications (PRD §13): order, return and review updates, newest first; opening one marks it read. */
@Component({
  selector: 'app-account-notifications',
  imports: [DatePipe, AccountNav],
  template: `
    <div class="account-page">
      <header class="page-header heading-row">
        <div>
          <p class="eyebrow">My account</p>
          <h1>Notifications</h1>
          <p>Updates about your orders, returns and reviews. We will also email them once email is set up.</p>
        </div>
        @if (unread()) { <button class="btn btn-secondary btn-sm" type="button" [disabled]="busy()" (click)="markAll()">Mark all as read</button> }
      </header>
      <app-account-nav />
      @if (error()) { <p class="alert" role="alert">{{ error() }}</p> }
      @if (loading()) {
        <p class="hint" role="status">Loading…</p>
      } @else if (!items().length) {
        <p class="hint">You have no notifications.</p>
      } @else {
        <ul class="notification-list">
          @for (n of items(); track n.id) {
            <li class="panel" [class.unread]="!n.isRead">
              <button class="notification" type="button" (click)="open(n)">
                <span class="title">@if (!n.isRead) { <span class="badge badge-primary">New</span> } {{ n.title }}</span>
                @if (n.body) { <span class="body">{{ n.body }}</span> }
                <span class="hint">{{ n.createdAt | date: 'MMM d, y, h:mm a' : '+0800' }}</span>
              </button>
            </li>
          }
        </ul>
        @if (totalPages() > 1) {
          <nav class="pager" aria-label="Pagination">
            <button class="btn btn-secondary btn-sm" type="button" [disabled]="page() <= 1" (click)="load(page() - 1)">Newer</button>
            <span>Page {{ page() }} of {{ totalPages() }}</span>
            <button class="btn btn-secondary btn-sm" type="button" [disabled]="page() >= totalPages()" (click)="load(page() + 1)">Older</button>
          </nav>
        }
      }
    </div>
  `,
  styleUrl: './account.scss',
  styles: `
    .heading-row { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 12px; }
    .notification-list { margin: 0; padding: 0; list-style: none; display: grid; gap: 8px; }
    .notification { width: 100%; display: grid; gap: 4px; padding: 14px 16px; border: 0; color: var(--color-text); background: transparent;
      font: inherit; text-align: left; cursor: pointer; }
    .notification:hover .title { text-decoration: underline; text-underline-offset: 3px; }
    .unread { border-left: 3px solid var(--color-ink); }
    .title { font-weight: 600; color: var(--color-heading); font-size: 14px; }
    .body { font-size: 14px; overflow-wrap: anywhere; }
    .hint { font-size: 12px; }
    .pager { display: flex; align-items: center; justify-content: center; gap: 12px; margin-top: 16px; font-size: 13px; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountNotifications implements OnInit {
  private readonly notifications = inject(NotificationsService);
  private readonly router = inject(Router);

  readonly unread = this.notifications.unreadCount;
  readonly items = signal<AppNotification[]>([]);
  readonly page = signal(1);
  readonly totalCount = signal(0);
  readonly pageSize = signal(20);
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.totalCount() / this.pageSize())));
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');

  ngOnInit(): void {
    void this.load(1);
  }

  async load(page: number): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const result = await this.notifications.list(page);
      this.items.set(result.items);
      this.page.set(result.page);
      this.pageSize.set(result.pageSize);
      this.totalCount.set(result.totalCount);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load your notifications.'));
    } finally {
      this.loading.set(false);
    }
  }

  async open(n: AppNotification): Promise<void> {
    if (!n.isRead) {
      try {
        await this.notifications.markRead(n.id);
      } catch {
        // Opening the link matters more than the read mark; it is retried next time.
      }
    }
    if (n.link.startsWith('/') && !n.link.startsWith('//')) await this.router.navigateByUrl(n.link);
  }

  async markAll(): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      await this.notifications.markAllRead();
      this.items.update((items) => items.map((n) => ({ ...n, isRead: true })));
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to mark notifications as read.'));
    } finally {
      this.busy.set(false);
    }
  }
}
