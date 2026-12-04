import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { inventorySummary } from '../../../../testing/inventory-fixtures';
import { administrator, API, productManager } from '../../../../testing/test-users';
import { ApiUser } from '../../../core/auth/auth.models';
import { AuthService } from '../../../core/auth/auth.service';
import { InventorySummary } from '../../../core/inventory/inventory.models';
import { DashboardSales } from '../../../core/reports/reports.models';
import { dashboard, dashboardSales } from '../../../../testing/report-fixtures';
import { AdminOverview, permissionLabel } from './admin-overview';

describe('AdminOverview', () => {
  let http: HttpTestingController;

  const render = async (user: ApiUser, summary: InventorySummary | 'error' = inventorySummary(), sales: DashboardSales | null = null) => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthService).currentUser.set(user);
    const fixture = TestBed.createComponent(AdminOverview);
    fixture.detectChanges();
    if (user.permissions.includes('DASHBOARD_VIEW')) {
      // The dashboard carries the stock summary for INVENTORY_VIEW.
      const request = http.expectOne((r) => r.url === `${API}/admin/dashboard`);
      if (summary === 'error') request.flush({ title: 'Boom' }, { status: 500, statusText: 'Server Error' });
      else request.flush(dashboard({ stock: user.permissions.includes('INVENTORY_VIEW') ? summary : null, sales }));
      await new Promise((resolve) => setTimeout(resolve));
      fixture.detectChanges();
    } else if (user.permissions.includes('INVENTORY_VIEW')) {
      const request = http.expectOne(`${API}/admin/inventory/summary`);
      if (summary === 'error') request.flush({ title: 'Boom' }, { status: 500, statusText: 'Server Error' });
      else request.flush(summary);
      await new Promise((resolve) => setTimeout(resolve));
      fixture.detectChanges();
    }
    return fixture.nativeElement as HTMLElement;
  };

  afterEach(() => http.verify());

  const pageLinks = (el: HTMLElement) => [...el.querySelectorAll('.pages a')].map((a) => a.getAttribute('href'));

  it('links to every page the permissions open', async () => {
    const el = await render(administrator);
    expect(el.querySelector('h1')?.textContent).toContain('Welcome, Ana');
    expect(pageLinks(el)).toEqual([
      '/admin/reports', '/admin/products', '/admin/catalog', '/admin/orders', '/admin/returns', '/admin/customers', '/admin/promotions', '/admin/reviews', '/admin/content', '/admin/newsletter', '/admin/inventory', '/admin/users', '/admin/roles', '/admin/audit-log', '/admin/shipping', '/admin/settings',
    ]);
  });

  it('shows a product manager the catalogue and stock pages and lists the permissions held', async () => {
    const el = await render(productManager);
    expect(pageLinks(el)).toEqual(['/admin/reports', '/admin/products', '/admin/catalog', '/admin/reviews', '/admin/inventory']);
    expect(el.querySelectorAll('.permissions li')).toHaveLength(productManager.permissions.length);
    expect(el.textContent).toContain('Product Manager');
  });

  it('shows live stock counts and the variants that need attention', async () => {
    const el = await render(productManager);
    const counts = [...el.querySelectorAll('.stock-counts li')].map((li) => `${li.querySelector('strong')?.textContent} ${li.querySelector('span')?.textContent}`);
    expect(counts).toEqual(['7 In stock', '2 Low stock', '1 Out of stock', '3 Reserved for checkouts']);
    expect(el.querySelector('.stock-counts .low a')?.getAttribute('href')).toBe('/admin/inventory?status=Low');
    const attention = [...el.querySelectorAll('.attention a')];
    expect(attention.map((a) => a.getAttribute('href'))).toEqual(['/admin/inventory/variants/v-out', '/admin/inventory/variants/v-low']);
    expect(attention[0].textContent).toContain('0 · Out of stock');
    expect(attention[1].textContent).toContain('3 · Low stock');
  });

  it('says when nothing needs attention', async () => {
    const el = await render(productManager, inventorySummary({ lowStock: 0, outOfStock: 0, needsAttention: [] }));
    expect(el.textContent).toContain('Nothing is low or out of stock.');
  });

  it('reports a failed stock load', async () => {
    const el = await render(productManager, 'error');
    expect(el.textContent).toContain('Unable to load the dashboard.');
    expect(el.textContent).toContain('Unable to load stock levels.');
  });

  it('skips the stock widget without INVENTORY_VIEW', async () => {
    const el = await render({ ...productManager, roles: ['Customer', 'Finance Manager'], permissions: ['REPORT_EXPORT'] });
    expect(el.querySelector('.stock-counts')).toBeNull();
    expect(pageLinks(el)).toEqual([]);
    expect(el.textContent).toContain('None of the back-office pages built so far match your permissions.');
  });

  it('shows the sales dashboard from the API and reloads for another period', async () => {
    const el = await render(administrator, inventorySummary(), dashboardSales());
    const kpis = [...el.querySelectorAll('.kpis li')].map((li) => li.querySelector('span')?.textContent + ': ' + li.querySelector('strong')?.textContent);
    expect(kpis).toEqual(['Sales: ₱4,125.00', 'Orders: 3', 'Average order: ₱1,375.00', 'Refunds: ₱675.00', 'Low or out of stock: 3']);
    expect(el.querySelectorAll('app-bar-chart .bars li')).toHaveLength(2);
    expect(el.querySelector('app-bar-chart figure ul')?.textContent).toContain('Dec 2: ₱2,428.00 (2 orders)');
    expect(el.querySelector('.ranked')?.textContent).toContain('Oversized Tee');
    expect(el.querySelector('.shares')?.textContent).toContain('Men');
    expect(el.querySelector('.shares')?.textContent).toContain('75%');
    expect(el.querySelector('.statuses')?.textContent).toContain('Paid');
    expect(el.querySelector('#dash-recent')).toBeNull(); // the API sent no orders section

    [...el.querySelectorAll<HTMLButtonElement>('.segments button')].find((b) => b.textContent?.includes('7 days'))!.click();
    const request = http.expectOne((r) => r.url === `${API}/admin/dashboard`);
    const from = request.request.params.get('from')!;
    const to = request.request.params.get('to')!;
    expect((Date.parse(to) - Date.parse(from)) / 86_400_000).toBe(6);
    request.flush(dashboard());
    await new Promise((resolve) => setTimeout(resolve));
  });

  it('turns permission codes into readable labels', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    expect(permissionLabel('PRODUCT_VIEW')).toBe('Product view');
    expect(permissionLabel('ORDER_UPDATE_STATUS')).toBe('Order update status');
  });
});
