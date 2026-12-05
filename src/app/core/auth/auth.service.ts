import { DOCUMENT } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { API_UNREACHABLE_MESSAGE } from '../http/api-error';
import {
  ApiUser,
  AcceptInvitationRequest,
  AuthResponse,
  AuthSettings,
  ChangePasswordRequest,
  ForgotPasswordRequest,
  LoginRequest,
  MessageResponse,
  PasswordResetGrantResponse,
  RegisterRequest,
  ResetPasswordRequest,
  UpdateProfileRequest,
  VerifyEmailRequest,
  VerifyPasswordResetCodeRequest,
} from './auth.models';

export const INACTIVITY_TIMEOUT_MS = 10 * 60 * 1000;
const SESSION_ACTIVITY_KEY = 'clothinghub_last_activity';
const ACTIVITY_WRITE_INTERVAL_MS = 5_000;
const SESSION_CHECK_INTERVAL_MS = 5_000;
/** The API JWT lives 15 minutes; renew well before that while the user is active. */
const TOKEN_REFRESH_INTERVAL_MS = 5 * 60 * 1000;
const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'touchstart', 'scroll'] as const;

export function isSessionIdle(lastActivityAt: number, now: number): boolean {
  return lastActivityAt > 0 && now - lastActivityAt >= INACTIVITY_TIMEOUT_MS;
}

/**
 * Session state for the browser. The JWT is an HttpOnly cookie the app cannot read; the signed-in user
 * is restored from GET /api/users/me. Only the last-activity timestamp is kept in localStorage, so the
 * idle timeout is shared across tabs.
 *
 * Role checks here only decide what the UI shows. The API enforces authorization independently.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly baseUrl = `${environment.apiUrl.replace(/\/$/, '')}/api`;

  readonly currentUser = signal<ApiUser | null>(null);
  readonly sessionError = signal('');

  private sessionInitialized = false;
  private sessionCheck: Promise<ApiUser | null> | null = null;
  private lastActivityAt = 0;
  private lastActivityWriteAt = 0;
  private lastTokenRefreshAt = 0;
  private sessionTimer: ReturnType<typeof setTimeout> | null = null;
  private activityListenersRegistered = false;

  constructor() {
    const view = this.document.defaultView;
    view?.addEventListener('storage', this.onStorage);
    this.document.addEventListener('visibilitychange', this.onVisibilityChange);
    inject(DestroyRef).onDestroy(() => {
      view?.removeEventListener('storage', this.onStorage);
      this.document.removeEventListener('visibilitychange', this.onVisibilityChange);
      for (const eventName of ACTIVITY_EVENTS) this.document.removeEventListener(eventName, this.onActivity);
      this.stopTimer();
    });
  }

  // ---- API calls ------------------------------------------------------------------------------------

  /** Signs in with the account email. */
  login(email: string, password: string) {
    const body: LoginRequest = { email: email.trim(), password };
    return this.http.post<AuthResponse>(`${this.baseUrl}/auth/login`, body);
  }

  register(request: RegisterRequest) {
    const body: RegisterRequest = {
      ...request,
      email: request.email.trim(),
      firstName: request.firstName.trim(),
      lastName: request.lastName.trim(),
      phoneNumber: request.phoneNumber?.trim() || undefined,
    };
    return this.http.post<MessageResponse>(`${this.baseUrl}/auth/register`, body);
  }

  verifyEmail(email: string, code: string) {
    const body: VerifyEmailRequest = { email: email.trim(), code };
    return this.http.post<MessageResponse>(`${this.baseUrl}/auth/verify-email`, body);
  }

  resendVerification(email: string) {
    return this.http.post<MessageResponse>(`${this.baseUrl}/auth/resend-verification`, { email: email.trim() });
  }

  getSettings() {
    return this.http.get<AuthSettings>(`${this.baseUrl}/auth/settings`);
  }

  updateProfile(request: UpdateProfileRequest) {
    const body: UpdateProfileRequest = {
      firstName: request.firstName.trim(),
      lastName: request.lastName.trim(),
      phoneNumber: request.phoneNumber?.trim() || null,
      marketingOptIn: request.marketingOptIn,
    };
    return this.http.patch<ApiUser>(`${this.baseUrl}/users/me`, body);
  }

  forgotPassword(email: string) {
    const body: ForgotPasswordRequest = { email: email.trim() };
    return this.http.post<MessageResponse>(`${this.baseUrl}/auth/forgot-password`, body);
  }

  verifyPasswordResetCode(email: string, code: string) {
    const body: VerifyPasswordResetCodeRequest = { email: email.trim(), code };
    return this.http.post<PasswordResetGrantResponse>(`${this.baseUrl}/auth/verify-password-reset-code`, body);
  }

  acceptInvitation(request: AcceptInvitationRequest) {
    return this.http.post<MessageResponse>(`${this.baseUrl}/auth/accept-invitation`, {
      ...request,
      email: request.email.trim(),
    });
  }

  resetPassword(email: string, token: string, newPassword: string) {
    const body: ResetPasswordRequest = { email: email.trim(), token, newPassword };
    return this.http.post<MessageResponse>(`${this.baseUrl}/auth/reset-password`, body);
  }

  changePassword(currentPassword: string, newPassword: string) {
    const body: ChangePasswordRequest = { currentPassword, newPassword };
    return this.http.post<void>(`${this.baseUrl}/auth/change-password`, body);
  }

  getCurrentUser() {
    return this.http.get<ApiUser>(`${this.baseUrl}/users/me`);
  }

  refreshSession() {
    return this.http.post<AuthResponse>(`${this.baseUrl}/auth/refresh`, {});
  }

  logout() {
    return this.http.post<void>(`${this.baseUrl}/auth/logout`, {});
  }

  // ---- Session state --------------------------------------------------------------------------------

  hasRole(role: string): boolean {
    return this.currentUser()?.roles.includes(role) ?? false;
  }

  hasPermission(code: string): boolean {
    return this.currentUser()?.permissions.includes(code) ?? false;
  }

  /**
   * True when the user holds any of `codes`. An empty or missing list means "any back-office permission" (staff),
   * matching the API's BackOffice policy.
   */
  hasAnyPermission(codes: readonly string[] | undefined): boolean {
    const permissions = this.currentUser()?.permissions ?? [];
    return codes?.length ? codes.some((code) => permissions.includes(code)) : permissions.length > 0;
  }

  /** Resolves the signed-in user once per page load (null when signed out). Rejects if the API is down. */
  ensureSession(): Promise<ApiUser | null> {
    if (this.sessionInitialized) return Promise.resolve(this.currentUser());

    this.sessionCheck ??= (this.isIdleExpired() ? this.endSession('idle') : this.restoreSession()).finally(() => {
      this.sessionCheck = null;
    });
    return this.sessionCheck;
  }

  /** Call after login/register/refresh responses. */
  setAuthenticatedSession(user: ApiUser, resetIdleTimer = true): void {
    this.sessionError.set('');
    if (resetIdleTimer) this.recordActivity(Date.now(), true);
    this.lastTokenRefreshAt = Date.now();
    this.setCurrentUser(user);
  }

  clearSession(preserveExpiredActivity = false): void {
    this.currentUser.set(null);
    this.sessionError.set('');
    this.sessionInitialized = true;
    if (!preserveExpiredActivity) localStorage.removeItem(SESSION_ACTIVITY_KEY);
    this.lastActivityAt = 0;
    this.lastTokenRefreshAt = 0;
    this.stopTimer();
  }

  private async restoreSession(): Promise<ApiUser | null> {
    try {
      const user = await firstValueFrom(this.getCurrentUser());
      this.sessionError.set('');
      this.setCurrentUser(user);
      return user;
    } catch (error: unknown) {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        this.currentUser.set(null);
        this.sessionInitialized = true;
        this.sessionError.set('');
        return null;
      }
      this.sessionError.set(API_UNREACHABLE_MESSAGE);
      throw error;
    }
  }

  private setCurrentUser(user: ApiUser): void {
    this.currentUser.set(user);
    this.sessionInitialized = true;
    this.startSessionMonitoring();
  }

  private startSessionMonitoring(): void {
    if (!this.lastActivityAt) this.recordActivity(this.readLastActivity() || Date.now(), true);
    if (!this.lastTokenRefreshAt) this.lastTokenRefreshAt = Date.now();

    if (!this.activityListenersRegistered) {
      for (const eventName of ACTIVITY_EVENTS) {
        this.document.addEventListener(eventName, this.onActivity, { passive: true });
      }
      this.activityListenersRegistered = true;
    }
    this.scheduleSessionCheck();
  }

  private scheduleSessionCheck(): void {
    this.stopTimer();
    if (this.currentUser()) this.sessionTimer = setTimeout(() => this.checkSession(), SESSION_CHECK_INTERVAL_MS);
  }

  private checkSession(): void {
    this.stopTimer();
    if (!this.currentUser()) return;

    if (this.isIdleExpired()) {
      void this.endSession('idle');
      return;
    }

    if (Date.now() - this.lastTokenRefreshAt >= TOKEN_REFRESH_INTERVAL_MS) {
      this.lastTokenRefreshAt = Date.now();
      firstValueFrom(this.refreshSession())
        .then((response) => this.setAuthenticatedSession(response.user, false))
        .catch(() =>
          this.sessionError.set('Your session could not be renewed. Check your connection; you may need to sign in again.'),
        );
    }

    this.scheduleSessionCheck();
  }

  private async endSession(reason: 'idle'): Promise<null> {
    let revoked = false;
    try {
      await firstValueFrom(this.logout());
      revoked = true;
    } catch {
      // Keep the expired activity marker so the next load still treats this session as idle.
    }
    this.clearSession(!revoked);
    if (!revoked) this.sessionError.set('The API could not be reached to revoke the expired session.');
    await this.router.navigate(['/login'], { replaceUrl: true, queryParams: { sessionExpired: reason } });
    return null;
  }

  private stopTimer(): void {
    if (this.sessionTimer !== null) clearTimeout(this.sessionTimer);
    this.sessionTimer = null;
  }

  private recordActivity(now: number, persist: boolean): void {
    this.lastActivityAt = now;
    if (persist || now - this.lastActivityWriteAt >= ACTIVITY_WRITE_INTERVAL_MS) {
      localStorage.setItem(SESSION_ACTIVITY_KEY, now.toString());
      this.lastActivityWriteAt = now;
    }
  }

  private isIdleExpired(): boolean {
    return isSessionIdle(this.lastActivityAt || this.readLastActivity(), Date.now());
  }

  private readLastActivity(): number {
    const value = Number(localStorage.getItem(SESSION_ACTIVITY_KEY));
    return Number.isFinite(value) ? value : 0;
  }

  private readonly onActivity = (): void => {
    if (this.currentUser()) this.recordActivity(Date.now(), false);
  };

  private readonly onVisibilityChange = (): void => {
    if (this.document.visibilityState === 'visible') this.checkSession();
  };

  /** Keeps tabs in sync: activity in one tab extends the others; sign-out in one signs out all. */
  private readonly onStorage = (event: StorageEvent): void => {
    if (event.key !== SESSION_ACTIVITY_KEY) return;
    if (!event.newValue) {
      if (this.currentUser()) {
        this.clearSession();
        void this.router.navigate(['/login'], { replaceUrl: true, queryParams: { sessionExpired: 'other-tab' } });
      }
      return;
    }
    const activityAt = Number(event.newValue);
    if (Number.isFinite(activityAt) && activityAt > this.lastActivityAt) this.lastActivityAt = activityAt;
  };
}
