import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Color, COLOR_CODE_PATTERN, HEX_PATTERN } from '../../../core/catalog/catalog.models';
import { CatalogService } from '../../../core/catalog/catalog.service';
import { apiErrorMessage } from '../../../core/http/api-error';

/**
 * Master colour list. The code is used in generated SKUs (TS001-BLK-M). Swatch colours are data from the API,
 * so they are bound as inline styles rather than design tokens.
 */
@Component({
  selector: 'app-colors-panel',
  imports: [ReactiveFormsModule],
  template: `
    @if (error()) { <p class="alert" role="alert">{{ error() }}</p> }
    @if (message()) { <p class="alert alert-success" role="status">{{ message() }}</p> }
    <div class="toolbar">
      <p class="hint">The code (2-5 letters) becomes part of each variant's SKU.</p>
      <button class="btn btn-primary btn-sm" type="button" (click)="startCreate()" [disabled]="editing() === 'new'">New colour</button>
    </div>
    @if (editing() !== null) {
      <form class="editor panel-body" [formGroup]="form" (ngSubmit)="save()" novalidate aria-label="Colour form">
        <h3>{{ editing() === 'new' ? 'New colour' : 'Edit colour' }}</h3>
        @if (formError()) { <p class="alert" role="alert">{{ formError() }}</p> }
        <div class="form-row">
          <div class="form-field">
            <label for="color-name">Name</label>
            <input id="color-name" type="text" formControlName="name" maxlength="50" />
            @if (form.controls.name.touched && form.controls.name.invalid) { <p class="field-error">Name is required.</p> }
          </div>
          <div class="form-field">
            <label for="color-code">SKU code</label>
            <input id="color-code" type="text" formControlName="code" maxlength="5" autocapitalize="characters" />
            @if (form.controls.code.touched && form.controls.code.invalid) { <p class="field-error">Use 2-5 letters or numbers.</p> }
          </div>
          <div class="form-field">
            <label for="color-hex">Hex colour</label>
            <div class="color-inputs">
              <input type="color" [value]="pickerValue()" (input)="onPick($event)" aria-label="Pick a colour" />
              <input id="color-hex" type="text" formControlName="hexCode" maxlength="7" placeholder="#000000" />
            </div>
            @if (form.controls.hexCode.touched && form.controls.hexCode.invalid) { <p class="field-error">Use a hex colour like #1A2B3C.</p> }
          </div>
          <div class="form-field">
            <label for="color-sort">Sort order</label>
            <input id="color-sort" type="number" formControlName="sortOrder" min="0" max="10000" />
          </div>
        </div>
        <div class="editor-actions">
          <button class="btn btn-primary" type="submit" [disabled]="saving()">{{ saving() ? 'Saving…' : 'Save colour' }}</button>
          <button class="btn btn-secondary" type="button" (click)="editing.set(null)">Cancel</button>
        </div>
      </form>
    }
    <div class="table-wrap">
      <table>
        <thead><tr><th scope="col">Colour</th><th scope="col">Code</th><th scope="col">Hex</th><th scope="col">Variants</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>
        <tbody>
          @for (color of colors(); track color.id) {
            <tr>
              <td data-label="Colour"><span class="name-with-swatch"><span class="swatch" [style.background]="color.hexCode" aria-hidden="true"></span><strong>{{ color.name }}</strong></span></td>
              <td data-label="Code"><code>{{ color.code }}</code></td>
              <td data-label="Hex"><code>{{ color.hexCode }}</code></td>
              <td data-label="Variants">{{ color.variantCount }}</td>
              <td class="actions">
                <button class="btn btn-secondary btn-sm" type="button" (click)="startEdit(color)">Edit</button>
                <button class="btn btn-danger btn-sm" type="button" (click)="remove(color)">Delete</button>
              </td>
            </tr>
          } @empty {
            <tr><td colspan="5" class="empty">{{ loading() ? 'Loading…' : 'No colours yet.' }}</td></tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styleUrl: './catalog-panels.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ColorsPanel implements OnInit {
  private readonly catalog = inject(CatalogService);

  readonly colors = signal<Color[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly editing = signal<Color | 'new' | null>(null);
  readonly saving = signal(false);
  readonly formError = signal('');
  readonly pickerValue = signal('#000000');

  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(50), Validators.pattern(/\S/)] }),
    code: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(COLOR_CODE_PATTERN)] }),
    hexCode: new FormControl('#000000', { nonNullable: true, validators: [Validators.required, Validators.pattern(HEX_PATTERN)] }),
    sortOrder: new FormControl(0, { nonNullable: true, validators: [Validators.min(0), Validators.max(10000)] }),
  });

  constructor() {
    this.form.controls.hexCode.valueChanges.subscribe((value) => {
      if (HEX_PATTERN.test(value)) this.pickerValue.set(('#' + value.replace('#', '')).toLowerCase());
    });
  }

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      this.colors.set(await firstValueFrom(this.catalog.colors()));
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load colours.'));
    } finally {
      this.loading.set(false);
    }
  }

  onPick(event: Event): void {
    this.form.controls.hexCode.setValue((event.target as HTMLInputElement).value.toUpperCase());
  }

  startCreate(): void {
    this.form.reset({ name: '', code: '', hexCode: '#000000', sortOrder: this.colors().length });
    this.open('new');
  }

  startEdit(color: Color): void {
    this.form.reset({ name: color.name, code: color.code, hexCode: color.hexCode, sortOrder: color.sortOrder });
    this.open(color);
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
        this.catalog.saveColor(
          { name: value.name.trim(), code: value.code.trim().toUpperCase(), hexCode: value.hexCode.trim(), sortOrder: value.sortOrder },
          editing !== 'new' && editing ? editing.id : undefined,
        ),
      );
      this.message.set(`Colour "${saved.name}" saved.`);
      this.editing.set(null);
      await this.load();
    } catch (error: unknown) {
      this.formError.set(apiErrorMessage(error, 'Unable to save the colour.'));
    } finally {
      this.saving.set(false);
    }
  }

  async remove(color: Color): Promise<void> {
    this.error.set('');
    this.message.set('');
    if (!globalThis.confirm?.(`Delete the colour "${color.name}"?`)) return;
    try {
      await firstValueFrom(this.catalog.deleteColor(color.id));
      this.message.set(`Colour "${color.name}" deleted.`);
      await this.load();
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to delete the colour.'));
    }
  }

  private open(target: Color | 'new'): void {
    this.formError.set('');
    this.message.set('');
    this.editing.set(target);
  }
}
