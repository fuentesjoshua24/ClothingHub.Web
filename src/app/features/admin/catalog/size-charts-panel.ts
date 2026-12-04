import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Brand, categoryOptions, MAX_CHART_COLUMNS, SizeChart, SizeGroup } from '../../../core/catalog/catalog.models';
import { CatalogService } from '../../../core/catalog/catalog.service';
import { apiErrorMessage } from '../../../core/http/api-error';

/**
 * Size guides (PRD §3.2): measurement columns × sizes of one size group, for a category (main categories cover
 * their subcategories) and optionally a brand. The store shows the most specific chart on the product page.
 */
@Component({
  selector: 'app-size-charts-panel',
  templateUrl: './size-charts-panel.html',
  styleUrl: './catalog-panels.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SizeChartsPanel implements OnInit {
  private readonly catalog = inject(CatalogService);

  readonly charts = signal<SizeChart[]>([]);
  readonly categories = signal<{ id: string; label: string }[]>([]);
  readonly brands = signal<Brand[]>([]);
  readonly sizeGroups = signal<SizeGroup[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly saving = signal(false);
  readonly formError = signal('');
  readonly maxColumns = MAX_CHART_COLUMNS;

  readonly editing = signal<SizeChart | 'new' | null>(null);
  readonly name = signal('');
  readonly categoryId = signal('');
  readonly brandId = signal('');
  readonly sizeGroupId = signal('');
  readonly note = signal('');
  readonly columns = signal<string[]>([]);
  /** Values per size id, aligned with columns. A size without any value is left out of the chart. */
  readonly cells = signal<Record<string, string[]>>({});
  readonly sizes = computed(() => this.sizeGroups().find((g) => g.id === this.sizeGroupId())?.sizes ?? []);

  async ngOnInit(): Promise<void> {
    this.loading.set(true);
    try {
      const [charts, categories, brands, groups] = await Promise.all([
        firstValueFrom(this.catalog.sizeCharts()),
        firstValueFrom(this.catalog.categories()),
        firstValueFrom(this.catalog.brands()),
        firstValueFrom(this.catalog.sizeGroups()),
      ]);
      this.charts.set(charts);
      this.categories.set(categoryOptions(categories));
      this.brands.set(brands);
      this.sizeGroups.set(groups);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load size charts.'));
    } finally {
      this.loading.set(false);
    }
  }

  startCreate(): void {
    this.open('new', '', '', '', this.sizeGroups()[0]?.id ?? '', '', ['Chest', 'Length'], {});
  }

  startEdit(chart: SizeChart): void {
    const cells: Record<string, string[]> = {};
    for (const row of chart.rows) cells[row.sizeId] = [...row.values];
    this.open(chart, chart.name, chart.categoryId, chart.brandId ?? '', chart.sizeGroupId, chart.note, [...chart.columns], cells);
  }

  value(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  setColumn(index: number, event: Event): void {
    const name = this.value(event);
    this.columns.update((columns) => columns.map((c, i) => (i === index ? name : c)));
  }

  addColumn(): void {
    if (this.columns().length >= MAX_CHART_COLUMNS) return;
    this.columns.update((columns) => [...columns, '']);
    this.cells.update((cells) => Object.fromEntries(Object.entries(cells).map(([k, v]) => [k, [...v, '']])));
  }

  removeColumn(index: number): void {
    this.columns.update((columns) => columns.filter((_, i) => i !== index));
    this.cells.update((cells) => Object.fromEntries(Object.entries(cells).map(([k, v]) => [k, v.filter((_, i) => i !== index)])));
  }

  cell(sizeId: string, column: number): string {
    return this.cells()[sizeId]?.[column] ?? '';
  }

  setCell(sizeId: string, column: number, event: Event): void {
    const text = this.value(event);
    this.cells.update((cells) => {
      const row = [...(cells[sizeId] ?? this.columns().map(() => ''))];
      row[column] = text;
      return { ...cells, [sizeId]: row };
    });
  }

  async save(): Promise<void> {
    this.formError.set('');
    const columns = this.columns().map((c) => c.trim());
    const rows = this.sizes()
      .map((size) => ({ sizeId: size.id, values: columns.map((_, i) => this.cell(size.id, i).trim()) }))
      .filter((row) => row.values.some((v) => v !== ''));
    if (!this.name().trim() || !this.categoryId() || !this.sizeGroupId()) return this.formError.set('Name, category and size group are required.');
    if (columns.length === 0 || columns.some((c) => !c)) return this.formError.set('Every column needs a name.');
    if (new Set(columns.map((c) => c.toLowerCase())).size !== columns.length) return this.formError.set('Column names must be different.');
    if (rows.length === 0) return this.formError.set('Fill in at least one size.');

    const editing = this.editing();
    this.saving.set(true);
    try {
      const saved = await firstValueFrom(
        this.catalog.saveSizeChart(
          {
            name: this.name().trim(),
            categoryId: this.categoryId(),
            brandId: this.brandId() || null,
            sizeGroupId: this.sizeGroupId(),
            columns,
            rows,
            note: this.note().trim(),
          },
          editing !== 'new' && editing ? editing.id : undefined,
        ),
      );
      this.charts.update((list) => [...list.filter((c) => c.id !== saved.id), saved]);
      this.message.set(`Size chart "${saved.name}" saved.`);
      this.editing.set(null);
    } catch (error: unknown) {
      this.formError.set(apiErrorMessage(error, 'Unable to save the size chart.'));
    } finally {
      this.saving.set(false);
    }
  }

  async remove(chart: SizeChart): Promise<void> {
    this.error.set('');
    this.message.set('');
    if (!globalThis.confirm?.(`Delete the size chart "${chart.name}"?`)) return;
    try {
      await firstValueFrom(this.catalog.deleteSizeChart(chart.id));
      this.charts.update((list) => list.filter((c) => c.id !== chart.id));
      this.message.set(`Size chart "${chart.name}" deleted.`);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to delete the size chart.'));
    }
  }

  private open(
    target: SizeChart | 'new', name: string, categoryId: string, brandId: string, sizeGroupId: string, note: string,
    columns: string[], cells: Record<string, string[]>,
  ): void {
    this.name.set(name);
    this.categoryId.set(categoryId);
    this.brandId.set(brandId);
    this.sizeGroupId.set(sizeGroupId);
    this.note.set(note);
    this.columns.set(columns);
    this.cells.set(cells);
    this.formError.set('');
    this.message.set('');
    this.editing.set(target);
  }
}
