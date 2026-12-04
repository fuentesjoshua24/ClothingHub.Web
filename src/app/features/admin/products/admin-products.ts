import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { Permissions } from '../../../core/auth/permissions';
import {
  categoryOptions,
  formatPeso,
  mediaUrl,
  ProductListItem,
  ProductStatus,
  ProductStatuses,
} from '../../../core/catalog/catalog.models';
import { CatalogService } from '../../../core/catalog/catalog.service';
import { apiErrorMessage } from '../../../core/http/api-error';

const PAGE_SIZE = 20;

/** Product list (PRODUCT_VIEW) with search by name, code or SKU, and filters by category and status. */
@Component({
  selector: 'app-admin-products',
  imports: [DatePipe, ReactiveFormsModule, RouterLink],
  templateUrl: './admin-products.html',
  styleUrl: './admin-products.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminProducts implements OnInit {
  private readonly catalog = inject(CatalogService);
  private readonly auth = inject(AuthService);

  readonly statuses = ProductStatuses;
  readonly formatPeso = formatPeso;
  readonly mediaUrl = mediaUrl;
  readonly products = signal<ProductListItem[]>([]);
  readonly categories = signal<{ id: string; label: string }[]>([]);
  readonly page = signal(1);
  readonly totalCount = signal(0);
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.totalCount() / PAGE_SIZE)));
  readonly loading = signal(false);
  readonly error = signal('');
  readonly canCreate = computed(() => {
    this.auth.currentUser();
    return this.auth.hasPermission(Permissions.ProductCreate);
  });

  readonly filters = new FormGroup({
    search: new FormControl('', { nonNullable: true }),
    categoryId: new FormControl('', { nonNullable: true }),
    status: new FormControl<ProductStatus | ''>('', { nonNullable: true }),
  });

  async ngOnInit(): Promise<void> {
    void this.load(1);
    try {
      this.categories.set(categoryOptions(await firstValueFrom(this.catalog.categories())));
    } catch {
      this.categories.set([]); // the filter is optional; the list still works
    }
  }

  async load(page: number): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const result = await firstValueFrom(this.catalog.products(page, PAGE_SIZE, this.filters.getRawValue()));
      this.products.set(result.items);
      this.totalCount.set(result.totalCount);
      this.page.set(result.page);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load products.', { 403: 'You do not have access to products.' }));
    } finally {
      this.loading.set(false);
    }
  }

  statusClass(status: ProductStatus): string {
    return status === 'Active' ? 'badge-success' : status === 'Archived' ? 'badge-danger' : status === 'Inactive' ? 'badge-warning' : '';
  }
}
