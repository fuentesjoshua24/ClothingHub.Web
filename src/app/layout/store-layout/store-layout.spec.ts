import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { administrator, API, customer } from '../../../testing/test-users';
import { ApiUser } from '../../core/auth/auth.models';
import { AuthService } from '../../core/auth/auth.service';
import { StoreLayout } from './store-layout';

@Component({ template: '' })
class Blank {}

describe('StoreLayout (public header and footer)', () => {
  let fixture: ComponentFixture<StoreLayout>;
  let http: HttpTestingController;
  let el: HTMLElement;

  /** Renders the layout; `sessionUser` is what GET /users/me returns (null = 401, a guest). */
  const setup = async (sessionUser: ApiUser | null) => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([{ path: '**', component: Blank }])],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(StoreLayout);
    el = fixture.nativeElement;
    fixture.detectChanges();

    const me = http.expectOne(`${API}/users/me`);
    if (sessionUser) me.flush(sessionUser);
    else me.flush({ title: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });
    await fixture.whenStable();
    fixture.detectChanges();
  };

  const headerText = () => el.querySelector('.site-header')?.textContent ?? '';

  afterEach(() => {
    http.verify();
    TestBed.inject(AuthService).clearSession();
    localStorage.clear();
  });

  it('lets guests browse and offers sign-in, without a back office link', async () => {
    await setup(null);
    expect(headerText()).toContain('Sign in');
    expect(headerText()).not.toContain('Back office');
    expect(el.querySelector('router-outlet')).not.toBeNull();
  });

  it('restores a customer session and greets them by first name', async () => {
    await setup(customer);
    expect(headerText()).toContain('Hi, Maria');
    expect(headerText()).toContain('Sign out');
    expect(headerText()).not.toContain('Back office');
  });

  it('shows the back office link to staff only', async () => {
    await setup(administrator);
    const link = [...el.querySelectorAll('.site-header a')].find((a) => a.textContent?.includes('Back office'));
    expect(link?.getAttribute('href')).toBe('/admin');
  });

  it('still renders the store when the API cannot be reached', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([{ path: '**', component: Blank }])],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(StoreLayout);
    el = fixture.nativeElement;
    fixture.detectChanges();
    http.expectOne(`${API}/users/me`).error(new ProgressEvent('error'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(headerText()).toContain('Sign in');
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Cannot reach the API');
  });

  it('signs out through the API and returns to the home page', async () => {
    await setup(customer);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');

    [...el.querySelectorAll<HTMLButtonElement>('.site-header button')].find((b) => b.textContent?.includes('Sign out'))!.click();
    http.expectOne(`${API}/auth/logout`).flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(TestBed.inject(AuthService).currentUser()).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/'], { replaceUrl: true });
    expect(headerText()).toContain('Sign in');
  });
});
