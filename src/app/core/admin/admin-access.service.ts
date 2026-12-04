import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { PagedResult } from '../auth/auth.models';
import { AuditLogEntry, PermissionInfo, RoleInfo, SaveRoleRequest, StoreSetting } from '../auth/permissions';

export interface AuditLogFilter {
  action?: string;
  entityType?: string;
  entityId?: string;
  userId?: string;
}

/**
 * Roles, permissions, audit log and store settings endpoints (Batch 1). Viewing roles needs USER_VIEW, changing
 * them USER_ASSIGN_ROLE (super administrators), the audit log AUDIT_VIEW, settings SETTINGS_MANAGE.
 */
@Injectable({ providedIn: 'root' })
export class AdminAccessService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl.replace(/\/$/, '')}/api/admin`;

  permissions() {
    return this.http.get<PermissionInfo[]>(`${this.baseUrl}/permissions`);
  }

  roles() {
    return this.http.get<RoleInfo[]>(`${this.baseUrl}/roles`);
  }

  createRole(request: SaveRoleRequest) {
    return this.http.post<RoleInfo>(`${this.baseUrl}/roles`, this.clean(request));
  }

  updateRole(roleId: string, request: SaveRoleRequest) {
    return this.http.put<RoleInfo>(`${this.baseUrl}/roles/${encodeURIComponent(roleId)}`, this.clean(request));
  }

  deleteRole(roleId: string) {
    return this.http.delete<void>(`${this.baseUrl}/roles/${encodeURIComponent(roleId)}`);
  }

  auditLog(page: number, pageSize: number, filter: AuditLogFilter = {}) {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    for (const [key, value] of Object.entries(filter)) {
      if (typeof value === 'string' && value.trim()) params = params.set(key, value.trim());
    }
    return this.http.get<PagedResult<AuditLogEntry>>(`${this.baseUrl}/audit-log`, { params });
  }

  settings() {
    return this.http.get<StoreSetting[]>(`${this.baseUrl}/settings`);
  }

  updateSetting(key: string, value: string) {
    return this.http.put<StoreSetting>(`${this.baseUrl}/settings/${encodeURIComponent(key)}`, { value });
  }

  /** The API validates names strictly; trim here so stray spaces typed in the form do not fail. */
  private clean(request: SaveRoleRequest): SaveRoleRequest {
    return { name: request.name.trim(), description: request.description.trim(), permissions: [...request.permissions] };
  }
}
