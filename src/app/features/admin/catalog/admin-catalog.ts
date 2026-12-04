import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { BrandsPanel } from './brands-panel';
import { CategoriesPanel } from './categories-panel';
import { ColorsPanel } from './colors-panel';
import { SizeGroupsPanel } from './size-groups-panel';
import { SizeChartsPanel } from './size-charts-panel';
import { AttributesPanel } from './attributes-panel';

export const CATALOG_TABS = [
  { id: 'categories', label: 'Categories' },
  { id: 'brands', label: 'Brands' },
  { id: 'colors', label: 'Colours' },
  { id: 'sizes', label: 'Sizes' },
  { id: 'size-charts', label: 'Size charts' },
  { id: 'attributes', label: 'Attributes' },
] as const;
export type CatalogTab = (typeof CATALOG_TABS)[number]['id'];

/** Catalogue setup (CATALOG_MANAGE): the reference lists products are built from. The tab is kept in ?tab=. */
@Component({
  selector: 'app-admin-catalog',
  imports: [CategoriesPanel, BrandsPanel, ColorsPanel, SizeGroupsPanel, SizeChartsPanel, AttributesPanel],
  template: `
    <header class="page-header">
      <p class="eyebrow">Catalogue</p>
      <h1>Catalogue setup</h1>
      <p>Categories, brands, colours, sizes, size charts and attributes used by products. Items in use cannot be deleted.</p>
    </header>

    <div class="tabs" role="tablist" aria-label="Catalogue setup">
      @for (t of tabs; track t.id) {
        <button type="button" role="tab" [id]="'tab-' + t.id" [attr.aria-selected]="tab() === t.id"
          [attr.aria-controls]="'panel-' + t.id" [class.active]="tab() === t.id" (click)="select(t.id)">{{ t.label }}</button>
      }
    </div>

    <article class="panel" role="tabpanel" [id]="'panel-' + tab()" [attr.aria-labelledby]="'tab-' + tab()">
      @switch (tab()) {
        @case ('categories') { <app-categories-panel /> }
        @case ('brands') { <app-brands-panel /> }
        @case ('colors') { <app-colors-panel /> }
        @case ('sizes') { <app-size-groups-panel /> }
        @case ('size-charts') { <app-size-charts-panel /> }
        @case ('attributes') { <app-attributes-panel /> }
      }
    </article>
  `,
  styles: `
    .tabs { display: flex; gap: 4px; margin-bottom: 12px; overflow-x: auto; }
    .tabs button {
      min-height: 40px; padding: 0 16px; border: 1px solid var(--color-border); border-radius: var(--radius);
      color: var(--color-muted); background: var(--color-surface); font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; white-space: nowrap;
    }
    .tabs button.active { color: var(--color-on-ink); background: var(--color-ink); border-color: var(--color-ink); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminCatalog {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly tabs = CATALOG_TABS;
  readonly tab = signal<CatalogTab>(this.initialTab());

  select(tab: CatalogTab): void {
    this.tab.set(tab);
    void this.router.navigate([], { relativeTo: this.route, queryParams: { tab }, replaceUrl: true });
  }

  private initialTab(): CatalogTab {
    const tab = this.route.snapshot.queryParamMap.get('tab');
    return CATALOG_TABS.find((t) => t.id === tab)?.id ?? 'categories';
  }
}
