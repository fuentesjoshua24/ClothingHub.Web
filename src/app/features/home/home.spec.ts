import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API, customer } from '../../../testing/test-users';
import { card } from '../../../testing/store-fixtures';
import { ApiUser } from '../../core/auth/auth.models';
import { AuthService } from '../../core/auth/auth.service';
import { StoreHome } from '../../core/store/store.models';
import { Home } from './home';

describe('Home', () => {
  let http: HttpTestingController;

  const render = async (user: ApiUser | null, home: StoreHome | 'error') => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthService).currentUser.set(user);
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    const request = http.expectOne(`${API}/store/home`);
    if (home === 'error') request.error(new ProgressEvent('error'));
    else request.flush(home);
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  const empty: StoreHome = { categories: [], newArrivals: [], featured: [], bestSellers: [], banners: [], collections: [] };
  const links = (el: HTMLElement, selector = '.hero a') => [...el.querySelectorAll(selector)].map((a) => [a.textContent?.trim(), a.getAttribute('href')]);

  afterEach(() => http.verify());

  it('before anything is published: invites guests to register and shows no sample products', async () => {
    const el = await render(null, empty);
    expect(links(el)).toEqual([
      ['Create an account', '/login?mode=register'],
      ['Sign in', '/login'],
    ]);
    expect(el.textContent).toContain('No products are listed yet.');
    expect(el.querySelector('app-product-card')).toBeNull();
    expect(el.textContent).not.toMatch(/₱/);
  });

  it('sends signed-in customers to their account while the shop is empty', async () => {
    expect(links(await render(customer, empty))).toEqual([['Go to my account', '/account']]);
  });

  it('shows live categories and only the product sections that have products', async () => {
    const el = await render(null, {
      categories: [{ name: 'Men', slug: 'men', productCount: 2, imageUrl: '/api/media/men.png' }],
      newArrivals: [card({ id: 'a', name: 'Linen Shirt' }), card({ id: 'b', name: 'Oversized Tee' })],
      featured: [card({ id: 'a', name: 'Linen Shirt' })],
      bestSellers: [],
      banners: [],
      collections: [],
    });
    expect(links(el)).toEqual([['Shop all', '/shop'], ['Create an account', '/login?mode=register']]);
    expect(links(el, '.category-tile')).toEqual([['Men', '/c/men']]);
    expect([...el.querySelectorAll('.section h2')].map((h) => h.textContent)).toEqual(['Shop by category', 'Featured', 'New arrivals']);
    expect(el.querySelectorAll('app-product-card')).toHaveLength(3);
    expect(el.textContent).not.toContain('Shop opening soon');
  });

  it('says the collection could not be loaded when the API fails', async () => {
    const el = await render(null, 'error');
    expect(el.textContent).toContain('The collection could not be loaded right now.');
  });
});
