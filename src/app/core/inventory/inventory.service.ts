import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { PagedResult } from '../auth/auth.models';
import {
  InventoryItem,
  InventorySummary,
  SaveWarehouse,
  StockAdjustment,
  StockStatus,
  StockTransfer,
  VariantStock,
  Warehouse,
} from './inventory.models';

export interface InventoryFilter {
  search?: string;
  status?: StockStatus | '';
  warehouseId?: string;
}

/**
 * Back-office stock endpoints (PRD §5). Reading needs INVENTORY_VIEW, adjustments and warehouse changes
 * INVENTORY_ADJUST, transfers INVENTORY_TRANSFER.
 */
@Injectable({ providedIn: 'root' })
export class InventoryService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl.replace(/\/$/, '')}/api/admin/inventory`;

  list(page: number, pageSize: number, filter: InventoryFilter = {}) {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (filter.search?.trim()) params = params.set('search', filter.search.trim());
    if (filter.status) params = params.set('status', filter.status);
    if (filter.warehouseId) params = params.set('warehouseId', filter.warehouseId);
    return this.http.get<PagedResult<InventoryItem>>(this.base, { params });
  }

  summary() {
    return this.http.get<InventorySummary>(`${this.base}/summary`);
  }

  variant(variantId: string) {
    return this.http.get<VariantStock>(`${this.base}/variants/${variantId}`);
  }

  adjust(request: StockAdjustment) {
    return this.http.post<VariantStock>(`${this.base}/adjustments`, request);
  }

  transfer(request: StockTransfer) {
    return this.http.post<VariantStock>(`${this.base}/transfers`, request);
  }

  warehouses() {
    return this.http.get<Warehouse[]>(`${this.base}/warehouses`);
  }

  saveWarehouse(request: SaveWarehouse, id?: string) {
    return id
      ? this.http.put<Warehouse>(`${this.base}/warehouses/${id}`, request)
      : this.http.post<Warehouse>(`${this.base}/warehouses`, request);
  }
}
