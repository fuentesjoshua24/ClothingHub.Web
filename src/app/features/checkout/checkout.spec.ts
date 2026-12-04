import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { address, cartLine, regions } from '../../../testing/shopping-fixtures';
import { administrator, API, customer } from '../../../testing/test-users';
import { ApiUser } from '../../core/auth/auth.models';
import { AuthService } from '../../core/auth/auth.service';
import { CheckoutQuote, orderLink, tokenFromFragment } from '../../core/checkout/checkout.models';
import { order } from '../../../testing/order-fixtures';
import { AdminShipping } from '../admin/shipping/admin-shipping';
import { CheckoutPage } from './checkout-page';
import { OrderPage } from './order-page';

let http: HttpTestingController;
const TOKEN = 'a'.repeat(43);

async function settle(fixture: ComponentFixture<unknown>) {
  for (let i = 0; i < 3; i++) {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    fixture.detectChanges();
  }
}

function quote(overrides: Partial<CheckoutQuote> = {}): CheckoutQuote {
  return {
    lines: [cartLine()], itemCount: 2, subtotal: 1598, discount: 0, shippingOptions: [], shippingRateId: null, shippingFee: null, total: null,
    paymentMethods: [
      { method: 'CashOnDelivery', name: 'Cash on delivery (COD)', description: 'Pay the courier in cash.', available: true, unavailableReason: null },
      { method: 'GCash', name: 'GCash', description: 'Pay with your GCash wallet.', available: false, unavailableReason: 'Coming soon' },
      { method: 'Maya', name: 'Maya', description: 'Pay with your Maya wallet.', available: false, unavailableReason: 'Coming soon' },
    ],
    problems: ['Enter your delivery address to see delivery options.'], coupon: null, ...overrides,
  };
}

const standard = { id: 'r-std', name: 'Standard', deliveryEstimate: '2–4 days', fee: 99, baseFee: 99, isFree: false };
const express = { id: 'r-exp', name: 'Express', deliveryEstimate: '1 day', fee: 0, baseFee: 199, isFree: true };


function setValue(el: HTMLElement, selector: string, value: string) {
  const input = el.querySelector<HTMLInputElement | HTMLSelectElement>(selector)!;
  input.value = value;
  input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input'));
}

afterEach(() => {
  http.verify();
  localStorage.clear();
});

describe('order link helpers', () => {
  it('keeps the guest token in the fragment and only accepts well-formed tokens', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    expect(orderLink('CH-261201-ABCDE', null)).toBe('/orders/CH-261201-ABCDE');
    expect(orderLink('CH-261201-ABCDE', TOKEN)).toBe(`/orders/CH-261201-ABCDE#token=${TOKEN}`);
    expect(tokenFromFragment(`token=${TOKEN}`)).toBe(TOKEN);
    expect(tokenFromFragment('token=short')).toBeNull();
    expect(tokenFromFragment(null)).toBeNull();
  });
});

describe('CheckoutPage', () => {
  const open = async (user: ApiUser | null, saved = [address()]) => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
    const auth = TestBed.inject(AuthService);
    if (user) auth.setAuthenticatedSession(user);
    else auth.clearSession();
    const fixture = TestBed.createComponent(CheckoutPage);
    fixture.detectChanges();
    await settle(fixture);
    http.expectOne(`${API}/store/regions`).flush(regions);
    if (user) http.expectOne(`${API}/account/addresses`).flush(saved);
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };

  const answerQuote = async (fixture: ComponentFixture<unknown>, body: CheckoutQuote, check?: (b: unknown) => void) => {
    fixture.detectChanges(); // the re-quote effect runs during change detection
    const requests = http.match(`${API}/checkout/quote`);
    expect(requests.length).toBeGreaterThan(0);
    check?.(requests[requests.length - 1].request.body); // the latest request reflects the current choices
    requests.forEach((r) => r.flush(body));
    await settle(fixture);
  };

  it('quotes for the chosen region and places a guest order, then opens the order link', async () => {
    const { fixture, el } = await open(null);
    await answerQuote(fixture, quote(), (b) => expect(b).toEqual({ region: null, shippingRateId: null }));
    expect(el.textContent).toContain('Checking out as a guest.');
    expect(el.querySelector<HTMLButtonElement>('.place')!.disabled).toBe(true);

    setValue(el, '#checkout-email', 'guest@example.test');
    setValue(el, '#ship-name', 'Ana Reyes');
    setValue(el, '#ship-phone', '0918 765 4321');
    setValue(el, '#ship-line1', '45 Osmeña Blvd.');
    setValue(el, '#ship-region', 'VII');
    fixture.detectChanges();
    await answerQuote(fixture, quote({ shippingOptions: [standard, express], problems: ['Choose a delivery option.'] }),
      (b) => expect(b).toEqual({ region: 'VII', shippingRateId: null }));
    expect([...el.querySelectorAll('.choice strong')].map((s) => s.textContent?.trim())).toContain('Express');
    expect(el.textContent).toContain('Free');

    [...el.querySelectorAll<HTMLInputElement>('input[name="rate"]')][0].dispatchEvent(new Event('change'));
    await answerQuote(fixture, quote({ shippingOptions: [standard, express], shippingRateId: 'r-std', shippingFee: 99, total: 1697, problems: [] }),
      (b) => expect(b).toEqual({ region: 'VII', shippingRateId: 'r-std' }));
    expect(el.querySelector('.grand')?.textContent).toContain('₱1,697.00');

    setValue(el, '#ship-province', 'Cebu');
    setValue(el, '#ship-city', 'Cebu City');
    setValue(el, '#ship-barangay', 'Lahug');
    setValue(el, '#ship-postal', '6000');
    fixture.detectChanges();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    el.querySelector<HTMLButtonElement>('.place')!.click();
    const place = http.expectOne(`${API}/orders`);
    const body = place.request.body;
    expect(body.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/);
    expect(body).toMatchObject({
      email: 'guest@example.test', phone: '0918 765 4321', saveAddress: false, shippingRateId: 'r-std', paymentMethod: 'CashOnDelivery', expectedTotal: 1697,
      address: { recipientName: 'Ana Reyes', region: 'VII', province: 'Cebu', city: 'Cebu City', barangay: 'Lahug', postalCode: '6000' },
    });
    place.flush({ order: order(), guestToken: TOKEN, addressSaved: false });
    await settle(fixture);
    http.match(`${API}/cart`).forEach((r) => r.flush({ lines: [], itemCount: 0, subtotal: 0, freeShippingThreshold: null, freeShippingRemaining: null, hasIssues: false }));
    expect(navigate).toHaveBeenCalledWith(`/orders/CH-261201-ABCDE#token=${TOKEN}`, { state: { placed: true } });
  });

  it('uses a saved address for a customer and shows refusals with a fresh quote', async () => {
    const { fixture, el } = await open(customer, [address({ region: 'NCR' })]);
    await answerQuote(fixture, quote({ shippingOptions: [standard], shippingRateId: 'r-std', shippingFee: 99, total: 1697, problems: [] }),
      (b) => expect((b as { region: string }).region).toBe('NCR'));
    expect(el.textContent).toContain(customer.email);
    expect(el.querySelector('#ship-name')).toBeNull(); // saved address chosen

    const key = (fixture.componentInstance as unknown as { idempotencyKey: string }).idempotencyKey;
    el.querySelector<HTMLButtonElement>('.place')!.click();
    const place = http.expectOne(`${API}/orders`);
    expect(place.request.body).toMatchObject({ email: null, phone: '+639171234567', saveAddress: false, address: { recipientName: 'Maria Santos', region: 'NCR' } });
    place.flush({ title: 'Your order total is now ₱1,747.00. Review it before placing your order.' }, { status: 409, statusText: 'Conflict' });
    await settle(fixture);
    expect(el.querySelector('.summary [role="alert"]')?.textContent).toContain('Your order total is now ₱1,747.00');
    await answerQuote(fixture, quote({ shippingOptions: [standard], shippingRateId: 'r-std', shippingFee: 149, total: 1747, problems: [] }));
    expect(el.querySelector('.grand')?.textContent).toContain('₱1,747.00');

    // Retrying keeps the same idempotency key, so a double submit cannot create two orders.
    el.querySelector<HTMLButtonElement>('.place')!.click();
    const retry = http.expectOne(`${API}/orders`);
    expect(retry.request.body.idempotencyKey).toBe(key);
    expect(retry.request.body.expectedTotal).toBe(1747);
    retry.flush({ title: 'Stock changed.' }, { status: 409, statusText: 'Conflict' });
    await settle(fixture);
    http.match(`${API}/checkout/quote`).forEach((r) => r.flush(quote({ problems: [] })));
  });

  it('offers to save a new address for customers and explains missing fields', async () => {
    const { fixture, el } = await open(administrator, []);
    await answerQuote(fixture, quote());
    expect(el.querySelector('.save-address')).not.toBeNull();
    expect(el.querySelector<HTMLInputElement>('#ship-name')!.value).toBe(`${administrator.firstName} ${administrator.lastName}`); // prefilled

    setValue(el, '#ship-region', 'NCR');
    fixture.detectChanges();
    await answerQuote(fixture, quote({ shippingOptions: [standard], shippingRateId: 'r-std', shippingFee: 99, total: 1697, problems: [] }));
    el.querySelector<HTMLButtonElement>('.place')!.click();
    fixture.detectChanges();
    expect(el.querySelector('.summary [role="alert"]')?.textContent).toContain('Enter a Philippine mobile number'); // no phone on file
    http.expectNone(`${API}/orders`);
    http.match(`${API}/checkout/quote`).forEach((r) => r.flush(quote({ problems: [] })));
  });

  it('lists online payment methods greyed out as coming soon and keeps cash on delivery chosen', async () => {
    const { fixture, el } = await open(null);
    await answerQuote(fixture, quote());
    const options = [...el.querySelectorAll<HTMLInputElement>('input[name="payment"]')].map((input) => ({
      name: input.closest('label')?.querySelector('strong')?.textContent,
      disabled: input.disabled,
      checked: input.checked,
      badge: input.closest('label')?.querySelector('.soon')?.textContent ?? null,
    }));
    expect(options).toEqual([
      { name: 'Cash on delivery (COD)', disabled: false, checked: true, badge: null },
      { name: 'GCash', disabled: true, checked: false, badge: 'Coming soon' },
      { name: 'Maya', disabled: true, checked: false, badge: 'Coming soon' },
    ]);
    expect(el.querySelectorAll('.choice.unavailable')).toHaveLength(2);
    expect(el.textContent).not.toContain('No payment method is available right now.');

    // Choosing an unavailable method (e.g. by a script) changes nothing.
    fixture.componentInstance.choosePayment('GCash');
    expect(fixture.componentInstance.payment()).toBe('CashOnDelivery');
  });

  it('says ordering is closed when no payment method can be used', async () => {
    const { fixture, el } = await open(null);
    await answerQuote(fixture, quote({
      paymentMethods: [{ method: 'CashOnDelivery', name: 'Cash on delivery (COD)', description: '', available: false, unavailableReason: 'Not available right now' }],
    }));
    expect(el.textContent).toContain('No payment method is available right now.');
    expect(el.querySelector<HTMLInputElement>('input[name="payment"]')!.disabled).toBe(true);
  });

  it('shows an empty bag', async () => {
    const { fixture, el } = await open(null);
    await answerQuote(fixture, quote({ lines: [], itemCount: 0, subtotal: 0, problems: ['Your bag is empty.'] }));
    expect(el.textContent).toContain('Your bag is empty.');
    expect(el.querySelector('.place')).toBeNull();
  });
});

describe('OrderPage', () => {
  const open = async (fragment: string | null, respond: (r: ReturnType<HttpTestingController['expectOne']>) => void, placed = false) => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ number: 'CH-261201-ABCDE' }), fragment } } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthService).clearSession();
    if (placed) Object.defineProperty(TestBed.inject(Router), 'lastSuccessfulNavigation', { value: () => ({ extras: { state: { placed: true } } }) });
    const fixture = TestBed.createComponent(OrderPage);
    fixture.detectChanges();
    await settle(fixture);
    respond(http.expectOne(`${API}/orders/CH-261201-ABCDE`));
    await settle(fixture);
    return fixture.nativeElement as HTMLElement;
  };

  it('sends the guest token as a header and thanks the customer after placing', async () => {
    const el = await open(`token=${TOKEN}`, (r) => {
      expect(r.request.headers.get('X-Order-Token')).toBe(TOKEN);
      r.flush(order());
    }, true);
    expect(el.querySelector('h1')?.textContent).toContain('Your order is placed');
    expect(el.textContent).toContain('Please prepare ₱1,697.00 in cash');
    expect(el.textContent).toContain('Keep this page’s link');
    expect(el.querySelector('.badge')?.textContent).toContain('Confirmed');
    expect(el.textContent).toContain('Central Visayas (Region VII)');
  });

  it('shows a plain order view and a not-found message', async () => {
    let el = await open(null, (r) => {
      expect(r.request.headers.has('X-Order-Token')).toBe(false);
      r.flush(order());
    });
    expect(el.querySelector('h1')?.textContent).toBe('CH-261201-ABCDE');
    expect(el.textContent).not.toContain('Keep this page’s link');
    http.verify();
    TestBed.resetTestingModule();
    el = await open(null, (r) => r.flush({ title: 'Order not found.' }, { status: 404, statusText: 'Not Found' }));
    expect(el.querySelector('h1')?.textContent).toBe('Order not found');
  });
});

describe('AdminShipping', () => {
  const rate = { id: 'r-1', name: 'Standard', deliveryEstimate: '2–4 days', regions: ['NCR'], fee: 99, freeOver: null, isActive: true, sortOrder: 0, orderCount: 3 };

  const open = async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AdminShipping);
    fixture.detectChanges();
    http.expectOne(`${API}/admin/shipping-rates`).flush([rate, { ...rate, id: 'r-2', name: 'Provincial', regions: [], orderCount: 0 }]);
    http.expectOne(`${API}/store/regions`).flush(regions);
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };

  it('lists rates with their regions and only offers delete for unused ones', async () => {
    const { el } = await open();
    const rows = el.querySelectorAll('tbody tr');
    expect(rows[0].textContent).toContain('National Capital Region (Metro Manila)');
    expect(rows[0].textContent).toContain('3 orders');
    expect(rows[1].textContent).toContain('Nationwide');
    expect(el.querySelector('[aria-label="Delete Standard"]')).toBeNull();
    expect(el.querySelector('[aria-label="Delete Provincial"]')).not.toBeNull();
  });

  it('creates a rate for the ticked regions', async () => {
    const { fixture, el } = await open();
    [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes('New shipping rate'))!.click();
    fixture.detectChanges();
    fixture.componentInstance.form.patchValue({ name: ' Visayas ', deliveryEstimate: '3–5 days', fee: 149.999, freeOver: 2500 });
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.querySelector('form [role="alert"]')?.textContent).toContain('at most 2 decimals');

    fixture.componentInstance.form.patchValue({ fee: 149 });
    const vii = [...el.querySelectorAll<HTMLLabelElement>('.region-list label')].find((l) => l.textContent?.includes('Central Visayas'))!;
    vii.querySelector('input')!.click();
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne((r) => r.method === 'POST');
    expect(request.request.body).toEqual({ name: 'Visayas', deliveryEstimate: '3–5 days', fee: 149, freeOver: 2500, regions: ['VII'], isActive: true, sortOrder: 2 });
    request.flush({ ...rate, id: 'r-3', name: 'Visayas', regions: ['VII'], orderCount: 0 });
    await settle(fixture);
    http.expectOne(`${API}/admin/shipping-rates`).flush([rate]);
    await settle(fixture);
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Shipping rate "Visayas" saved.');
  });
});
