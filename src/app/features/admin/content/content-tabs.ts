import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

/** Tabs between the content pages (all CONTENT_MANAGE). */
@Component({
  selector: 'app-content-tabs',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav class="tabs" aria-label="Content">
      <a routerLink="/admin/content/banners" routerLinkActive="active" ariaCurrentWhenActive="page">Banners</a>
      <a routerLink="/admin/content/collections" routerLinkActive="active" ariaCurrentWhenActive="page">Collections</a>
      <a routerLink="/admin/content/pages" routerLinkActive="active" ariaCurrentWhenActive="page">Pages</a>
    </nav>
  `,
  styles: `
    .tabs { display: flex; flex-wrap: wrap; gap: 4px 20px; border-bottom: 1px solid var(--color-border); }
    a { padding: 10px 0; border-bottom: 2px solid transparent; color: var(--color-muted); font-size: 14px; font-weight: 600; text-decoration: none; }
    a:hover { color: var(--color-ink); }
    a.active { color: var(--color-ink); border-bottom-color: var(--color-ink); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContentTabs {}
