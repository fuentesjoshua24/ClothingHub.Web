import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Attribute, categoryOptions } from '../../../core/catalog/catalog.models';
import { CatalogService } from '../../../core/catalog/catalog.service';
import { apiErrorMessage } from '../../../core/http/api-error';

/** "Plain, Striped , ,Floral" → ["Plain", "Striped", "Floral"]. */
export function parseOptions(text: string): string[] {
  return text.split(',').map((o) => o.trim()).filter((o) => o !== '');
}

/**
 * Product attributes (Pattern, Sleeve, Neckline, …): optional details shown on the product page. An attribute can
 * apply to every category or to one (a main category covers its subcategories). Options in use stay protected.
 */
@Component({
  selector: 'app-attributes-panel',
  imports: [ReactiveFormsModule],
  template: `
    @if (error()) { <p class="alert" role="alert">{{ error() }}</p> }
    @if (message()) { <p class="alert alert-success" role="status">{{ message() }}</p> }
    <div class="toolbar">
      <p class="hint">Details such as pattern or neckline, chosen per product and shown on its page.</p>
      <button class="btn btn-primary btn-sm" type="button" (click)="startCreate()" [disabled]="editing() === 'new'">New attribute</button>
    </div>
    @if (editing() !== null) {
      <form class="editor panel-body" [formGroup]="form" (ngSubmit)="save()" novalidate aria-label="Attribute form">
        <h3>{{ editing() === 'new' ? 'New attribute' : 'Edit attribute' }}</h3>
        @if (formError()) { <p class="alert" role="alert">{{ formError() }}</p> }
        <div class="form-row">
          <div class="form-field">
            <label for="attribute-name">Name</label>
            <input id="attribute-name" type="text" formControlName="name" maxlength="50" />
            @if (form.controls.name.touched && form.controls.name.invalid) { <p class="field-error">Name is required.</p> }
          </div>
          <div class="form-field">
            <label for="attribute-category">Applies to</label>
            <select id="attribute-category" formControlName="categoryId">
              <option value="">Every category</option>
              @for (c of categories(); track c.id) { <option [value]="c.id">{{ c.label }}</option> }
            </select>
          </div>
          <div class="form-field">
            <label for="attribute-sort">Sort order</label>
            <input id="attribute-sort" type="number" formControlName="sortOrder" min="0" max="10000" />
          </div>
        </div>
        <div class="form-field">
          <label for="attribute-options">Options <span class="optional">(comma-separated; leave empty for free text)</span></label>
          <input id="attribute-options" type="text" formControlName="options" placeholder="e.g. Plain, Striped, Floral" />
        </div>
        <div class="editor-actions">
          <button class="btn btn-primary" type="submit" [disabled]="saving()">{{ saving() ? 'Saving…' : 'Save attribute' }}</button>
          <button class="btn btn-secondary" type="button" (click)="editing.set(null)">Cancel</button>
        </div>
      </form>
    }
    <div class="table-wrap">
      <table>
        <thead><tr><th scope="col">Attribute</th><th scope="col">Applies to</th><th scope="col">Options</th><th scope="col">Products</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>
        <tbody>
          @for (attribute of attributes(); track attribute.id) {
            <tr>
              <td data-label="Attribute"><strong>{{ attribute.name }}</strong></td>
              <td data-label="Applies to">{{ attribute.categoryName ?? 'Every category' }}</td>
              <td data-label="Options">
                @if (attribute.options.length) {
                  <span class="chips">@for (o of attribute.options; track o) { <span>{{ o }}</span> }</span>
                } @else { <span class="hint">Free text</span> }
              </td>
              <td data-label="Products">{{ attribute.productCount }}</td>
              <td class="actions">
                <button class="btn btn-secondary btn-sm" type="button" (click)="startEdit(attribute)">Edit</button>
                <button class="btn btn-danger btn-sm" type="button" (click)="remove(attribute)">Delete</button>
              </td>
            </tr>
          } @empty {
            <tr><td colspan="5" class="empty">{{ loading() ? 'Loading…' : 'No attributes yet.' }}</td></tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styleUrl: './catalog-panels.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttributesPanel implements OnInit {
  private readonly catalog = inject(CatalogService);

  readonly attributes = signal<Attribute[]>([]);
  readonly categories = signal<{ id: string; label: string }[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly editing = signal<Attribute | 'new' | null>(null);
  readonly saving = signal(false);
  readonly formError = signal('');

  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(50), Validators.pattern(/\S/)] }),
    categoryId: new FormControl('', { nonNullable: true }),
    options: new FormControl('', { nonNullable: true }),
    sortOrder: new FormControl(0, { nonNullable: true, validators: [Validators.min(0), Validators.max(10000)] }),
  });

  async ngOnInit(): Promise<void> {
    this.loading.set(true);
    try {
      const [attributes, categories] = await Promise.all([firstValueFrom(this.catalog.attributes()), firstValueFrom(this.catalog.categories())]);
      this.attributes.set(attributes);
      this.categories.set(categoryOptions(categories));
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load attributes.'));
    } finally {
      this.loading.set(false);
    }
  }

  startCreate(): void {
    this.form.reset({ name: '', categoryId: '', options: '', sortOrder: this.attributes().length });
    this.open('new');
  }

  startEdit(attribute: Attribute): void {
    this.form.reset({ name: attribute.name, categoryId: attribute.categoryId ?? '', options: attribute.options.join(', '), sortOrder: attribute.sortOrder });
    this.open(attribute);
  }

  async save(): Promise<void> {
    this.formError.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const options = parseOptions(value.options);
    if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) return this.formError.set('Options must be different.');
    const editing = this.editing();
    this.saving.set(true);
    try {
      const saved = await firstValueFrom(
        this.catalog.saveAttribute(
          { name: value.name.trim(), categoryId: value.categoryId || null, options, sortOrder: value.sortOrder },
          editing !== 'new' && editing ? editing.id : undefined,
        ),
      );
      this.attributes.update((list) => [...list.filter((a) => a.id !== saved.id), saved].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)));
      this.message.set(`Attribute "${saved.name}" saved.`);
      this.editing.set(null);
    } catch (error: unknown) {
      this.formError.set(apiErrorMessage(error, 'Unable to save the attribute.'));
    } finally {
      this.saving.set(false);
    }
  }

  async remove(attribute: Attribute): Promise<void> {
    this.error.set('');
    this.message.set('');
    if (!globalThis.confirm?.(`Delete the attribute "${attribute.name}"?`)) return;
    try {
      await firstValueFrom(this.catalog.deleteAttribute(attribute.id));
      this.attributes.update((list) => list.filter((a) => a.id !== attribute.id));
      this.message.set(`Attribute "${attribute.name}" deleted.`);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to delete the attribute.'));
    }
  }

  private open(target: Attribute | 'new'): void {
    this.formError.set('');
    this.message.set('');
    this.editing.set(target);
  }
}
