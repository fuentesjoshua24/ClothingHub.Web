import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { CmsPage, SaveCmsPage, SLUG_PATTERN } from '../../../core/engagement/engagement.models';
import { ContentAdminService } from '../../../core/engagement/engagement.service';
import { apiErrorMessage } from '../../../core/http/api-error';
import { MarkdownView } from '../../../shared/markdown/markdown-view';
import { ContentTabs } from './content-tabs';

/**
 * Information pages (PRD §10, CONTENT_MANAGE) such as About, FAQ or Shipping & Returns, written in simple Markdown with
 * a live preview. Published pages appear at /pages/slug; "Footer" adds a link in the store footer.
 */
@Component({
  selector: 'app-admin-pages',
  imports: [DatePipe, ReactiveFormsModule, ContentTabs, MarkdownView],
  template: `
    <header class="page-header heading-row">
      <div>
        <p class="eyebrow">Marketing</p>
        <h1>Content</h1>
        <p>Pages such as About us, FAQ or Shipping &amp; Returns. Drafts are only visible here.</p>
      </div>
      @if (editing() === null) { <button class="btn btn-primary" type="button" (click)="open()">New page</button> }
    </header>
    <app-content-tabs />

    @if (message()) { <p class="alert alert-success" role="status">{{ message() }}</p> }
    @if (error()) { <p class="alert" role="alert">{{ error() }}</p> }

    @if (editing() !== null) {
      <article class="panel">
        <div class="panel-header"><div><h2>{{ editing() ? 'Edit page' : 'New page' }}</h2></div></div>
        <form class="panel-body content-form" [formGroup]="form" (ngSubmit)="save()" aria-label="Page" novalidate>
          @if (formError()) { <p class="alert wide" role="alert">{{ formError() }}</p> }
          <div class="form-field"><label for="pg-title">Title</label><input id="pg-title" type="text" formControlName="title" maxlength="100" /></div>
          <div class="form-field"><label for="pg-slug">Address <span class="optional">(/pages/…)</span></label>
            <input id="pg-slug" type="text" formControlName="slug" maxlength="100" placeholder="shipping-and-returns" /></div>
          <div class="form-field wide">
            <label for="pg-body">Text</label>
            <textarea id="pg-body" rows="14" formControlName="body" maxlength="20000"></textarea>
            <small class="hint"># Heading, ## Smaller heading, **bold**, *italic*, - list item, 1. numbered item, [link text](/c/women), --- line.
              Blank lines start new paragraphs.</small>
          </div>
          <div class="wide">
            <p class="preview-label">Preview</p>
            <div class="preview"><app-markdown-view [source]="body()" /></div>
          </div>
          <div class="form-field"><label for="pg-order">Order in the footer</label>
            <input id="pg-order" type="number" formControlName="sortOrder" min="0" max="1000" step="1" inputmode="numeric" /></div>
          <div class="actions">
            <label class="checkbox-field"><input type="checkbox" formControlName="isPublished" /> Published</label>
            <label class="checkbox-field"><input type="checkbox" formControlName="showInFooter" /> Footer link</label>
          </div>
          <div class="wide actions">
            <button class="btn btn-primary" type="submit" [disabled]="busy()">Save page</button>
            <button class="btn btn-secondary" type="button" (click)="editing.set(null)">Cancel</button>
          </div>
        </form>
      </article>
    }

    <article class="panel">
      <div class="table-wrap">
        <table>
          <thead><tr><th scope="col">Page</th><th scope="col">Status</th><th scope="col">Updated</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>
          <tbody>
            @for (p of list(); track p.id) {
              <tr>
                <td data-label="Page"><strong>{{ p.title }}</strong><small>/pages/{{ p.slug }}</small></td>
                <td data-label="Status"><span class="badge" [class.badge-success]="p.isPublished">{{ p.isPublished ? 'Published' : 'Draft' }}</span>
                  @if (p.showInFooter) { <small>In the footer</small> }</td>
                <td data-label="Updated">{{ p.updatedAt | date: 'MMM d, y, h:mm a' : '+0800' }}</td>
                <td class="actions-cell">
                  @if (p.isPublished) { <a class="btn btn-secondary btn-sm" [href]="'/pages/' + p.slug" target="_blank" rel="noopener">View</a> }
                  <button class="btn btn-secondary btn-sm" type="button" (click)="open(p)">Edit</button>
                  <button class="btn btn-secondary btn-sm" type="button" [disabled]="busy()" (click)="remove(p)">Delete</button>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="4" class="empty">{{ loading() ? 'Loading…' : 'No pages yet.' }}</td></tr>
            }
          </tbody>
        </table>
      </div>
    </article>
  `,
  styleUrl: './content.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminPages implements OnInit {
  private readonly content = inject(ContentAdminService);

  readonly list = signal<CmsPage[]>([]);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly formError = signal('');
  readonly message = signal('');
  readonly editing = signal<string | null>(null);
  readonly form = new FormGroup({
    title: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(100)] }),
    slug: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    body: new FormControl('', { nonNullable: true }),
    sortOrder: new FormControl(0, { nonNullable: true }),
    isPublished: new FormControl(false, { nonNullable: true }),
    showInFooter: new FormControl(false, { nonNullable: true }),
  });
  readonly body = toSignal(this.form.controls.body.valueChanges, { initialValue: '' });

  async ngOnInit(): Promise<void> {
    await this.refresh();
    this.loading.set(false);
  }

  open(page?: CmsPage): void {
    this.formError.set('');
    this.message.set('');
    this.editing.set(page?.id ?? '');
    this.form.reset(page ? {
      title: page.title, slug: page.slug, body: page.body, sortOrder: page.sortOrder, isPublished: page.isPublished, showInFooter: page.showInFooter,
    } : { body: '', sortOrder: 0, isPublished: false, showInFooter: false });
  }

  async save(): Promise<void> {
    const v = this.form.getRawValue();
    const slug = v.slug.trim().toLowerCase();
    if (!v.title.trim()) return this.formError.set('Enter a title.');
    if (!SLUG_PATTERN.test(slug)) return this.formError.set('The address may only use lower-case letters, numbers and hyphens.');
    if (v.isPublished && !v.body.trim()) return this.formError.set('Write the page before publishing it.');
    const request: SaveCmsPage = {
      title: v.title.trim(), slug, body: v.body, isPublished: v.isPublished, showInFooter: v.showInFooter, sortOrder: v.sortOrder ?? 0,
    };
    await this.run(async () => {
      const saved = await firstValueFrom(this.content.savePage(request, this.editing() || undefined));
      this.editing.set(null);
      return `Page “${saved.title}” saved${saved.isPublished ? ' and published' : ' as a draft'}.`;
    });
  }

  async remove(page: CmsPage): Promise<void> {
    if (!globalThis.confirm?.(`Delete the page “${page.title}”?`)) return;
    await this.run(async () => {
      await firstValueFrom(this.content.deletePage(page.id));
      return `Page “${page.title}” deleted.`;
    });
  }

  private async refresh(): Promise<void> {
    try {
      this.list.set(await firstValueFrom(this.content.pages()));
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load pages.', { 403: 'You do not have access to content.' }));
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
      const text = apiErrorMessage(error, 'Unable to save the page.');
      if (this.editing() !== null) this.formError.set(text);
      else this.error.set(text);
    } finally {
      this.busy.set(false);
    }
  }
}
