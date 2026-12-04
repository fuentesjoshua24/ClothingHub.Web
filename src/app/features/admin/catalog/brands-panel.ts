import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Brand, SLUG_PATTERN } from '../../../core/catalog/catalog.models';
import { CatalogService } from '../../../core/catalog/catalog.service';
import { apiErrorMessage } from '../../../core/http/api-error';

/** Brands. A brand used by products cannot be deleted; make it inactive instead. */
@Component({
  selector: 'app-brands-panel',
  imports: [ReactiveFormsModule],
  template: `
    @if (error()) { <p class="alert" role="alert">{{ error() }}</p> }
    @if (message()) { <p class="alert alert-success" role="status">{{ message() }}</p> }
    <div class="toolbar">
      <p class="hint">Brands are optional on products. Your own label can be a brand too.</p>
      <button class="btn btn-primary btn-sm" type="button" (click)="startCreate()" [disabled]="editing() === 'new'">New brand</button>
    </div>
    @if (editing() !== null) {
      <form class="editor panel-body" [formGroup]="form" (ngSubmit)="save()" novalidate aria-label="Brand form">
        <h3>{{ editing() === 'new' ? 'New brand' : 'Edit brand' }}</h3>
        @if (formError()) { <p class="alert" role="alert">{{ formError() }}</p> }
        <div class="form-row">
          <div class="form-field">
            <label for="brand-name">Name</label>
            <input id="brand-name" type="text" formControlName="name" maxlength="100" />
            @if (form.controls.name.touched && form.controls.name.invalid) { <p class="field-error">Name is required.</p> }
          </div>
          <div class="form-field">
            <label for="brand-slug">URL slug <span class="optional">(optional)</span></label>
            <input id="brand-slug" type="text" formControlName="slug" maxlength="120" placeholder="Generated from the name" />
            @if (form.controls.slug.touched && form.controls.slug.invalid) {
              <p class="field-error">Use lower-case letters, numbers and single hyphens.</p>
            }
          </div>
        </div>
        <label class="checkbox-field" for="brand-active">
          <input id="brand-active" type="checkbox" formControlName="isActive" /><span>Active</span>
        </label>
        <div class="editor-actions">
          <button class="btn btn-primary" type="submit" [disabled]="saving()">{{ saving() ? 'Saving…' : 'Save brand' }}</button>
          <button class="btn btn-secondary" type="button" (click)="editing.set(null)">Cancel</button>
        </div>
      </form>
    }
    <div class="table-wrap">
      <table>
        <thead><tr><th scope="col">Name</th><th scope="col">Slug</th><th scope="col">Products</th><th scope="col">Status</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>
        <tbody>
          @for (brand of brands(); track brand.id) {
            <tr>
              <td data-label="Name"><strong>{{ brand.name }}</strong></td>
              <td data-label="Slug"><code>{{ brand.slug }}</code></td>
              <td data-label="Products">{{ brand.productCount }}</td>
              <td data-label="Status"><span class="badge" [class.badge-success]="brand.isActive">{{ brand.isActive ? 'Active' : 'Inactive' }}</span></td>
              <td class="actions">
                <button class="btn btn-secondary btn-sm" type="button" (click)="startEdit(brand)">Edit</button>
                <button class="btn btn-danger btn-sm" type="button" (click)="remove(brand)">Delete</button>
              </td>
            </tr>
          } @empty {
            <tr><td colspan="5" class="empty">{{ loading() ? 'Loading…' : 'No brands yet.' }}</td></tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styleUrl: './catalog-panels.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BrandsPanel implements OnInit {
  private readonly catalog = inject(CatalogService);

  readonly brands = signal<Brand[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly editing = signal<Brand | 'new' | null>(null);
  readonly saving = signal(false);
  readonly formError = signal('');

  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(100), Validators.pattern(/\S/)] }),
    slug: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(120), Validators.pattern(SLUG_PATTERN)] }),
    isActive: new FormControl(true, { nonNullable: true }),
  });

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      this.brands.set(await firstValueFrom(this.catalog.brands()));
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load brands.'));
    } finally {
      this.loading.set(false);
    }
  }

  startCreate(): void {
    this.form.reset({ name: '', slug: '', isActive: true });
    this.open('new');
  }

  startEdit(brand: Brand): void {
    this.form.reset({ name: brand.name, slug: brand.slug, isActive: brand.isActive });
    this.open(brand);
  }

  async save(): Promise<void> {
    this.formError.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { name, slug, isActive } = this.form.getRawValue();
    const editing = this.editing();
    this.saving.set(true);
    try {
      const saved = await firstValueFrom(
        this.catalog.saveBrand({ name: name.trim(), slug: slug.trim() || null, isActive }, editing !== 'new' && editing ? editing.id : undefined),
      );
      this.message.set(`Brand "${saved.name}" saved.`);
      this.editing.set(null);
      await this.load();
    } catch (error: unknown) {
      this.formError.set(apiErrorMessage(error, 'Unable to save the brand.'));
    } finally {
      this.saving.set(false);
    }
  }

  async remove(brand: Brand): Promise<void> {
    this.error.set('');
    this.message.set('');
    if (!globalThis.confirm?.(`Delete the brand "${brand.name}"?`)) return;
    try {
      await firstValueFrom(this.catalog.deleteBrand(brand.id));
      this.message.set(`Brand "${brand.name}" deleted.`);
      await this.load();
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to delete the brand.'));
    }
  }

  private open(target: Brand | 'new'): void {
    this.formError.set('');
    this.message.set('');
    this.editing.set(target);
  }
}
