import { environment } from '../../../environments/environment';

/** Catalogue types, mirroring the API's CatalogDtos (PRD §4). */

export interface Category {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
  isActive: boolean;
  productCount: number;
}

export interface SaveCategory {
  name: string;
  slug?: string | null;
  parentId: string | null;
  description: string;
  sortOrder: number;
  isActive: boolean;
}

export interface Brand {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  productCount: number;
}

export interface SaveBrand {
  name: string;
  slug?: string | null;
  isActive: boolean;
}

export interface Color {
  id: string;
  name: string;
  code: string;
  hexCode: string;
  sortOrder: number;
  variantCount: number;
}

export interface SaveColor {
  name: string;
  code: string;
  hexCode: string;
  sortOrder: number;
}

export interface Size {
  id: string;
  label: string;
  sortOrder: number;
}

export interface SizeGroup {
  id: string;
  name: string;
  sizes: Size[];
  productCount: number;
}

export interface SaveSizeGroup {
  name: string;
  sizes: { id?: string; label: string }[];
}

export const ProductStatuses = ['Draft', 'Active', 'Inactive', 'Archived'] as const;
export type ProductStatus = (typeof ProductStatuses)[number];

export const Genders = ['Men', 'Women', 'Unisex', 'Kids'] as const;
export type Gender = (typeof Genders)[number];

export const Fits = ['Slim', 'Regular', 'Relaxed', 'Oversized'] as const;
export type Fit = (typeof Fits)[number];

export const ImageKinds = ['Front', 'Back', 'Side', 'Detail', 'Model', 'Lifestyle', 'Measurement'] as const;
export type ImageKind = (typeof ImageKinds)[number];

export interface ProductListItem {
  id: string;
  name: string;
  code: string;
  slug: string;
  categoryName: string;
  brandName: string | null;
  status: ProductStatus;
  basePrice: number;
  compareAtPrice: number | null;
  variantCount: number;
  activeVariantCount: number;
  imageUrl: string | null;
  updatedAt: string;
}

export interface Variant {
  id: string;
  colorId: string;
  colorName: string;
  colorHex: string;
  sizeId: string;
  sizeLabel: string;
  sizeSortOrder: number;
  sku: string;
  barcode: string | null;
  priceOverride: number | null;
  isActive: boolean;
  lowStockThreshold: number | null;
  /** Summed over all warehouses (Batch 4). */
  onHand: number;
  reserved: number;
  available: number;
}

export interface ProductImage {
  id: string;
  url: string;
  altText: string;
  kind: ImageKind;
  colorId: string | null;
  sortOrder: number;
  contentType: string;
  sizeBytes: number;
}

export interface ProductDetail {
  id: string;
  name: string;
  slug: string;
  code: string;
  description: string;
  categoryId: string;
  brandId: string | null;
  sizeGroupId: string;
  gender: Gender;
  fit: Fit | null;
  basePrice: number;
  compareAtPrice: number | null;
  material: string;
  careInstructions: string;
  status: ProductStatus;
  publishedAt: string | null;
  isFeatured: boolean;
  isBestSeller: boolean;
  createdAt: string;
  updatedAt: string;
  variants: Variant[];
  images: ProductImage[];
  attributeValues: AttributeValue[];
  publishProblems: string[];
}

export interface SaveProduct {
  name: string;
  slug?: string | null;
  code: string;
  description: string;
  categoryId: string;
  brandId: string | null;
  sizeGroupId: string;
  gender: Gender;
  fit: Fit | null;
  basePrice: number;
  compareAtPrice: number | null;
  material: string;
  careInstructions: string;
  isFeatured: boolean;
  isBestSeller: boolean;
}

export interface UpdateVariant {
  sku: string;
  barcode: string | null;
  priceOverride: number | null;
  isActive: boolean;
  lowStockThreshold: number | null;
}

/** Mirrors CatalogRules patterns. */
export const PRODUCT_CODE_PATTERN = /^[A-Za-z0-9]{2,12}$/;
export const COLOR_CODE_PATTERN = /^[A-Za-z0-9]{2,5}$/;
export const HEX_PATTERN = /^#?[0-9A-Fa-f]{6}$/;
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SKU_PATTERN = /^[A-Za-z0-9-]+$/;
export const MAX_PRICE = 1_000_000;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Image URLs from the API are relative (/api/media/...); in development the API is on another origin. */
export function mediaUrl(url: string): string {
  return `${environment.apiUrl.replace(/\/$/, '')}${url}`;
}

const peso = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });

/** 1299 → "₱1,299.00". Display only: the API computes every price. */
export function formatPeso(amount: number): string {
  return peso.format(amount);
}

/** Categories as "Main" and "Main › Sub" options, in the API's order (mains followed by their children). */
export function categoryOptions(categories: readonly Category[]): { id: string; label: string; isActive: boolean }[] {
  const byId = new Map(categories.map((c) => [c.id, c]));
  return categories.map((c) => ({
    id: c.id,
    label: c.parentId ? `${byId.get(c.parentId)?.name ?? '?'} › ${c.name}` : c.name,
    isActive: c.isActive,
  }));
}

// ---- Size charts and attributes (Batch 3) ----------------------------------------------------------------

export interface SizeChartRow {
  sizeId: string;
  sizeLabel: string;
  sizeSortOrder: number;
  values: string[];
}

export interface SizeChart {
  id: string;
  name: string;
  categoryId: string;
  categoryName: string;
  brandId: string | null;
  brandName: string | null;
  sizeGroupId: string;
  sizeGroupName: string;
  columns: string[];
  rows: SizeChartRow[];
  note: string;
  updatedAt: string;
}

export interface SaveSizeChart {
  name: string;
  categoryId: string;
  brandId: string | null;
  sizeGroupId: string;
  columns: string[];
  rows: { sizeId: string; values: string[] }[];
  note: string;
}

export interface Attribute {
  id: string;
  name: string;
  categoryId: string | null;
  categoryName: string | null;
  options: string[];
  sortOrder: number;
  productCount: number;
}

export interface SaveAttribute {
  name: string;
  categoryId: string | null;
  options: string[];
  sortOrder: number;
}

export interface AttributeValue {
  attributeId: string;
  name: string;
  value: string;
}

export const MAX_CHART_COLUMNS = 8;

/** Mirrors CatalogRules.AttributeApplies: global, the product's category, or its main category. */
export function attributeApplies(attribute: Pick<Attribute, 'categoryId'>, categoryId: string, parentCategoryId: string | null): boolean {
  return attribute.categoryId === null || attribute.categoryId === categoryId || attribute.categoryId === parentCategoryId;
}
