import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AdminAccessService } from '../../../core/admin/admin-access.service';
import { AdminUsersService } from '../../../core/admin/admin-users.service';
import {
  AccountStatus,
  AccountStatuses,
  ApiUser,
  primaryRoleLabel,
  formatPhone,
  fullName,
  ResetLinkResponse,
  roleLabel,
  Roles,
  staffRoles,
} from '../../../core/auth/auth.models';
import { AuthService } from '../../../core/auth/auth.service';
import { Permissions, RoleInfo } from '../../../core/auth/permissions';
import { apiErrorMessage } from '../../../core/http/api-error';

const PAGE_SIZE = 20;

/** Default suspension end offered in the form: one week from today (local date, yyyy-mm-dd). */
function defaultSuspensionDate(): string {
  const date = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** End of the chosen local day, as an ISO UTC timestamp for the API. */
export function suspensionEnd(localDate: string): string {
  return new Date(`${localDate}T23:59:59`).toISOString();
}

/**
 * User directory for administrators: search, paging, account status (suspend/ban/deactivate/reactivate),
 * manual email verification and password reset links (while SMTP is not configured), and, for super
 * administrators, role changes. The API enforces every rule; this page only hides what would be refused.
 */
@Component({
  selector: 'app-admin-users',
  imports: [DatePipe, ReactiveFormsModule],
  templateUrl: './admin-users.html',
  styleUrl: './admin-users.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminUsers implements OnInit {
  private readonly admin = inject(AdminUsersService);
  private readonly access = inject(AdminAccessService);
  private readonly auth = inject(AuthService);

  readonly statuses = AccountStatuses;
  /** Staff roles a super administrator can assign (every role except Customer), loaded from the API. */
  readonly assignableRoles = signal<RoleInfo[]>([]);
  readonly roleLabel = primaryRoleLabel;
  readonly singleRoleLabel = roleLabel;
  readonly fullName = fullName;
  readonly formatPhone = formatPhone;

  readonly search = new FormControl('', { nonNullable: true });
  readonly users = signal<ApiUser[]>([]);
  readonly page = signal(1);
  readonly totalCount = signal(0);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.totalCount() / PAGE_SIZE)));
  readonly currentUserId = computed(() => this.auth.currentUser()?.id);
  readonly isSuperAdmin = computed(() => {
    this.auth.currentUser();
    return this.auth.hasRole(Roles.SuperAdministrator);
  });
  readonly canManageAccounts = computed(() => {
    this.auth.currentUser();
    return this.auth.hasPermission(Permissions.UserManage);
  });
  readonly canAssignRoles = computed(() => {
    this.auth.currentUser();
    return this.auth.hasPermission(Permissions.UserAssignRole);
  });

  readonly selected = signal<ApiUser | null>(null);
  readonly busy = signal(false);
  readonly actionError = signal('');
  readonly actionMessage = signal('');
  readonly resetLink = signal<ResetLinkResponse | null>(null);
  readonly statusControl = new FormControl<AccountStatus>('Active', { nonNullable: true });
  readonly suspendUntilControl = new FormControl(defaultSuspensionDate(), { nonNullable: true });
  readonly roleSelection = signal<readonly string[]>([]);
  readonly invitationRoles = signal<readonly string[]>([]);
  readonly invitationBusy = signal(false);
  readonly invitationError = signal('');
  readonly invitationMessage = signal('');
  readonly invitationForm = new FormGroup({
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email, Validators.maxLength(254)] }),
    firstName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(50), Validators.pattern(/\S/)] }),
    lastName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(50), Validators.pattern(/\S/)] }),
  });

  ngOnInit(): void {
    void this.load(1);
    if (this.canAssignRoles()) void this.loadRoles();
  }

  /**
   * Self-management is refused, only super administrators manage staff accounts (any role besides Customer),
   * and there must be something this user is allowed to do.
   */
  canManage(user: ApiUser): boolean {
    if (user.id === this.currentUserId()) return false;
    if (!this.canManageAccounts() && !this.canAssignRoles()) return false;
    return staffRoles(user.roles).length === 0 || this.isSuperAdmin();
  }

  private async loadRoles(): Promise<void> {
    try {
      const roles = await firstValueFrom(this.access.roles());
      this.assignableRoles.set(roles.filter((role) => role.name !== Roles.Customer));
    } catch {
      this.assignableRoles.set([]);
    }
  }

  async load(page: number): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const result = await firstValueFrom(this.admin.list(page, PAGE_SIZE, this.search.value));
      this.users.set(result.items);
      this.totalCount.set(result.totalCount);
      this.page.set(result.page);
      const selected = this.selected();
      if (selected) this.selected.set(result.items.find((u) => u.id === selected.id) ?? null);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load users.', { 403: 'Administrator access is required.' }));
    } finally {
      this.loading.set(false);
    }
  }

  select(user: ApiUser): void {
    if (this.selected()?.id === user.id) {
      this.selected.set(null);
      return;
    }
    this.selected.set(user);
    this.actionError.set('');
    this.actionMessage.set('');
    this.resetLink.set(null);
    this.statusControl.setValue(user.status);
    this.suspendUntilControl.setValue(defaultSuspensionDate());
    this.roleSelection.set(staffRoles(user.roles));
  }

  onRoleChange(role: string, event: Event): void {
    this.toggleRole(role, (event.target as HTMLInputElement).checked);
  }

  selectText(event: Event): void {
    (event.target as HTMLInputElement).select();
  }

  toggleRole(role: string, checked: boolean): void {
    this.roleSelection.update((roles) => (checked ? [...new Set([...roles, role])] : roles.filter((r) => r !== role)));
  }

  onInvitationRoleChange(role: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.invitationRoles.update((roles) =>
      checked ? [...new Set([...roles, role])] : roles.filter((selected) => selected !== role),
    );
  }

  async inviteStaff(): Promise<void> {
    this.invitationError.set('');
    this.invitationMessage.set('');
    if (this.invitationForm.invalid || this.invitationRoles().length === 0) {
      this.invitationForm.markAllAsTouched();
      if (this.invitationRoles().length === 0) this.invitationError.set('Select at least one staff role.');
      return;
    }

    this.invitationBusy.set(true);
    try {
      const { email, firstName, lastName } = this.invitationForm.getRawValue();
      const response = await firstValueFrom(
        this.admin.inviteStaff({ email, firstName, lastName, roles: this.invitationRoles() }),
      );
      this.invitationForm.reset();
      this.invitationRoles.set([]);
      this.invitationMessage.set(response.message);
      await this.load(1);
    } catch (error: unknown) {
      this.invitationError.set(apiErrorMessage(error, 'Unable to send the staff invitation.', {
        403: 'Only a super administrator can invite staff accounts.',
      }));
    } finally {
      this.invitationBusy.set(false);
    }
  }

  async resendInvitation(user: ApiUser): Promise<void> {
    this.busy.set(true);
    this.actionError.set('');
    this.actionMessage.set('');
    try {
      const response = await firstValueFrom(this.admin.resendInvitation(user.id));
      this.actionMessage.set(response.message);
    } catch (error: unknown) {
      this.actionError.set(apiErrorMessage(error, 'Unable to resend the invitation.'));
    } finally {
      this.busy.set(false);
    }
  }

  applyStatus(user: ApiUser): Promise<void> {
    const status = this.statusControl.value;
    const until = status === 'Suspended' ? suspensionEnd(this.suspendUntilControl.value) : null;
    return this.run(user, () => this.admin.setStatus(user.id, status, until), `Status set to ${status}.`);
  }

  saveRoles(user: ApiUser): Promise<void> {
    return this.run(
      user,
      () => this.admin.setRoles(user.id, this.roleSelection()),
      'Roles saved. The user must sign in again to use them.',
    );
  }

  verifyEmail(user: ApiUser): Promise<void> {
    return this.run(user, () => this.admin.markEmailVerified(user.id), 'Email marked as verified.');
  }

  async createResetLink(user: ApiUser): Promise<void> {
    this.busy.set(true);
    this.actionError.set('');
    this.actionMessage.set('');
    try {
      this.resetLink.set(await firstValueFrom(this.admin.issueResetLink(user.id)));
    } catch (error: unknown) {
      this.actionError.set(apiErrorMessage(error, 'Unable to create a reset link.'));
    } finally {
      this.busy.set(false);
    }
  }

  async copyResetLink(): Promise<void> {
    const link = this.resetLink()?.link;
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      this.actionMessage.set('Link copied. Send it to the user privately; it works once, within an hour.');
    } catch {
      this.actionMessage.set('Copy the link manually from the box above.');
    }
  }

  private async run(user: ApiUser, call: () => ReturnType<AdminUsersService['setStatus']>, message: string): Promise<void> {
    this.busy.set(true);
    this.actionError.set('');
    this.actionMessage.set('');
    try {
      const updated = await firstValueFrom(call());
      this.users.update((list) => list.map((u) => (u.id === updated.id ? updated : u)));
      this.selected.set(updated);
      this.statusControl.setValue(updated.status);
      this.actionMessage.set(message);
    } catch (error: unknown) {
      this.actionError.set(apiErrorMessage(error, `Unable to update ${user.email}.`));
    } finally {
      this.busy.set(false);
    }
  }
}
