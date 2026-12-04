import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { API } from '../../../../testing/test-users';
import { AuditLogEntry } from '../../../core/auth/permissions';
import { AdminAuditLog, auditActionLabel } from './admin-audit-log';

const entry = (overrides: Partial<AuditLogEntry>): AuditLogEntry => ({
  id: 'a-1',
  createdAt: '2026-12-01T02:00:00Z',
  userId: 'admin-1',
  userEmail: 'admin@example.test',
  action: 'user.status',
  entityType: 'user',
  entityId: 'u-1',
  summary: 'Status set to Banned.',
  ipAddress: '127.0.0.1',
  ...overrides,
});

describe('AdminAuditLog', () => {
  let fixture: ComponentFixture<AdminAuditLog>;
  let http: HttpTestingController;
  let el: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminAuditLog);
    el = fixture.nativeElement;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  const settle = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };

  it('lists entries with who, what and IP; system actions show "System"', async () => {
    http.expectOne(`${API}/admin/audit-log?page=1&pageSize=50`).flush({
      items: [entry({}), entry({ id: 'a-2', userId: null, userEmail: null, action: 'user.bootstrap', ipAddress: null, summary: 'First SuperAdministrator created.' })],
      page: 1,
      pageSize: 50,
      totalCount: 2,
    });
    await settle();

    const rows = el.querySelectorAll('tbody tr');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('admin@example.test');
    expect(rows[0].textContent).toContain('Account status changed');
    expect(rows[0].textContent).toContain('127.0.0.1');
    expect(rows[1].textContent).toContain('System');
    expect(el.textContent).toContain('2 entries');
  });

  it('filters by action and entity type', async () => {
    http.expectOne(`${API}/admin/audit-log?page=1&pageSize=50`).flush({ items: [], page: 1, pageSize: 50, totalCount: 0 });
    await settle();

    for (const [id, value] of [['#audit-action', 'role.update'], ['#audit-entity', 'role']]) {
      const select = el.querySelector<HTMLSelectElement>(id)!;
      select.value = value;
      select.dispatchEvent(new Event('change'));
    }
    el.querySelector<HTMLFormElement>('form.filters')!.dispatchEvent(new Event('submit'));

    http.expectOne(`${API}/admin/audit-log?page=1&pageSize=50&action=role.update&entityType=role`)
      .flush({ items: [], page: 1, pageSize: 50, totalCount: 0 });
    await settle();
    expect(el.textContent).toContain('No entries.');
  });

  it('explains a 403', async () => {
    http.expectOne(`${API}/admin/audit-log?page=1&pageSize=50`).flush({ title: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    await settle();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('You do not have access to the audit log.');
  });
});

describe('auditActionLabel', () => {
  it('labels known actions and falls back to the code', () => {
    expect(auditActionLabel('setting.update')).toBe('Setting changed');
    expect(auditActionLabel('order.cancel')).toBe('order.cancel');
  });
});
