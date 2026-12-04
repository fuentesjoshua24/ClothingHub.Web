import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { Permissions } from '../../../core/auth/permissions';
import { mediaUrl } from '../../../core/catalog/catalog.models';
import { apiErrorMessage } from '../../../core/http/api-error';
import {
  ADJUSTMENT_LABELS,
  MAX_QUANTITY,
  REASON_MAX_LENGTH,
  signed,
  STOCK_STATUS_LABELS,
  StockAdjustmentKind,
  stockBadgeClass,
  TRANSACTION_LABELS,
  VariantStock,
} from '../../../core/inventory/inventory.models';
import { InventoryService } from '../../../core/inventory/inventory.service';

const KIND_HINTS: Record<StockAdjustmentKind, string> = {
  Receive: 'Adds the quantity to on-hand stock.',
  Remove: 'Takes the quantity out (samples, write-offs). Reserved stock cannot be removed.',
  Damage: 'Writes off damaged or lost units.',
  Count: 'Sets on-hand stock to what you counted. It cannot go below what is reserved.',
};

/** One variant's stock (INVENTORY_VIEW): levels per warehouse, movement history, adjustments and transfers. */
@Component({
  selector: 'app-variant-stock',
  imports: [DatePipe, ReactiveFormsModule, RouterLink],
  templateUrl: './variant-stock.html',
  styleUrl: './variant-stock.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VariantStockPage implements OnInit {
  private readonly inventory = inject(InventoryService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);


  readonly kinds = Object.keys(ADJUSTMENT_LABELS) as StockAdjustmentKind[];
  readonly kindLabels = ADJUSTMENT_LABELS;
  readonly statusLabels = STOCK_STATUS_LABELS;
  readonly transactionLabels = TRANSACTION_LABELS;
  readonly badgeClass = stockBadgeClass;
  readonly signed = signed;
  readonly mediaUrl = mediaUrl;
  readonly reasonMax = REASON_MAX_LENGTH;

  readonly stock = signal<VariantStock | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly formError = signal('');
  readonly message = signal('');

  private readonly permissions = computed(() => {
    this.auth.currentUser();
    return {
      adjust: this.auth.hasPermission(Permissions.InventoryAdjust),
      transfer: this.auth.hasPermission(Permissions.InventoryTransfer),
      products: this.auth.hasPermission(Permissions.ProductView),
    };
  });
  readonly canAdjust = computed(() => this.permissions().adjust);
  readonly canViewProduct = computed(() => this.permissions().products);
  readonly activeLevels = computed(() => (this.stock()?.levels ?? []).filter((l) => l.warehouseActive));
  readonly canTransfer = computed(() => this.permissions().transfer && this.activeLevels().length > 1);
  readonly transferSources = computed(() => (this.stock()?.levels ?? []).filter((l) => l.available > 0));

  readonly adjustForm = new FormGroup({
    kind: new FormControl<StockAdjustmentKind>('Receive', { nonNullable: true }),
    warehouseId: new FormControl('', { nonNullable: true }),
    quantity: new FormControl<number | null>(null),
    reason: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(REASON_MAX_LENGTH)] }),
  });

  readonly transferForm = new FormGroup({
    fromWarehouseId: new FormControl('', { nonNullable: true }),
    toWarehouseId: new FormControl('', { nonNullable: true }),
    quantity: new FormControl<number | null>(null),
    reason: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(REASON_MAX_LENGTH)] }),
  });

  readonly kind = toSignal(this.adjustForm.controls.kind.valueChanges, { initialValue: this.adjustForm.controls.kind.value });
  readonly kindHint = computed(() => KIND_HINTS[this.kind()]);


  async ngOnInit(): Promise<void> {
    try {
      this.apply(await firstValueFrom(this.inventory.variant(this.route.snapshot.paramMap.get('id') ?? '')));
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load stock.', { 404: 'This variant does not exist.' }));
    } finally {
      this.loading.set(false);
    }
  }

  async adjust(): Promise<void> {
    const stock = this.stock();
    if (!stock) return;
    const { kind, warehouseId, quantity, reason } = this.adjustForm.getRawValue();
    const problem = quantityError(quantity, kind === 'Count' ? 0 : 1) || reasonError(reason);
    if (problem) {
      this.formError.set(problem);
      return;
    }
    await this.run(
      () => this.inventory.adjust({ variantId: stock.item.variantId, warehouseId: warehouseId || null, kind, quantity: quantity!, reason: reason.trim() }),
      `${ADJUSTMENT_LABELS[kind]}: saved.`,
      () => this.adjustForm.reset({ kind, warehouseId, quantity: null, reason: '' }),
    );
  }

  async transfer(): Promise<void> {
    const stock = this.stock();
    if (!stock) return;
    const { fromWarehouseId, toWarehouseId, quantity, reason } = this.transferForm.getRawValue();
    const problem =
      (!fromWarehouseId || !toWarehouseId ? 'Choose both warehouses.' : '') ||
      (fromWarehouseId === toWarehouseId ? 'Choose two different warehouses.' : '') ||
      quantityError(quantity, 1) ||
      reasonError(reason);
    if (problem) {
      this.formError.set(problem);
      return;
    }
    await this.run(
      () => this.inventory.transfer({ variantId: stock.item.variantId, fromWarehouseId, toWarehouseId, quantity: quantity!, reason: reason.trim() }),
      `Moved ${quantity} unit${quantity === 1 ? '' : 's'}.`,
      () => this.transferForm.reset({ fromWarehouseId: '', toWarehouseId: '', quantity: null, reason: '' }),
    );
  }

  private async run(call: () => ReturnType<InventoryService['adjust']>, message: string, after: () => void): Promise<void> {
    this.busy.set(true);
    this.formError.set('');
    this.message.set('');
    try {
      this.apply(await firstValueFrom(call()));
      after();
      this.message.set(message);
    } catch (error: unknown) {
      this.formError.set(apiErrorMessage(error, 'Unable to change stock.'));
    } finally {
      this.busy.set(false);
    }
  }

  private apply(stock: VariantStock): void {
    this.stock.set(stock);
  }
}

/** Mirrors the API: whole numbers, at most 100,000. */
export function quantityError(quantity: number | null, min: number): string {
  if (quantity === null || !Number.isInteger(quantity) || quantity < min || quantity > MAX_QUANTITY)
    return `Enter a whole number from ${min} to ${MAX_QUANTITY.toLocaleString('en-PH')}.`;
  return '';
}

function reasonError(reason: string): string {
  if (!reason.trim()) return 'Give a reason; it is kept in the stock history.';
  if (reason.length > REASON_MAX_LENGTH) return `The reason can be at most ${REASON_MAX_LENGTH} characters.`;
  return '';
}
