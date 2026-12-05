import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { administrator } from '../../../testing/test-users';
import { AuthService, isSessionIdle, INACTIVITY_TIMEOUT_MS } from './auth.service';

@Component({ template: '' })
class LoginTestComponent {}

describe('AuthService', () => {
  let service: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'login', component: LoginTestComponent }]),
      ],
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('sends login credentials to the API contract', () => {
    service.login('  admin@example.com ', 'secret').subscribe();

    const request = http.expectOne('http://localhost:5000/api/auth/login');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ email: 'admin@example.com', password: 'secret' });
    request.flush({ expiresAt: '2026-01-01T00:00:00Z', user: { ...administrator } });
  });

  it('restores the authenticated session from the API without browser token storage', async () => {
    const user = { ...administrator };
    const session = service.ensureSession();

    const request = http.expectOne('http://localhost:5000/api/users/me');
    expect(request.request.method).toBe('GET');
    request.flush(user);

    expect(await session).toEqual(user);
    expect(service.currentUser()).toEqual(user);
    expect(service.hasRole('Administrator')).toBe(true);
    expect(service.hasRole('SuperAdministrator')).toBe(false);
  });

  it('clears the cookie through the logout endpoint', () => {
    service.logout().subscribe();

    const request = http.expectOne('http://localhost:5000/api/auth/logout');
    expect(request.request.method).toBe('POST');
    request.flush(null);
  });

  it('renews an active cookie session through the API refresh endpoint', () => {
    service.refreshSession().subscribe();

    const request = http.expectOne('http://localhost:5000/api/auth/refresh');
    expect(request.request.method).toBe('POST');
    request.flush({ expiresAt: '2026-01-01T00:15:00Z', user: { ...administrator } });
  });

  it('keeps refresh checks running while the user is active', async () => {
    vi.useFakeTimers();
    const user = { ...administrator };
    service.setAuthenticatedSession(user);

    await vi.advanceTimersByTimeAsync(299_000);
    document.dispatchEvent(new Event('pointermove'));
    await vi.advanceTimersByTimeAsync(1_000);

    const request = http.expectOne('http://localhost:5000/api/auth/refresh');
    request.flush({ expiresAt: '2026-01-01T00:15:00Z', user });
    vi.useRealTimers();
  });

  it('sends trimmed registration details and drops empty optional fields', () => {
    service
      .register({
        email: ' new@example.com ',
        firstName: ' Maria ',
        lastName: ' Santos ',
        phoneNumber: '  ',
        password: 'Password123',
        marketingOptIn: false,
        acceptTerms: true,
      })
      .subscribe();

    const request = http.expectOne('http://localhost:5000/api/auth/register');
    expect(request.request.body).toEqual({
      email: 'new@example.com',
      firstName: 'Maria',
      lastName: 'Santos',
      phoneNumber: undefined,
      password: 'Password123',
      marketingOptIn: false,
      acceptTerms: true,
    });
    request.flush({ message: 'Account created.' });
  });

  it('uses the verification, settings and profile endpoints', () => {
    service.verifyEmail(' a@b.test ', '123456').subscribe();
    const verify = http.expectOne('http://localhost:5000/api/auth/verify-email');
    expect(verify.request.body).toEqual({ email: 'a@b.test', code: '123456' });
    verify.flush({ message: 'ok' });

    service.resendVerification(' a@b.test ').subscribe();
    const resend = http.expectOne('http://localhost:5000/api/auth/resend-verification');
    expect(resend.request.body).toEqual({ email: 'a@b.test' });
    resend.flush({ message: 'sent' });

    service.getSettings().subscribe();
    const settings = http.expectOne('http://localhost:5000/api/auth/settings');
    expect(settings.request.method).toBe('GET');
    settings.flush({ requireEmailVerification: false, emailDeliveryEnabled: false });

    service.updateProfile({ firstName: ' Ana ', lastName: 'Reyes ', phoneNumber: ' ', marketingOptIn: true }).subscribe();
    const profile = http.expectOne('http://localhost:5000/api/users/me');
    expect(profile.request.method).toBe('PATCH');
    expect(profile.request.body).toEqual({ firstName: 'Ana', lastName: 'Reyes', phoneNumber: null, marketingOptIn: true });
    profile.flush(administrator);
  });

  it('requests the signed-in user from the authenticated profile endpoint', () => {
    service.getCurrentUser().subscribe();

    const request = http.expectOne('http://localhost:5000/api/users/me');
    expect(request.request.method).toBe('GET');
    request.flush({ ...administrator });
  });

  it('uses the reset and change password endpoints and request shapes', () => {
    service.forgotPassword(' a@b.test ').subscribe();
    http.expectOne('http://localhost:5000/api/auth/forgot-password').flush({ message: 'sent' });

    service.verifyPasswordResetCode(' a@b.test ', '123456').subscribe();
    const verify = http.expectOne('http://localhost:5000/api/auth/verify-password-reset-code');
    expect(verify.request.body).toEqual({ email: 'a@b.test', code: '123456' });
    verify.flush({ token: 'grant', expiresAt: '2026-01-01T01:00:00Z' });

    service.resetPassword(' admin@example.com ', 'reset-token', 'new-password').subscribe();
    const reset = http.expectOne('http://localhost:5000/api/auth/reset-password');
    expect(reset.request.body).toEqual({
      email: 'admin@example.com',
      token: 'reset-token',
      newPassword: 'new-password',
    });
    reset.flush({ message: 'Password reset successful.' });

    service.changePassword('old-password', 'new-password').subscribe();
    const change = http.expectOne('http://localhost:5000/api/auth/change-password');
    expect(change.request.body).toEqual({
      currentPassword: 'old-password',
      newPassword: 'new-password',
    });
    change.flush(null);

    service.acceptInvitation({
      email: ' staff@example.test ',
      code: '123456',
      newPassword: 'new-password',
      acceptTerms: true,
    }).subscribe();
    const accept = http.expectOne('http://localhost:5000/api/auth/accept-invitation');
    expect(accept.request.body).toEqual({
      email: 'staff@example.test',
      code: '123456',
      newPassword: 'new-password',
      acceptTerms: true,
    });
    accept.flush({ message: 'accepted' });
  });

  it('expires only after the configured ten-minute idle boundary', () => {
    const lastActivity = 1_000_000;

    expect(isSessionIdle(lastActivity, lastActivity + INACTIVITY_TIMEOUT_MS - 1)).toBe(false);
    expect(isSessionIdle(lastActivity, lastActivity + INACTIVITY_TIMEOUT_MS)).toBe(true);
  });

  it('ends a session on refresh when its saved activity is past the idle boundary', async () => {
    localStorage.setItem(
      'clothinghub_last_activity',
      (Date.now() - INACTIVITY_TIMEOUT_MS).toString(),
    );

    const session = service.ensureSession();
    const logoutRequest = http.expectOne('http://localhost:5000/api/auth/logout');
    expect(logoutRequest.request.method).toBe('POST');
    logoutRequest.flush(null);

    expect(await session).toBeNull();
    expect(service.currentUser()).toBeNull();
    expect(localStorage.getItem('clothinghub_last_activity')).toBeNull();
  });
});
