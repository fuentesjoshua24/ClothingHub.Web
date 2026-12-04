import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Cart, CartLineIssue, EMPTY_CART } from './shopping.models';

export interface CartNotice {
  issue: CartLineIssue;
  message: string;
}

/**
 * The shopping bag (PRD §6.4). The cart lives on the server (guest cookie or customer account); this service keeps
 * the last response so the header badge and pages share it. Every change returns the re-priced cart from the API.
 *
 * The API reports a lowered quantity or a price change once (on the read that finds it). Whichever request saw it
 * (the header or the bag page), the notice is kept here until the customer changes or removes that line.
 */
@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl.replace(/\/$/, '')}/api/cart`;
  private pendingLoad: Promise<Cart> | null = null;

  readonly cart = signal<Cart>(EMPTY_CART);
  readonly loaded = signal(false);
  readonly count = computed(() => this.cart().itemCount);
  /** Line id → the last one-time notice for it. */
  readonly notices = signal<Record<string, CartNotice>>({});

  /** Reloads the cart (also merges a guest cart after sign-in). Parallel calls share one request. */
  load(): Promise<Cart> {
    this.pendingLoad ??= this.apply(this.http.get<Cart>(this.base)).finally(() => (this.pendingLoad = null));
    return this.pendingLoad;
  }

  add(variantId: string, quantity: number): Promise<Cart> {
    return this.apply(this.http.post<Cart>(`${this.base}/items`, { variantId, quantity }));
  }

  update(itemId: string, quantity: number): Promise<Cart> {
    this.dismiss(itemId);
    return this.apply(this.http.patch<Cart>(`${this.base}/items/${itemId}`, { quantity }));
  }

  applyCoupon(code: string): Promise<Cart> {
    return this.apply(this.http.post<Cart>(`${this.base}/coupon`, { code }));
  }

  removeCoupon(): Promise<Cart> {
    return this.apply(this.http.delete<Cart>(`${this.base}/coupon`));
  }

  remove(itemId: string): Promise<Cart> {
    this.dismiss(itemId);
    return this.apply(this.http.delete<Cart>(`${this.base}/items/${itemId}`));
  }

  /** The notice for a line: the current one from the API, or the one remembered from an earlier read. */
  notice(lineId: string): CartNotice | null {
    const line = this.cart().lines.find((l) => l.id === lineId);
    if (line?.issue && line.message) return { issue: line.issue, message: line.message };
    return this.notices()[lineId] ?? null;
  }

  private dismiss(lineId: string): void {
    this.notices.update(({ [lineId]: _, ...rest }) => rest);
  }

  private async apply(request: Observable<Cart>): Promise<Cart> {
    const cart = await firstValueFrom(request);
    this.cart.set(cart);
    this.loaded.set(true);
    this.notices.update((previous) => {
      const next: Record<string, CartNotice> = {};
      for (const line of cart.lines) {
        // Sold out / unavailable are reported on every read, so only the one-time notices are remembered.
        const oneTime = line.issue === 'PriceChanged' || line.issue === 'QuantityReduced';
        if (oneTime && line.message) next[line.id] = { issue: line.issue!, message: line.message };
        else if (!line.issue && previous[line.id]) next[line.id] = previous[line.id];
      }
      return next;
    });
    return cart;
  }
}
