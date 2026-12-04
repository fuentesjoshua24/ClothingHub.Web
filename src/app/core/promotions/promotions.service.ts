import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { PagedResult } from '../auth/auth.models';
import { CreateReturn, RefundMethod, ReturnItemCondition, ReturnStatus, ReturnSummary } from '../checkout/checkout.models';
import { AdminReturn, AdminReturnListItem, Coupon, SaveCoupon } from './promotions.models';

/** Coupons (PROMOTION_*) in the back office. */
@Injectable({ providedIn: 'root' })
export class CouponsService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl.replace(/\/$/, '')}/api/admin/coupons`;

  list() {
    return this.http.get<Coupon[]>(this.base);
  }

  save(request: SaveCoupon, id?: string) {
    return id ? this.http.put<Coupon>(`${this.base}/${id}`, request) : this.http.post<Coupon>(this.base, request);
  }

  delete(id: string) {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
}

/** Return requests: customers create and list theirs; staff decide, inspect and refund (each with its permission). */
@Injectable({ providedIn: 'root' })
export class ReturnsService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl.replace(/\/$/, '');

  request(orderNumber: string, request: CreateReturn, guestToken: string | null) {
    const headers = guestToken ? new HttpHeaders({ 'X-Order-Token': guestToken }) : undefined;
    return this.http.post<ReturnSummary>(`${this.api}/api/orders/${encodeURIComponent(orderNumber)}/returns`, request, { headers });
  }

  mine() {
    return this.http.get<ReturnSummary[]>(`${this.api}/api/account/returns`);
  }

  list(page: number, pageSize: number, search: string, status: ReturnStatus | '') {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (search.trim()) params = params.set('search', search.trim());
    if (status) params = params.set('status', status);
    return this.http.get<PagedResult<AdminReturnListItem>>(`${this.api}/api/admin/returns`, { params });
  }

  get(number: string) {
    return this.http.get<AdminReturn>(`${this.api}/api/admin/returns/${encodeURIComponent(number)}`);
  }

  decide(number: string, approve: boolean, note: string | null) {
    return this.http.post<AdminReturn>(`${this.api}/api/admin/returns/${encodeURIComponent(number)}/decision`, { approve, note });
  }

  inspect(number: string, items: { returnItemId: string; condition: ReturnItemCondition }[]) {
    return this.http.post<AdminReturn>(`${this.api}/api/admin/returns/${encodeURIComponent(number)}/inspection`, { items });
  }

  refund(number: string, method: RefundMethod, reference: string | null) {
    return this.http.post<AdminReturn>(`${this.api}/api/admin/returns/${encodeURIComponent(number)}/refund`, { method, reference });
  }
}
