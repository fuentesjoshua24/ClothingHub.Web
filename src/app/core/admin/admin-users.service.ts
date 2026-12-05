import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { AccountStatus, ApiUser, InviteStaffRequest, MessageResponse, PagedResult, ResetLinkResponse } from '../auth/auth.models';

/**
 * Administrator endpoints. The API rejects them with 403 for players, rejects role changes for
 * non-super-administrators, and only lets super administrators manage administrator accounts.
 */
@Injectable({ providedIn: 'root' })
export class AdminUsersService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl.replace(/\/$/, '')}/api/admin/users`;

  list(page: number, pageSize: number, search = '') {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (search.trim()) params = params.set('search', search.trim());
    return this.http.get<PagedResult<ApiUser>>(this.baseUrl, { params });
  }

  /** `suspendedUntil` (ISO, UTC) is required for Suspended and must be omitted otherwise. */
  setStatus(userId: string, status: AccountStatus, suspendedUntil: string | null = null) {
    return this.http.patch<ApiUser>(`${this.url(userId)}/status`, { status, suspendedUntil });
  }

  /** Super administrators only. `roles` lists the assignable roles to keep; Player is implicit. */
  setRoles(userId: string, roles: readonly string[]) {
    return this.http.put<ApiUser>(`${this.url(userId)}/roles`, { roles });
  }

  markEmailVerified(userId: string) {
    return this.http.post<ApiUser>(`${this.url(userId)}/verify-email`, {});
  }

  issueResetLink(userId: string) {
    return this.http.post<ResetLinkResponse>(`${this.url(userId)}/password-reset-link`, {});
  }

  inviteStaff(request: InviteStaffRequest) {
    return this.http.post<MessageResponse>(`${this.baseUrl}/invitations`, request);
  }

  resendInvitation(userId: string) {
    return this.http.post<MessageResponse>(`${this.url(userId)}/invitation`, {});
  }

  private url(userId: string): string {
    return `${this.baseUrl}/${encodeURIComponent(userId)}`;
  }
}
