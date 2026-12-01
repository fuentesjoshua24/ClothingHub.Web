import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API, customer } from '../../../testing/test-users';
import { AuthService } from '../../core/auth/auth.service';
import { VerifyEmail } from './verify-email';

describe('VerifyEmail', () => {
  const render = async (hash: string) => {
    history.replaceState(null, '', `/verify-email${hash}`);
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(VerifyEmail);
    fixture.detectChanges();
    return { http, fixture, el: fixture.nativeElement as HTMLElement };
  };

  it('posts the link details, hides the token and marks the signed-in user verified', async () => {
    const { http, fixture, el } = await render('#email=customer%40example.test&token=abc123');
    TestBed.inject(AuthService).currentUser.set(customer);
    expect(location.hash).toBe('');

    const request = http.expectOne(`${API}/auth/verify-email`);
    expect(request.request.body).toEqual({ email: 'customer@example.test', token: 'abc123' });
    request.flush({ message: 'Email address confirmed.' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.querySelector('[role="status"]')?.textContent).toContain('Email address confirmed.');
    expect(TestBed.inject(AuthService).currentUser()?.emailVerified).toBe(true);
    http.verify();
  });

  it('shows the API error for an expired link', async () => {
    const { http, fixture, el } = await render('#email=customer%40example.test&token=old');
    http.expectOne(`${API}/auth/verify-email`)
      .flush({ title: 'Invalid or expired verification link.' }, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Invalid or expired verification link.');
    http.verify();
  });

  it('explains an incomplete link without calling the API', async () => {
    const { http, fixture, el } = await render('');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain('incomplete');
    http.expectNone(`${API}/auth/verify-email`);
    http.verify();
  });
});
