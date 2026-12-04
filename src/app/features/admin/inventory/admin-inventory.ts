import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { mediaUrl } from '../../../core/catalog/catalog.models';
import { apiErrorMessage } from '../../../core/http/api-error';
import {
  InventoryItem,
  STOCK_STATUS_LABELS,
  StockStatus,
  StockStatuses,
  stockBadgeClass,
  Warehouse,
} from '../../../core/inventory/inventory.models';
import { InventoryService } from '../../../core/inventory/inventory.service';

const PAGE_SIZE = 25;

/** Stock per variant (INVENTORY_VIEW): search, filter by status and warehouse, open a variant to adjust or transfer. */
@Component({
  selector: 'app-admin-inventory',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './admin-inventory.html',
  styleUrl: './admin-inventory.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminInventory implements OnInit {
  private readonly inventory = inject(InventoryService);
  private readonly route = inject(ActivatedRoute);

  readonly statuses = StockStatuses;
  readonly statusLabels = STOCK_STATUS_LABELS;
  readonly badgeClass = stockBadgeClass;
  readonly mediaUrl = mediaUrl;
  readonly items = signal<InventoryItem[]>([]);
  readonly warehouses = signal<Warehouse[]>([]);
  readonly page = signal(1);
  readonly totalCount = signal(0);
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.totalCount() / PAGE_SIZE)));
  readonly loading = signal(false);
  readonly error = signal('');

  readonly filters = new FormGroup({
    search: new FormControl('', { nonNullable: true }),
    status: new FormControl<StockStatus | ''>('', { nonNullable: true }),
    warehouseId: new FormControl('', { nonNullable: true }),
  });

  async ngOnInit(): Promise<void> {
    const status = this.route.snapshot.queryParamMap.get('status');
    if (status && (StockStatuses as readonly string[]).includes(status)) this.filters.controls.status.setValue(status as StockStatus);
    void this.load(1);
    try {
      this.warehouses.set(await firstValueFrom(this.inventory.warehouses()));
    } catch {
      this.warehouses.set([]); // the filter is optional; the list still works
    }
  }

  async load(page: number): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const result = await firstValueFrom(this.inventory.list(page, PAGE_SIZE, this.filters.getRawValue()));
      this.items.set(result.items);
      this.totalCount.set(result.totalCount);
      this.page.set(result.page);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load stock.', { 403: 'You do not have access to inventory.' }));
    } finally {
      this.loading.set(false);
    }
  }
}
