import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { administrator, API, productManager } from '../../../../testing/test-users';
import { blackMedium, brands, categories, colors, productDetail, sizeGroups } from '../../../../testing/catalog-fixtures';
import { ApiUser } from '../../../core/auth/auth.models';
import { AuthService } from '../../../core/auth/auth.service';
import { Permissions } from '../../../core/auth/permissions';
import { ProductDetail } from '../../../core/catalog/catalog.models';
import { AdminProducts } from './admin-products';
import { ProductEditor } from './product-editor';
import { ProductImages } from './product-images';
import { ProductVariants } from './product-variants';

const viewer: ApiUser = { ...productManager, id: 'viewer', permissions: [Permissions.ProductView] };

let http: HttpTestingController;

function configure(user: ApiUser, routeId: string | null = null) {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(routeId ? { id: routeId } : {}), queryParamMap: convertToParamMap({}) } } },
    ],
  });
  http = TestBed.inject(HttpTestingController);
  TestBed.inject(AuthService).currentUser.set(user);
}

async function settle(fixture: ComponentFixture<unknown>) {
  await new Promise((resolve) => setTimeout(resolve));
  await fixture.whenStable();
  fixture.detectChanges();
}

const button = (root: ParentNode, text: string) =>
  [...root.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim().startsWith(text));

afterEach(() => {
  http.verify();
  vi.unstubAllGlobals();
});

describe('AdminProducts', () => {
  const listUrl = (query: string) => `${API}/admin/products?${query}`;

  it('lists products with price, variants and status, and offers New product to creators', async () => {
    configure(productManager);
    const fixture = TestBed.createComponent(AdminProducts);
    fixture.detectChanges();
    http.expectOne(listUrl('page=1&pageSize=20')).flush({
      items: [{
        id: 'p-1', name: 'Oversized Tee', code: 'TS001', slug: 'oversized-tee', categoryName: 'T-shirts', brandName: 'House Label',
        status: 'Active', basePrice: 699, compareAtPrice: 799, variantCount: 4, activeVariantCount: 3,
        imageUrl: '/api/media/products/p/i.png', updatedAt: '2026-12-01T00:00:00Z',
      }],
      page: 1, pageSize: 20, totalCount: 1,
    });
    http.expectOne(`${API}/admin/catalog/categories`).flush(categories);
    await settle(fixture);
    const el: HTMLElement = fixture.nativeElement;

    const row = el.querySelector('tbody tr')!;
    expect(row.textContent).toContain('Oversized Tee');
    expect(row.textContent).toContain('TS001 · House Label');
    expect(row.textContent).toContain('₱699.00');
    expect(row.querySelector('s')?.textContent).toContain('₱799.00');
    expect(row.textContent).toContain('3 / 4 active');
    expect(row.querySelector('img')?.getAttribute('src')).toBe('http://localhost:5000/api/media/products/p/i.png');
    expect(row.querySelector('a')?.getAttribute('href')).toBe('/admin/products/p-1');
    expect(el.querySelector('a.btn')?.textContent).toContain('New product');
  });

  it('filters by search, category and status, and hides New product without PRODUCT_CREATE', async () => {
    configure(viewer);
    const fixture = TestBed.createComponent(AdminProducts);
    fixture.detectChanges();
    http.expectOne(listUrl('page=1&pageSize=20')).flush({ items: [], page: 1, pageSize: 20, totalCount: 0 });
    http.expectOne(`${API}/admin/catalog/categories`).flush(categories);
    await settle(fixture);
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('a.btn')).toBeNull();

    fixture.componentInstance.filters.setValue({ search: ' TS001-BLK ', categoryId: 'c-men', status: 'Draft' });
    el.querySelector<HTMLFormElement>('form.filters')!.dispatchEvent(new Event('submit'));
    http.expectOne(listUrl('page=1&pageSize=20&search=TS001-BLK&categoryId=c-men&status=Draft'))
      .flush({ items: [], page: 1, pageSize: 20, totalCount: 0 });
    await settle(fixture);
    expect(el.textContent).toContain('No products found.');
  });
});

describe('ProductEditor', () => {
  const loadReferences = () => {
    http.expectOne(`${API}/admin/catalog/categories`).flush(categories);
    http.expectOne(`${API}/admin/catalog/brands`).flush(brands);
    http.expectOne(`${API}/admin/catalog/size-groups`).flush(sizeGroups);
    http.expectOne(`${API}/admin/catalog/colors`).flush(colors);
    http.expectOne(`${API}/admin/catalog/attributes`).flush([
      { id: "a-neck", name: "Neckline", categoryId: null, categoryName: null, options: ["Round", "V-neck"], sortOrder: 0, productCount: 0 },
      { id: "a-heel", name: "Heel", categoryId: "c-women", categoryName: "Women", options: [], sortOrder: 1, productCount: 0 },
    ]);
  };

  const open = async (user: ApiUser, product: ProductDetail | null) => {
    configure(user, product?.id ?? null);
    const fixture = TestBed.createComponent(ProductEditor);
    fixture.detectChanges();
    loadReferences();
    if (product) http.expectOne(`${API}/admin/products/${product.id}`).flush(product);
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };

  it('creates a draft from the details form and opens it', async () => {
    const { fixture, el } = await open(productManager, null);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentInstance.form.patchValue({
      name: ' Oversized Tee ', code: 'ts001', categoryId: 'c-tees', sizeGroupId: 'sg-alpha', basePrice: 799, compareAtPrice: 999,
    });
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));

    const request = http.expectOne(`${API}/admin/products`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toMatchObject({
      name: 'Oversized Tee', code: 'TS001', slug: null, categoryId: 'c-tees', brandId: null, sizeGroupId: 'sg-alpha',
      gender: 'Unisex', fit: null, basePrice: 799, compareAtPrice: 999,
    });
    request.flush(productDetail());
    await settle(fixture);

    expect(navigate).toHaveBeenCalledWith(['/admin/products', 'p-1'], { replaceUrl: true, state: { productCreated: true } });
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Draft created.');
    expect(el.textContent).toContain('Before publishing:');
    expect(button(el, 'Publish')?.disabled).toBe(true);
  });

  it('checks prices locally (compare-at must be higher)', async () => {
    const { fixture, el } = await open(productManager, null);
    fixture.componentInstance.form.patchValue({ name: 'Tee', code: 'TS2', categoryId: 'c-tees', sizeGroupId: 'sg-alpha', basePrice: 799, compareAtPrice: 500 });
    fixture.componentInstance.form.markAllAsTouched();
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.textContent).toContain('Must be higher than the price.');
    http.expectNone(`${API}/admin/products`);
  });

  it('publishes a ready product and then offers unpublish', async () => {
    const ready = productDetail({ variants: [blackMedium], images: [], publishProblems: [] });
    const { fixture, el } = await open(productManager, ready);
    expect(fixture.componentInstance.form.controls.sizeGroupId.disabled).toBe(true); // variants exist

    button(el, 'Publish')!.click();
    http.expectOne(`${API}/admin/products/p-1/publish`).flush({ ...ready, status: 'Active', publishedAt: '2026-12-01T01:00:00Z' });
    await settle(fixture);
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Published');
    expect(button(el, 'Unpublish')).toBeTruthy();
    expect(button(el, 'Publish')).toBeUndefined();
  });

  it('is read-only for product viewers and when archived', async () => {
    const { fixture, el } = await open(viewer, productDetail({ variants: [blackMedium] }));
    expect(fixture.componentInstance.form.disabled).toBe(true);
    expect(button(el, 'Save details')).toBeUndefined();
    expect(button(el, 'Publish')).toBeUndefined();
    expect(el.querySelector('app-product-variants input')).toBeNull();
  });

  it('shows archived products as read-only with a restore action', async () => {
    const { fixture, el } = await open(administrator, productDetail({ status: 'Archived' }));
    expect(fixture.componentInstance.form.disabled).toBe(true);
    expect(el.textContent).toContain('This product is archived and read-only.');
    button(el, 'Restore as draft')!.click();
    http.expectOne(`${API}/admin/products/p-1/restore`).flush(productDetail());
    await settle(fixture);
    expect(fixture.componentInstance.form.enabled).toBe(true);
  });
});

describe('ProductVariants', () => {
  const render = (product: ProductDetail) => {
    configure(productManager);
    const fixture = TestBed.createComponent(ProductVariants);
    fixture.componentRef.setInput('product', product);
    fixture.componentRef.setInput('colors', colors);
    fixture.componentRef.setInput('sizes', sizeGroups[0].sizes);
    fixture.componentRef.setInput('canEdit', true);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };
  const pick = (el: HTMLElement, label: string) =>
    [...el.querySelectorAll<HTMLLabelElement>('label.pick')].find((l) => l.textContent?.trim() === label)!.querySelector('input')!.click();

  it('counts only new colour × size combinations and generates them', async () => {
    const { fixture, el } = render(productDetail({ variants: [blackMedium] }));
    const emitted: ProductDetail[] = [];
    fixture.componentInstance.changed.subscribe((p) => emitted.push(p));
    pick(el, 'Black');
    pick(el, 'White');
    pick(el, 'M');
    fixture.detectChanges();
    expect(button(el, 'Add')?.textContent?.trim()).toBe('Add 1 variant'); // Black M exists

    button(el, 'Add')!.click();
    const request = http.expectOne(`${API}/admin/products/p-1/variants/generate`);
    expect(request.request.body).toEqual({ colorIds: ['col-blk', 'col-wht'], sizeIds: ['s-m'] });
    request.flush(productDetail({ variants: [blackMedium, { ...blackMedium, id: 'v-2', colorId: 'col-wht', colorName: 'White', sku: 'TS001-WHT-M' }] }));
    await settle(fixture);
    expect(emitted[0].variants).toHaveLength(2);
  });

  it('saves an edited variant and validates the price locally', async () => {
    const { fixture, el } = render(productDetail({ variants: [blackMedium] }));
    const price = el.querySelector<HTMLInputElement>('input.price')!;
    price.value = '849.999';
    price.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(el.textContent).toContain('Price: more than ₱0, at most 2 decimals.');
    expect(button(el, 'Save')!.disabled).toBe(true);

    price.value = '849';
    price.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    button(el, 'Save')!.click();
    const request = http.expectOne(`${API}/admin/products/p-1/variants/v-1`);
    expect(request.request.body).toEqual({ sku: 'TS001-BLK-M', barcode: null, priceOverride: 849, isActive: true, lowStockThreshold: null });
    request.flush(productDetail({ variants: [{ ...blackMedium, priceOverride: 849 }] }));
    await settle(fixture);
  });

  it('shows stock with a link to the inventory page and edits the low-stock threshold', async () => {
    const { fixture, el } = render(productDetail({ variants: [{ ...blackMedium, onHand: 9, reserved: 2, available: 7 }] }));
    const stock = el.querySelector('td[data-label="Stock"]')!;
    expect(stock.textContent).toContain('7 available');
    expect(stock.textContent).toContain('2 reserved');
    expect(stock.querySelector('a')?.getAttribute('href')).toBe('/admin/inventory/variants/v-1');

    const low = el.querySelector<HTMLInputElement>('input.low')!;
    low.value = '1.5';
    low.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(el.textContent).toContain('Low-stock alert: a whole number from 0 to 100,000.');
    low.value = '10';
    low.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    button(el, 'Save')!.click();
    const request = http.expectOne(`${API}/admin/products/p-1/variants/v-1`);
    expect(request.request.body).toEqual({ sku: 'TS001-BLK-M', barcode: null, priceOverride: null, isActive: true, lowStockThreshold: 10 });
    request.flush(productDetail({ variants: [{ ...blackMedium, lowStockThreshold: 10 }] }));
    await settle(fixture);
  });
});

describe('ProductImages', () => {
  const render = (product: ProductDetail) => {
    configure(productManager);
    const fixture = TestBed.createComponent(ProductImages);
    fixture.componentRef.setInput('product', product);
    fixture.componentRef.setInput('colors', colors);
    fixture.componentRef.setInput('canEdit', true);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };
  const choose = (el: HTMLElement, file: File) => {
    const input = el.querySelector<HTMLInputElement>('#image-file')!;
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
  };

  it('refuses files that are not JPEG, PNG or WebP before uploading', () => {
    const { fixture, el } = render(productDetail());
    choose(el, new File(['gif'], 'a.gif', { type: 'image/gif' }));
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Choose a JPEG, PNG or WebP image.');
    expect(button(el, 'Upload')!.disabled).toBe(true);
  });

  it('uploads the file as form data with its view and colour', async () => {
    const { fixture, el } = render(productDetail());
    choose(el, new File(['png'], 'front.png', { type: 'image/png' }));
    const color = el.querySelector<HTMLSelectElement>('#image-color')!;
    color.value = 'col-blk';
    color.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    el.querySelector<HTMLFormElement>('form.upload')!.dispatchEvent(new Event('submit'));

    const request = http.expectOne(`${API}/admin/products/p-1/images`);
    const body = request.request.body as FormData;
    expect((body.get('file') as File).name).toBe('front.png');
    expect(body.get('kind')).toBe('Front');
    expect(body.get('colorId')).toBe('col-blk');
    request.flush(productDetail({ images: [{ id: 'i-1', url: '/api/media/x.png', altText: 'Oversized Tee', kind: 'Front', colorId: 'col-blk', sortOrder: 0, contentType: 'image/png', sizeBytes: 3 }] }));
    await settle(fixture);
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Image uploaded.');
  });

  it('moves an image and sends the full new order', async () => {
    const image = (id: string, sortOrder: number) =>
      ({ id, url: `/api/media/${id}.png`, altText: id, kind: 'Front' as const, colorId: null, sortOrder, contentType: 'image/png', sizeBytes: 1 });
    const { fixture, el } = render(productDetail({ images: [image('a', 0), image('b', 1)] }));
    expect(el.querySelector('.main')?.closest('li')?.querySelector('img')?.getAttribute('alt')).toBe('a');
    el.querySelectorAll<HTMLButtonElement>('[aria-label="Move image earlier"]')[1].click();
    const request = http.expectOne(`${API}/admin/products/p-1/images/order`);
    expect(request.request.body).toEqual({ imageIds: ['b', 'a'] });
    request.flush(productDetail({ images: [image('b', 0), image('a', 1)] }));
    await settle(fixture);
  });
});
