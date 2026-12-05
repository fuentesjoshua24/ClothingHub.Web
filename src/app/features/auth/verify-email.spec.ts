import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { API, customer } from '../../../testing/test-users';
import { AuthService } from '../../core/auth/auth.service';
import { VerifyEmail } from './verify-email';

describe('VerifyEmail', () => {
  const render = async (email = 'customer@example.test') => {
    history.replaceState(null, '', `/verify-email?email=${encodeURIComponent(email)}`);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ email }) } } },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(VerifyEmail);
    const el: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    return { http, fixture, el };
  };

  it('posts the six-digit code and marks the signed-in user verified', async () => {
    const { http, fixture, el } = await render();
    TestBed.inject(AuthService).currentUser.set(customer);
    const input = el.querySelector<HTMLInputElement>('#verification-code')!;
    input.value = '123456';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));

    const request = http.expectOne(`${API}/auth/verify-email`);
    expect(request.request.body).toEqual({ email: 'customer@example.test', code: '123456' });
    request.flush({ message: 'Email address confirmed.' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.querySelector('[role="status"]')?.textContent).toContain('Email address confirmed.');
    expect(TestBed.inject(AuthService).currentUser()?.emailVerified).toBe(true);
    http.verify();
  });

  it('shows the API error for an expired code', async () => {
    const { http, fixture, el } = await render();
    const input = el.querySelector<HTMLInputElement>('#verification-code')!;
    input.value = '123456';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    http.expectOne(`${API}/auth/verify-email`)
      .flush({ title: 'Invalid or expired verification code.' }, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Invalid or expired verification code.');
    http.verify();
  });

  it('does not send an incomplete verification request without an email', async () => {
    const { http, fixture, el } = await render('');
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain('verification email is missing');
    http.expectNone(`${API}/auth/verify-email`);
    http.verify();
  });
});
