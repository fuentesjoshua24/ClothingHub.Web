import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { AdminAccessService } from '../../../core/admin/admin-access.service';
import { StoreSetting } from '../../../core/auth/permissions';
import { apiErrorMessage } from '../../../core/http/api-error';

interface SettingGroup {
  name: string;
  settings: StoreSetting[];
}

/**
 * Store settings (SETTINGS_MANAGE). Each setting saves on its own; the API validates the value and records the
 * change in the audit log. Values take effect in the features that use them (shipping, returns, inventory,
 * checkout) as those batches ship.
 */
@Component({
  selector: 'app-admin-settings',
  imports: [DatePipe],
  templateUrl: './admin-settings.html',
  styleUrl: './admin-settings.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminSettings implements OnInit {
  private readonly admin = inject(AdminAccessService);

  readonly settings = signal<StoreSetting[]>([]);
  readonly groups = computed<SettingGroup[]>(() => {
    const groups: SettingGroup[] = [];
    for (const setting of this.settings()) {
      let group = groups.find((g) => g.name === setting.group);
      if (!group) groups.push((group = { name: setting.group, settings: [] }));
      group.settings.push(setting);
    }
    return groups;
  });
  /** Unsaved values, by key. */
  readonly drafts = signal<Record<string, string>>({});
  readonly saving = signal<string | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly rowErrors = signal<Record<string, string>>({});
  readonly saved = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    this.loading.set(true);
    try {
      this.settings.set(await firstValueFrom(this.admin.settings()));
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load settings.', { 403: 'You do not have access to settings.' }));
    } finally {
      this.loading.set(false);
    }
  }

  value(setting: StoreSetting): string {
    return this.drafts()[setting.key] ?? setting.value;
  }

  isDirty(setting: StoreSetting): boolean {
    const draft = this.drafts()[setting.key];
    return draft !== undefined && draft !== setting.value;
  }

  onInput(setting: StoreSetting, event: Event): void {
    const input = event.target as HTMLInputElement;
    const value = setting.type === 'Boolean' ? String(input.checked) : input.value;
    this.drafts.update((drafts) => ({ ...drafts, [setting.key]: value }));
    this.saved.set(null);
  }

  async save(setting: StoreSetting): Promise<void> {
    this.rowErrors.update((errors) => ({ ...errors, [setting.key]: '' }));
    this.saved.set(null);
    this.saving.set(setting.key);
    try {
      const updated = await firstValueFrom(this.admin.updateSetting(setting.key, this.value(setting)));
      this.settings.update((list) => list.map((s) => (s.key === updated.key ? updated : s)));
      this.drafts.update(({ [setting.key]: _, ...rest }) => rest);
      this.saved.set(setting.key);
    } catch (error: unknown) {
      this.rowErrors.update((errors) => ({ ...errors, [setting.key]: apiErrorMessage(error, 'Unable to save this setting.') }));
    } finally {
      this.saving.set(null);
    }
  }

  step(setting: StoreSetting): string {
    return setting.type === 'Decimal' ? '0.01' : '1';
  }
}
