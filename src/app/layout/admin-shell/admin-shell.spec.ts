import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { administrator, API, productManager } from '../../../testing/test-users';
import { ApiUser } from '../../core/auth/auth.models';
import { AuthService } from '../../core/auth/auth.service';
import { AdminShell } from './admin-shell';

@Component({ template: '' })
class Blank {}

describe('AdminShell (layout, sidebar, menu button)', () => {
  let fixture: ComponentFixture<AdminShell>;
  let http: HttpTestingController;
  let el: HTMLElement;

  const setup = (user: ApiUser, desktop: boolean) => {
    // jsdom has no matchMedia; provide one that reports the requested viewport.
    vi.stubGlobal('matchMedia', (query: string) =>
      ({ matches: desktop, media: query, addEventListener: () => {}, removeEventListener: () => {} }) as unknown as MediaQueryList,
    );
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: '**', component: Blank }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthService).currentUser.set(user);
    fixture = TestBed.createComponent(AdminShell);
    el = fixture.nativeElement;
    fixture.detectChanges();
  };

  const navLabels = () => [...el.querySelectorAll('app-sidebar nav a')].map((a) => a.textContent?.trim());
  const menuButton = () => el.querySelector<HTMLButtonElement>('app-menu-button button')!;
  const sidebarOpen = () => el.querySelector('app-sidebar')!.classList.contains('open');

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('shows the back-office navigation the permissions allow, and a link back to the store', () => {
    setup(administrator, true);
    expect(navLabels()).toEqual(['Overview', 'Reports', 'Products', 'Catalogue setup', 'Orders', 'Returns', 'Customers', 'Promotions', 'Reviews', 'Content', 'Newsletter', 'Inventory', 'Users', 'Roles', 'Audit log', 'Shipping', 'Settings']);
    expect(el.querySelector('app-sidebar .store-link')?.getAttribute('href')).toBe('/');
  });

  it('shows a product manager the overview, catalogue and stock pages', () => {
    setup(productManager, true);
    expect(navLabels()).toEqual(['Overview', 'Reports', 'Products', 'Catalogue setup', 'Reviews', 'Inventory']);
  });

  it('shows the signed-in staff member in the top bar', () => {
    setup(administrator, true);
    const profile = el.querySelector('.profile')?.textContent ?? '';
    expect(profile).toContain('Ana Reyes');
    expect(profile).toContain('AR');
    expect(profile).toContain('Administrator');
    expect(profile).not.toContain(administrator.email);
  });

  it('on mobile the menu button opens the drawer and navigation closes it', () => {
    setup(administrator, false);
    expect(sidebarOpen()).toBe(false);
    expect(menuButton().getAttribute('aria-expanded')).toBe('false');

    menuButton().click();
    fixture.detectChanges();
    expect(sidebarOpen()).toBe(true);
    expect(menuButton().getAttribute('aria-expanded')).toBe('true');

    el.querySelector<HTMLAnchorElement>('app-sidebar nav a')!.click();
    fixture.detectChanges();
    expect(sidebarOpen()).toBe(false);
  });

  it('on mobile Escape and the backdrop close the drawer', () => {
    setup(administrator, false);
    menuButton().click();
    fixture.detectChanges();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(sidebarOpen()).toBe(false);

    menuButton().click();
    fixture.detectChanges();
    el.querySelector<HTMLElement>('app-sidebar .backdrop')!.click();
    fixture.detectChanges();
    expect(sidebarOpen()).toBe(false);
  });

  it('on desktop the sidebar is docked, stays open on navigation and can be collapsed', () => {
    setup(administrator, true);
    expect(sidebarOpen()).toBe(true);

    el.querySelector<HTMLAnchorElement>('app-sidebar nav a')!.click();
    fixture.detectChanges();
    expect(sidebarOpen()).toBe(true);

    menuButton().click();
    fixture.detectChanges();
    expect(sidebarOpen()).toBe(false);
  });

  it('signs out through the API and returns to login', async () => {
    setup(administrator, true);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');

    el.querySelector<HTMLButtonElement>('app-sidebar .logout')!.click();
    http.expectOne(`${API}/auth/logout`).flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();

    expect(TestBed.inject(AuthService).currentUser()).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/login'], { replaceUrl: true });
  });

  it('keeps the user signed in and shows an error when sign-out fails', async () => {
    setup(administrator, true);
    el.querySelector<HTMLButtonElement>('app-sidebar .logout')!.click();
    http.expectOne(`${API}/auth/logout`).error(new ProgressEvent('error'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Unable to sign out');
    expect(TestBed.inject(AuthService).currentUser()).toEqual(administrator);
  });
});
