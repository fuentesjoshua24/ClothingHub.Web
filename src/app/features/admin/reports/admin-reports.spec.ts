import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { salesReport } from '../../../../testing/report-fixtures';
import { administrator, API, productManager } from '../../../../testing/test-users';
import { ApiUser } from '../../../core/auth/auth.models';
import { AuthService } from '../../../core/auth/auth.service';
import { addDays, lastDays, periodLabel, phToday } from '../../../core/reports/reports.models';
import { AdminReports } from './admin-reports';

let http: HttpTestingController;

async function settle(fixture: ComponentFixture<unknown>) {
  for (let i = 0; i < 2; i++) {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    fixture.detectChanges();
  }
}

async function render(user: ApiUser) {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
  http = TestBed.inject(HttpTestingController);
  TestBed.inject(AuthService).setAuthenticatedSession(user);
  const fixture = TestBed.createComponent(AdminReports);
  fixture.detectChanges();
  const request = http.expectOne((r) => r.url === `${API}/admin/reports/sales`);
  expect(request.request.params.get('grouping')).toBe('Day');
  request.flush(salesReport());
  await settle(fixture);
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

const button = (el: HTMLElement, text: string) => [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim().startsWith(text));

function setValue(el: HTMLElement, selector: string, value: string) {
  const input = el.querySelector<HTMLInputElement | HTMLSelectElement>(selector)!;
  input.value = value;
  input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input'));
}

afterEach(() => {
  http?.verify();
  vi.restoreAllMocks();
});

describe('report helpers', () => {
  it('works in Philippine days', () => {
    expect(phToday(new Date('2026-12-02T17:30:00Z'))).toBe('2026-12-03'); // 01:30 in Manila
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(lastDays(7, new Date('2026-12-02T04:00:00Z'))).toEqual({ from: '2026-11-26', to: '2026-12-02' });
    expect(periodLabel('2026-11-30', 'Week')).toBe('Week of Nov 30');
    expect(periodLabel('2026-12-01', 'Month')).toBe('Dec 2026');
  });
});

describe('AdminReports', () => {
  it('shows totals, a chart and a table row per period, and reloads for a new range', async () => {
    const { fixture, el } = await render(administrator);
    const totals = [...el.querySelectorAll('.totals li')].map((li) => `${li.querySelector('span')?.textContent}: ${li.querySelector('strong')?.textContent}`);
    expect(totals).toEqual(['Sales: ₱4,125.00', 'Orders: 3', 'Items: 5', 'Average order: ₱1,375.00', 'Refunds: ₱675.00', 'Net: ₱3,450.00']);
    expect(el.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(el.querySelector('tfoot')?.textContent).toContain('₱3,450.00');

    setValue(el, '#rp-from', '2026-01-01');
    setValue(el, '#rp-to', '2026-03-31');
    setValue(el, '#rp-group', 'Month');
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne((r) => r.url === `${API}/admin/reports/sales`);
    expect([request.request.params.get('from'), request.request.params.get('to'), request.request.params.get('grouping')]).toEqual(['2026-01-01', '2026-03-31', 'Month']);
    request.flush(salesReport({ grouping: 'Month', rows: [] }));
    await settle(fixture);
  });

  it('explains a bad range before asking the API', async () => {
    const { fixture, el } = await render(administrator);
    setValue(el, '#rp-from', '2026-03-01');
    setValue(el, '#rp-to', '2026-02-01');
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('on or before');
    setValue(el, '#rp-from', '2024-01-01');
    setValue(el, '#rp-to', '2026-01-01');
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('at most 366 days');
  });

  it('downloads the exports the permissions allow', async () => {
    const { fixture, el } = await render(administrator);
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    expect([...el.querySelectorAll('.exports button')].map((b) => b.textContent?.trim())).toEqual(['Sales for this period', 'Stock levels', 'Customers']);

    button(el, 'Customers')!.click();
    const request = http.expectOne(`${API}/admin/reports/customers/export`);
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['First name']));
    await settle(fixture);
    expect(click).toHaveBeenCalled();
    expect(el.querySelector('[role="status"]')?.textContent).toContain('recorded in the audit log');

    button(el, 'Sales for this period')!.click();
    const sales = http.expectOne((r) => r.url === `${API}/admin/reports/sales/export`);
    expect(sales.request.params.get('grouping')).toBe('Day');
    sales.flush(new Blob(['x']));
    await settle(fixture);
  });

  it('hides exports without REPORT_EXPORT', async () => {
    const { el } = await render(productManager); // REPORT_VIEW only
    expect(el.querySelector('.exports button')).toBeNull();
    expect(el.querySelector('.exports')?.textContent).toContain('Export reports');
  });
});
