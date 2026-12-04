import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import {
  filterToParams, StoreCategory, StoreCollection, StoreContent, StoreFilter, StoreHome, StorePage, StoreProduct, StoreProductList,
} from './store.models';

/** Public storefront API (anonymous, read-only). */
@Injectable({ providedIn: 'root' })
export class StoreService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl.replace(/\/$/, '')}/api/store`;

  home() {
    return this.http.get<StoreHome>(`${this.base}/home`);
  }

  categories() {
    return this.http.get<StoreCategory[]>(`${this.base}/categories`);
  }

  products(filter: StoreFilter, page: number, category?: string) {
    let params = new HttpParams().set('page', page).set('pageSize', 24);
    if (category) params = params.set('category', category);
    for (const [key, value] of Object.entries(filterToParams(filter))) params = params.set(key, value);
    return this.http.get<StoreProductList>(`${this.base}/products`, { params });
  }

  product(slug: string) {
    return this.http.get<StoreProduct>(`${this.base}/products/${encodeURIComponent(slug)}`);
  }

  /** Announcement bar and footer page links. */
  content() {
    return this.http.get<StoreContent>(`${this.base}/content`);
  }

  collection(slug: string) {
    return this.http.get<StoreCollection>(`${this.base}/collections/${encodeURIComponent(slug)}`);
  }

  page(slug: string) {
    return this.http.get<StorePage>(`${this.base}/pages/${encodeURIComponent(slug)}`);
  }
}
