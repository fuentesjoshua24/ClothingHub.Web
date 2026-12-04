import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { branchWarehouse, mainWarehouse, stockItem, variantStock } from '../../../../testing/inventory-fixtures';
import { API, inventoryManager, productManager } from '../../../../testing/test-users';
import { ApiUser } from '../../../core/auth/auth.models';
import { AuthService } from '../../../core/auth/auth.service';
import { signed } from '../../../core/inventory/inventory.models';
import { AdminInventory } from './admin-inventory';
import { AdminWarehouses } from './admin-warehouses';
import { quantityError, VariantStockPage } from './variant-stock';

let http: HttpTestingController;

async function settle(fixture: ComponentFixture<unknown>) {
  await new Promise((resolve) => setTimeout(resolve));
  await fixture.whenStable();
  fixture.detectChanges();
}

function configure(user: ApiUser, params: Record<string, string> = {}, query: Record<string, string> = {}) {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(params), queryParamMap: convertToParamMap(query) } } },
    ],
  });
  http = TestBed.inject(HttpTestingController);
  TestBed.inject(AuthService).currentUser.set(user);
}

const button = (el: HTMLElement, text: string) =>
  [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim().startsWith(text));

function setValue(el: HTMLElement, selector: string, value: string) {
  const input = el.querySelector<HTMLInputElement | HTMLSelectElement>(selector)!;
  input.value = value;
  input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input'));
}

afterEach(() => http.verify());

describe('inventory helpers', () => {
  it('checks quantities like the API and signs movements', () => {
    configure(productManager);
    expect(quantityError(null, 1)).toContain('whole number from 1');
    expect(quantityError(0, 1)).not.toBe('');
    expect(quantityError(0, 0)).toBe('');
    expect(quantityError(2.5, 1)).not.toBe('');
    expect(quantityError(100_001, 1)).not.toBe('');
    expect(quantityError(100_000, 1)).toBe('');
    expect([signed(5), signed(-3), signed(0)]).toEqual(['+5', '−3', '0']);
  });
});

describe('AdminInventory', () => {
  it('lists stock with the status from the URL and filters by search and warehouse', async () => {
    configure(productManager, {}, { status: 'Low' });
    const fixture = TestBed.createComponent(AdminInventory);
    fixture.detectChanges();
    http.expectOne((r) => r.url === `${API}/admin/inventory` && r.params.get('status') === 'Low' && r.params.get('page') === '1')
      .flush({ items: [stockItem({ status: 'Low', available: 3, onHand: 3, reserved: 0 })], page: 1, pageSize: 25, totalCount: 1 });
    http.expectOne(`${API}/admin/inventory/warehouses`).flush([mainWarehouse, branchWarehouse]);
    await settle(fixture);
    const el: HTMLElement = fixture.nativeElement;

    const row = el.querySelector('tbody tr')!;
    expect(row.querySelector('a')?.getAttribute('href')).toBe('/admin/inventory/variants/v-1');
    expect(row.textContent).toContain('TS001-BLK-M');
    expect(row.querySelector('.badge')?.textContent).toContain('Low stock'); // text, not only colour
    expect(el.querySelectorAll('#stock-warehouse option')).toHaveLength(3);

    fixture.componentInstance.filters.setValue({ search: ' tee ', status: '', warehouseId: 'w-mkt' });
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne((r) => r.url === `${API}/admin/inventory`);
    expect(request.request.params.get('search')).toBe('tee');
    expect(request.request.params.get('warehouseId')).toBe('w-mkt');
    expect(request.request.params.has('status')).toBe(false);
    request.flush({ items: [], page: 1, pageSize: 25, totalCount: 0 });
    await settle(fixture);
    expect(el.textContent).toContain('No variants match.');
  });
});

describe('VariantStockPage', () => {
  const open = async (user: ApiUser, stock = variantStock()) => {
    configure(user, { id: 'v-1' });
    const fixture = TestBed.createComponent(VariantStockPage);
    fixture.detectChanges();
    http.expectOne(`${API}/admin/inventory/variants/v-1`).flush(stock);
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };

  it('shows totals, levels and history, and no forms without change permissions', async () => {
    const { el } = await open(productManager);
    expect([...el.querySelectorAll('.total strong')].map((s) => s.textContent?.trim())).toEqual(['12', '2', '10', 'In stock']);
    expect(el.querySelectorAll('table')[0].textContent).toContain('Makati branch');
    const history = el.querySelectorAll('table')[1].querySelectorAll('tbody tr');
    expect(history[0].textContent).toContain('Received');
    expect(history[0].textContent).toContain('Ines Reyes');
    expect(history[1].textContent).toContain('+2 reserved');
    expect(history[1].textContent).toContain('System');
    expect(el.querySelector('form')).toBeNull();
    expect(el.querySelector('a.btn')?.getAttribute('href')).toBe('/admin/products/p-1');
  });

  it('validates and sends an adjustment, then shows the new stock', async () => {
    const { fixture, el } = await open(inventoryManager);
    const form = el.querySelector<HTMLFormElement>('form[aria-label="Adjust stock"]')!;

    setValue(el, '#adjust-quantity', '5');
    fixture.detectChanges();
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Give a reason');
    http.expectNone(`${API}/admin/inventory/adjustments`);

    setValue(el, '#adjust-kind', 'Count');
    setValue(el, '#adjust-quantity', '0');
    setValue(el, '#adjust-warehouse', 'w-main');
    setValue(el, '#adjust-reason', ' Cycle count ');
    fixture.detectChanges();
    expect(el.textContent).toContain('Sets on-hand stock to what you counted.');
    form.dispatchEvent(new Event('submit'));
    const request = http.expectOne(`${API}/admin/inventory/adjustments`);
    expect(request.request.body).toEqual({ variantId: 'v-1', warehouseId: 'w-main', kind: 'Count', quantity: 0, reason: 'Cycle count' });
    request.flush({ title: '2 are reserved for checkouts, so the count cannot be lower than that.' }, { status: 409, statusText: 'Conflict' });
    await settle(fixture);
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('2 are reserved');

    setValue(el, '#adjust-kind', 'Receive');
    setValue(el, '#adjust-quantity', '8');
    fixture.detectChanges();
    form.dispatchEvent(new Event('submit'));
    http.expectOne(`${API}/admin/inventory/adjustments`).flush(variantStock({ item: stockItem({ onHand: 20, available: 18 }) }));
    await settle(fixture);
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Receive stock: saved.');
    expect(el.querySelectorAll('.total strong')[0].textContent?.trim()).toBe('20');
    expect(fixture.componentInstance.adjustForm.getRawValue().reason).toBe('');
  });

  it('transfers between two different warehouses', async () => {
    const { fixture, el } = await open(inventoryManager);
    const form = el.querySelector<HTMLFormElement>('form[aria-label="Transfer stock"]')!;
    // Only warehouses with available stock can be the source.
    expect([...el.querySelectorAll('#transfer-from option')].map((o) => o.textContent?.trim())).toEqual(['Choose…', 'Main warehouse (10 available)']);

    setValue(el, '#transfer-from', 'w-main');
    setValue(el, '#transfer-to', 'w-main');
    setValue(el, '#transfer-quantity', '4');
    setValue(el, '#transfer-reason', 'Restock branch');
    fixture.detectChanges();
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Choose two different warehouses.');

    setValue(el, '#transfer-to', 'w-mkt');
    fixture.detectChanges();
    form.dispatchEvent(new Event('submit'));
    const request = http.expectOne(`${API}/admin/inventory/transfers`);
    expect(request.request.body).toEqual({ variantId: 'v-1', fromWarehouseId: 'w-main', toWarehouseId: 'w-mkt', quantity: 4, reason: 'Restock branch' });
    request.flush(variantStock());
    await settle(fixture);
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Moved 4 units.');
  });

  it('hides transfers when only one warehouse is active', async () => {
    const stock = variantStock();
    const { el } = await open(inventoryManager, { ...stock, levels: [stock.levels[0]] });
    expect(el.querySelector('form[aria-label="Adjust stock"]')).not.toBeNull();
    expect(el.querySelector('form[aria-label="Transfer stock"]')).toBeNull();
  });

  it('explains a missing variant', async () => {
    configure(productManager, { id: 'nope' });
    const fixture = TestBed.createComponent(VariantStockPage);
    fixture.detectChanges();
    http.expectOne(`${API}/admin/inventory/variants/nope`).flush({ title: 'Variant not found.' }, { status: 404, statusText: 'Not Found' });
    await settle(fixture);
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')?.textContent).toContain('This variant does not exist.');
  });
});

describe('AdminWarehouses', () => {
  const open = async (user: ApiUser) => {
    configure(user);
    const fixture = TestBed.createComponent(AdminWarehouses);
    fixture.detectChanges();
    http.expectOne(`${API}/admin/inventory/warehouses`).flush([mainWarehouse, branchWarehouse]);
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };

  it('is read-only without INVENTORY_ADJUST', async () => {
    const { el } = await open(productManager);
    expect(el.querySelector('tbody')?.textContent).toContain('Default');
    expect(button(el, 'New warehouse')).toBeUndefined();
    expect(button(el, 'Edit')).toBeUndefined();
  });

  it('creates a warehouse with an upper-case code and reloads the list', async () => {
    const { fixture, el } = await open(inventoryManager);
    button(el, 'New warehouse')!.click();
    fixture.detectChanges();
    fixture.componentInstance.form.setValue({ name: ' Cebu ', code: 'ceb-1', isActive: false, isDefault: true });
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.querySelector('form [role="alert"]')?.textContent).toContain('The default warehouse must be active.');

    fixture.componentInstance.form.patchValue({ code: 'bad code' });
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.querySelector('form [role="alert"]')?.textContent).toContain('2–10 letters');

    fixture.componentInstance.form.patchValue({ code: 'ceb-1', isActive: true, isDefault: false });
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne((r) => r.method === 'POST' && r.url === `${API}/admin/inventory/warehouses`);
    expect(request.request.body).toEqual({ name: 'Cebu', code: 'CEB-1', isActive: true, isDefault: false });
    const cebu = { id: 'w-ceb', name: 'Cebu', code: 'CEB-1', isActive: true, isDefault: false, onHand: 0, reserved: 0 };
    request.flush(cebu);
    await settle(fixture);
    http.expectOne((r) => r.method === 'GET' && r.url === `${API}/admin/inventory/warehouses`).flush([mainWarehouse, branchWarehouse, cebu]);
    await settle(fixture);
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Warehouse Cebu saved.');
    expect(el.querySelectorAll('tbody tr')).toHaveLength(3);
  });

  it('edits an existing warehouse and shows API conflicts', async () => {
    const { fixture, el } = await open(inventoryManager);
    el.querySelector<HTMLButtonElement>('[aria-label="Edit Makati branch"]')!.click();
    fixture.detectChanges();
    fixture.componentInstance.form.patchValue({ isActive: false });
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne(`${API}/admin/inventory/warehouses/w-mkt`);
    expect(request.request.method).toBe('PUT');
    request.flush({ title: 'This warehouse still holds stock.' }, { status: 409, statusText: 'Conflict' });
    await settle(fixture);
    expect(el.querySelector('form [role="alert"]')?.textContent).toContain('still holds stock');
  });
});
