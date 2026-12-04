import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { Permissions } from '../../../core/auth/permissions';
import {
  Attribute,
  attributeApplies,
  Brand,
  Category,
  categoryOptions,
  Color,
  Fit,
  Fits,
  Gender,
  Genders,
  MAX_PRICE,
  PRODUCT_CODE_PATTERN,
  ProductDetail,
  SaveProduct,
  SizeGroup,
  SLUG_PATTERN,
} from '../../../core/catalog/catalog.models';
import { CatalogService, ProductAction } from '../../../core/catalog/catalog.service';
import { apiErrorMessage } from '../../../core/http/api-error';
import { ProductAttributes } from './product-attributes';
import { ProductImages } from './product-images';
import { ProductVariants } from './product-variants';

const CREATED_STATE = 'productCreated';
const CREATED_MESSAGE = 'Draft created. Add variants and images, then publish.';

/** Positive peso amount with at most 2 decimals (mirrors CatalogRules.ValidatePrices; the API decides). */
function priceValidator(control: AbstractControl): ValidationErrors | null {
  const value = control.value as number | null;
  if (value === null || value === undefined || (value as unknown) === '') return null;
  return value > 0 && value <= MAX_PRICE && Math.round(value * 100) === value * 100 ? null : { price: true };
}

/** Compare-at (original) price must be higher than the selling price. */
function compareAtValidator(group: AbstractControl): ValidationErrors | null {
  const base = group.get('basePrice')?.value as number | null;
  const compare = group.get('compareAtPrice')?.value as number | null;
  return compare !== null && base !== null && compare <= base ? { compareAt: true } : null;
}

/**
 * Create or edit a product (PRD §4): details, variants, images and status. Buttons follow the user's permissions
 * (PRODUCT_UPDATE, PRODUCT_PUBLISH, PRODUCT_DELETE); the API enforces the same rules.
 */
@Component({
  selector: 'app-product-editor',
  imports: [ReactiveFormsModule, RouterLink, DatePipe, ProductVariants, ProductImages, ProductAttributes],
  templateUrl: './product-editor.html',
  styleUrl: './product-editor.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductEditor implements OnInit {
  private readonly catalog = inject(CatalogService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly genders = Genders;
  readonly fits = Fits;
  readonly product = signal<ProductDetail | null>(null);
  readonly categories = signal<{ id: string; label: string; isActive: boolean }[]>([]);
  readonly brands = signal<Brand[]>([]);
  readonly sizeGroups = signal<SizeGroup[]>([]);
  readonly colors = signal<Color[]>([]);
  readonly rawCategories = signal<Category[]>([]);
  readonly allAttributes = signal<Attribute[]>([]);
  /** Attributes that apply to the saved product's category (or its main category). */
  readonly attributes = computed(() => {
    const product = this.product();
    if (!product) return [];
    const parentId = this.rawCategories().find((c) => c.id === product.categoryId)?.parentId ?? null;
    return this.allAttributes().filter((a) => attributeApplies(a, product.categoryId, parentId));
  });
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly message = signal('');

  readonly isNew = computed(() => this.product() === null);
  readonly sizes = computed(() => this.sizeGroups().find((g) => g.id === this.product()?.sizeGroupId)?.sizes ?? []);
  private readonly can = (code: string) => computed(() => {
    this.auth.currentUser();
    return this.auth.hasPermission(code);
  });
  private readonly canUpdate = this.can(Permissions.ProductUpdate);
  private readonly canCreate = this.can(Permissions.ProductCreate);
  readonly canPublish = this.can(Permissions.ProductPublish);
  readonly canArchive = this.can(Permissions.ProductDelete);
  /** Details, variants and images are editable unless archived (restore first) or without permission. */
  readonly canEdit = computed(() =>
    this.isNew() ? this.canCreate() : this.canUpdate() && this.product()?.status !== 'Archived',
  );
  readonly canRestore = this.canUpdate;

  readonly form = new FormGroup(
    {
      name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(150), Validators.pattern(/\S/)] }),
      code: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(PRODUCT_CODE_PATTERN)] }),
      slug: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(120), Validators.pattern(SLUG_PATTERN)] }),
      categoryId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
      brandId: new FormControl('', { nonNullable: true }),
      sizeGroupId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
      gender: new FormControl<Gender>('Unisex', { nonNullable: true }),
      fit: new FormControl<Fit | ''>('', { nonNullable: true }),
      basePrice: new FormControl<number | null>(null, { validators: [Validators.required, priceValidator] }),
      compareAtPrice: new FormControl<number | null>(null, { validators: [priceValidator] }),
      material: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(500)] }),
      careInstructions: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(500)] }),
      description: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(4000)] }),
      isFeatured: new FormControl(false, { nonNullable: true }),
      isBestSeller: new FormControl(false, { nonNullable: true }),
    },
    { validators: compareAtValidator },
  );

  async ngOnInit(): Promise<void> {
    const id = this.route.snapshot.paramMap.get('id');
    try {
      const [categories, brands, sizeGroups, colors, attributes, product] = await Promise.all([
        firstValueFrom(this.catalog.categories()),
        firstValueFrom(this.catalog.brands()),
        firstValueFrom(this.catalog.sizeGroups()),
        firstValueFrom(this.catalog.colors()),
        firstValueFrom(this.catalog.attributes()),
        id ? firstValueFrom(this.catalog.product(id)) : Promise.resolve(null),
      ]);
      this.categories.set(categoryOptions(categories));
      this.rawCategories.set(categories);
      this.allAttributes.set(attributes);
      this.brands.set(brands);
      this.sizeGroups.set(sizeGroups);
      this.colors.set(colors);
      if (product) this.setProduct(product);
      if (product && (globalThis.history?.state as Record<string, unknown> | null)?.[CREATED_STATE]) this.message.set(CREATED_MESSAGE);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load the product.', { 404: 'This product does not exist.' }));
    } finally {
      this.loading.set(false);
      if (!this.canEdit()) this.form.disable();
    }
  }

  /** The size group is fixed once variants exist (the API refuses the change). */
  sizeGroupLocked(): boolean {
    return (this.product()?.variants.length ?? 0) > 0;
  }

  async save(): Promise<void> {
    this.error.set('');
    this.message.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const request: SaveProduct = {
      name: v.name.trim(),
      code: v.code.trim().toUpperCase(),
      slug: v.slug.trim() || null,
      categoryId: v.categoryId,
      brandId: v.brandId || null,
      sizeGroupId: v.sizeGroupId,
      gender: v.gender,
      fit: v.fit || null,
      basePrice: v.basePrice ?? 0,
      compareAtPrice: v.compareAtPrice ?? null,
      material: v.material.trim(),
      careInstructions: v.careInstructions.trim(),
      description: v.description.trim(),
      isFeatured: v.isFeatured,
      isBestSeller: v.isBestSeller,
    };

    this.saving.set(true);
    try {
      const current = this.product();
      if (current) {
        this.setProduct(await firstValueFrom(this.catalog.updateProduct(current.id, request)));
        this.message.set('Product saved.');
      } else {
        const created = await firstValueFrom(this.catalog.createProduct(request));
        // The /:id route creates a fresh editor; the state tells it to show the confirmation.
        await this.router.navigate(['/admin/products', created.id], { replaceUrl: true, state: { [CREATED_STATE]: true } });
        this.setProduct(created);
        this.message.set(CREATED_MESSAGE);
      }
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to save the product.'));
    } finally {
      this.saving.set(false);
    }
  }

  async act(action: ProductAction): Promise<void> {
    const product = this.product();
    if (!product) return;
    if (action === 'archive' && !globalThis.confirm?.(`Archive "${product.name}"? It leaves the store and becomes read-only.`)) return;
    this.error.set('');
    this.message.set('');
    this.saving.set(true);
    try {
      this.setProduct(await firstValueFrom(this.catalog.productAction(product.id, action)));
      const done: Record<ProductAction, string> = {
        publish: 'Published: the product is live in the store.',
        unpublish: 'Unpublished: the product is hidden from the store.',
        archive: 'Archived.',
        restore: 'Restored as a draft.',
      };
      this.message.set(done[action]);
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to change the product status.'));
    } finally {
      this.saving.set(false);
    }
  }

  onChanged(product: ProductDetail): void {
    this.product.set(product);
  }

  private setProduct(product: ProductDetail): void {
    this.product.set(product);
    this.form.reset({
      name: product.name,
      code: product.code,
      slug: product.slug,
      categoryId: product.categoryId,
      brandId: product.brandId ?? '',
      sizeGroupId: product.sizeGroupId,
      gender: product.gender,
      fit: product.fit ?? '',
      basePrice: product.basePrice,
      compareAtPrice: product.compareAtPrice,
      material: product.material,
      careInstructions: product.careInstructions,
      description: product.description,
      isFeatured: product.isFeatured,
      isBestSeller: product.isBestSeller,
    });
    if (this.canEdit()) this.form.enable();
    else this.form.disable();
    if (this.sizeGroupLocked()) this.form.controls.sizeGroupId.disable();
  }
}
