import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { StorePage } from '../../core/store/store.models';
import { StoreService } from '../../core/store/store.service';
import { MarkdownView } from '../../shared/markdown/markdown-view';

/** A published information page (About, FAQ, …) written by staff in Markdown and rendered safely (PRD §10). */
@Component({
  selector: 'app-cms-page',
  imports: [DatePipe, RouterLink, MarkdownView],
  template: `
    <div class="store-page narrow">
      @if (loading()) {
        <p class="hint" role="status">Loading…</p>
      } @else if (page(); as p) {
        <article aria-labelledby="page-title">
          <header class="page-header">
            <h1 id="page-title">{{ p.title }}</h1>
            <p>Updated {{ p.updatedAt | date: 'MMMM d, y' : '+0800' }}</p>
          </header>
          <app-markdown-view [source]="p.body" />
        </article>
      } @else {
        <header class="page-header">
          <h1>{{ notFound() ? 'Page not found' : 'Something went wrong' }}</h1>
          <p>@if (notFound()) { This page does not exist or is not published. } @else { The page could not be loaded. Please try again. }</p>
        </header>
        <a class="btn btn-secondary" routerLink="/">Back to the shop</a>
      }
    </div>
  `,
  styleUrl: './content-pages.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CmsPageView {
  private readonly store = inject(StoreService);
  private readonly title = inject(Title);

  readonly page = signal<StorePage | null>(null);
  readonly loading = signal(true);
  readonly notFound = signal(false);

  constructor() {
    inject(ActivatedRoute).paramMap.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe((params) => {
      void this.load(params.get('slug') ?? '');
    });
  }

  async load(slug: string): Promise<void> {
    this.loading.set(true);
    this.notFound.set(false);
    try {
      const page = await firstValueFrom(this.store.page(slug));
      this.page.set(page);
      this.title.setTitle(`${page.title} · ClothingHub`);
    } catch (error: unknown) {
      this.page.set(null);
      this.notFound.set(error instanceof HttpErrorResponse && error.status === 404);
    } finally {
      this.loading.set(false);
    }
  }
}
