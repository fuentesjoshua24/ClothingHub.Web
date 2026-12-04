import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { administrator, API, customer } from '../../../testing/test-users';
import { ApiUser } from '../../core/auth/auth.models';
import { AuthService } from '../../core/auth/auth.service';
import { Cart, EMPTY_CART } from '../../core/shopping/shopping.models';
import { StoreContent } from '../../core/store/store.models';
import { StoreLayout } from './store-layout';

@Component({ template: '' })
class Blank {}

describe('StoreLayout (public header and footer)', () => {
  let fixture: ComponentFixture<StoreLayout>;
  let http: HttpTestingController;
  let el: HTMLElement;

  /** Renders the layout; `sessionUser` is what GET /users/me returns (null = 401, a guest). */
  /** Answers the bag and wishlist requests the layout makes whenever the signed-in user changes. */
  const flushShopping = (cart: Cart = EMPTY_CART) => {
    http.match(`${API}/cart`).forEach((r) => r.flush(cart));
    http.match(`${API}/account/wishlist`).forEach((r) => r.flush([]));
    http.match(`${API}/account/notifications/unread-count`).forEach((r) => r.flush({ unreadCount }));
  };
  let unreadCount = 0;
  let content: StoreContent = { announcement: '', footerPages: [] };

  const setup = async (sessionUser: ApiUser | null, cart: Cart = EMPTY_CART) => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([{ path: '**', component: Blank }])],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(StoreLayout);
    el = fixture.nativeElement;
    fixture.detectChanges();

    const me = http.expectOne(`${API}/users/me`);
    if (sessionUser) me.flush(sessionUser);
    else me.flush({ title: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });
    http.expectOne(`${API}/store/categories`).flush(storeCategories);
    http.expectOne(`${API}/store/content`).flush(content);
    await fixture.whenStable();
    fixture.detectChanges();
    flushShopping(cart);
    await fixture.whenStable();
    fixture.detectChanges();
  };

  const storeCategories = [
    { id: 'men', parentId: null, name: 'Men', slug: 'men', description: '', productCount: 3 },
    { id: 'tees', parentId: 'men', name: 'T-shirts', slug: 'men-t-shirts', description: '', productCount: 3 },
    { id: 'kids', parentId: null, name: 'Kids', slug: 'kids', description: '', productCount: 0 },
  ];

  it('lists main categories that have products, and searches', async () => {
    await setup(null);
    const nav = [...el.querySelectorAll('.category-nav a')].map((a) => [a.textContent?.trim(), a.getAttribute('href')]);
    expect(nav).toEqual([['Shop all', '/shop'], ['Men', '/c/men']]); // Kids has no products; subcategories are not in the bar

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    [...el.querySelectorAll<HTMLButtonElement>('.site-header button')].find((b) => b.textContent?.includes('Search'))!.click();
    fixture.detectChanges();
    const input = el.querySelector<HTMLInputElement>('#site-search-input')!;
    input.value = '  linen shirt ';
    el.querySelector<HTMLFormElement>('#site-search')!.dispatchEvent(new Event('submit'));
    expect(navigate).toHaveBeenCalledWith(['/search'], { queryParams: { q: 'linen shirt' } });
  });

  const headerText = () => el.querySelector('.site-header')?.textContent ?? '';

  afterEach(() => {
    http.verify();
    TestBed.inject(AuthService).clearSession();
    localStorage.clear();
    unreadCount = 0;
    content = { announcement: '', footerPages: [] };
  });

  it('shows the announcement, published footer pages and the newsletter sign-up', async () => {
    content = { announcement: 'Free delivery over ₱2,000', footerPages: [{ slug: 'faq', title: 'FAQ' }] };
    await setup(null);
    expect(el.querySelector('.announcement')?.textContent?.trim()).toBe('Free delivery over ₱2,000');
    const footer = [...el.querySelectorAll('.site-footer nav a')].map((a) => [a.textContent?.trim(), a.getAttribute('href')]);
    expect(footer[0]).toEqual(['FAQ', '/pages/faq']);
    expect(el.querySelector('app-newsletter-signup')).not.toBeNull();
    expect(el.querySelector('.notifications-link')).toBeNull(); // guests have no notifications
  });

  it('shows signed-in customers their unread notifications', async () => {
    unreadCount = 3;
    await setup(customer);
    const bell = el.querySelector('.notifications-link')!;
    expect(bell.getAttribute('href')).toBe('/account/notifications');
    expect(bell.getAttribute('aria-label')).toBe('Notifications, 3 unread');
    expect(bell.querySelector('.bag-count')?.textContent).toBe('3');
    expect(el.querySelector('.announcement')).toBeNull();
  });

  it('lets guests browse and offers sign-in, without a back office link', async () => {
    await setup(null);
    expect(headerText()).toContain('Sign in');
    expect(headerText()).not.toContain('Back office');
    expect(el.querySelector('router-outlet')).not.toBeNull();
  });

  it('restores a customer session and greets them by first name', async () => {
    await setup(customer);
    expect(headerText()).toContain('Hi, Maria');
    expect(headerText()).toContain('Sign out');
    expect(headerText()).not.toContain('Back office');
  });

  it('shows the back office link to staff only', async () => {
    await setup(administrator);
    const link = [...el.querySelectorAll('.site-header a')].find((a) => a.textContent?.includes('Back office'));
    expect(link?.getAttribute('href')).toBe('/admin');
  });

  it('still renders the store when the API cannot be reached', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([{ path: '**', component: Blank }])],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(StoreLayout);
    el = fixture.nativeElement;
    fixture.detectChanges();
    http.expectOne(`${API}/users/me`).error(new ProgressEvent('error'));
    http.expectOne(`${API}/store/categories`).error(new ProgressEvent('error'));
    http.expectOne(`${API}/store/content`).error(new ProgressEvent('error'));
    http.match(`${API}/cart`).forEach((r) => r.error(new ProgressEvent('error')));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(headerText()).toContain('Sign in');
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Cannot reach the API');
  });

  it('signs out through the API and returns to the home page', async () => {
    await setup(customer);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');

    [...el.querySelectorAll<HTMLButtonElement>('.site-header button')].find((b) => b.textContent?.includes('Sign out'))!.click();
    http.expectOne(`${API}/auth/logout`).flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();
    fixture.detectChanges();
    flushShopping(); // the bag reloads as a guest

    expect(TestBed.inject(AuthService).currentUser()).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/'], { replaceUrl: true });
    expect(headerText()).toContain('Sign in');
  });

  it('shows the bag count to everyone and the wishlist to signed-in customers', async () => {
    await setup(null, { ...EMPTY_CART, itemCount: 3 });
    const bag = el.querySelector('.bag-link')!;
    expect(bag.getAttribute('href')).toBe('/cart');
    expect(bag.getAttribute('aria-label')).toBe('Bag, 3 items');
    expect(bag.querySelector('.bag-count')?.textContent).toBe('3');
    expect(el.querySelector('[aria-label="Wishlist"]')).toBeNull();
  });

  it('reloads the bag and wishlist for a signed-in customer', async () => {
    await setup(customer, { ...EMPTY_CART, itemCount: 1 });
    expect(el.querySelector('.bag-link')?.getAttribute('aria-label')).toBe('Bag, 1 item');
    expect(el.querySelector('[aria-label="Wishlist"]')?.getAttribute('href')).toBe('/account/wishlist');
  });
});
