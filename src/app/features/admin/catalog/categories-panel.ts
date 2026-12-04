import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Category, SLUG_PATTERN } from '../../../core/catalog/catalog.models';
import { CatalogService } from '../../../core/catalog/catalog.service';
import { apiErrorMessage } from '../../../core/http/api-error';

/** Two-level category tree (main → sub). Deleting is refused while a category has subcategories or products. */
@Component({
  selector: 'app-categories-panel',
  imports: [ReactiveFormsModule],
  templateUrl: './categories-panel.html',
  styleUrl: './catalog-panels.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CategoriesPanel implements OnInit {
  private readonly catalog = inject(CatalogService);

  readonly categories = signal<Category[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly editing = signal<Category | 'new' | null>(null);
  readonly saving = signal(false);
  readonly formError = signal('');

  /** Possible parents: main categories other than the one being edited. */
  readonly parents = computed(() => {
    const editing = this.editing();
    return this.categories().filter((c) => c.parentId === null && (editing === 'new' || c.id !== editing?.id));
  });

  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(100), Validators.pattern(/\S/)] }),
    parentId: new FormControl('', { nonNullable: true }),
    slug: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(120), Validators.pattern(SLUG_PATTERN)] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(500)] }),
    sortOrder: new FormControl(0, { nonNullable: true, validators: [Validators.min(0), Validators.max(10000)] }),
    isActive: new FormControl(true, { nonNullable: true }),
  });

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      this.categories.set(await firstValueFrom(this.catalog.categories()));
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load categories.'));
    } finally {
      this.loading.set(false);
    }
  }

  startCreate(parentId = ''): void {
    this.form.reset({ name: '', parentId, slug: '', description: '', sortOrder: 0, isActive: true });
    this.open('new');
  }

  startEdit(category: Category): void {
    this.form.reset({
      name: category.name,
      parentId: category.parentId ?? '',
      slug: category.slug,
      description: category.description,
      sortOrder: category.sortOrder,
      isActive: category.isActive,
    });
    this.open(category);
  }

  cancel(): void {
    this.editing.set(null);
  }

  isEditing(category: Category): boolean {
    const editing = this.editing();
    return editing !== null && editing !== 'new' && editing.id === category.id;
  }

  async save(): Promise<void> {
    this.formError.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const editing = this.editing();
    this.saving.set(true);
    try {
      const saved = await firstValueFrom(
        this.catalog.saveCategory(
          {
            name: value.name.trim(),
            parentId: value.parentId || null,
            slug: value.slug.trim() || null,
            description: value.description.trim(),
            sortOrder: value.sortOrder,
            isActive: value.isActive,
          },
          editing !== 'new' && editing ? editing.id : undefined,
        ),
      );
      this.message.set(`Category "${saved.name}" saved.`);
      this.editing.set(null);
      await this.load();
    } catch (error: unknown) {
      this.formError.set(apiErrorMessage(error, 'Unable to save the category.'));
    } finally {
      this.saving.set(false);
    }
  }

  async remove(category: Category): Promise<void> {
    this.error.set('');
    this.message.set('');
    if (!globalThis.confirm?.(`Delete the category "${category.name}"?`)) return;
    try {
      await firstValueFrom(this.catalog.deleteCategory(category.id));
      this.message.set(`Category "${category.name}" deleted.`);
      await this.load();
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to delete the category.'));
    }
  }

  private open(target: Category | 'new'): void {
    this.formError.set('');
    this.message.set('');
    this.editing.set(target);
  }
}
