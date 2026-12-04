import { ProductReviews as ProductReviewsData } from '../../core/engagement/engagement.models';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, ParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { API } from '../../../testing/test-users';
import { card, productList, storeProduct } from '../../../testing/store-fixtures';
import { activeFilterCount, EMPTY_FILTER, filterFromParams, filterToParams } from '../../core/store/store.models';
import { ProductCard } from './product-card';
import { StoreListing } from './store-listing';
import { StoreProduct } from './store-product';
import { CartPage } from './cart-page';
import { cart, cartLine } from '../../../testing/shopping-fixtures';
import { customer } from '../../../testing/test-users';
import { ApiUser } from '../../core/auth/auth.models';
import { AuthService } from '../../core/auth/auth.service';
import { CartService } from '../../core/shopping/cart.service';

let http: HttpTestingController;

async function settle(fixture: ComponentFixture<unknown>) {
  await new Promise((resolve) => setTimeout(resolve));
  await fixture.whenStable();
  fixture.detectChanges();
}

afterEach(() => http?.verify());

describe('store filter helpers', () => {
  it('round-trips filters through the URL and ignores unknown values', () => {
    const filter = filterFromParams(convertToParamMap({
      q: ' tee ', colors: 'blk,WHT', sizes: 'S, M', brands: 'house', gender: 'Women', fit: 'Huge', minPrice: '100', maxPrice: '-5',
      onSale: 'true', inStock: 'yes', sort: 'popular',
    }));
    expect(filter).toEqual({
      q: 'tee', colors: ['BLK', 'WHT'], sizes: ['S', 'M'], brands: ['house'], gender: 'Women', fit: '', minPrice: 100, maxPrice: null,
      onSale: true, inStock: false, sort: 'newest',
    });
    expect(filterToParams(filter)).toEqual({ q: 'tee', colors: 'BLK,WHT', sizes: 'S,M', brands: 'house', gender: 'Women', minPrice: '100', onSale: 'true' });
    expect(filterToParams(EMPTY_FILTER)).toEqual({});
    expect(activeFilterCount(filter)).toBe(8); // 2 colours + 2 sizes + brand + gender + min price + on sale
    const inStock = filterFromParams(convertToParamMap({ inStock: 'true' }));
    expect(inStock.inStock).toBe(true);
    expect(filterToParams(inStock)).toEqual({ inStock: 'true' });
    expect(activeFilterCount(inStock)).toBe(1);
  });
});

describe('ProductCard', () => {
  const render = (overrides: Parameters<typeof card>[0]) => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(ProductCard);
    fixture.componentRef.setInput('product', card(overrides));
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('links to the product and shows price, sale price, badges and swatches', () => {
    const el = render({
      price: 599, maxPrice: 699, compareAtPrice: 799, isNew: true, brandName: 'House Label',
      colors: [{ code: 'BLK', name: 'Black', hex: '#000000' }, { code: 'WHT', name: 'White', hex: '#FFFFFF' }],
    });
    expect(el.querySelector('a')?.getAttribute('href')).toBe('/p/oversized-tee');
    expect(el.querySelector('.price')?.textContent).toContain('From');
    expect(el.querySelector('.sale')?.textContent).toContain('₱599.00');
    expect(el.querySelector('s')?.textContent).toContain('₱799.00');
    expect([...el.querySelectorAll('.badge')].map((b) => b.textContent)).toEqual(['Sale', 'New']);
    expect(el.querySelectorAll('.swatch')).toHaveLength(2);
    expect(el.querySelector('img')?.getAttribute('alt')).toBe('Oversized Tee');
  });

  it('keeps single-price, single-colour products simple', () => {
    const el = render({});
    expect(el.querySelector('.price')?.textContent).not.toContain('From');
    expect(el.querySelector('.swatches')).toBeNull();
    expect(el.querySelector('.badge')).toBeNull();
  });
});

describe('StoreListing', () => {
  let params: BehaviorSubject<ParamMap>;
  let query: BehaviorSubject<ParamMap>;

  const create = async (slug: string | null, queryParams: Record<string, string> = {}) => {
    params = new BehaviorSubject(convertToParamMap(slug ? { slug } : {}));
    query = new BehaviorSubject(convertToParamMap(queryParams));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: params, queryParamMap: query } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(StoreListing);
    fixture.detectChanges();
    http.expectOne(`${API}/store/categories`).flush([
      { id: 'men', parentId: null, name: 'Men', slug: 'men', description: '', productCount: 2 },
      { id: 'tees', parentId: 'men', name: 'T-shirts', slug: 'men-t-shirts', description: '', productCount: 2 },
      { id: 'polos', parentId: 'men', name: 'Polos', slug: 'men-polos', description: '', productCount: 0 },
    ]);
    return fixture;
  };
  const productsUrl = (q: string) => `${API}/store/products?page=1&pageSize=24${q}`;

  it('loads a category with breadcrumb, subcategory links, facets and products', async () => {
    const fixture = await create('men');
    http.expectOne(productsUrl('&category=men')).flush(productList({
      category: { id: 'men', parentId: null, name: 'Men', slug: 'men', description: '', productCount: 2 },
      breadcrumb: [{ name: 'Men', slug: 'men' }],
      totalCount: 30,
      items: [card({ id: 'a' }), card({ id: 'b' })],
    }));
    await settle(fixture);
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('h1')?.textContent).toBe('Men');
    expect(el.querySelector('.count')?.textContent).toContain('30 products');
    expect([...el.querySelectorAll('.subcategories a')].map((a) => a.textContent)).toEqual(['T-shirts']); // Polos has no products
    expect([...el.querySelectorAll('.size-option')].map((b) => b.textContent?.trim())).toEqual(['S', 'M']);
    expect(el.querySelectorAll('app-product-card')).toHaveLength(2);
    expect(el.textContent).toContain('Showing 2 of 30');
  });

  it('puts filter changes in the URL and reloads from it', async () => {
    const fixture = await create(null, { q: 'tee' });
    http.expectOne(productsUrl('&q=tee')).flush(productList());
    await settle(fixture);
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('h1')?.textContent).toContain('Results for “tee”');

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    [...el.querySelectorAll<HTMLButtonElement>('.size-option')].find((b) => b.textContent?.trim() === 'M')!.click();
    expect(navigate).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { q: 'tee', sizes: 'M' } }));
    const inStock = [...el.querySelectorAll<HTMLLabelElement>('label.facet')].find((l) => l.textContent?.includes('In stock only'))!;
    inStock.querySelector('input')!.click();
    expect(navigate).toHaveBeenLastCalledWith([], expect.objectContaining({ queryParams: { q: 'tee', inStock: 'true' } }));

    query.next(convertToParamMap({ q: 'tee', sizes: 'M', sort: 'price-asc' })); // what the router would do
    http.expectOne(productsUrl('&q=tee&sizes=M&sort=price-asc')).flush(productList({ items: [], totalCount: 0 }));
    await settle(fixture);
    expect(el.textContent).toContain('No products match these filters.');
    expect(el.querySelector<HTMLButtonElement>('.filters-toggle')?.textContent).toContain('(1)');
  });

  it('appends the next page on Load more', async () => {
    const fixture = await create(null);
    http.expectOne(productsUrl('')).flush(productList({ totalCount: 2, items: [card({ id: 'a' })] }));
    await settle(fixture);
    const el: HTMLElement = fixture.nativeElement;
    [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes('Load more'))!.click();
    http.expectOne(`${API}/store/products?page=2&pageSize=24`).flush(productList({ page: 2, totalCount: 2, items: [card({ id: 'b' })] }));
    await settle(fixture);
    expect(el.querySelectorAll('app-product-card')).toHaveLength(2);
    expect(el.textContent).not.toContain('Load more');
  });

  it('shows a not-found page for an unknown category', async () => {
    const fixture = await create('nope');
    http.expectOne(productsUrl('&category=nope')).flush({ title: 'Category not found.' }, { status: 404, statusText: 'Not Found' });
    await settle(fixture);
    expect((fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent).toBe('Category not found');
  });
});

/** Answers the reviews section's requests (it reloads when the product or the signed-in user changes). */
function flushReviews(reviews: ProductReviewsData = noReviews()) {
  http.match((r) => r.url.endsWith('/reviews')).forEach((r) => r.flush(reviews));
}

function noReviews(overrides: Partial<ProductReviewsData> = {}): ProductReviewsData {
  return {
    summary: { average: null, count: 0, distribution: [0, 0, 0, 0, 0], runsSmall: 0, trueToSize: 0, runsLarge: 0 },
    reviews: { items: [], page: 1, pageSize: 10, totalCount: 0 },
    me: { signedIn: false, canReview: false, reason: 'Sign in to write a review.', myReview: null },
    ...overrides,
  };
}

describe('StoreProduct', () => {
  const open = async (product = storeProduct()) => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: new BehaviorSubject(convertToParamMap({ slug: product.slug })) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(StoreProduct);
    fixture.detectChanges();
    http.expectOne(`${API}/store/products/${product.slug}`).flush(product);
    await settle(fixture);
    flushReviews();
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };
  const sizeButton = (el: HTMLElement, label: string) =>
    [...el.querySelectorAll<HTMLButtonElement>('button.size')].find((b) => b.textContent?.trim() === label)!;

  it('shows the first colour with its images and disables sizes it does not come in', async () => {
    const { el } = await open();
    expect(el.querySelector('h1')?.textContent).toBe('Oversized Tee');
    expect(el.querySelector('.choice legend strong')?.textContent).toBe('Black');
    expect([...el.querySelectorAll('.thumbs img')].length).toBe(2); // black + colour-neutral detail
    expect(el.querySelector('.main-image img')?.getAttribute('alt')).toBe('Black front');
    expect(sizeButton(el, 'L').disabled).toBe(true);
    expect(sizeButton(el, 'L').getAttribute('aria-label')).toBe('L, not available in Black');
    expect(el.querySelector('.price')?.textContent).toContain('From');
    const addToBag = el.querySelector<HTMLButtonElement>('.add-to-bag')!;
    expect(addToBag.textContent?.trim()).toBe('Choose a size');
    expect(addToBag.disabled).toBe(true);
    expect(el.querySelector('.facts')?.textContent).toContain('Pattern');
  });

  it('switching colour swaps images, keeps only sold sizes and shows the variant price', async () => {
    const { fixture, el } = await open();
    sizeButton(el, 'S').click();
    fixture.detectChanges();
    expect(el.querySelector('.price')?.textContent).toContain('₱849.00');
    expect(el.textContent).toContain('SKU TS001-BLK-S');

    el.querySelector<HTMLButtonElement>('[aria-label="White"]')!.click();
    fixture.detectChanges();
    expect(el.querySelector('.main-image img')?.getAttribute('alt')).toBe('White front');
    expect(el.textContent).not.toContain('SKU'); // S is not sold in white, so the size was cleared
    expect(sizeButton(el, 'L').disabled).toBe(false);
  });

  it('opens and closes the size guide', async () => {
    const { fixture, el } = await open();
    [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes('Size guide'))!.click();
    fixture.detectChanges();
    const dialog = el.querySelector('[role="dialog"]')!;
    expect(dialog.querySelector('h2')?.textContent).toBe('Tops');
    const rows = [...dialog.querySelectorAll('tbody tr')].map((r) => [...r.querySelectorAll('th, td')].map((c) => c.textContent?.trim()));
    expect(rows).toEqual([['S', '91-96', '68'], ['M', '96-101', '—']]);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(el.querySelector('[role="dialog"]')).toBeNull();
  });

  it('hides the size guide link without a chart and shows related products', async () => {
    const { el } = await open(storeProduct({ sizeChart: null }));
    expect(el.textContent).not.toContain('Size guide');
    expect(el.querySelectorAll('.related app-product-card')).toHaveLength(1);
  });

  it('says when a product is no longer sold', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: new BehaviorSubject(convertToParamMap({ slug: 'gone' })) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(StoreProduct);
    fixture.detectChanges();
    http.expectOne(`${API}/store/products/gone`).flush({ title: 'Product not found.' }, { status: 404, statusText: 'Not Found' });
    await settle(fixture);
    expect((fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent).toBe('Product not available');
  });
});

describe('Storefront stock (Batch 4)', () => {
  const open = async (product = storeProduct()) => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: new BehaviorSubject(convertToParamMap({ slug: product.slug })) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(StoreProduct);
    fixture.detectChanges();
    http.expectOne(`${API}/store/products/${product.slug}`).flush(product);
    await settle(fixture);
    flushReviews();
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };
  const sizeButton = (el: HTMLElement, label: string) =>
    [...el.querySelectorAll<HTMLButtonElement>('button.size')].find((b) => b.textContent?.trim() === label)!;
  const withStock = (stock: Record<string, ['InStock' | 'Low' | 'Out', number | null]>) => {
    const product = storeProduct();
    return { ...product, variants: product.variants.map((v) => ({ ...v, stock: stock[v.id]?.[0] ?? v.stock, left: stock[v.id]?.[1] ?? null })) };
  };

  it('strikes through and labels sold-out sizes, and says when only a few are left', async () => {
    const { fixture, el } = await open(withStock({ v1: ['Out', null], v2: ['Low', 2] }));
    const small = sizeButton(el, 'S');
    expect(small.disabled).toBe(true);
    expect(small.classList).toContain('unavailable');
    expect(small.getAttribute('aria-label')).toBe('S, sold out');
    expect(el.textContent).toContain('Sold out in Black: S');

    sizeButton(el, 'M').click();
    fixture.detectChanges();
    expect(el.querySelector('.stock-note')?.textContent).toContain('Only 2 left in Black / M');
    expect(el.querySelector('.stock-note')?.getAttribute('role')).toBe('status');
  });

  it('starts on a colour that is in stock and labels sold-out colours', async () => {
    const { el } = await open(withStock({ v1: ['Out', null], v2: ['Out', null] }));
    expect(el.querySelector('.choice legend strong')?.textContent).toBe('White');
    const black = el.querySelector<HTMLButtonElement>('.swatch-button[aria-label^="Black"]')!;
    expect(black.getAttribute('aria-label')).toBe('Black, sold out');
    expect(black.classList).toContain('sold-out');
  });

  it('marks a product sold out when nothing is available', async () => {
    const { el } = await open(withStock({ v1: ['Out', null], v2: ['Out', null], v3: ['Out', null] }));
    expect(el.querySelector('.badges')?.textContent).toContain('Sold out');
    expect(el.querySelector('.ordering')?.textContent).toContain('Every size and colour of this product is currently out of stock.');
    expect([...el.querySelectorAll<HTMLButtonElement>('button.size')].every((b) => b.disabled)).toBe(true);
  });

  it('shows "In stock" for a plentiful size', async () => {
    const { fixture, el } = await open();
    sizeButton(el, 'M').click();
    fixture.detectChanges();
    expect(el.querySelector('.stock-note')?.textContent?.trim()).toBe('In stock');
  });

  it('badges sold-out product cards', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(ProductCard);
    fixture.componentRef.setInput('product', card({ inStock: false }));
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.badges')?.textContent).toContain('Sold out');
    expect(el.querySelector('.media')?.classList).toContain('unavailable');
  });
});

describe('Add to bag and wishlist (Batch 5)', () => {
  const open = async (user: ApiUser | null = null, product = storeProduct()) => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: new BehaviorSubject(convertToParamMap({ slug: product.slug })) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthService).currentUser.set(user);
    const fixture = TestBed.createComponent(StoreProduct);
    fixture.detectChanges();
    http.expectOne(`${API}/store/products/${product.slug}`).flush(product);
    await settle(fixture);
    flushReviews();
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };
  const sizeButton = (el: HTMLElement, label: string) =>
    [...el.querySelectorAll<HTMLButtonElement>('button.size')].find((b) => b.textContent?.trim() === label)!;

  it('adds the chosen variant and quantity, and updates the bag count', async () => {
    const { fixture, el } = await open();
    sizeButton(el, 'M').click();
    fixture.detectChanges();
    const select = el.querySelector<HTMLSelectElement>('.quantity select')!;
    expect(select.options).toHaveLength(10);
    select.value = '2';
    select.dispatchEvent(new Event('change'));
    el.querySelector<HTMLButtonElement>('.add-to-bag')!.click();
    const request = http.expectOne(`${API}/cart/items`);
    expect(request.request.body).toEqual({ variantId: 'v2', quantity: 2 });
    request.flush(cart());
    await settle(fixture);
    expect(el.querySelector('[role="status"].alert')?.textContent).toContain('Added 2 × Black / M to your bag.');
    expect(TestBed.inject(CartService).count()).toBe(2);
  });

  it('limits the quantity to what is left and shows API refusals', async () => {
    const product = storeProduct();
    const { fixture, el } = await open(null, { ...product, variants: product.variants.map((v) => (v.id === 'v2' ? { ...v, stock: 'Low', left: 3 } : v)) });
    sizeButton(el, 'M').click();
    fixture.detectChanges();
    expect(el.querySelector<HTMLSelectElement>('.quantity select')!.options).toHaveLength(3);
    el.querySelector<HTMLButtonElement>('.add-to-bag')!.click();
    http.expectOne(`${API}/cart/items`).flush({ title: 'Only 1 left in stock.' }, { status: 409, statusText: 'Conflict' });
    await settle(fixture);
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Only 1 left in stock.');
  });

  it('sends guests to sign in from the wishlist button', async () => {
    const { el } = await open(null);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    el.querySelector<HTMLButtonElement>('button.wish')!.click();
    await Promise.resolve();
    expect(navigate).toHaveBeenCalledWith(['/login'], { queryParams: { returnUrl: '/p/oversized-tee' } });
  });

  it('saves and unsaves the product for a signed-in customer', async () => {
    const { fixture, el } = await open(customer);
    const wish = () => el.querySelector<HTMLButtonElement>('button.wish')!;
    expect(wish().getAttribute('aria-pressed')).toBe('false');
    wish().click();
    const add = http.expectOne(`${API}/account/wishlist`);
    expect(add.request.body).toEqual({ productId: 'p-1' });
    add.flush([{ productId: 'p-1', name: 'Oversized Tee', addedAt: '2026-12-01T00:00:00Z', product: card() }]);
    await settle(fixture);
    expect(wish().getAttribute('aria-pressed')).toBe('true');
    expect(wish().getAttribute('aria-label')).toBe('Remove from wishlist');

    wish().click();
    const remove = http.expectOne(`${API}/account/wishlist/p-1`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush([]);
    await settle(fixture);
    expect(wish().getAttribute('aria-pressed')).toBe('false');
  });
});

describe('CartPage', () => {
  const open = async (body = cart()) => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(CartPage);
    fixture.detectChanges();
    http.expectOne(`${API}/cart`).flush(body);
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };

  it('shows lines, subtotal and a link to checkout', async () => {
    const { el } = await open();
    expect(el.querySelector('.line .name')?.getAttribute('href')).toBe('/p/oversized-tee');
    expect(el.querySelector('.line')?.textContent).toContain('Black / M');
    expect(el.querySelector('.summary')?.textContent).toContain('Subtotal (2 items)');
    expect(el.querySelector('a.checkout')?.getAttribute('href')).toBe('/checkout');
  });

  it('changes quantities and removes lines through the API', async () => {
    const { fixture, el } = await open();
    const select = el.querySelector<HTMLSelectElement>('.controls select')!;
    select.value = '3';
    select.dispatchEvent(new Event('change'));
    const patch = http.expectOne(`${API}/cart/items/line-1`);
    expect(patch.request.body).toEqual({ quantity: 3 });
    patch.flush(cart({ lines: [cartLine({ quantity: 3, lineTotal: 2397 })], itemCount: 3, subtotal: 2397 }));
    await settle(fixture);
    expect(el.querySelector('.summary')?.textContent).toContain('Subtotal (3 items)');

    el.querySelector<HTMLButtonElement>('[aria-label="Remove Oversized Tee Black / M"]')!.click();
    http.expectOne(`${API}/cart/items/line-1`).flush(cart({ lines: [], itemCount: 0, subtotal: 0 }));
    await settle(fixture);
    expect(el.textContent).toContain('Your bag is empty.');
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Removed Oversized Tee (Black / M).');
  });

  it('shows the API warnings and free-shipping progress', async () => {
    const { el } = await open(cart({
      lines: [
        cartLine({ issue: 'PriceChanged', message: 'Price changed from ₱799.00 to ₱849.00.', unitPrice: 849, lineTotal: 1698 }),
        cartLine({ id: 'line-2', sku: 'TS001-WHT-L', colorName: 'White', sizeLabel: 'L', issue: 'SoldOut', message: 'Sold out. Remove it to continue.', lineTotal: 0, maxQuantity: 0 }),
      ],
      hasIssues: true, freeShippingThreshold: 2000, freeShippingRemaining: 302, subtotal: 1698,
    }));
    const issues = [...el.querySelectorAll('.issue')].map((p) => p.textContent?.trim());
    expect(issues).toEqual(['Price changed from ₱799.00 to ₱849.00.', 'Sold out. Remove it to continue.']);
    expect(el.querySelectorAll('.controls select')[1].hasAttribute('disabled')).toBe(true);
    expect(el.querySelector('.summary [role="alert"]')?.textContent).toContain('Remove sold-out or unavailable items');
    expect(el.querySelector<HTMLButtonElement>('button.checkout')!.disabled).toBe(true);
    expect(el.querySelector('a.checkout')).toBeNull();
    expect(el.querySelector('.free-shipping')?.textContent).toContain('Spend ₱302.00 more for free shipping');
    expect(el.querySelector('.meter')?.getAttribute('aria-valuenow')).toBe('85');
  });
});
