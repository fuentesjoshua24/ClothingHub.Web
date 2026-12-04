import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { SizeGroup } from '../../../core/catalog/catalog.models';
import { CatalogService } from '../../../core/catalog/catalog.service';
import { apiErrorMessage } from '../../../core/http/api-error';

interface SizeRow {
  id?: string;
  label: string;
}

/**
 * Size groups (Alpha, Numeric waist, Kids, ...) and their sizes in display order. Existing sizes keep their id
 * when renamed or moved, so variants stay attached; sizes used by variants cannot be removed (API 409).
 */
@Component({
  selector: 'app-size-groups-panel',
  imports: [ReactiveFormsModule],
  template: `
    @if (error()) { <p class="alert" role="alert">{{ error() }}</p> }
    @if (message()) { <p class="alert alert-success" role="status">{{ message() }}</p> }
    <div class="toolbar">
      <p class="hint">Each product uses one size group; its variants pick sizes from it.</p>
      <button class="btn btn-primary btn-sm" type="button" (click)="startCreate()" [disabled]="editing() === 'new'">New size group</button>
    </div>
    @if (editing() !== null) {
      <form class="editor panel-body" (submit)="$event.preventDefault(); save()" novalidate aria-label="Size group form">
        <h3>{{ editing() === 'new' ? 'New size group' : 'Edit size group' }}</h3>
        @if (formError()) { <p class="alert" role="alert">{{ formError() }}</p> }
        <div class="form-field">
          <label for="group-name">Name</label>
          <input id="group-name" type="text" [formControl]="name" maxlength="50" />
        </div>
        <fieldset class="form-field">
          <legend>Sizes, in display order</legend>
          <div class="size-rows">
            @for (row of rows(); track $index; let i = $index; let first = $first; let last = $last) {
              <div class="size-row">
                <label class="sr-only" [for]="'size-' + i">Size {{ i + 1 }}</label>
                <input [id]="'size-' + i" type="text" maxlength="20" [value]="row.label" (input)="setLabel(i, $event)" />
                <button class="icon-btn" type="button" [disabled]="first" (click)="move(i, -1)" [attr.aria-label]="'Move ' + row.label + ' up'">↑</button>
                <button class="icon-btn" type="button" [disabled]="last" (click)="move(i, 1)" [attr.aria-label]="'Move ' + row.label + ' down'">↓</button>
                <button class="icon-btn" type="button" (click)="removeRow(i)" [attr.aria-label]="'Remove ' + row.label">✕</button>
              </div>
            }
          </div>
          <div><button class="btn btn-secondary btn-sm" type="button" (click)="addRow()">Add size</button></div>
        </fieldset>
        <div class="editor-actions">
          <button class="btn btn-primary" type="submit" [disabled]="saving()">{{ saving() ? 'Saving…' : 'Save size group' }}</button>
          <button class="btn btn-secondary" type="button" (click)="editing.set(null)">Cancel</button>
        </div>
      </form>
    }
    <div class="table-wrap">
      <table>
        <thead><tr><th scope="col">Size group</th><th scope="col">Sizes</th><th scope="col">Products</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>
        <tbody>
          @for (group of groups(); track group.id) {
            <tr>
              <td data-label="Size group"><strong>{{ group.name }}</strong></td>
              <td data-label="Sizes"><span class="chips">@for (size of group.sizes; track size.id) { <span>{{ size.label }}</span> }</span></td>
              <td data-label="Products">{{ group.productCount }}</td>
              <td class="actions">
                <button class="btn btn-secondary btn-sm" type="button" (click)="startEdit(group)">Edit</button>
                <button class="btn btn-danger btn-sm" type="button" (click)="remove(group)">Delete</button>
              </td>
            </tr>
          } @empty {
            <tr><td colspan="4" class="empty">{{ loading() ? 'Loading…' : 'No size groups yet.' }}</td></tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styleUrl: './catalog-panels.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SizeGroupsPanel implements OnInit {
  private readonly catalog = inject(CatalogService);

  readonly groups = signal<SizeGroup[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly editing = signal<SizeGroup | 'new' | null>(null);
  readonly saving = signal(false);
  readonly formError = signal('');
  readonly rows = signal<SizeRow[]>([]);
  readonly name = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(50)] });

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      this.groups.set(await firstValueFrom(this.catalog.sizeGroups()));
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load size groups.'));
    } finally {
      this.loading.set(false);
    }
  }

  startCreate(): void {
    this.name.setValue('');
    this.rows.set([{ label: '' }]);
    this.open('new');
  }

  startEdit(group: SizeGroup): void {
    this.name.setValue(group.name);
    this.rows.set(group.sizes.map((s) => ({ id: s.id, label: s.label })));
    this.open(group);
  }

  setLabel(index: number, event: Event): void {
    const label = (event.target as HTMLInputElement).value;
    this.rows.update((rows) => rows.map((row, i) => (i === index ? { ...row, label } : row)));
  }

  move(index: number, direction: -1 | 1): void {
    this.rows.update((rows) => {
      const next = [...rows];
      [next[index], next[index + direction]] = [next[index + direction], next[index]];
      return next;
    });
  }

  addRow(): void {
    this.rows.update((rows) => [...rows, { label: '' }]);
  }

  removeRow(index: number): void {
    this.rows.update((rows) => rows.filter((_, i) => i !== index));
  }

  async save(): Promise<void> {
    this.formError.set('');
    const name = this.name.value.trim();
    const sizes = this.rows().map((r) => ({ ...r, label: r.label.trim() }));
    if (!name) return this.formError.set('Name is required.');
    if (sizes.length === 0 || sizes.some((s) => !s.label)) return this.formError.set('Every size needs a label, and a group needs at least one size.');
    const labels = sizes.map((s) => s.label.toLowerCase());
    if (new Set(labels).size !== labels.length) return this.formError.set('Each size can only be listed once.');

    const editing = this.editing();
    this.saving.set(true);
    try {
      const saved = await firstValueFrom(this.catalog.saveSizeGroup({ name, sizes }, editing !== 'new' && editing ? editing.id : undefined));
      this.message.set(`Size group "${saved.name}" saved.`);
      this.editing.set(null);
      await this.load();
    } catch (error: unknown) {
      this.formError.set(apiErrorMessage(error, 'Unable to save the size group.'));
    } finally {
      this.saving.set(false);
    }
  }

  async remove(group: SizeGroup): Promise<void> {
    this.error.set('');
    this.message.set('');
    if (!globalThis.confirm?.(`Delete the size group "${group.name}"?`)) return;
    try {
      await firstValueFrom(this.catalog.deleteSizeGroup(group.id));
      this.message.set(`Size group "${group.name}" deleted.`);
      await this.load();
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to delete the size group.'));
    }
  }

  private open(target: SizeGroup | 'new'): void {
    this.formError.set('');
    this.message.set('');
    this.editing.set(target);
  }
}
