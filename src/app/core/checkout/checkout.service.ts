import { HttpClient, HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { CheckoutQuote, Order, PlaceOrder, PlacedOrder, SaveShippingRate, ShippingRate } from './checkout.models';

/** Checkout, order confirmation and (back office) shipping rates. */
@Injectable({ providedIn: 'root' })
export class CheckoutService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl.replace(/\/$/, '');

  quote(region: string | null, shippingRateId: string | null) {
    return this.http.post<CheckoutQuote>(`${this.api}/api/checkout/quote`, { region, shippingRateId });
  }

  place(request: PlaceOrder) {
    return this.http.post<PlacedOrder>(`${this.api}/api/orders`, request);
  }

  /** Customers see their own orders; guests send the link token in a header. */
  order(number: string, guestToken: string | null) {
    const headers = guestToken ? new HttpHeaders({ 'X-Order-Token': guestToken }) : undefined;
    return this.http.get<Order>(`${this.api}/api/orders/${encodeURIComponent(number)}`, { headers });
  }

  shippingRates() {
    return this.http.get<ShippingRate[]>(`${this.api}/api/admin/shipping-rates`);
  }

  saveShippingRate(request: SaveShippingRate, id?: string) {
    return id
      ? this.http.put<ShippingRate>(`${this.api}/api/admin/shipping-rates/${id}`, request)
      : this.http.post<ShippingRate>(`${this.api}/api/admin/shipping-rates`, request);
  }

  deleteShippingRate(id: string) {
    return this.http.delete<void>(`${this.api}/api/admin/shipping-rates/${id}`);
  }
}
