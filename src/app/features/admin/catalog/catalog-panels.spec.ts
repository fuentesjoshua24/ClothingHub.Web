import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { API } from '../../../../testing/test-users';
import { categories, colors, sizeGroups } from '../../../../testing/catalog-fixtures';
import { AdminCatalog } from './admin-catalog';
import { CategoriesPanel } from './categories-panel';
import { ColorsPanel } from './colors-panel';
import { SizeGroupsPanel } from './size-groups-panel';

describe('Catalogue setup panels', () => {
  let http: HttpTestingController;

  const render = async <T>(component: Type<T>, url: string, body: object) => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
    const fixture: ComponentFixture<T> = TestBed.createComponent(component);
    fixture.detectChanges();
    http.expectOne(url).flush(body);
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };
  const settle = async (fixture: ComponentFixture<unknown>) => {
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const type = (el: HTMLElement, selector: string, value: string) => {
    const input = el.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const button = (root: ParentNode, text: string) =>
    [...root.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === text)!;

  afterEach(() => {
    http.verify();
    vi.unstubAllGlobals();
  });

  it('shows categories as a two-level tree and adds a subcategory under its main category', async () => {
    const { fixture, el } = await render(CategoriesPanel, `${API}/admin/catalog/categories`, categories);
    const rows = el.querySelectorAll('tbody tr');
    expect(rows).toHaveLength(3);
    expect(rows[1].classList).toContain('child');
    expect(rows[1].textContent).toContain('men-t-shirts');

    button(rows[0], 'Add sub').click();
    fixture.detectChanges();
    expect(el.querySelector<HTMLSelectElement>('#category-parent')!.value).toBe('c-men');
    type(el, '#category-name', ' Polo Shirts ');
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));

    const request = http.expectOne(`${API}/admin/catalog/categories`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ name: 'Polo Shirts', parentId: 'c-men', slug: null, description: '', sortOrder: 0, isActive: true });
    request.flush({ ...categories[1], id: 'c-polo', name: 'Polo Shirts' });
    await settle(fixture);
    http.expectOne(`${API}/admin/catalog/categories`).flush(categories);
    await settle(fixture);
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Category "Polo Shirts" saved.');
  });

  it('shows why a category cannot be deleted', async () => {
    const { fixture, el } = await render(CategoriesPanel, `${API}/admin/catalog/categories`, categories);
    vi.stubGlobal('confirm', () => true);
    button(el.querySelectorAll('tbody tr')[1], 'Delete').click();
    http.expectOne(`${API}/admin/catalog/categories/c-tees`)
      .flush({ title: '"T-shirts" has 3 product(s). Move them or make the category inactive instead.' }, { status: 409, statusText: 'Conflict' });
    await settle(fixture);
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('make the category inactive instead');
  });

  it('validates colour codes and hex values before saving', async () => {
    const { fixture, el } = await render(ColorsPanel, `${API}/admin/catalog/colors`, colors);
    expect(el.querySelector('tbody')?.textContent).toContain('BLK');
    button(el, 'New colour').click();
    fixture.detectChanges();
    type(el, '#color-name', 'Teal');
    type(el, '#color-code', 'TOOLONG');
    type(el, '#color-hex', 'teal');
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.textContent).toContain('Use 2-5 letters or numbers.');
    expect(el.textContent).toContain('Use a hex colour like #1A2B3C.');
    http.expectNone(`${API}/admin/catalog/colors`);

    type(el, '#color-code', 'tea');
    type(el, '#color-hex', '#1a2b3c');
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne(`${API}/admin/catalog/colors`);
    expect(request.request.body).toEqual({ name: 'Teal', code: 'TEA', hexCode: '#1a2b3c', sortOrder: 2 });
    request.flush({ id: 'col-teal', name: 'Teal', code: 'TEA', hexCode: '#1A2B3C', sortOrder: 2, variantCount: 0 });
    await settle(fixture);
    http.expectOne(`${API}/admin/catalog/colors`).flush(colors);
    await settle(fixture);
  });

  it('edits sizes as an ordered list and keeps the ids of existing sizes', async () => {
    const { fixture, el } = await render(SizeGroupsPanel, `${API}/admin/catalog/size-groups`, sizeGroups);
    button(el, 'Edit').click();
    fixture.detectChanges();

    el.querySelector<HTMLButtonElement>('[aria-label="Move L up"]')!.click(); // S, L, M
    fixture.detectChanges();
    button(el, 'Add size').click();
    fixture.detectChanges();
    type(el, '#size-3', 'XL');
    fixture.detectChanges();
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));

    const request = http.expectOne(`${API}/admin/catalog/size-groups/sg-alpha`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      name: 'Alpha',
      sizes: [{ id: 's-s', label: 'S' }, { id: 's-l', label: 'L' }, { id: 's-m', label: 'M' }, { label: 'XL' }],
    });
    request.flush(sizeGroups[0]);
    await settle(fixture);
    http.expectOne(`${API}/admin/catalog/size-groups`).flush(sizeGroups);
    await settle(fixture);
  });

  it('refuses duplicate size labels locally', async () => {
    const { fixture, el } = await render(SizeGroupsPanel, `${API}/admin/catalog/size-groups`, sizeGroups);
    button(el, 'Edit').click();
    fixture.detectChanges();
    type(el, '#size-2', 's');
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.querySelector('form [role="alert"]')?.textContent).toContain('Each size can only be listed once.');
    http.expectNone(`${API}/admin/catalog/size-groups/sg-alpha`);
  });

  it('opens the tab named in the URL', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ tab: 'colors' }) } } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AdminCatalog);
    fixture.detectChanges();
    http.expectOne(`${API}/admin/catalog/colors`).flush(colors);
    await settle(fixture);
    expect((fixture.nativeElement as HTMLElement).querySelector('[aria-selected="true"]')?.textContent).toContain('Colours');
  });
});
