import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { administrator, API, customer } from '../../../testing/test-users';
import { AuthService } from '../../core/auth/auth.service';
import { Login } from './login';

@Component({ template: '' })
class Blank {}

describe('Login component', () => {
  let fixture: ComponentFixture<Login>;
  let http: HttpTestingController;
  let el: HTMLElement;

  const type = (selector: string, value: string) => {
    const input = el.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
  };
  const submit = async () => {
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    await fixture.whenStable();
  };
  const clickLink = (text: string) => {
    [...el.querySelectorAll<HTMLButtonElement>('.auth-links button')].find((b) => b.textContent?.includes(text))!.click();
    fixture.detectChanges();
  };

  const create = (query: Record<string, string> = {}, routePath = 'login') => {
    localStorage.clear();
    history.replaceState(null, '', '/login');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: '**', component: Blank }]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(query), routeConfig: { path: routePath } } },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Login);
    el = fixture.nativeElement;
    fixture.detectChanges();
  };

  const signIn = (email = 'customer@example.test', password = 'Password123') => {
    type('#login-email', email);
    type('#login-password', password);
    fixture.detectChanges();
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    return http.expectOne(`${API}/auth/login`);
  };

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('shows field errors and does not call the API for an empty form', async () => {
    create();
    await submit();
    expect(el.textContent).toContain('Enter your email address.');
    expect(el.textContent).toContain('Password is required.');
    http.expectNone(`${API}/auth/login`);
  });

  it('rejects a value that is not an email before calling the API', async () => {
    create();
    type('#login-email', 'just_a_name');
    type('#login-password', 'Password123');
    await submit();
    expect(el.textContent).toContain('Enter a valid email address.');
    http.expectNone(`${API}/auth/login`);
  });

  it('signs a customer in with email, stores the session and returns to the store', async () => {
    create();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');

    const request = signIn();
    expect(request.request.body).toEqual({ email: 'customer@example.test', password: 'Password123' });
    request.flush({ expiresAt: '2026-01-01T00:15:00Z', user: customer });
    await fixture.whenStable();

    expect(TestBed.inject(AuthService).currentUser()).toEqual(customer);
    expect(navigate).toHaveBeenCalledWith('/', { replaceUrl: true });
  });

  it('sends staff to the back office after sign-in', async () => {
    create();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
    signIn('admin@example.test').flush({ expiresAt: '2026-01-01T00:15:00Z', user: administrator });
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith('/admin', { replaceUrl: true });
  });

  it('returns to the page that asked for sign-in, but never to another site', async () => {
    create({ returnUrl: '/account' });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
    signIn().flush({ expiresAt: '2026-01-01T00:15:00Z', user: customer });
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith('/account', { replaceUrl: true });
  });

  it('shows a friendly message for invalid credentials', async () => {
    create();
    signIn('customer@example.test', 'wrong').flush({ title: 'Invalid credentials.' }, { status: 401, statusText: 'Unauthorized' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Incorrect email or password');
  });

  it('lets an unverified customer request a new code using only their email', async () => {
    create();
    type('#login-email', 'pending@example.test');
    clickLink('Resend a code');

    expect(el.querySelector('h1')?.textContent).toContain('Resend verification code');
    expect(el.querySelector<HTMLInputElement>('#resend-verification-email')?.value).toBe('pending@example.test');
    expect(el.querySelector('form input[type="password"]')).toBeNull();

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    type('#resend-verification-email', ' pending@example.test ');
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne(`${API}/auth/resend-verification`);
    expect(request.request.body).toEqual({ email: 'pending@example.test' });
    request.flush({
      message: 'If the account needs verification and email delivery is available, a new code has been sent.',
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.querySelector('[role="status"]')?.textContent).toContain('If the account needs verification');
    expect(el.textContent).toContain('If a code arrives, enter it within 1 hour.');
    el.querySelector<HTMLButtonElement>('.btn-secondary')!.click();
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith(['/verify-email'], {
      queryParams: { email: 'pending@example.test' },
    });
  });

  it('shows the configured email-delivery error if the resend endpoint is unavailable', async () => {
    create();
    clickLink('Resend a code');
    type('#resend-verification-email', 'pending@example.test');
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    http.expectOne(`${API}/auth/resend-verification`).flush(
      { title: "There's a problem sending email right now. Please contact the store administrator." },
      { status: 503, statusText: 'Service Unavailable' },
    );
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain('contact the store administrator');
    expect(el.querySelector('.btn-secondary')).toBeNull();
  });

  it('shows the lockout message when the account is locked', async () => {
    create();
    signIn('customer@example.test', 'wrong').flush(
      { title: 'Too many failed sign-in attempts. Try again in 15 minutes, or reset your password.' },
      { status: 429, statusText: 'Too Many Requests' },
    );
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Try again in 15 minutes');
  });

  it('opens the registration form when linked with ?mode=register', () => {
    create({ mode: 'register' });
    expect(el.querySelector('h1')?.textContent).toContain('Join ClothingHub');
  });

  it('enforces the password policy on registration before calling the API', async () => {
    create();
    clickLink('Create account');
    type('#register-email', 'new@example.test');
    type('#register-password', 'password');
    type('#confirm-password', 'password');
    await submit();

    expect(el.textContent).toContain('at least one letter and one number');
    http.expectNone(`${API}/auth/register`);
  });

  const fillRegistration = (acceptTerms = true) => {
    clickLink('Create account');
    type('#register-first-name', ' Maria ');
    type('#register-last-name', 'Santos');
    type('#register-email', 'new@example.test');
    type('#register-phone', '0917 123 4567');
    type('#register-password', 'Password123');
    type('#confirm-password', 'Password123');
    if (acceptTerms) el.querySelector<HTMLInputElement>('#register-terms')!.click();
    fixture.detectChanges();
  };

  it('registers with names, mobile number, marketing choice and accepted terms', async () => {
    create();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    fillRegistration();
    el.querySelector<HTMLInputElement>('#register-marketing')!.click();
    fixture.detectChanges();

    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne(`${API}/auth/register`);
    expect(request.request.body).toEqual({
      firstName: 'Maria',
      lastName: 'Santos',
      email: 'new@example.test',
      phoneNumber: '0917 123 4567',
      password: 'Password123',
      marketingOptIn: true,
      acceptTerms: true,
    });
    request.flush({ message: 'Account created. Enter the code.' });
    await fixture.whenStable();

    expect(navigate).toHaveBeenCalledWith(['/verify-email'], {
      queryParams: { email: 'new@example.test' },
      replaceUrl: true,
    });
    expect(TestBed.inject(AuthService).currentUser()).toBeNull();
  });

  it('stays on the registration form with the details kept when the code cannot be emailed', async () => {
    create();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    fillRegistration();
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    const title = "We couldn't send a verification code to this email address. Check that it is typed correctly and try again. " +
      "If it still doesn't work, please contact the store administrator.";
    http.expectOne(`${API}/auth/register`).flush({ title, status: 503 }, { status: 503, statusText: 'Service Unavailable' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(navigate).not.toHaveBeenCalled();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(title);
    expect(el.querySelector<HTMLInputElement>('#register-email')!.value).toBe('new@example.test'); // to correct and retry
  });

  it('never pre-ticks marketing consent and sends no phone when it is left empty', async () => {
    create();
    fillRegistration();
    type('#register-phone', '');
    fixture.detectChanges();

    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne(`${API}/auth/register`);
    expect(request.request.body.marketingOptIn).toBe(false);
    expect(request.request.body.phoneNumber).toBeUndefined();
    request.flush({ message: 'Account created. Enter the code.' });
    await fixture.whenStable();
  });

  it('requires the terms, names and a valid mobile number before calling the API', async () => {
    create();
    fillRegistration(false);
    type('#register-first-name', '   ');
    type('#register-phone', '12345');
    await submit();

    expect(el.textContent).toContain('You must accept the terms');
    expect(el.textContent).toContain('First name is required.');
    expect(el.textContent).toContain('Enter a Philippine mobile number');
    http.expectNone(`${API}/auth/register`);
  });

  it('shows the API conflict message when the email is already registered', async () => {
    create();
    fillRegistration();

    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    http.expectOne(`${API}/auth/register`).flush({ title: 'Email is already registered.' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Email is already registered.');
  });

  it('shows the generic forgot-password confirmation', async () => {
    create();
    clickLink('Forgot password?');
    type('#forgot-email', 'someone@example.test');
    fixture.detectChanges();

    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    http.expectOne(`${API}/auth/forgot-password`).flush({ message: 'If that email exists, a reset code has been sent.' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.querySelector('[role="status"]')?.textContent).toContain('If that email exists');
    expect(el.querySelector('h1')?.textContent).toContain('Verify reset code');
  });

  it('verifies a recovery code before showing the password form', async () => {
    create();
    clickLink('Forgot password?');
    type('#forgot-email', 'customer@example.test');
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    http.expectOne(`${API}/auth/forgot-password`).flush({ message: 'If that email exists, a reset code has been sent.' });
    await fixture.whenStable();
    fixture.detectChanges();

    type('#reset-code', '123456');
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    const verify = http.expectOne(`${API}/auth/verify-password-reset-code`);
    expect(verify.request.body).toEqual({ email: 'customer@example.test', code: '123456' });
    verify.flush({ token: 'grant', expiresAt: '2026-01-01T01:00:00Z' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.querySelector('h1')?.textContent).toContain('Set a new password');
    http.verify();
  });

  it('accepts a staff invitation after the invitee verifies their email and accepts the terms', async () => {
    create({ email: 'staff@example.test' }, 'accept-invitation');
    expect(el.querySelector('h1')?.textContent).toContain('Accept your invitation');

    type('#invite-code', '123456');
    type('#invite-password', 'StaffPassword456');
    type('#invite-confirm-password', 'StaffPassword456');
    el.querySelector<HTMLInputElement>('#invite-terms')!.click();
    fixture.detectChanges();
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));

    const request = http.expectOne(`${API}/auth/accept-invitation`);
    expect(request.request.body).toEqual({
      email: 'staff@example.test',
      code: '123456',
      newPassword: 'StaffPassword456',
      acceptTerms: true,
    });
    request.flush({ message: 'Invitation accepted. You can now sign in.' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.querySelector('h1')?.textContent).toContain('Sign in');
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Invitation accepted');
    http.verify();
  });
});

describe('Login component in reset mode', () => {
  it('reads the reset link fragment, hides the token from the URL and submits the new password', async () => {
    history.replaceState(null, '', '/reset-password#email=user%40example.test&token=abc123');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(Login);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('h1')?.textContent).toContain('Set a new password');
    expect(location.hash).toBe('');

    for (const id of ['#reset-password', '#reset-confirm-password']) {
      const input = el.querySelector<HTMLInputElement>(id)!;
      input.value = 'NewPassword456';
      input.dispatchEvent(new Event('input'));
    }
    fixture.detectChanges();
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));

    const request = http.expectOne(`${API}/auth/reset-password`);
    expect(request.request.body).toEqual({ email: 'user@example.test', token: 'abc123', newPassword: 'NewPassword456' });
    request.flush({ message: 'Password reset successful. You can now sign in.' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.querySelector('h1')?.textContent).toContain('Sign in');
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Password reset successful');
    http.verify();
  });
});
