import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { Permissions } from '../../../core/auth/permissions';
import { apiErrorMessage } from '../../../core/http/api-error';
import { Warehouse, WAREHOUSE_CODE_PATTERN } from '../../../core/inventory/inventory.models';
import { InventoryService } from '../../../core/inventory/inventory.service';

/**
 * Warehouses (view: INVENTORY_VIEW, change: INVENTORY_ADJUST). Exactly one is the default (receives stock and is tried
 * first for reservations). Warehouses are never deleted; one holding stock cannot be deactivated.
 */
@Component({
  selector: 'app-admin-warehouses',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './admin-warehouses.html',
  styleUrl: './variant-stock.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminWarehouses implements OnInit {
  private readonly inventory = inject(InventoryService);
  private readonly auth = inject(AuthService);

  readonly warehouses = signal<Warehouse[]>([]);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly formError = signal('');
  readonly message = signal('');
  /** null = form closed, '' = new warehouse, otherwise the id being edited. */
  readonly editing = signal<string | null>(null);
  readonly canManage = computed(() => {
    this.auth.currentUser();
    return this.auth.hasPermission(Permissions.InventoryAdjust);
  });

  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(100)] }),
    code: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(WAREHOUSE_CODE_PATTERN)] }),
    isActive: new FormControl(true, { nonNullable: true }),
    isDefault: new FormControl(false, { nonNullable: true }),
  });

  async ngOnInit(): Promise<void> {
    try {
      this.warehouses.set(await firstValueFrom(this.inventory.warehouses()));
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load warehouses.', { 403: 'You do not have access to inventory.' }));
    } finally {
      this.loading.set(false);
    }
  }

  open(warehouse?: Warehouse): void {
    this.message.set('');
    this.formError.set('');
    this.editing.set(warehouse?.id ?? '');
    this.form.reset(
      warehouse
        ? { name: warehouse.name, code: warehouse.code, isActive: warehouse.isActive, isDefault: warehouse.isDefault }
        : { name: '', code: '', isActive: true, isDefault: false },
    );
  }

  close(): void {
    this.editing.set(null);
  }

  async save(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.formError.set(
        this.form.controls.code.hasError('pattern')
          ? 'Code must be 2–10 letters, numbers or hyphens.'
          : 'Enter a name and a code.',
      );
      return;
    }
    const value = this.form.getRawValue();
    if (value.isDefault && !value.isActive) {
      this.formError.set('The default warehouse must be active.');
      return;
    }
    const id = this.editing() || undefined;
    this.busy.set(true);
    this.formError.set('');
    try {
      const saved = await firstValueFrom(
        this.inventory.saveWarehouse({ ...value, name: value.name.trim(), code: value.code.trim().toUpperCase() }, id),
      );
      // A new default clears the flag elsewhere: reload the list rather than guessing.
      this.warehouses.set(await firstValueFrom(this.inventory.warehouses()));
      this.editing.set(null);
      this.message.set(`Warehouse ${saved.name} saved.`);
    } catch (error: unknown) {
      this.formError.set(apiErrorMessage(error, 'Unable to save the warehouse.'));
    } finally {
      this.busy.set(false);
    }
  }
}
