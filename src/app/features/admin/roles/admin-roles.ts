import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AdminAccessService } from '../../../core/admin/admin-access.service';
import { roleLabel } from '../../../core/auth/auth.models';
import { AuthService } from '../../../core/auth/auth.service';
import {
  PermissionInfo,
  Permissions,
  ROLE_DESCRIPTION_MAX_LENGTH,
  ROLE_NAME_MAX_LENGTH,
  ROLE_NAME_MIN_LENGTH,
  ROLE_NAME_PATTERN,
  RoleInfo,
} from '../../../core/auth/permissions';
import { apiErrorMessage } from '../../../core/http/api-error';

export interface PermissionGroup {
  name: string;
  permissions: PermissionInfo[];
}

/** Groups the catalogue in API order (Dashboard, Products, Inventory, ...). */
export function groupPermissions(permissions: readonly PermissionInfo[]): PermissionGroup[] {
  const groups: PermissionGroup[] = [];
  for (const permission of permissions) {
    let group = groups.find((g) => g.name === permission.group);
    if (!group) groups.push((group = { name: permission.group, permissions: [] }));
    group.permissions.push(permission);
  }
  return groups;
}

/**
 * Roles and permissions (PRD §3.5). Everyone with USER_VIEW sees which role grants what; super administrators
 * (USER_ASSIGN_ROLE) create, edit and delete staff roles. System roles (Customer, SuperAdministrator) are fixed.
 */
@Component({
  selector: 'app-admin-roles',
  imports: [ReactiveFormsModule, NgTemplateOutlet],
  templateUrl: './admin-roles.html',
  styleUrl: './admin-roles.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminRoles implements OnInit {
  private readonly admin = inject(AdminAccessService);
  private readonly auth = inject(AuthService);

  readonly roleLabel = roleLabel;
  readonly roles = signal<RoleInfo[]>([]);
  readonly catalog = signal<PermissionInfo[]>([]);
  readonly groups = computed(() => groupPermissions(this.catalog()));
  readonly loading = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly canEdit = computed(() => {
    this.auth.currentUser();
    return this.auth.hasPermission(Permissions.UserAssignRole);
  });

  /** The role being edited, 'new' for the create form, or null when the editor is closed. */
  readonly editing = signal<RoleInfo | 'new' | null>(null);
  readonly selected = signal<ReadonlySet<string>>(new Set());
  readonly saving = signal(false);
  readonly formError = signal('');

  readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.minLength(ROLE_NAME_MIN_LENGTH),
        Validators.maxLength(ROLE_NAME_MAX_LENGTH),
        (control) => (!control.value || ROLE_NAME_PATTERN.test(String(control.value).trim()) ? null : { pattern: true }),
      ],
    }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(ROLE_DESCRIPTION_MAX_LENGTH)] }),
  });

  async ngOnInit(): Promise<void> {
    this.loading.set(true);
    try {
      const [catalog, roles] = await Promise.all([firstValueFrom(this.admin.permissions()), firstValueFrom(this.admin.roles())]);
      this.catalog.set(catalog);
      this.roles.set(roles);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load roles.', { 403: 'You do not have access to roles.' }));
    } finally {
      this.loading.set(false);
    }
  }

  description(code: string): string {
    return this.catalog().find((p) => p.code === code)?.description ?? code;
  }

  startCreate(): void {
    this.open('new', '', '', []);
  }

  startEdit(role: RoleInfo): void {
    this.open(role, role.name, role.description, role.permissions);
  }

  cancel(): void {
    this.editing.set(null);
    this.formError.set('');
  }

  isEditing(role: RoleInfo): boolean {
    const editing = this.editing();
    return editing !== null && editing !== 'new' && editing.id === role.id;
  }

  togglePermission(code: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.selected.update((set) => {
      const next = new Set(set);
      if (checked) next.add(code);
      else next.delete(code);
      return next;
    });
  }

  toggleGroup(group: PermissionGroup, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const codes = group.permissions.filter((p) => !p.reserved).map((p) => p.code);
    this.selected.update((set) => {
      const next = new Set(set);
      for (const code of codes) {
        if (checked) next.add(code);
        else next.delete(code);
      }
      return next;
    });
  }

  groupState(group: PermissionGroup): 'all' | 'some' | 'none' {
    const codes = group.permissions.filter((p) => !p.reserved).map((p) => p.code);
    const count = codes.filter((code) => this.selected().has(code)).length;
    return count === 0 ? 'none' : count === codes.length ? 'all' : 'some';
  }

  async save(): Promise<void> {
    this.formError.set('');
    this.message.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    if (this.selected().size === 0) {
      this.formError.set('Choose at least one permission.');
      return;
    }

    const editing = this.editing();
    const request = { ...this.form.getRawValue(), permissions: [...this.selected()].sort() };
    this.saving.set(true);
    try {
      if (editing === 'new') {
        const created = await firstValueFrom(this.admin.createRole(request));
        this.roles.update((list) => [...list, created]);
        this.message.set(`Role "${created.name}" created.`);
      } else if (editing) {
        const updated = await firstValueFrom(this.admin.updateRole(editing.id, request));
        this.roles.update((list) => list.map((r) => (r.id === updated.id ? updated : r)));
        this.message.set(`Role "${updated.name}" saved. Members get the new permissions on their next request.`);
      }
      this.editing.set(null);
    } catch (error: unknown) {
      this.formError.set(apiErrorMessage(error, 'Unable to save the role.'));
    } finally {
      this.saving.set(false);
    }
  }

  async remove(role: RoleInfo): Promise<void> {
    this.message.set('');
    this.error.set('');
    if (!globalThis.confirm?.(`Delete the role "${role.name}"? This cannot be undone.`)) return;
    try {
      await firstValueFrom(this.admin.deleteRole(role.id));
      this.roles.update((list) => list.filter((r) => r.id !== role.id));
      if (this.isEditing(role)) this.editing.set(null);
      this.message.set(`Role "${role.name}" deleted.`);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to delete the role.'));
    }
  }

  private open(target: RoleInfo | 'new', name: string, description: string, permissions: readonly string[]): void {
    this.form.reset({ name, description });
    this.selected.set(new Set(permissions));
    this.formError.set('');
    this.message.set('');
    this.editing.set(target);
  }
}
