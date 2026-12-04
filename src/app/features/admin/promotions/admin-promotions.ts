import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { Permissions } from '../../../core/auth/permissions';
import { categoryOptions, formatPeso, ProductListItem } from '../../../core/catalog/catalog.models';
import { CatalogService } from '../../../core/catalog/catalog.service';
import { apiErrorMessage } from '../../../core/http/api-error';
import {
  Coupon, COUPON_CODE_PATTERN, COUPON_TYPE_LABELS, CouponEligibility, CouponType, ELIGIBILITY_LABELS, SaveCoupon,
} from '../../../core/promotions/promotions.models';
import { CouponsService } from '../../../core/promotions/promotions.service';

/** yyyy-MM-dd (Philippine date) ⇄ UTC ISO: a coupon starts at the start of its first day and ends after its last day. */
export function phDayStart(date: string): string {
  return new Date(`${date}T00:00:00+08:00`).toISOString();
}
export function phDayAfter(date: string): string {
  return new Date(new Date(`${date}T00:00:00+08:00`).getTime() + 86_400_000).toISOString();
}
export function phDate(iso: string | null, dayBefore = false): string {
  if (!iso) return '';
  const local = new Date(new Date(iso).getTime() + 8 * 3_600_000 - (dayBefore ? 86_400_000 : 0));
  return local.toISOString().slice(0, 10);
}

/**
 * Coupons (PRD §8). PROMOTION_VIEW lists them; PROMOTION_MANAGE creates, edits, deactivates and deletes unused ones.
 * The API owns every rule (one coupon per order, limits, eligibility); this page only collects the settings.
 */
@Component({
  selector: 'app-admin-promotions',
  imports: [DatePipe, ReactiveFormsModule],
  templateUrl: './admin-promotions.html',
  styleUrl: './admin-promotions.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminPromotions implements OnInit {
  private readonly coupons = inject(CouponsService);
  private readonly catalog = inject(CatalogService);
  private readonly auth = inject(AuthService);

  readonly formatPeso = formatPeso;
  readonly typeLabels = COUPON_TYPE_LABELS;
  readonly eligibilityLabels = ELIGIBILITY_LABELS;
  readonly types = Object.keys(COUPON_TYPE_LABELS) as CouponType[];
  readonly eligibilities = Object.keys(ELIGIBILITY_LABELS) as CouponEligibility[];

  readonly list = signal<Coupon[]>([]);
  readonly categories = signal<{ id: string; label: string }[]>([]);
  readonly selectedCategories = signal<ReadonlySet<string>>(new Set());
  readonly selectedProducts = signal<{ id: string; label: string }[]>([]);
  readonly productResults = signal<ProductListItem[]>([]);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly formError = signal('');
  readonly message = signal('');
  readonly editing = signal<string | null>(null);
  readonly canManage = computed(() => {
    this.auth.currentUser();
    return this.auth.hasPermission(Permissions.PromotionManage);
  });

  readonly form = new FormGroup({
    code: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(COUPON_CODE_PATTERN)] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(200)] }),
    type: new FormControl<CouponType>('Percentage', { nonNullable: true }),
    value: new FormControl<number | null>(10),
    maxDiscount: new FormControl<number | null>(null),
    minSubtotal: new FormControl<number | null>(null),
    starts: new FormControl('', { nonNullable: true }),
    ends: new FormControl('', { nonNullable: true }),
    usageLimit: new FormControl<number | null>(null),
    perCustomerLimit: new FormControl<number | null>(null),
    eligibility: new FormControl<CouponEligibility>('All', { nonNullable: true }),
    isActive: new FormControl(true, { nonNullable: true }),
  });
  readonly productSearch = new FormControl('', { nonNullable: true });

  async ngOnInit(): Promise<void> {
    try {
      this.list.set(await firstValueFrom(this.coupons.list()));
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load coupons.', { 403: 'You do not have access to promotions.' }));
    } finally {
      this.loading.set(false);
    }
  }

  describe(c: Coupon): string {
    const what = c.type === 'Percentage' ? `${c.value}% off${c.maxDiscount ? ` (up to ${formatPeso(c.maxDiscount)})` : ''}`
      : c.type === 'FixedAmount' ? `${formatPeso(c.value)} off` : 'Free shipping';
    return c.minSubtotal ? `${what}, min. ${formatPeso(c.minSubtotal)}` : what;
  }

  async open(coupon?: Coupon): Promise<void> {
    this.formError.set('');
    this.message.set('');
    this.editing.set(coupon?.id ?? '');
    this.form.reset(coupon ? {
      code: coupon.code, description: coupon.description, type: coupon.type, value: coupon.value, maxDiscount: coupon.maxDiscount,
      minSubtotal: coupon.minSubtotal, starts: phDate(coupon.startsAt), ends: phDate(coupon.endsAt, true), usageLimit: coupon.usageLimit,
      perCustomerLimit: coupon.perCustomerLimit, eligibility: coupon.eligibility, isActive: coupon.isActive,
    } : { type: 'Percentage', value: 10, eligibility: 'All', isActive: true });
    this.selectedCategories.set(new Set(coupon?.categoryIds ?? []));
    this.selectedProducts.set((coupon?.productIds ?? []).map((id) => ({ id, label: `Product ${id.slice(0, 8)}…` })));
    if (!this.categories().length) {
      try {
        this.categories.set(categoryOptions(await firstValueFrom(this.catalog.categories())));
      } catch {
        this.categories.set([]);
      }
    }
  }

  toggleCategory(id: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.selectedCategories.update((s) => {
      const next = new Set(s);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async searchProducts(): Promise<void> {
    const term = this.productSearch.value.trim();
    if (!term) return;
    try {
      this.productResults.set((await firstValueFrom(this.catalog.products(1, 10, { search: term }))).items);
    } catch (error: unknown) {
      this.formError.set(apiErrorMessage(error, 'Unable to search products.'));
    }
  }

  addProduct(p: ProductListItem): void {
    if (!this.selectedProducts().some((s) => s.id === p.id)) this.selectedProducts.update((s) => [...s, { id: p.id, label: `${p.name} (${p.code})` }]);
  }

  removeProduct(id: string): void {
    this.selectedProducts.update((s) => s.filter((p) => p.id !== id));
  }

  async save(): Promise<void> {
    const v = this.form.getRawValue();
    const problem = this.problem();
    if (problem) {
      this.formError.set(problem);
      return;
    }
    const request: SaveCoupon = {
      code: v.code.trim().toUpperCase(), description: v.description.trim(), type: v.type,
      value: v.type === 'FreeShipping' ? 0 : v.value!, maxDiscount: v.type === 'Percentage' ? v.maxDiscount : null, minSubtotal: v.minSubtotal,
      startsAt: v.starts ? phDayStart(v.starts) : null, endsAt: v.ends ? phDayAfter(v.ends) : null,
      usageLimit: v.usageLimit, perCustomerLimit: v.perCustomerLimit, eligibility: v.eligibility,
      categoryIds: v.eligibility === 'Categories' ? [...this.selectedCategories()] : [],
      productIds: v.eligibility === 'Products' ? this.selectedProducts().map((p) => p.id) : [], isActive: v.isActive,
    };
    await this.run(async () => {
      const saved = await firstValueFrom(this.coupons.save(request, this.editing() || undefined));
      this.editing.set(null);
      return `Coupon ${saved.code} saved.`;
    });
  }

  async remove(coupon: Coupon): Promise<void> {
    if (!globalThis.confirm?.(`Delete coupon ${coupon.code}?`)) return;
    await this.run(async () => {
      await firstValueFrom(this.coupons.delete(coupon.id));
      return `Coupon ${coupon.code} deleted.`;
    });
  }

  private problem(): string {
    const v = this.form.getRawValue();
    if (this.form.controls.code.invalid) return 'The code must be 3–30 letters, numbers or hyphens.';
    if (v.type === 'Percentage' && (v.value === null || v.value <= 0 || v.value > 100)) return 'A percentage must be more than 0 and at most 100.';
    if (v.type === 'FixedAmount' && (v.value === null || v.value <= 0)) return 'Enter the amount off.';
    if (v.starts && v.ends && v.ends < v.starts) return 'The last day must be on or after the first day.';
    if (v.eligibility === 'Categories' && !this.selectedCategories().size) return 'Choose at least one category.';
    if (v.eligibility === 'Products' && !this.selectedProducts().length) return 'Choose at least one product.';
    return '';
  }

  private async run(call: () => Promise<string>): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    this.formError.set('');
    this.message.set('');
    try {
      const message = await call();
      this.list.set(await firstValueFrom(this.coupons.list()));
      this.message.set(message);
    } catch (error: unknown) {
      const text = apiErrorMessage(error, 'Unable to save the coupon.');
      if (this.editing() !== null) this.formError.set(text);
      else this.error.set(text);
    } finally {
      this.busy.set(false);
    }
  }
}
