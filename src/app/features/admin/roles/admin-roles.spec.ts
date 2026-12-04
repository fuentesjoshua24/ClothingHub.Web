import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { administrator, API, superAdministrator } from '../../../../testing/test-users';
import { ApiUser } from '../../../core/auth/auth.models';
import { AuthService } from '../../../core/auth/auth.service';
import { PermissionInfo, RoleInfo } from '../../../core/auth/permissions';
import { AdminRoles, groupPermissions } from './admin-roles';

const catalog: PermissionInfo[] = [
  { code: 'DASHBOARD_VIEW', group: 'Dashboard', description: 'View the back-office dashboard', reserved: false },
  { code: 'PRODUCT_VIEW', group: 'Products', description: 'View products and variants', reserved: false },
  { code: 'PRODUCT_CREATE', group: 'Products', description: 'Create products', reserved: false },
  { code: 'USER_VIEW', group: 'Administration', description: 'View user accounts and roles', reserved: false },
  { code: 'USER_ASSIGN_ROLE', group: 'Administration', description: 'Manage roles', reserved: true },
];

const roles: RoleInfo[] = [
  { id: 'r-customer', name: 'Customer', description: 'Every account.', isSystem: true, permissions: [], memberCount: 12 },
  { id: 'r-super', name: 'SuperAdministrator', description: 'Full access.', isSystem: true, permissions: catalog.map((p) => p.code), memberCount: 1 },
  { id: 'r-editor', name: 'Content Editor', description: 'Pages.', isSystem: false, permissions: ['PRODUCT_VIEW'], memberCount: 0 },
  { id: 'r-orders', name: 'Order Manager', description: 'Orders.', isSystem: false, permissions: ['DASHBOARD_VIEW'], memberCount: 2 },
];

describe('AdminRoles', () => {
  let fixture: ComponentFixture<AdminRoles>;
  let http: HttpTestingController;
  let el: HTMLElement;

  const setup = async (user: ApiUser) => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthService).currentUser.set(user);
    fixture = TestBed.createComponent(AdminRoles);
    el = fixture.nativeElement;
    fixture.detectChanges();
    http.expectOne(`${API}/admin/permissions`).flush(catalog);
    http.expectOne(`${API}/admin/roles`).flush(roles);
    await new Promise((resolve) => setTimeout(resolve)); // let Promise.all in ngOnInit settle
    await fixture.whenStable();
    fixture.detectChanges();
  };

  const button = (root: ParentNode, text: string) =>
    [...root.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === text);
  const panel = (name: string) =>
    [...el.querySelectorAll<HTMLElement>('article.role')].find((a) => a.querySelector('h2')?.textContent?.includes(name))!;
  const type = (selector: string, value: string) => {
    const input = el.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
  };
  const permissionBox = (description: string) =>
    [...el.querySelectorAll<HTMLLabelElement>('.permission-group label')]
      .find((l) => l.textContent?.includes(description))!
      .querySelector('input')!;

  afterEach(() => http.verify());

  it('shows every role with its permissions and members, read-only for administrators', async () => {
    await setup(administrator);
    expect(el.querySelectorAll('article.role')).toHaveLength(4);
    expect(panel('Super administrator').textContent).toContain('System');
    expect(panel('Order Manager').textContent).toContain('2 members');
    expect(panel('Content Editor').textContent).toContain('View products and variants');
    expect(button(el, 'New role')).toBeUndefined();
    expect(button(el, 'Edit')).toBeUndefined();
  });

  it('lets super administrators create a role from grouped permissions; reserved ones stay locked', async () => {
    await setup(superAdministrator);
    expect(button(panel('Customer'), 'Edit')).toBeUndefined(); // system roles cannot be edited
    button(el, 'New role')!.click();
    fixture.detectChanges();

    expect(permissionBox('Manage roles').disabled).toBe(true);
    type('#role-name', ' Warehouse Staff ');
    type('#role-description', 'Picks and packs');
    const productsGroup = [...el.querySelectorAll<HTMLElement>('.permission-group')].find((g) => g.textContent?.includes('Products'))!;
    productsGroup.querySelector<HTMLInputElement>('.group-toggle input')!.click();
    fixture.detectChanges();
    el.querySelector<HTMLFormElement>('form.editor')!.dispatchEvent(new Event('submit'));

    const request = http.expectOne(`${API}/admin/roles`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      name: 'Warehouse Staff',
      description: 'Picks and packs',
      permissions: ['PRODUCT_CREATE', 'PRODUCT_VIEW'],
    });
    request.flush({ id: 'r-new', name: 'Warehouse Staff', description: 'Picks and packs', isSystem: false, permissions: ['PRODUCT_CREATE', 'PRODUCT_VIEW'], memberCount: 0 });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.querySelector('[role="status"]')?.textContent).toContain('Role "Warehouse Staff" created.');
    expect(panel('Warehouse Staff')).toBeTruthy();
  });

  it('requires a valid name and at least one permission before calling the API', async () => {
    await setup(superAdministrator);
    button(el, 'New role')!.click();
    fixture.detectChanges();
    type('#role-name', 'Bad  name');
    el.querySelector<HTMLFormElement>('form.editor')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.textContent).toContain('Use 3-50 letters, numbers or single spaces');

    type('#role-name', 'Good Name');
    el.querySelector<HTMLFormElement>('form.editor')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.querySelector('form.editor [role="alert"]')?.textContent).toContain('Choose at least one permission.');
    http.expectNone(`${API}/admin/roles`);
  });

  it('edits a role and shows that members get the change on their next request', async () => {
    await setup(superAdministrator);
    button(panel('Order Manager'), 'Edit')!.click();
    fixture.detectChanges();
    permissionBox('View user accounts and roles').click();
    fixture.detectChanges();
    el.querySelector<HTMLFormElement>('form.editor')!.dispatchEvent(new Event('submit'));

    const request = http.expectOne(`${API}/admin/roles/r-orders`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body.permissions).toEqual(['DASHBOARD_VIEW', 'USER_VIEW']);
    request.flush({ ...roles[3], permissions: ['DASHBOARD_VIEW', 'USER_VIEW'] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('[role="status"]')?.textContent).toContain('on their next request');
  });

  it('only allows deleting roles without members, and shows the API error', async () => {
    await setup(superAdministrator);
    expect(button(panel('Order Manager'), 'Delete')!.disabled).toBe(true);
    vi.stubGlobal('confirm', () => true);

    button(panel('Content Editor'), 'Delete')!.click();
    http.expectOne(`${API}/admin/roles/r-editor`).flush(
      { title: '"Content Editor" is assigned to 1 user. Remove it from them first.' },
      { status: 409, statusText: 'Conflict' },
    );
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Remove it from them first');
    vi.unstubAllGlobals();
  });
});

describe('groupPermissions', () => {
  it('groups the catalogue in API order', () => {
    expect(groupPermissions(catalog).map((g) => [g.name, g.permissions.length])).toEqual([
      ['Dashboard', 1],
      ['Products', 2],
      ['Administration', 2],
    ]);
  });
});
