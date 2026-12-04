import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PagedResult } from '../auth/auth.models';
import {
  AdminReview, Banner, CmsPage, Collection, MyReview, NotificationPage, ProductReviews, ReviewSort, ReviewStatus, SaveBanner,
  SaveCmsPage, SaveCollection, Subscriber, SubscriberStatus, WriteReview,
} from './engagement.models';

const api = () => environment.apiUrl.replace(/\/$/, '');

/** Product reviews (PRD §9): store reads, the customer's own reviews, helpful votes and moderation (REVIEW_MODERATE). */
@Injectable({ providedIn: 'root' })
export class ReviewsService {
  private readonly http = inject(HttpClient);

  forProduct(slug: string, page: number, sort: ReviewSort) {
    let params = new HttpParams().set('page', page).set('pageSize', 10);
    if (sort !== 'newest') params = params.set('sort', sort);
    return this.http.get<ProductReviews>(`${api()}/api/store/products/${encodeURIComponent(slug)}/reviews`, { params });
  }

  write(request: WriteReview) {
    return this.http.post<MyReview>(`${api()}/api/account/reviews`, request);
  }

  mine() {
    return this.http.get<MyReview[]>(`${api()}/api/account/reviews`);
  }

  deleteMine(id: string) {
    return this.http.delete<void>(`${api()}/api/account/reviews/${id}`);
  }

  helpful(id: string) {
    return this.http.post<{ helpfulCount: number }>(`${api()}/api/reviews/${id}/helpful`, null);
  }

  list(page: number, pageSize: number, filter: { status: ReviewStatus | ''; rating: number | null; search: string }) {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (filter.status) params = params.set('status', filter.status);
    if (filter.rating) params = params.set('rating', filter.rating);
    if (filter.search.trim()) params = params.set('search', filter.search.trim());
    return this.http.get<PagedResult<AdminReview>>(`${api()}/api/admin/reviews`, { params });
  }

  moderate(id: string, status: ReviewStatus, note: string | null) {
    return this.http.post<AdminReview>(`${api()}/api/admin/reviews/${id}/moderate`, { status, note });
  }

  reply(id: string, reply: string) {
    return this.http.put<AdminReview>(`${api()}/api/admin/reviews/${id}/reply`, { reply });
  }
}

/** Banners, collections and pages in the back office (CONTENT_MANAGE). */
@Injectable({ providedIn: 'root' })
export class ContentAdminService {
  private readonly http = inject(HttpClient);
  private readonly base = `${api()}/api/admin/content`;

  banners() {
    return this.http.get<Banner[]>(`${this.base}/banners`);
  }

  saveBanner(request: SaveBanner, id?: string) {
    return id ? this.http.put<Banner>(`${this.base}/banners/${id}`, request) : this.http.post<Banner>(`${this.base}/banners`, request);
  }

  uploadBannerImage(id: string, file: File) {
    const form = new FormData();
    form.append('file', file);
    return this.http.post<Banner>(`${this.base}/banners/${id}/image`, form);
  }

  deleteBanner(id: string) {
    return this.http.delete<void>(`${this.base}/banners/${id}`);
  }

  collections() {
    return this.http.get<Collection[]>(`${this.base}/collections`);
  }

  saveCollection(request: SaveCollection, id?: string) {
    return id
      ? this.http.put<Collection>(`${this.base}/collections/${id}`, request)
      : this.http.post<Collection>(`${this.base}/collections`, request);
  }

  deleteCollection(id: string) {
    return this.http.delete<void>(`${this.base}/collections/${id}`);
  }

  pages() {
    return this.http.get<CmsPage[]>(`${this.base}/pages`);
  }

  savePage(request: SaveCmsPage, id?: string) {
    return id ? this.http.put<CmsPage>(`${this.base}/pages/${id}`, request) : this.http.post<CmsPage>(`${this.base}/pages`, request);
  }

  deletePage(id: string) {
    return this.http.delete<void>(`${this.base}/pages/${id}`);
  }
}

/** Newsletter sign-up (anonymous) and the subscriber list (PROMOTION_VIEW; export and unsubscribe: PROMOTION_MANAGE). */
@Injectable({ providedIn: 'root' })
export class NewsletterService {
  private readonly http = inject(HttpClient);

  subscribe(email: string, consent: boolean) {
    return this.http.post<void>(`${api()}/api/newsletter/subscribe`, { email, consent });
  }

  unsubscribe(token: string) {
    return this.http.post<void>(`${api()}/api/newsletter/unsubscribe`, { token });
  }

  list(page: number, pageSize: number, search: string, status: SubscriberStatus | '') {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (search.trim()) params = params.set('search', search.trim());
    if (status) params = params.set('status', status);
    return this.http.get<PagedResult<Subscriber>>(`${api()}/api/admin/newsletter`, { params });
  }

  exportCsv() {
    return this.http.get(`${api()}/api/admin/newsletter/export`, { responseType: 'blob' });
  }

  unsubscribeByStaff(id: string) {
    return this.http.post<void>(`${api()}/api/admin/newsletter/${id}/unsubscribe`, null);
  }
}

/**
 * Account notifications (PRD §13). The unread count is shared by the header and the notifications page; it is
 * refreshed when the signed-in user changes and after the page marks notifications read (no polling).
 */
@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly http = inject(HttpClient);
  private readonly base = `${api()}/api/account/notifications`;

  readonly unreadCount = signal(0);

  async refreshCount(): Promise<void> {
    this.unreadCount.set((await firstValueFrom(this.http.get<{ unreadCount: number }>(`${this.base}/unread-count`))).unreadCount);
  }

  clear(): void {
    this.unreadCount.set(0);
  }

  async list(page: number): Promise<NotificationPage> {
    const result = await firstValueFrom(this.http.get<NotificationPage>(this.base, { params: new HttpParams().set('page', page) }));
    this.unreadCount.set(result.unreadCount);
    return result;
  }

  async markRead(id: string): Promise<void> {
    await firstValueFrom(this.http.post<void>(`${this.base}/${id}/read`, null));
    this.unreadCount.update((n) => Math.max(0, n - 1));
  }

  async markAllRead(): Promise<void> {
    await firstValueFrom(this.http.post<void>(`${this.base}/read-all`, null));
    this.unreadCount.set(0);
  }
}
