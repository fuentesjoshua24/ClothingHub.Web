import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ProductListItem, ProductStatus } from '../../../core/catalog/catalog.models';
import { CatalogService } from '../../../core/catalog/catalog.service';
import { Collection, SaveCollection, SLUG_PATTERN } from '../../../core/engagement/engagement.models';
import { ContentAdminService } from '../../../core/engagement/engagement.service';
import { apiErrorMessage } from '../../../core/http/api-error';
import { ContentTabs } from './content-tabs';

const MAX_PRODUCTS = 60;

interface Picked {
  id: string;
  name: string;
  status: ProductStatus;
}

/**
 * Collections (PRD §10, CONTENT_MANAGE): curated, ordered product lists with their own store page (/collections/slug)
 * and optionally a home page section. The store only shows products that are live; others stay listed here.
 */
@Component({
  selector: 'app-admin-collections',
  imports: [ReactiveFormsModule, ContentTabs],
  template: `
    <header class="page-header heading-row">
      <div>
        <p class="eyebrow">Marketing</p>
        <h1>Content</h1>
        <p>Hand-picked product lists such as “Summer linen”. Each has its own page; tick “Home page” to show it there too.</p>
      </div>
      @if (editing() === null) { <button class="btn btn-primary" type="button" (click)="open()">New collection</button> }
    </header>
    <app-content-tabs />

    @if (message()) { <p class="alert alert-success" role="status">{{ message() }}</p> }
    @if (error()) { <p class="alert" role="alert">{{ error() }}</p> }

    @if (editing() !== null) {
      <article class="panel">
        <div class="panel-header"><div><h2>{{ editing() ? 'Edit collection' : 'New collection' }}</h2></div></div>
        <form class="panel-body content-form" [formGroup]="form" (ngSubmit)="save()" aria-label="Collection" novalidate>
          @if (formError()) { <p class="alert wide" role="alert">{{ formError() }}</p> }
          <div class="form-field"><label for="cl-name">Name</label><input id="cl-name" type="text" formControlName="name" maxlength="80" /></div>
          <div class="form-field"><label for="cl-slug">Address <span class="optional">(made from the name when empty)</span></label>
            <input id="cl-slug" type="text" formControlName="slug" maxlength="100" placeholder="summer-linen" /></div>
          <div class="form-field wide"><label for="cl-desc">Description <span class="optional">(optional)</span></label>
            <input id="cl-desc" type="text" formControlName="description" maxlength="500" /></div>
          <div class="form-field"><label for="cl-order">Order on the home page</label>
            <input id="cl-order" type="number" formControlName="sortOrder" min="0" max="1000" step="1" inputmode="numeric" /></div>
          <div class="actions">
            <label class="checkbox-field"><input type="checkbox" formControlName="isActive" /> Active</label>
            <label class="checkbox-field"><input type="checkbox" formControlName="showOnHome" /> Home page</label>
          </div>
          <fieldset class="wide pick">
            <legend>Products ({{ picked().length }} of at most {{ maxProducts }}, in this order)</legend>
            <div class="search-row">
              <label class="sr-only" for="cl-search">Find products</label>
              <input id="cl-search" type="search" [formControl]="search" placeholder="Name, code or SKU" (keydown.enter)="$event.preventDefault(); find()" />
              <button class="btn btn-secondary btn-sm" type="button" (click)="find()">Search</button>
            </div>
            <ul class="results">
              @for (p of results(); track p.id) {
                <li>{{ p.name }} <small>{{ p.code }} · {{ p.status }}</small>
                  <button class="link-button" type="button" (click)="add(p)" [attr.aria-label]="'Add ' + p.name">Add</button></li>
              }
            </ul>
            @if (picked().length) {
              <ol class="results">
                @for (p of picked(); track p.id; let i = $index) {
                  <li>{{ p.name }} @if (p.status !== 'Active') { <small>({{ p.status }} – not shown in the store)</small> }
                    <button class="link-button" type="button" [disabled]="i === 0" (click)="move(i, -1)" [attr.aria-label]="'Move ' + p.name + ' up'">Up</button>
                    <button class="link-button" type="button" [disabled]="i === picked().length - 1" (click)="move(i, 1)" [attr.aria-label]="'Move ' + p.name + ' down'">Down</button>
                    <button class="link-button" type="button" (click)="removeProduct(p.id)" [attr.aria-label]="'Remove ' + p.name">Remove</button></li>
                }
              </ol>
            } @else {
              <p class="hint">No products yet. Search above and add them.</p>
            }
          </fieldset>
          <div class="wide actions">
            <button class="btn btn-primary" type="submit" [disabled]="busy()">Save collection</button>
            <button class="btn btn-secondary" type="button" (click)="editing.set(null)">Cancel</button>
          </div>
        </form>
      </article>
    }

    <article class="panel">
      <div class="table-wrap">
        <table>
          <thead><tr><th scope="col">Collection</th><th scope="col" class="num">Products</th><th scope="col">Shown</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>
          <tbody>
            @for (c of list(); track c.id) {
              <tr>
                <td data-label="Collection"><strong>{{ c.name }}</strong><small>/collections/{{ c.slug }}</small></td>
                <td data-label="Products" class="num">{{ c.products.length }}</td>
                <td data-label="Shown"><span class="badge" [class.badge-success]="c.isActive">{{ c.isActive ? 'Active' : 'Inactive' }}</span>
                  @if (c.showOnHome) { <small>On the home page (order {{ c.sortOrder }})</small> }</td>
                <td class="actions-cell">
                  @if (c.isActive) { <a class="btn btn-secondary btn-sm" [href]="'/collections/' + c.slug" target="_blank" rel="noopener">View</a> }
                  <button class="btn btn-secondary btn-sm" type="button" (click)="open(c)">Edit</button>
                  <button class="btn btn-secondary btn-sm" type="button" [disabled]="busy()" (click)="remove(c)">Delete</button>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="4" class="empty">{{ loading() ? 'Loading…' : 'No collections yet.' }}</td></tr>
            }
          </tbody>
        </table>
      </div>
    </article>
  `,
  styleUrl: './content.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminCollections implements OnInit {
  private readonly content = inject(ContentAdminService);
  private readonly catalog = inject(CatalogService);

  readonly maxProducts = MAX_PRODUCTS;
  readonly list = signal<Collection[]>([]);
  readonly picked = signal<Picked[]>([]);
  readonly results = signal<ProductListItem[]>([]);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly formError = signal('');
  readonly message = signal('');
  readonly editing = signal<string | null>(null);
  readonly search = new FormControl('', { nonNullable: true });
  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(80)] }),
    slug: new FormControl('', { nonNullable: true }),
    description: new FormControl('', { nonNullable: true }),
    sortOrder: new FormControl(0, { nonNullable: true }),
    isActive: new FormControl(true, { nonNullable: true }),
    showOnHome: new FormControl(false, { nonNullable: true }),
  });

  async ngOnInit(): Promise<void> {
    await this.refresh();
    this.loading.set(false);
  }

  open(collection?: Collection): void {
    this.formError.set('');
    this.message.set('');
    this.results.set([]);
    this.search.reset();
    this.editing.set(collection?.id ?? '');
    this.form.reset(collection ? {
      name: collection.name, slug: collection.slug, description: collection.description, sortOrder: collection.sortOrder,
      isActive: collection.isActive, showOnHome: collection.showOnHome,
    } : { sortOrder: 0, isActive: true, showOnHome: false });
    this.picked.set(collection?.products.map((p) => ({ id: p.id, name: p.name, status: p.status })) ?? []);
  }

  async find(): Promise<void> {
    const term = this.search.value.trim();
    if (!term) return;
    try {
      this.results.set((await firstValueFrom(this.catalog.products(1, 10, { search: term }))).items.filter((p) => p.status !== 'Archived'));
    } catch (error: unknown) {
      this.formError.set(apiErrorMessage(error, 'Unable to search products.'));
    }
  }

  add(p: ProductListItem): void {
    if (this.picked().some((x) => x.id === p.id)) return;
    if (this.picked().length >= MAX_PRODUCTS) {
      this.formError.set(`A collection can have at most ${MAX_PRODUCTS} products.`);
      return;
    }
    this.picked.update((list) => [...list, { id: p.id, name: p.name, status: p.status }]);
  }

  move(index: number, by: number): void {
    this.picked.update((list) => {
      const next = [...list];
      [next[index], next[index + by]] = [next[index + by], next[index]];
      return next;
    });
  }

  removeProduct(id: string): void {
    this.picked.update((list) => list.filter((p) => p.id !== id));
  }

  async save(): Promise<void> {
    const v = this.form.getRawValue();
    const slug = v.slug.trim().toLowerCase();
    if (!v.name.trim()) return this.formError.set('Enter a name.');
    if (slug && !SLUG_PATTERN.test(slug)) return this.formError.set('The address may only use lower-case letters, numbers and hyphens.');
    const request: SaveCollection = {
      name: v.name.trim(), slug: slug || null, description: v.description.trim(), isActive: v.isActive, showOnHome: v.showOnHome,
      sortOrder: v.sortOrder ?? 0, productIds: this.picked().map((p) => p.id),
    };
    await this.run(async () => {
      const saved = await firstValueFrom(this.content.saveCollection(request, this.editing() || undefined));
      this.editing.set(null);
      return `Collection “${saved.name}” saved.`;
    });
  }

  async remove(collection: Collection): Promise<void> {
    if (!globalThis.confirm?.(`Delete the collection “${collection.name}”? Its products are not affected.`)) return;
    await this.run(async () => {
      await firstValueFrom(this.content.deleteCollection(collection.id));
      return `Collection “${collection.name}” deleted.`;
    });
  }

  private async refresh(): Promise<void> {
    try {
      this.list.set(await firstValueFrom(this.content.collections()));
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load collections.', { 403: 'You do not have access to content.' }));
    }
  }

  private async run(call: () => Promise<string>): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    this.formError.set('');
    this.message.set('');
    try {
      const message = await call();
      await this.refresh();
      this.message.set(message);
    } catch (error: unknown) {
      const text = apiErrorMessage(error, 'Unable to save the collection.');
      if (this.editing() !== null) this.formError.set(text);
      else this.error.set(text);
    } finally {
      this.busy.set(false);
    }
  }
}
