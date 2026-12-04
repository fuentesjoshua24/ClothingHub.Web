import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { adminOrder, customerDetail, order, orderRow } from '../../../../testing/order-fixtures';
import { API, customer, productManager } from '../../../../testing/test-users';
import { ApiUser } from '../../../core/auth/auth.models';
import { AuthService } from '../../../core/auth/auth.service';
import { Permissions } from '../../../core/auth/permissions';
import { AccountOrders } from '../../account/account-orders';
import { OrderPage } from '../../checkout/order-page';
import { AdminCustomerDetail } from '../customers/admin-customer-detail';
import { AdminCustomers } from '../customers/admin-customers';
import { AdminOrderDetail } from './admin-order-detail';
import { AdminOrders } from './admin-orders';
import { OrderPrint } from './order-print';

let http: HttpTestingController;
const TOKEN = 'b'.repeat(43);

const staff = (permissions: string[]): ApiUser => ({ ...productManager, id: 'staff-1', roles: ['Customer', 'Staff'], permissions });
const orderManager = staff([Permissions.OrderView, Permissions.OrderUpdateStatus, Permissions.OrderCancel, Permissions.CustomerView]);
const support = staff([Permissions.OrderView, Permissions.CustomerView, Permissions.CustomerUpdate]);
const admin = staff([Permissions.OrderView, Permissions.CustomerView, Permissions.CustomerUpdate, Permissions.CustomerSuspend]);

async function settle(fixture: ComponentFixture<unknown>) {
  for (let i = 0; i < 2; i++) {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    fixture.detectChanges();
  }
}

function configure(user: ApiUser | null, params: Record<string, string> = {}, query: Record<string, string> = {}, fragment: string | null = null) {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(params), queryParamMap: convertToParamMap(query), fragment } } },
    ],
  });
  http = TestBed.inject(HttpTestingController);
  const auth = TestBed.inject(AuthService);
  if (user) auth.setAuthenticatedSession(user);
  else auth.clearSession();
}

const button = (el: HTMLElement, text: string) => [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim().startsWith(text));

function setValue(el: HTMLElement, selector: string, value: string) {
  const input = el.querySelector<HTMLInputElement | HTMLSelectElement>(selector)!;
  input.value = value;
  input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input'));
}

afterEach(() => {
  http.verify();
  localStorage.clear();
});

describe('AdminOrders', () => {
  it('loads with the status from the URL, filters and exports', async () => {
    configure(orderManager, {}, { status: 'Confirmed' });
    const fixture = TestBed.createComponent(AdminOrders);
    fixture.detectChanges();
    http.expectOne((r) => r.url === `${API}/admin/orders` && r.params.get('status') === 'Confirmed').flush({ items: [orderRow()], page: 1, pageSize: 25, totalCount: 1 });
    await settle(fixture);
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('tbody a')?.getAttribute('href')).toBe('/admin/orders/CH-261201-ABCDE');
    expect(el.querySelector('tbody .badge')?.textContent).toContain('Confirmed');

    fixture.componentInstance.filters.patchValue({ search: ' ana ', status: '', paymentStatus: 'Pending', from: '2026-12-01', to: '2026-12-02' });
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    const list = http.expectOne((r) => r.url === `${API}/admin/orders`);
    expect(list.request.params.get('search')).toBe('ana');
    expect(list.request.params.get('paymentStatus')).toBe('Pending');
    expect(list.request.params.get('from')).toBe('2026-12-01');
    expect(list.request.params.has('status')).toBe(false);
    list.flush({ items: [], page: 1, pageSize: 25, totalCount: 0 });
    await settle(fixture);
    expect(el.textContent).toContain('No orders match.');

    const createUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:orders');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    button(el, 'Export CSV')!.click();
    const exp = http.expectOne((r) => r.url === `${API}/admin/orders/export`);
    expect(exp.request.params.get('to')).toBe('2026-12-02');
    exp.flush(new Blob(['Order number\n'], { type: 'text/csv' }));
    await settle(fixture);
    expect(createUrl).toHaveBeenCalled();
    expect(click).toHaveBeenCalled();
  });

  it('refuses a reversed date range without calling the API', async () => {
    configure(orderManager);
    const fixture = TestBed.createComponent(AdminOrders);
    fixture.detectChanges();
    http.expectOne((r) => r.url === `${API}/admin/orders`).flush({ items: [], page: 1, pageSize: 25, totalCount: 0 });
    await settle(fixture);
    fixture.componentInstance.filters.patchValue({ from: '2026-12-05', to: '2026-12-01' });
    (fixture.nativeElement as HTMLElement).querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')?.textContent).toContain('“from” date');
  });
});

describe('AdminOrderDetail', () => {
  const open = async (user: ApiUser, data = adminOrder()) => {
    configure(user, { number: 'CH-261201-ABCDE' });
    const fixture = TestBed.createComponent(AdminOrderDetail);
    fixture.detectChanges();
    http.expectOne(`${API}/admin/orders/CH-261201-ABCDE`).flush(data);
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };

  it('offers only the valid next step and records a note', async () => {
    const { fixture, el } = await open(orderManager);
    expect(button(el, 'Mark processing')).toBeDefined();
    expect(button(el, 'Ship')).toBeUndefined();
    expect(el.querySelector('.timeline')?.textContent).toContain('Customer / system');
    expect(el.querySelector('a[href="/admin/customers/u-1"]')?.textContent).toContain('Maria Santos');

    setValue(el, '#status-note', 'Picking now');
    button(el, 'Mark processing')!.click();
    const request = http.expectOne(`${API}/admin/orders/CH-261201-ABCDE/status`);
    expect(request.request.body).toEqual({ status: 'Processing', note: 'Picking now' });
    request.flush(adminOrder({ order: order({ status: 'Processing' }), nextStatuses: ['Packed'] }));
    await settle(fixture);
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Marked processing.');
    expect(button(el, 'Mark packed')).toBeDefined();
  });

  it('ships with a courier and tracking number and checks the link', async () => {
    const { fixture, el } = await open(orderManager, adminOrder({ order: order({ status: 'Packed' }), nextStatuses: [], canShip: true }));
    button(el, 'Ship')!.click();
    fixture.detectChanges();
    setValue(el, '#ship-courier', 'J&T Express');
    setValue(el, '#ship-tracking', 'JT123');
    setValue(el, '#ship-url', 'http://track.example');
    fixture.detectChanges();
    el.querySelector<HTMLFormElement>('form[aria-label="Ship order"]')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('https://');

    setValue(el, '#ship-url', 'https://track.example/JT123');
    el.querySelector<HTMLFormElement>('form[aria-label="Ship order"]')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne(`${API}/admin/orders/CH-261201-ABCDE/ship`);
    expect(request.request.body).toEqual({ courier: 'J&T Express', trackingNumber: 'JT123', trackingUrl: 'https://track.example/JT123', note: null });
    request.flush(adminOrder({
      order: order({ status: 'Shipped', shipment: { courier: 'J&T Express', trackingNumber: 'JT123', trackingUrl: 'https://track.example/JT123', shippedAt: '2026-12-02T01:00:00Z', deliveredAt: null } }),
      nextStatuses: ['OutForDelivery', 'Delivered'], canCancel: false,
    }));
    await settle(fixture);
    expect(el.querySelector('.shipment')?.textContent).toContain('JT123');
    expect(button(el, 'Cancel order')).toBeUndefined();
  });

  it('cancels with a reason and shows API refusals', async () => {
    const { fixture, el } = await open(orderManager);
    button(el, 'Cancel order')!.click();
    fixture.detectChanges();
    el.querySelector<HTMLFormElement>('form[aria-label="Cancel order"]')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Give a reason');

    setValue(el, '#cancel-reason', 'Customer called');
    el.querySelector<HTMLFormElement>('form[aria-label="Cancel order"]')!.dispatchEvent(new Event('submit'));
    http.expectOne(`${API}/admin/orders/CH-261201-ABCDE/cancel`).flush({ title: 'This order was changed at the same time.' }, { status: 409, statusText: 'Conflict' });
    await settle(fixture);
    http.expectOne(`${API}/admin/orders/CH-261201-ABCDE`).flush(adminOrder({ order: order({ status: 'Processing' }), nextStatuses: ['Packed'] }));
    await settle(fixture);
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('changed at the same time');
    expect(el.querySelector('.page-header .badge')?.textContent).toContain('Processing');
  });

  it('hides actions from staff who may only view orders', async () => {
    const { el } = await open(support);
    expect(el.querySelector('.actions-panel')).toBeNull();
    expect(el.querySelector('a[href="/print/orders/CH-261201-ABCDE/invoice"]')).not.toBeNull();
  });
});

describe('OrderPrint', () => {
  const open = async (doc: string) => {
    configure(orderManager, { number: 'CH-261201-ABCDE', doc });
    const fixture = TestBed.createComponent(OrderPrint);
    fixture.detectChanges();
    http.expectOne(`${API}/admin/orders/CH-261201-ABCDE`).flush(adminOrder());
    await settle(fixture);
    return fixture.nativeElement as HTMLElement;
  };

  it('prints an invoice with prices and a packing slip without them', async () => {
    let el = await open('invoice');
    expect(el.querySelector('h1')?.textContent).toBe('Invoice');
    expect(el.querySelector('.grand')?.textContent).toContain('₱1,697.00');
    expect(el.textContent).toContain('not a BIR-registered official receipt');
    http.verify();
    TestBed.resetTestingModule();
    el = await open('packing-slip');
    expect(el.querySelector('h1')?.textContent).toBe('Packing slip');
    expect(el.textContent).not.toContain('₱');
    expect(el.querySelectorAll('.box')).toHaveLength(1);
  });
});

describe('AdminCustomers and AdminCustomerDetail', () => {
  it('lists customers with spend and searches', async () => {
    configure(support);
    const fixture = TestBed.createComponent(AdminCustomers);
    fixture.detectChanges();
    http.expectOne((r) => r.url === `${API}/admin/customers`).flush({ items: [customerDetail().customer], page: 1, pageSize: 25, totalCount: 1 });
    await settle(fixture);
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('tbody a')?.getAttribute('href')).toBe('/admin/customers/u-1');
    expect(el.querySelector('tbody')?.textContent).toContain('₱3,394.00');

    fixture.componentInstance.filters.patchValue({ search: 'maria', status: 'Suspended' });
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne((r) => r.url === `${API}/admin/customers`);
    expect([request.request.params.get('search'), request.request.params.get('status')]).toEqual(['maria', 'Suspended']);
    request.flush({ items: [], page: 1, pageSize: 25, totalCount: 0 });
  });

  const openDetail = async (user: ApiUser) => {
    configure(user, { id: 'u-1' });
    const fixture = TestBed.createComponent(AdminCustomerDetail);
    fixture.detectChanges();
    http.expectOne(`${API}/admin/customers/u-1`).flush(customerDetail());
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };

  it('edits the profile and adds notes with CUSTOMER_UPDATE, without status controls', async () => {
    const { fixture, el } = await openDetail(support);
    expect(el.querySelector('#c-status')).toBeNull();
    expect(el.querySelector('.notes')?.textContent).toContain('Prefers afternoon delivery');

    button(el, 'Edit')!.click();
    fixture.detectChanges();
    setValue(el, '#c-phone', '12345');
    el.querySelector<HTMLFormElement>('form[aria-label="Edit profile"]')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Philippine mobile');
    setValue(el, '#c-phone', '0917 111 2222');
    el.querySelector<HTMLFormElement>('form[aria-label="Edit profile"]')!.dispatchEvent(new Event('submit'));
    const update = http.expectOne((r) => r.method === 'PUT');
    expect(update.request.body).toEqual({ firstName: 'Maria', lastName: 'Santos', phoneNumber: '0917 111 2222', marketingOptIn: false });
    update.flush(customerDetail());
    await settle(fixture);

    setValue(el, '#c-note', 'Called about sizes');
    el.querySelector<HTMLFormElement>('form[aria-label="Add note"]')!.dispatchEvent(new Event('submit'));
    const note = http.expectOne(`${API}/admin/customers/u-1/notes`);
    expect(note.request.body).toEqual({ text: 'Called about sizes' });
    note.flush({ title: 'Only a super administrator can manage staff accounts.' }, { status: 403, statusText: 'Forbidden' });
    await settle(fixture);
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Only a super administrator can manage staff accounts.');
  });

  it('suspends until the end of a Philippine day with CUSTOMER_SUSPEND', async () => {
    const { fixture, el } = await openDetail(admin);
    setValue(el, '#c-status', 'Suspended');
    fixture.detectChanges();
    el.querySelector<HTMLFormElement>('form[aria-label="Account status"]')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('last day');
    setValue(el, '#c-until', '2026-12-31');
    el.querySelector<HTMLFormElement>('form[aria-label="Account status"]')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne(`${API}/admin/customers/u-1/status`);
    expect(request.request.body).toEqual({ status: 'Suspended', suspendedUntil: '2026-12-31T15:59:59.000Z' });
    request.flush(customerDetail());
    await settle(fixture);
  });
});

describe('Customer order history and cancelling', () => {
  it('lists the customer’s orders', async () => {
    configure(customer);
    const fixture = TestBed.createComponent(AccountOrders);
    fixture.detectChanges();
    http.expectOne((r) => r.url === `${API}/account/orders`).flush({
      items: [{ number: 'CH-261201-ABCDE', placedAt: '2026-12-01T03:00:00Z', status: 'Shipped', itemCount: 2, total: 1697, imageUrl: null }],
      page: 1, pageSize: 10, totalCount: 1,
    });
    await settle(fixture);
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.order-row')?.getAttribute('href')).toBe('/orders/CH-261201-ABCDE');
    expect(el.querySelector('.order-row')?.textContent).toContain('Shipped');
  });

  it('lets a guest cancel with the link token and shows tracking otherwise', async () => {
    configure(null, { number: 'CH-261201-ABCDE' }, {}, `token=${TOKEN}`);
    const fixture = TestBed.createComponent(OrderPage);
    fixture.detectChanges();
    await settle(fixture);
    http.expectOne(`${API}/orders/CH-261201-ABCDE`).flush(order());
    await settle(fixture);
    const el: HTMLElement = fixture.nativeElement;
    button(el, 'Cancel order')!.click();
    fixture.detectChanges();
    button(el, 'Yes, cancel order')!.click();
    const request = http.expectOne(`${API}/orders/CH-261201-ABCDE/cancel`);
    expect(request.request.headers.get('X-Order-Token')).toBe(TOKEN);
    request.flush(order({ status: 'Cancelled', canCancel: false }));
    await settle(fixture);
    http.match(`${API}/cart`).forEach((r) => r.flush({ lines: [], itemCount: 0, subtotal: 0, freeShippingThreshold: null, freeShippingRemaining: null, hasIssues: false }));
    expect(el.querySelector('[role="status"].alert-success')?.textContent).toContain('Your order is cancelled.');
    expect(el.querySelector('.badge')?.textContent).toContain('Cancelled');
    expect(button(el, 'Cancel order')).toBeUndefined();
  });

  it('shows the courier and tracking link once shipped', async () => {
    configure(customer, { number: 'CH-261201-ABCDE' });
    const fixture = TestBed.createComponent(OrderPage);
    fixture.detectChanges();
    await settle(fixture);
    http.expectOne(`${API}/orders/CH-261201-ABCDE`).flush(order({
      status: 'Shipped', canCancel: false,
      shipment: { courier: 'LBC', trackingNumber: 'LBC999', trackingUrl: 'https://track.example/LBC999', shippedAt: '2026-12-02T01:00:00Z', deliveredAt: null },
    }));
    await settle(fixture);
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.tracking')?.textContent).toContain('LBC999');
    expect(el.querySelector('.tracking a')?.getAttribute('href')).toBe('https://track.example/LBC999');
    expect(el.querySelector('a[href="/account/orders"]')).not.toBeNull();
  });
});
