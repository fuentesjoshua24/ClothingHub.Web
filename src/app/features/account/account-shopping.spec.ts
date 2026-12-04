import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { address, regions } from '../../../testing/shopping-fixtures';
import { card } from '../../../testing/store-fixtures';
import { API, customer } from '../../../testing/test-users';
import { AuthService } from '../../core/auth/auth.service';
import { formatAddress } from '../../core/shopping/shopping.models';
import { AccountAddresses } from './account-addresses';
import { AccountWishlist } from './account-wishlist';

let http: HttpTestingController;

async function settle(fixture: ComponentFixture<unknown>) {
  await new Promise((resolve) => setTimeout(resolve));
  await fixture.whenStable();
  fixture.detectChanges();
}

function configure() {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
  http = TestBed.inject(HttpTestingController);
  TestBed.inject(AuthService).currentUser.set(customer);
}

const button = (el: HTMLElement, text: string) =>
  [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === text);

function type(el: HTMLElement, selector: string, value: string) {
  const input = el.querySelector<HTMLInputElement | HTMLSelectElement>(selector)!;
  input.value = value;
  input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input'));
}

afterEach(() => http.verify());

describe('formatAddress', () => {
  it('joins the filled parts and uses the region when there is no province', () => {
    configure();
    expect(formatAddress(address({ line2: 'Near the chapel' }))).toBe(
      'Unit 5B, 123 Rizal St., Near the chapel, San Antonio, Taguig City, National Capital Region (Metro Manila) 1630');
    expect(formatAddress(address({ province: 'Cebu', city: 'Cebu City', postalCode: '6000' }))).toContain('Cebu City, Cebu 6000');
  });
});

describe('AccountAddresses', () => {
  const open = async (list = [address()]) => {
    configure();
    const fixture = TestBed.createComponent(AccountAddresses);
    fixture.detectChanges();
    http.expectOne(`${API}/store/regions`).flush(regions);
    http.expectOne(`${API}/account/addresses`).flush(list);
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };

  it('lists addresses with the default marked', async () => {
    const { el } = await open([address(), address({ id: 'a-2', label: '', recipientName: 'Jose Santos', isDefault: false })]);
    const cards = el.querySelectorAll('.address');
    expect(cards[0].textContent).toContain('Default');
    expect(cards[0].textContent).toContain('0917 123 4567');
    expect(cards[1].querySelector('.address-title')?.textContent).toContain('Jose Santos');
    expect(button(cards[1] as HTMLElement, 'Make default')).toBeDefined();
    expect(button(cards[0] as HTMLElement, 'Make default')).toBeUndefined();
  });

  it('asks for a province outside Metro Manila and saves a new address', async () => {
    const { fixture, el } = await open([]);
    expect(el.textContent).toContain('You have no saved addresses yet.');
    button(el, 'Add an address')!.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.form.controls.isDefault.value).toBe(true); // the first one

    type(el, '#addr-name', 'Ana Reyes');
    type(el, '#addr-phone', '0918 765 4321');
    type(el, '#addr-line1', '45 Osmeña Blvd.');
    type(el, '#addr-region', 'VII');
    fixture.detectChanges();
    type(el, '#addr-city', 'Cebu City');
    type(el, '#addr-barangay', 'Lahug');
    type(el, '#addr-postal', '6000');
    fixture.detectChanges();
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.querySelector('form [role="alert"]')?.textContent).toContain('Enter the province.');
    http.expectNone(`${API}/account/addresses`);

    type(el, '#addr-province', 'Cebu');
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne((r) => r.method === 'POST' && r.url === `${API}/account/addresses`);
    expect(request.request.body).toEqual({
      label: '', recipientName: 'Ana Reyes', phone: '0918 765 4321', line1: '45 Osmeña Blvd.', line2: '', barangay: 'Lahug',
      city: 'Cebu City', province: 'Cebu', region: 'VII', postalCode: '6000', isDefault: true,
    });
    const saved = address({ id: 'a-9', recipientName: 'Ana Reyes', region: 'VII', province: 'Cebu' });
    request.flush(saved);
    await settle(fixture);
    http.expectOne((r) => r.method === 'GET' && r.url === `${API}/account/addresses`).flush([saved]);
    await settle(fixture);
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Address for Ana Reyes saved.');
    expect(el.querySelector('form')).toBeNull();
  });

  it('drops the province for Metro Manila and checks the postal code', async () => {
    const { fixture, el } = await open();
    el.querySelector<HTMLButtonElement>('[aria-label="Edit address for Maria Santos (Home)"]')!.click();
    fixture.detectChanges();
    expect(el.querySelector('#addr-province')).toBeNull();
    type(el, '#addr-postal', '163');
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.querySelector('form [role="alert"]')?.textContent).toContain('Postal code must be 4 digits.');

    type(el, '#addr-postal', '1634');
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne(`${API}/account/addresses/a-1`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body.province).toBe('');
    request.flush({ title: 'You can save up to 10 addresses.' }, { status: 409, statusText: 'Conflict' });
    await settle(fixture);
    expect(el.querySelector('form [role="alert"]')?.textContent).toContain('up to 10');
  });

  it('makes another address the default and deletes one', async () => {
    const { fixture, el } = await open([address(), address({ id: 'a-2', label: 'Office', isDefault: false })]);
    button(el.querySelectorAll<HTMLElement>('.address')[1], 'Make default')!.click();
    http.expectOne(`${API}/account/addresses/a-2/default`).flush(address({ id: 'a-2', label: 'Office' }));
    await settle(fixture);
    http.expectOne(`${API}/account/addresses`).flush([address({ id: 'a-2', label: 'Office' }), address({ isDefault: false })]);
    await settle(fixture);
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Office is now your default address.');

    vi.spyOn(globalThis, 'confirm').mockReturnValue(true);
    el.querySelector<HTMLButtonElement>('[aria-label="Delete address for Maria Santos (Home)"]')!.click();
    const del = http.expectOne((r) => r.method === 'DELETE');
    expect(del.request.url).toBe(`${API}/account/addresses/a-1`);
    del.flush(null, { status: 204, statusText: 'No Content' });
    await settle(fixture);
    http.expectOne(`${API}/account/addresses`).flush([address({ id: 'a-2', label: 'Office' })]);
    await settle(fixture);
    expect(el.querySelectorAll('.address')).toHaveLength(1);
  });
});

describe('AccountWishlist', () => {
  it('shows saved products, lists ones that stopped selling, and removes them', async () => {
    configure();
    const fixture = TestBed.createComponent(AccountWishlist);
    fixture.detectChanges();
    http.expectOne(`${API}/account/wishlist`).flush([
      { productId: 'p-1', name: 'Oversized Tee', addedAt: '2026-12-01T00:00:00Z', product: card() },
      { productId: 'p-old', name: 'Retired Polo', addedAt: '2026-11-01T00:00:00Z', product: null },
    ]);
    await settle(fixture);
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('app-product-card')).toHaveLength(1);
    expect(el.querySelector('.gone')?.textContent).toContain('Retired Polo');

    el.querySelector<HTMLButtonElement>('[aria-label="Remove Retired Polo from wishlist"]')!.click();
    http.expectOne(`${API}/account/wishlist/p-old`).flush([
      { productId: 'p-1', name: 'Oversized Tee', addedAt: '2026-12-01T00:00:00Z', product: card() },
    ]);
    await settle(fixture);
    expect(el.querySelector('.gone')).toBeNull();
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Removed Retired Polo from your wishlist.');
  });

  it('explains an empty wishlist', async () => {
    configure();
    const fixture = TestBed.createComponent(AccountWishlist);
    fixture.detectChanges();
    http.expectOne(`${API}/account/wishlist`).flush([]);
    await settle(fixture);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Nothing saved yet.');
  });
});

describe('AccountNav', () => {
  it('links the account pages and signs out', async () => {
    configure();
    const { AccountNav } = await import('./account-nav');
    const fixture = TestBed.createComponent(AccountNav);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect([...el.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['/account', '/account/orders', '/account/returns', '/account/reviews', '/account/notifications', '/account/addresses', '/account/wishlist']);
    const { Router } = await import('@angular/router');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    el.querySelector<HTMLButtonElement>('.sign-out')!.click();
    http.expectOne(`${API}/auth/logout`).flush(null, { status: 204, statusText: 'No Content' });
    await settle(fixture);
    expect(TestBed.inject(AuthService).currentUser()).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/'], { replaceUrl: true });
  });
});
