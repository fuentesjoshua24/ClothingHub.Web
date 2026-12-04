import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { Permissions } from '../../../core/auth/permissions';
import {
  Color,
  formatPeso,
  MAX_PRICE,
  ProductDetail,
  Size,
  SKU_PATTERN,
  Variant,
} from '../../../core/catalog/catalog.models';
import { CatalogService } from '../../../core/catalog/catalog.service';
import { apiErrorMessage } from '../../../core/http/api-error';

interface VariantDraft {
  sku: string;
  price: string;
  isActive: boolean;
  /** Low-stock threshold override; empty = store default. */
  lowStock: string;
}

/**
 * Variants of a product (PRD §3.4): generate colour × size combinations (existing ones are skipped) and edit each
 * variant's SKU, price override, active flag and low-stock threshold, and see its stock (changed on the Inventory page).
 */
@Component({
  selector: 'app-product-variants',
  imports: [NgTemplateOutlet, RouterLink],
  templateUrl: './product-variants.html',
  styleUrl: '../catalog/catalog-panels.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductVariants {
  private readonly catalog = inject(CatalogService);
  private readonly auth = inject(AuthService);

  readonly canViewStock = computed(() => {
    this.auth.currentUser();
    return this.auth.hasPermission(Permissions.InventoryView);
  });

  readonly product = input.required<ProductDetail>();
  readonly colors = input.required<Color[]>();
  readonly sizes = input.required<Size[]>();
  readonly canEdit = input(false);
  readonly changed = output<ProductDetail>();

  readonly formatPeso = formatPeso;
  readonly selectedColors = signal<ReadonlySet<string>>(new Set());
  readonly selectedSizes = signal<ReadonlySet<string>>(new Set());
  readonly drafts = signal<Record<string, VariantDraft>>({});
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');

  readonly newCombinations = computed(() => {
    const existing = new Set(this.product().variants.map((v) => `${v.colorId}|${v.sizeId}`));
    let count = 0;
    for (const color of this.selectedColors()) for (const size of this.selectedSizes()) if (!existing.has(`${color}|${size}`)) count++;
    return count;
  });

  toggle(set: 'colors' | 'sizes', id: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const target = set === 'colors' ? this.selectedColors : this.selectedSizes;
    target.update((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async generate(): Promise<void> {
    if (this.newCombinations() === 0) return;
    await this.run(
      () => this.catalog.generateVariants(this.product().id, [...this.selectedColors()], [...this.selectedSizes()]),
      `${this.newCombinations()} variant(s) added.`,
      () => {
        this.selectedColors.set(new Set());
        this.selectedSizes.set(new Set());
      },
    );
  }

  draft(variant: Variant): VariantDraft {
    return (
      this.drafts()[variant.id] ?? {
        sku: variant.sku,
        price: variant.priceOverride === null ? '' : String(variant.priceOverride),
        isActive: variant.isActive,
        lowStock: variant.lowStockThreshold === null ? '' : String(variant.lowStockThreshold),
      }
    );
  }

  edit(variant: Variant, field: keyof VariantDraft, event: Event): void {
    const input = event.target as HTMLInputElement;
    const value = field === 'isActive' ? input.checked : input.value;
    this.drafts.update((drafts) => ({ ...drafts, [variant.id]: { ...this.draft(variant), [field]: value } }));
  }

  isDirty(variant: Variant): boolean {
    const draft = this.drafts()[variant.id];
    if (!draft) return false;
    const price = draft.price.trim() === '' ? null : Number(draft.price);
    const lowStock = draft.lowStock.trim() === '' ? null : Number(draft.lowStock);
    return (
      draft.sku !== variant.sku ||
      price !== variant.priceOverride ||
      draft.isActive !== variant.isActive ||
      lowStock !== variant.lowStockThreshold
    );
  }

  /** Client-side checks mirror the API (which stays authoritative). */
  draftError(variant: Variant): string {
    const draft = this.draft(variant);
    if (!SKU_PATTERN.test(draft.sku.trim())) return 'SKU: letters, numbers and hyphens only.';
    if (draft.price.trim() !== '') {
      const price = Number(draft.price);
      if (!Number.isFinite(price) || price <= 0 || price > MAX_PRICE || Math.round(price * 100) !== price * 100)
        return 'Price: more than ₱0, at most 2 decimals.';
    }
    if (draft.lowStock.trim() !== '') {
      const low = Number(draft.lowStock);
      if (!Number.isInteger(low) || low < 0 || low > 100_000) return 'Low-stock alert: a whole number from 0 to 100,000.';
    }
    return '';
  }

  async save(variant: Variant): Promise<void> {
    if (this.draftError(variant)) return;
    const draft = this.draft(variant);
    await this.run(
      () =>
        this.catalog.updateVariant(this.product().id, variant.id, {
          sku: draft.sku.trim().toUpperCase(),
          barcode: variant.barcode,
          priceOverride: draft.price.trim() === '' ? null : Number(draft.price),
          isActive: draft.isActive,
          lowStockThreshold: draft.lowStock.trim() === '' ? null : Number(draft.lowStock),
        }),
      `Variant ${draft.sku.trim().toUpperCase()} saved.`,
      () => this.drafts.update(({ [variant.id]: _, ...rest }) => rest),
    );
  }

  async remove(variant: Variant): Promise<void> {
    if (!globalThis.confirm?.(`Delete variant ${variant.sku}?`)) return;
    await this.run(() => this.catalog.deleteVariant(this.product().id, variant.id), `Variant ${variant.sku} deleted.`);
  }

  private async run(call: () => ReturnType<CatalogService['product']>, message: string, after?: () => void): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      const updated = await firstValueFrom(call());
      after?.();
      this.message.set(message);
      this.changed.emit(updated);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to update variants.'));
    } finally {
      this.busy.set(false);
    }
  }
}
