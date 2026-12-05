import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { administrator, API, customer, superAdministrator } from '../../../../testing/test-users';
import { ApiUser } from '../../../core/auth/auth.models';
import { Permissions, RoleInfo } from '../../../core/auth/permissions';
import { AuthService } from '../../../core/auth/auth.service';
import { AdminUsers, suspensionEnd } from './admin-users';

describe('AdminUsers', () => {
  let fixture: ComponentFixture<AdminUsers>;
  let http: HttpTestingController;
  let el: HTMLElement;

  const listUrl = (query: string) => `${API}/admin/users?${query}`;
  const otherAdmin: ApiUser = { ...administrator, id: 'admin-2', email: 'second@example.test', firstName: 'Second', lastName: 'Admin' };

  const role = (id: string, name: string, isSystem = false): RoleInfo =>
    ({ id, name, description: '', isSystem, permissions: [], memberCount: 0 });
  const allRoles: RoleInfo[] = [
    role('r-customer', 'Customer', true),
    role('r-super', 'SuperAdministrator', true),
    role('r-admin', 'Administrator'),
    role('r-orders', 'Order Manager'),
  ];

  /** Users with USER_ASSIGN_ROLE also load the role list for the role checkboxes. */
  const setup = (signedIn: ApiUser) => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthService).currentUser.set(signedIn);
    fixture = TestBed.createComponent(AdminUsers);
    el = fixture.nativeElement;
    fixture.detectChanges();
    if (signedIn.permissions.includes(Permissions.UserAssignRole)) http.expectOne(`${API}/admin/roles`).flush(allRoles);
  };

  afterEach(() => http.verify());

  const flushList = async (items: ApiUser[] = [administrator, customer], totalCount = items.length) => {
    http.expectOne(listUrl('page=1&pageSize=20')).flush({ items, page: 1, pageSize: 20, totalCount });
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const settle = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const rows = () => el.querySelectorAll<HTMLTableRowElement>('tbody tr');
  const button = (root: ParentNode, text: string) =>
    [...root.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes(text));
  const manage = async (rowIndex: number) => {
    rows()[rowIndex].querySelector<HTMLButtonElement>('button')!.click();
    fixture.detectChanges();
  };

  it('lists users with name, mobile, role and status, and marks the signed-in administrator', async () => {
    setup(administrator);
    await flushList();

    expect(rows()).toHaveLength(2);
    expect(rows()[0].textContent).toContain('You');
    expect(rows()[0].querySelector('button')).toBeNull();
    expect(rows()[1].textContent).toContain('Maria Santos');
    expect(rows()[1].textContent).toContain('0917 123 4567');
    expect(rows()[1].textContent).toContain('Unverified');
    expect(rows()[1].textContent).toContain('Active');
    expect(rows()[1].querySelector('button')?.textContent).toContain('Manage');
    expect(el.textContent).toContain('2 users');
  });

  it('does not let administrators manage other administrators', async () => {
    setup(administrator);
    await flushList([administrator, otherAdmin]);
    expect(rows()[1].querySelector('button')).toBeNull();
    expect(rows()[1].textContent).toContain('Super admin only');
  });

  it('bans a customer and updates the row', async () => {
    setup(administrator);
    await flushList();
    await manage(1);

    const select = el.querySelector<HTMLSelectElement>('#status')!;
    select.value = 'Banned';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    button(el, 'Apply status')!.click();

    const request = http.expectOne(`${API}/admin/users/${customer.id}/status`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ status: 'Banned', suspendedUntil: null });
    request.flush({ ...customer, status: 'Banned' });
    await settle();

    expect(rows()[1].textContent).toContain('Banned');
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Status set to Banned.');
  });

  it('suspends until the end of the chosen day', async () => {
    setup(administrator);
    await flushList();
    await manage(1);

    const select = el.querySelector<HTMLSelectElement>('#status')!;
    select.value = 'Suspended';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const date = el.querySelector<HTMLInputElement>('#suspend-until')!;
    date.value = '2030-05-01';
    date.dispatchEvent(new Event('input'));
    button(el, 'Apply status')!.click();

    const request = http.expectOne(`${API}/admin/users/${customer.id}/status`);
    expect(request.request.body).toEqual({ status: 'Suspended', suspendedUntil: suspensionEnd('2030-05-01') });
    request.flush({ ...customer, status: 'Suspended', suspendedUntil: suspensionEnd('2030-05-01') });
    await settle();
    expect(rows()[1].textContent).toContain('until');
  });

  it('marks an email as verified and creates a reset link', async () => {
    setup(administrator);
    await flushList();
    await manage(1);

    button(el, 'Mark email as verified')!.click();
    const verify = http.expectOne(`${API}/admin/users/${customer.id}/verify-email`);
    expect(verify.request.method).toBe('POST');
    verify.flush({ ...customer, emailVerified: true });
    await settle();
    expect(rows()[1].textContent).not.toContain('Unverified');

    button(el, 'Create reset link')!.click();
    http.expectOne(`${API}/admin/users/${customer.id}/password-reset-link`)
      .flush({ link: 'http://localhost:4200/reset-password#email=p&token=t', expiresAt: '2030-01-01T01:00:00Z' });
    await settle();
    expect(el.querySelector<HTMLInputElement>('#reset-link')?.value).toContain('/reset-password#email=p&token=t');
  });

  it('hides role management from administrators', async () => {
    setup(administrator);
    await flushList();
    await manage(1);
    expect(el.querySelector('#roles-title')).toBeNull();
  });

  it('lets super administrators grant roles and manage administrators', async () => {
    setup(superAdministrator);
    await flushList([superAdministrator, otherAdmin, customer]);
    expect(rows()[1].querySelector('button')?.textContent).toContain('Manage');

    await manage(2);
    const roleLabels = [...el.querySelectorAll<HTMLLabelElement>('#user-manage label.checkbox-field')].map((l) => l.textContent?.trim());
    expect(roleLabels).toEqual(['Super administrator', 'Administrator', 'Order Manager']); // from the API, never Customer
    const adminBox = [...el.querySelectorAll<HTMLLabelElement>('#user-manage label.checkbox-field')]
      .find((l) => l.textContent?.includes('Administrator') && !l.textContent.includes('Super'))!
      .querySelector('input')!;
    adminBox.click();
    fixture.detectChanges();
    button(el, 'Save roles')!.click();

    const request = http.expectOne(`${API}/admin/users/${customer.id}/roles`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ roles: ['Administrator'] });
    request.flush({ ...customer, roles: ['Administrator', 'Customer'] });
    await settle();
    expect(rows()[2].textContent).toContain('Administrator');
  });

  it('lets a super administrator invite staff with selected roles', async () => {
    setup(superAdministrator);
    await flushList([superAdministrator, customer]);

    for (const [selector, value] of [
      ['#invite-first-name', 'Staff'],
      ['#invite-last-name', 'Member'],
      ['#invite-email', 'staff@example.test'],
    ]) {
      const input = el.querySelector<HTMLInputElement>(selector)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    const roleBox = [...el.querySelectorAll<HTMLInputElement>('.invitation-panel input[type="checkbox"]')]
      .find((input) => input.parentElement?.textContent?.includes('Administrator'))!;
    roleBox.click();
    fixture.detectChanges();
    el.querySelector<HTMLFormElement>('.invite-form')!.dispatchEvent(new Event('submit'));

    const invite = http.expectOne(`${API}/admin/users/invitations`);
    expect(invite.request.method).toBe('POST');
    expect(invite.request.body).toEqual({
      email: 'staff@example.test',
      firstName: 'Staff',
      lastName: 'Member',
      roles: ['Administrator'],
    });
    invite.flush({ message: 'Staff invitation created.' });
    await fixture.whenStable();
    http.expectOne(listUrl('page=1&pageSize=20'))
      .flush({ items: [superAdministrator, customer], page: 1, pageSize: 20, totalCount: 2 });
    await settle();
    expect(el.querySelector('.invitation-panel [role="status"]')?.textContent).toContain('Staff invitation created.');
  });

  it('resends an invitation for a pending staff account', async () => {
    setup(superAdministrator);
    const pending = { ...otherAdmin, invitationPending: true, emailVerified: false };
    await flushList([superAdministrator, pending]);
    expect(rows()[1].textContent).toContain('Invitation pending');
    await manage(1);

    button(el, 'Resend invitation code')!.click();
    const request = http.expectOne(`${API}/admin/users/${pending.id}/invitation`);
    expect(request.request.method).toBe('POST');
    request.flush({ message: 'A new invitation code has been sent.' });
    await settle();
    expect(el.querySelector('#user-manage [role="status"]')?.textContent).toContain('new invitation code');
  });

  it('shows the list but no account actions to staff who can only view users', async () => {
    setup({ ...administrator, id: 'viewer-1', permissions: [Permissions.UserView] });
    await flushList([administrator, customer]);
    expect(rows()[1].textContent).toContain('Maria Santos');
    expect(rows()[1].querySelector('button')).toBeNull();
  });

  it('treats any staff role (not only Administrator) as super-admin-only to manage', async () => {
    setup(administrator);
    await flushList([administrator, { ...customer, id: 'om-1', roles: ['Customer', 'Order Manager'] }]);
    expect(rows()[1].textContent).toContain('Super admin only');
  });

  it('searches by email, name or mobile number', async () => {
    setup(administrator);
    await flushList();
    const input = el.querySelector<HTMLInputElement>('#user-search')!;
    input.value = 'santos';
    input.dispatchEvent(new Event('input'));
    el.querySelector<HTMLFormElement>('form.search')!.dispatchEvent(new Event('submit'));

    http.expectOne(listUrl('page=1&pageSize=20&search=santos')).flush({ items: [customer], page: 1, pageSize: 20, totalCount: 1 });
    await settle();
    expect(rows()).toHaveLength(1);
  });

  it('shows pagination when there is more than one page', async () => {
    setup(administrator);
    await flushList([administrator, customer], 45);
    expect(el.querySelector('.pager')?.textContent).toContain('Page 1 of 3');
  });

  it('shows a clear message when the API answers 403', async () => {
    setup(administrator);
    http.expectOne(listUrl('page=1&pageSize=20')).flush({ title: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    await settle();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Administrator access is required.');
  });
});
