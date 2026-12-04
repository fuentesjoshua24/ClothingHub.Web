import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { order } from '../../../../testing/order-fixtures';
import { cart } from '../../../../testing/shopping-fixtures';
import { API, customer, productManager } from '../../../../testing/test-users';
import { ApiUser } from '../../../core/auth/auth.models';
import { AuthService } from '../../../core/auth/auth.service';
import { Permissions } from '../../../core/auth/permissions';
import { ReturnSummary } from '../../../core/checkout/checkout.models';
import { AdminReturn, Coupon } from '../../../core/promotions/promotions.models';
import { AccountReturns } from '../../account/account-returns';
import { OrderPage } from '../../checkout/order-page';
import { CartPage } from '../../store/cart-page';
import { AdminReturnDetail } from '../returns/admin-return-detail';
import { AdminReturns } from '../returns/admin-returns';
import { AdminPromotions, phDate, phDayAfter, phDayStart } from './admin-promotions';

let http: HttpTestingController;

const staff = (permissions: string[]): ApiUser => ({ ...productManager, id: 'staff-1', roles: ['Customer', 'Staff'], permissions });

async function settle(fixture: ComponentFixture<unknown>) {
  for (let i = 0; i < 2; i++) {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    fixture.detectChanges();
  }
}

function configure(user: ApiUser | null, params: Record<string, string> = {}) {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(params), queryParamMap: convertToParamMap({}), fragment: null } } },
    ],
  });
  http = TestBed.inject(HttpTestingController);
  const auth = TestBed.inject(AuthService);
  if (user) auth.setAuthenticatedSession(user);
  else auth.clearSession();
}

const button = (el: HTMLElement, text: string) => [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim().startsWith(text));

function setValue(el: HTMLElement, selector: string, value: string) {
  const input = el.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(selector)!;
  input.value = value;
  input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input'));
}

function returnSummary(overrides: Partial<ReturnSummary> = {}): ReturnSummary {
  return {
    number: 'RT-261202-ABCDE', orderNumber: 'CH-261201-ABCDE', status: 'Requested', reason: 'WrongSize', customerNote: 'Too small', staffNote: '',
    items: [{ id: 'ri-1', orderItemId: 'oi-1', productName: 'Oversized Tee', sku: 'TS001-BLK-M', colorName: 'Black', sizeLabel: 'M', imageUrl: null,
      quantity: 1, unitPrice: 799, condition: null, refundAmount: 0 }],
    refundAmount: 0, requestedAt: '2026-12-02T01:00:00Z', refundedAt: null, ...overrides,
  };
}

function adminReturn(overrides: Partial<AdminReturn> = {}): AdminReturn {
  return {
    return: returnSummary(), customerName: 'Ana Reyes', email: 'ana@example.test', phone: '+639187654321', paymentMethod: 'CashOnDelivery',
    refunds: [], decidedAt: null, inspectedAt: null, canDecide: true, canInspect: false, canRefund: false, ...overrides,
  };
}

afterEach(() => {
  http.verify();
  localStorage.clear();
});

describe('coupon dates', () => {
  it('maps Philippine days to UTC and back', () => {
    configure(null);
    expect(phDayStart('2026-12-01')).toBe('2026-11-30T16:00:00.000Z');
    expect(phDayAfter('2026-12-31')).toBe('2026-12-31T16:00:00.000Z');
    expect(phDate('2026-11-30T16:00:00.000Z')).toBe('2026-12-01');
    expect(phDate('2026-12-31T16:00:00.000Z', true)).toBe('2026-12-31');
  });
});

describe('Coupon in the bag', () => {
  const open = async (body = cart()) => {
    configure(null);
    const fixture = TestBed.createComponent(CartPage);
    fixture.detectChanges();
    http.expectOne(`${API}/cart`).flush(body);
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };

  it('applies a code and shows the discount, and shows why a code is refused', async () => {
    const { fixture, el } = await open();
    setValue(el, '#coupon-code', ' welcome10 ');
    el.querySelector<HTMLFormElement>('form[aria-label="Coupon code"]')!.dispatchEvent(new Event('submit'));
    const refused = http.expectOne(`${API}/cart/coupon`);
    expect(refused.request.body).toEqual({ code: 'welcome10' });
    refused.flush({ title: 'Spend at least ₱1,000.00 to use this code (₱100.00 more).' }, { status: 409, statusText: 'Conflict' });
    await settle(fixture);
    expect(el.querySelector('.summary [role="alert"]')?.textContent).toContain('Spend at least ₱1,000.00');

    el.querySelector<HTMLFormElement>('form[aria-label="Coupon code"]')!.dispatchEvent(new Event('submit'));
    http.expectOne(`${API}/cart/coupon`).flush(cart({
      coupon: { code: 'WELCOME10', description: '10% off', applies: true, message: null, discount: 159.8, freeShipping: false }, discount: 159.8,
    }));
    await settle(fixture);
    expect(el.querySelector('.coupon')?.textContent).toContain('WELCOME10');
    expect(el.querySelector('.coupon')?.textContent).toContain('−₱159.80');
    expect(el.querySelector('.summary')?.textContent).toContain('₱1,438.20');

    el.querySelector<HTMLButtonElement>('[aria-label="Remove code WELCOME10"]')!.click();
    const remove = http.expectOne(`${API}/cart/coupon`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush(cart());
    await settle(fixture);
    expect(el.querySelector('form[aria-label="Coupon code"]')).not.toBeNull();
  });

  it('explains a code that stopped applying', async () => {
    const { el } = await open(cart({ coupon: { code: 'OLD', description: '', applies: false, message: 'This code has expired.', discount: 0, freeShipping: false } }));
    expect(el.querySelector('.coupon')?.textContent).toContain('Not applied');
    expect(el.querySelector('.coupon-message')?.textContent).toContain('This code has expired.');
  });
});

describe('Returns for customers', () => {
  it('requests a return of delivered items from the order page', async () => {
    configure(customer, { number: 'CH-261201-ABCDE' });
    const fixture = TestBed.createComponent(OrderPage);
    fixture.detectChanges();
    await settle(fixture);
    const delivered = order({
      status: 'Delivered', canCancel: false, returnDeadline: '2026-12-09T03:00:00Z',
      items: [{ ...order().items[0], returnableQuantity: 2 }],
    });
    http.expectOne(`${API}/orders/CH-261201-ABCDE`).flush(delivered);
    await settle(fixture);
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.returns')?.textContent).toContain('You can return items until');

    button(el, 'Return items')!.click();
    fixture.detectChanges();
    const form = el.querySelector<HTMLFormElement>('form[aria-label="Request a return"]')!;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.querySelector('form [role="alert"]')?.textContent).toContain('Choose how many');

    setValue(el, '.return-line select', '1');
    setValue(el, '#return-reason', 'Defective');
    fixture.detectChanges();
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.querySelector('form [role="alert"]')?.textContent).toContain('Tell us a little');

    setValue(el, '#return-note', 'Seam opened');
    form.dispatchEvent(new Event('submit'));
    const request = http.expectOne(`${API}/orders/CH-261201-ABCDE/returns`);
    expect(request.request.body).toEqual({ items: [{ orderItemId: 'oi-1', quantity: 1 }], reason: 'Defective', note: 'Seam opened' });
    request.flush(returnSummary({ reason: 'Defective' }));
    await settle(fixture);
    http.expectOne(`${API}/orders/CH-261201-ABCDE`).flush({ ...delivered, items: [{ ...delivered.items[0], returnableQuantity: 1 }], returns: [returnSummary()] });
    await settle(fixture);
    expect(el.querySelector('[role="status"].alert-success')?.textContent).toContain('Return RT-261202-ABCDE requested.');
    expect(el.querySelector('.return')?.textContent).toContain('Requested');
  });

  it('lists the customer’s returns', async () => {
    configure(customer);
    const fixture = TestBed.createComponent(AccountReturns);
    fixture.detectChanges();
    http.expectOne(`${API}/account/returns`).flush([returnSummary({ status: 'Refunded', refundAmount: 799, staffNote: 'Thanks' })]);
    await settle(fixture);
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Refunded ₱799.00');
    expect(el.querySelector('a[href="/orders/CH-261201-ABCDE"]')).not.toBeNull();
  });
});

describe('AdminPromotions', () => {
  const coupon: Coupon = {
    id: 'c-1', code: 'WELCOME10', description: '10% off', type: 'Percentage', value: 10, maxDiscount: 300, minSubtotal: 1000, startsAt: null,
    endsAt: null, usageLimit: 500, perCustomerLimit: null, eligibility: 'All', categoryIds: [], productIds: [], isActive: true, timesUsed: 3,
  };

  it('lists coupons and creates one with dates and categories', async () => {
    configure(staff([Permissions.PromotionView, Permissions.PromotionManage, Permissions.ProductView]));
    const fixture = TestBed.createComponent(AdminPromotions);
    fixture.detectChanges();
    http.expectOne(`${API}/admin/coupons`).flush([coupon]);
    await settle(fixture);
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('tbody')?.textContent).toContain('10% off (up to ₱300.00), min. ₱1,000.00');
    expect(el.querySelector('tbody')?.textContent).toContain('3 / 500');
    expect(el.querySelector('[aria-label="Delete WELCOME10"]')).toBeNull(); // used

    button(el, 'New coupon')!.click();
    http.expectOne(`${API}/admin/catalog/categories`).flush([
      { id: 'cat-men', parentId: null, name: 'Men', slug: 'men', description: '', isActive: true, sortOrder: 0, productCount: 0, childCount: 0 },
    ]);
    await settle(fixture);
    fixture.componentInstance.form.patchValue({ code: 'menfest', type: 'FixedAmount', value: 150, starts: '2026-12-01', ends: '2026-12-31', eligibility: 'Categories' });
    fixture.detectChanges();
    el.querySelector<HTMLFormElement>('form[aria-label="Coupon"]')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.querySelector('form [role="alert"]')?.textContent).toContain('Choose at least one category');

    el.querySelector<HTMLInputElement>('.pick-grid input')!.click();
    el.querySelector<HTMLFormElement>('form[aria-label="Coupon"]')!.dispatchEvent(new Event('submit'));
    const create = http.expectOne((r) => r.method === 'POST' && r.url === `${API}/admin/coupons`);
    expect(create.request.body).toMatchObject({
      code: 'MENFEST', type: 'FixedAmount', value: 150, maxDiscount: null, startsAt: '2026-11-30T16:00:00.000Z', endsAt: '2026-12-31T16:00:00.000Z',
      eligibility: 'Categories', categoryIds: ['cat-men'], productIds: [],
    });
    create.flush({ ...coupon, id: 'c-2', code: 'MENFEST', timesUsed: 0 });
    await settle(fixture);
    http.expectOne(`${API}/admin/coupons`).flush([coupon]);
    await settle(fixture);
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Coupon MENFEST saved.');
  });

  it('is read-only with PROMOTION_VIEW', async () => {
    configure(staff([Permissions.PromotionView]));
    const fixture = TestBed.createComponent(AdminPromotions);
    fixture.detectChanges();
    http.expectOne(`${API}/admin/coupons`).flush([coupon]);
    await settle(fixture);
    expect(button(fixture.nativeElement, 'New coupon')).toBeUndefined();
    expect(button(fixture.nativeElement, 'Edit')).toBeUndefined();
  });
});

describe('Back-office returns', () => {
  it('lists returns with status filter', async () => {
    configure(staff([Permissions.ReturnView]));
    const fixture = TestBed.createComponent(AdminReturns);
    fixture.detectChanges();
    http.expectOne((r) => r.url === `${API}/admin/returns`).flush({ items: [{
      number: 'RT-261202-ABCDE', orderNumber: 'CH-261201-ABCDE', customerName: 'Ana Reyes', status: 'Requested', reason: 'WrongSize',
      itemCount: 1, refundAmount: 0, requestedAt: '2026-12-02T01:00:00Z' }], page: 1, pageSize: 25, totalCount: 1 });
    await settle(fixture);
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('tbody a')?.getAttribute('href')).toBe('/admin/returns/RT-261202-ABCDE');
    fixture.componentInstance.filters.patchValue({ status: 'Approved' });
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne((r) => r.url === `${API}/admin/returns`);
    expect(request.request.params.get('status')).toBe('Approved');
    request.flush({ items: [], page: 1, pageSize: 25, totalCount: 0 });
  });

  const openDetail = async (user: ApiUser, data: AdminReturn) => {
    configure(user, { number: 'RT-261202-ABCDE' });
    const fixture = TestBed.createComponent(AdminReturnDetail);
    fixture.detectChanges();
    http.expectOne(`${API}/admin/returns/RT-261202-ABCDE`).flush(data);
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };

  it('needs a note to reject, and approves', async () => {
    const { fixture, el } = await openDetail(staff([Permissions.ReturnView, Permissions.ReturnDecide]), adminReturn());
    button(el, 'Don’t approve')!.click();
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Give the customer a reason');
    button(el, 'Approve return')!.click();
    const request = http.expectOne(`${API}/admin/returns/RT-261202-ABCDE/decision`);
    expect(request.request.body).toEqual({ approve: true, note: null });
    request.flush(adminReturn({ return: returnSummary({ status: 'Approved' }), canDecide: false, canInspect: true }));
    await settle(fixture);
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Return approved.');
    expect(el.querySelector('.actions-panel')).toBeNull(); // inspecting needs INVENTORY_ADJUST
  });

  it('records each item’s condition, then the refund with a reference', async () => {
    const user = staff([Permissions.ReturnView, Permissions.InventoryAdjust, Permissions.OrderRefund]);
    const { fixture, el } = await openDetail(user, adminReturn({ return: returnSummary({ status: 'Approved' }), canDecide: false, canInspect: true }));
    button(el, 'Save inspection')!.click();
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('every item');
    el.querySelector<HTMLInputElement>('input[name="cond-ri-1"]')!.click();
    button(el, 'Save inspection')!.click();
    const inspect = http.expectOne(`${API}/admin/returns/RT-261202-ABCDE/inspection`);
    expect(inspect.request.body).toEqual({ items: [{ returnItemId: 'ri-1', condition: 'Restock' }] });
    inspect.flush(adminReturn({ return: returnSummary({ status: 'Inspected', refundAmount: 799 }), canDecide: false, canRefund: true }));
    await settle(fixture);
    expect(el.textContent).toContain('Refund due: ₱799.00');

    setValue(el, '#refund-method', 'BankTransfer');
    button(el, 'Record refund')!.click();
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('reference number');
    setValue(el, '#refund-ref', 'BDO-778');
    button(el, 'Record refund')!.click();
    const refund = http.expectOne(`${API}/admin/returns/RT-261202-ABCDE/refund`);
    expect(refund.request.body).toEqual({ method: 'BankTransfer', reference: 'BDO-778' });
    refund.flush(adminReturn({
      return: returnSummary({ status: 'Refunded', refundAmount: 799 }), canDecide: false,
      refunds: [{ amount: 799, method: 'BankTransfer', reference: 'BDO-778', staffName: 'Fe Cruz', createdAt: '2026-12-03T01:00:00Z' }],
    }));
    await settle(fixture);
    expect(el.querySelector('.side')?.textContent).toContain('Bank transfer · BDO-778');
  });
});

describe('Order page after the order moved on', () => {
  it('does not repeat the “order placed” thanks once the order has a later status', async () => {
    configure(customer, { number: 'CH-261201-ABCDE' });
    const { Router } = await import('@angular/router');
    Object.defineProperty(TestBed.inject(Router), 'lastSuccessfulNavigation', { value: () => ({ extras: { state: { placed: true } } }) });
    const fixture = TestBed.createComponent(OrderPage);
    fixture.detectChanges();
    await settle(fixture);
    const base = order();
    http.expectOne(`${API}/orders/CH-261201-ABCDE`).flush(order({
      status: 'Delivered', canCancel: false,
      history: [...base.history, { from: 'Confirmed', to: 'Delivered', note: '', createdAt: '2026-12-02T01:00:00Z', by: null }],
    }));
    await settle(fixture);
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('h1')?.textContent).toBe('CH-261201-ABCDE');
    expect(el.textContent).not.toContain('prepare');
  });
});
