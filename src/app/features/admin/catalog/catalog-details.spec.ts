import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API, productManager } from '../../../../testing/test-users';
import { brands, categories, productDetail, sizeGroups } from '../../../../testing/catalog-fixtures';
import { AuthService } from '../../../core/auth/auth.service';
import { Attribute } from '../../../core/catalog/catalog.models';
import { ProductAttributes } from '../products/product-attributes';
import { AttributesPanel, parseOptions } from './attributes-panel';
import { SizeChartsPanel } from './size-charts-panel';

let http: HttpTestingController;

async function settle(fixture: ComponentFixture<unknown>) {
  await new Promise((resolve) => setTimeout(resolve));
  await fixture.whenStable();
  fixture.detectChanges();
}

function configure() {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
  http = TestBed.inject(HttpTestingController);
  TestBed.inject(AuthService).currentUser.set(productManager);
}

const neckline: Attribute = { id: 'a-neck', name: 'Neckline', categoryId: null, categoryName: null, options: ['Round', 'V-neck'], sortOrder: 0, productCount: 0 };
const fabric: Attribute = { id: 'a-fabric', name: 'Fabric note', categoryId: null, categoryName: null, options: [], sortOrder: 1, productCount: 0 };

afterEach(() => http.verify());

describe('SizeChartsPanel', () => {
  const open = async () => {
    configure();
    const fixture = TestBed.createComponent(SizeChartsPanel);
    fixture.detectChanges();
    http.expectOne(`${API}/admin/catalog/size-charts`).flush([]);
    http.expectOne(`${API}/admin/catalog/categories`).flush(categories);
    http.expectOne(`${API}/admin/catalog/brands`).flush(brands);
    http.expectOne(`${API}/admin/catalog/size-groups`).flush(sizeGroups);
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };
  const type = (el: HTMLElement, selector: string, value: string) => {
    const input = el.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };

  it('builds a chart from the size grid and sends only filled sizes', async () => {
    const { fixture, el } = await open();
    expect(el.textContent).toContain('No size charts yet.');
    [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes('New size chart'))!.click();
    fixture.detectChanges();

    type(el, '#chart-name', 'Tees');
    const category = el.querySelector<HTMLSelectElement>('#chart-category')!;
    category.value = 'c-tees';
    category.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    type(el, '[aria-label="Chest for S"]', '91-96');
    type(el, '[aria-label="Length for M"]', '70');
    fixture.detectChanges();
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));

    const request = http.expectOne(`${API}/admin/catalog/size-charts`);
    expect(request.request.body).toEqual({
      name: 'Tees', categoryId: 'c-tees', brandId: null, sizeGroupId: 'sg-alpha', columns: ['Chest', 'Length'], note: '',
      rows: [{ sizeId: 's-s', values: ['91-96', ''] }, { sizeId: 's-m', values: ['', '70'] }],
    });
    request.flush({
      id: 'ch-1', name: 'Tees', categoryId: 'c-tees', categoryName: 'T-shirts', brandId: null, brandName: null, sizeGroupId: 'sg-alpha',
      sizeGroupName: 'Alpha', columns: ['Chest', 'Length'], rows: [], note: '', updatedAt: '2026-12-01T00:00:00Z',
    });
    await settle(fixture);
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Size chart "Tees" saved.');
  });

  it('refuses a chart without values or with duplicate columns', async () => {
    const { fixture, el } = await open();
    [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes('New size chart'))!.click();
    fixture.detectChanges();
    type(el, '#chart-name', 'Tees');
    const category = el.querySelector<HTMLSelectElement>('#chart-category')!;
    category.value = 'c-tees';
    category.dispatchEvent(new Event('change'));
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.querySelector('form [role="alert"]')?.textContent).toContain('Fill in at least one size.');

    type(el, '#col-1', 'chest');
    fixture.detectChanges();
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.querySelector('form [role="alert"]')?.textContent).toContain('Column names must be different.');
    http.expectNone(`${API}/admin/catalog/size-charts`);
  });
});

describe('AttributesPanel', () => {
  it('parses comma-separated options', () => {
    expect(parseOptions(' Plain, Striped , ,Floral')).toEqual(['Plain', 'Striped', 'Floral']);
  });

  it('creates an attribute scoped to a category', async () => {
    configure();
    const fixture = TestBed.createComponent(AttributesPanel);
    fixture.detectChanges();
    http.expectOne(`${API}/admin/catalog/attributes`).flush([neckline]);
    http.expectOne(`${API}/admin/catalog/categories`).flush(categories);
    await settle(fixture);
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('tbody')?.textContent).toContain('Every category');

    [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes('New attribute'))!.click();
    fixture.detectChanges();
    fixture.componentInstance.form.setValue({ name: 'Rise', categoryId: 'c-women', options: 'Low, Mid, High', sortOrder: 3 });
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne(`${API}/admin/catalog/attributes`);
    expect(request.request.body).toEqual({ name: 'Rise', categoryId: 'c-women', options: ['Low', 'Mid', 'High'], sortOrder: 3 });
    request.flush({ id: 'a-rise', name: 'Rise', categoryId: 'c-women', categoryName: 'Women', options: ['Low', 'Mid', 'High'], sortOrder: 3, productCount: 0 });
    await settle(fixture);
    expect(el.querySelector('tbody')?.textContent).toContain('Women');
  });
});

describe('ProductAttributes', () => {
  it('offers options or free text for each applicable attribute and saves only filled values', async () => {
    configure();
    const fixture = TestBed.createComponent(ProductAttributes);
    fixture.componentRef.setInput('product', productDetail({ attributeValues: [{ attributeId: 'a-neck', name: 'Neckline', value: 'Round' }] }));
    fixture.componentRef.setInput('attributes', [neckline, fabric]);
    fixture.componentRef.setInput('canEdit', true);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector<HTMLSelectElement>('#attr-a-neck')!.value).toBe('Round');

    const select = el.querySelector<HTMLSelectElement>('#attr-a-neck')!;
    select.value = 'V-neck';
    select.dispatchEvent(new Event('change'));
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne(`${API}/admin/products/p-1/attributes`);
    expect(request.request.body).toEqual({ values: [{ attributeId: 'a-neck', value: 'V-neck' }] });
    request.flush(productDetail({ attributeValues: [{ attributeId: 'a-neck', name: 'Neckline', value: 'V-neck' }] }));
    await settle(fixture);
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Attributes saved.');
  });
});
