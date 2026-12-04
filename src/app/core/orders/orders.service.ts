import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { AccountStatus, PagedResult } from '../auth/auth.models';
import { CustomerOrderListItem, Order, OrderStatus } from '../checkout/checkout.models';
import { AdminOrder, AdminOrderListItem, CustomerDetail, CustomerListItem, OrderFilter, ShipOrder, UpdateCustomer } from './orders.models';

function filterParams(filter: OrderFilter, params = new HttpParams()): HttpParams {
  if (filter.search?.trim()) params = params.set('search', filter.search.trim());
  if (filter.status) params = params.set('status', filter.status);
  if (filter.paymentStatus) params = params.set('paymentStatus', filter.paymentStatus);
  if (filter.from) params = params.set('from', filter.from);
  if (filter.to) params = params.set('to', filter.to);
  return params;
}

/** Back-office orders (ORDER_* permissions) and the customer's own order history and cancellation. */
@Injectable({ providedIn: 'root' })
export class OrdersService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl.replace(/\/$/, '');

  list(page: number, pageSize: number, filter: OrderFilter = {}) {
    const params = filterParams(filter).set('page', page).set('pageSize', pageSize);
    return this.http.get<PagedResult<AdminOrderListItem>>(`${this.api}/api/admin/orders`, { params });
  }

  /** The filtered orders as a CSV file. */
  export(filter: OrderFilter = {}) {
    return this.http.get(`${this.api}/api/admin/orders/export`, { params: filterParams(filter), responseType: 'blob' });
  }

  get(number: string) {
    return this.http.get<AdminOrder>(`${this.api}/api/admin/orders/${encodeURIComponent(number)}`);
  }

  changeStatus(number: string, status: OrderStatus, note: string | null) {
    return this.http.post<AdminOrder>(`${this.api}/api/admin/orders/${encodeURIComponent(number)}/status`, { status, note });
  }

  ship(number: string, request: ShipOrder) {
    return this.http.post<AdminOrder>(`${this.api}/api/admin/orders/${encodeURIComponent(number)}/ship`, request);
  }

  cancel(number: string, reason: string) {
    return this.http.post<AdminOrder>(`${this.api}/api/admin/orders/${encodeURIComponent(number)}/cancel`, { reason });
  }

  myOrders(page: number) {
    return this.http.get<PagedResult<CustomerOrderListItem>>(`${this.api}/api/account/orders`, { params: { page } });
  }

  /** Customers cancel their own order; guests send the order link token. */
  cancelMine(number: string, guestToken: string | null) {
    const headers = guestToken ? new HttpHeaders({ 'X-Order-Token': guestToken }) : undefined;
    return this.http.post<Order>(`${this.api}/api/orders/${encodeURIComponent(number)}/cancel`, {}, { headers });
  }
}

/** Customers in the back office (CUSTOMER_* permissions). */
@Injectable({ providedIn: 'root' })
export class CustomersService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl.replace(/\/$/, '')}/api/admin/customers`;

  list(page: number, pageSize: number, search: string, status: AccountStatus | '') {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (search.trim()) params = params.set('search', search.trim());
    if (status) params = params.set('status', status);
    return this.http.get<PagedResult<CustomerListItem>>(this.base, { params });
  }

  get(id: string) {
    return this.http.get<CustomerDetail>(`${this.base}/${id}`);
  }

  update(id: string, request: UpdateCustomer) {
    return this.http.put<CustomerDetail>(`${this.base}/${id}`, request);
  }

  addNote(id: string, text: string) {
    return this.http.post<CustomerDetail>(`${this.base}/${id}/notes`, { text });
  }

  /** `suspendedUntil` (ISO, UTC) is required for Suspended and must be omitted otherwise. */
  setStatus(id: string, status: AccountStatus, suspendedUntil: string | null) {
    return this.http.patch<CustomerDetail>(`${this.base}/${id}/status`, { status, suspendedUntil });
  }
}
