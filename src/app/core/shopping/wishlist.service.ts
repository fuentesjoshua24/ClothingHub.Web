import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { WishlistItem } from './shopping.models';

/** Saved products for the signed-in customer (PRD §6.6). Guests are sent to sign in instead. */
@Injectable({ providedIn: 'root' })
export class WishlistService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl.replace(/\/$/, '')}/api/account/wishlist`;

  readonly items = signal<WishlistItem[]>([]);
  readonly ids = computed(() => new Set(this.items().map((i) => i.productId)));

  load(): Promise<WishlistItem[]> {
    return this.apply(this.http.get<WishlistItem[]>(this.base));
  }

  add(productId: string): Promise<WishlistItem[]> {
    return this.apply(this.http.post<WishlistItem[]>(this.base, { productId }));
  }

  remove(productId: string): Promise<WishlistItem[]> {
    return this.apply(this.http.delete<WishlistItem[]>(`${this.base}/${productId}`));
  }

  /** Forget the list (sign-out). */
  clear(): void {
    this.items.set([]);
  }

  private async apply(request: Observable<WishlistItem[]>): Promise<WishlistItem[]> {
    const items = await firstValueFrom(request);
    this.items.set(items);
    return items;
  }
}
