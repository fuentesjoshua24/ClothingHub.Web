import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Attribute, ProductDetail } from '../../../core/catalog/catalog.models';
import { CatalogService } from '../../../core/catalog/catalog.service';
import { apiErrorMessage } from '../../../core/http/api-error';

/** Attribute values of a product (only the attributes that apply to its category are offered). */
@Component({
  selector: 'app-product-attributes',
  template: `
    @if (error()) { <p class="alert" role="alert">{{ error() }}</p> }
    @if (message()) { <p class="alert alert-success" role="status">{{ message() }}</p> }
    @if (attributes().length === 0) {
      <p class="hint">No attributes apply to this product's category. Add them under Catalogue setup → Attributes.</p>
    } @else {
      <form class="attribute-grid" (submit)="$event.preventDefault(); save()" aria-label="Product attributes">
        @for (attribute of attributes(); track attribute.id) {
          <div class="form-field">
            <label [for]="'attr-' + attribute.id">{{ attribute.name }}</label>
            @if (attribute.options.length) {
              <select [id]="'attr-' + attribute.id" [disabled]="!canEdit()" (change)="set(attribute.id, $event)">
                <option value="" [selected]="!draft()[attribute.id]">Not set</option>
                @for (option of attribute.options; track option) {
                  <option [value]="option" [selected]="draft()[attribute.id] === option">{{ option }}</option>
                }
              </select>
            } @else {
              <input [id]="'attr-' + attribute.id" type="text" maxlength="100" [disabled]="!canEdit()" [value]="draft()[attribute.id] ?? ''" (input)="set(attribute.id, $event)" />
            }
          </div>
        }
        @if (canEdit()) {
          <div class="save"><button class="btn btn-primary btn-sm" type="submit" [disabled]="busy()">{{ busy() ? 'Saving…' : 'Save attributes' }}</button></div>
        }
      </form>
    }
  `,
  styles: `
    :host { display: block; padding: 16px 20px 20px; }
    .hint { margin: 0; }
    .attribute-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 14px; align-items: end; }
    .save { grid-column: 1 / -1; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductAttributes {
  private readonly catalog = inject(CatalogService);

  readonly product = input.required<ProductDetail>();
  /** Attributes that apply to the product's category. */
  readonly attributes = input.required<Attribute[]>();
  readonly canEdit = input(false);
  readonly changed = output<ProductDetail>();

  readonly draft = signal<Partial<Record<string, string>>>({});
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');

  constructor() {
    // Start from the saved values whenever the product changes.
    effect(() => this.draft.set(Object.fromEntries(this.product().attributeValues.map((v) => [v.attributeId, v.value]))));
  }

  set(attributeId: string, event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLSelectElement).value;
    this.draft.update((draft) => ({ ...draft, [attributeId]: value }));
  }

  async save(): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      const values = this.attributes()
        .map((a) => ({ attributeId: a.id, value: (this.draft()[a.id] ?? '').trim() }))
        .filter((v) => v.value !== '');
      this.changed.emit(await firstValueFrom(this.catalog.setAttributes(this.product().id, values)));
      this.message.set('Attributes saved.');
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to save attributes.'));
    } finally {
      this.busy.set(false);
    }
  }
}
