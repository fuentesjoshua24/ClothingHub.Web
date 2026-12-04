import type { StockStatus } from '../inventory/inventory.models';
import { Fit, Gender, ImageKind } from '../catalog/catalog.models';

/** Public storefront shapes, mirroring the API's StoreDtos. Only live products are ever returned. */

export interface StoreCategory {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  description: string;
  productCount: number;
}

export interface Swatch {
  code: string;
  name: string;
  hex: string;
}

export interface ProductCard {
  id: string;
  name: string;
  slug: string;
  brandName: string | null;
  price: number;
  maxPrice: number;
  compareAtPrice: number | null;
  imageUrl: string | null;
  hoverImageUrl: string | null;
  colors: Swatch[];
  isNew: boolean;
  isBestSeller: boolean;
  /** At least one active variant can be bought (Batch 4). */
  inStock: boolean;
  /** Average of approved reviews (null without reviews) and their count (Batch 9). */
  rating: number | null;
  reviewCount: number;
}

export interface StoreFacets {
  colors: (Swatch & { count: number })[];
  sizes: { label: string; count: number }[];
  brands: { slug: string; name: string; count: number }[];
  minPrice: number | null;
  maxPrice: number | null;
}

export interface Breadcrumb {
  name: string;
  slug: string;
}

export interface StoreProductList {
  items: ProductCard[];
  page: number;
  pageSize: number;
  totalCount: number;
  facets: StoreFacets;
  category: StoreCategory | null;
  breadcrumb: Breadcrumb[];
}

export const SORTS = [
  { id: 'newest', label: 'Newest' },
  { id: 'price-asc', label: 'Price: low to high' },
  { id: 'price-desc', label: 'Price: high to low' },
  { id: 'name', label: 'Name' },
  { id: 'rating', label: 'Top rated' },
] as const;
export type SortId = (typeof SORTS)[number]['id'];

/** Filters as they appear in the listing URL (?colors=BLK,WHT&sizes=M&...). */
export interface StoreFilter {
  q: string;
  colors: string[];
  sizes: string[];
  brands: string[];
  gender: Gender | '';
  fit: Fit | '';
  minPrice: number | null;
  maxPrice: number | null;
  onSale: boolean;
  inStock: boolean;
  sort: SortId;
}

export const EMPTY_FILTER: StoreFilter = {
  q: '', colors: [], sizes: [], brands: [], gender: '', fit: '', minPrice: null, maxPrice: null, onSale: false, inStock: false, sort: 'newest',
};

export interface StoreProduct {
  id: string;
  name: string;
  slug: string;
  description: string;
  material: string;
  careInstructions: string;
  fit: Fit | null;
  gender: Gender;
  brandName: string | null;
  breadcrumb: Breadcrumb[];
  price: number;
  maxPrice: number;
  compareAtPrice: number | null;
  isNew: boolean;
  isBestSeller: boolean;
  images: { url: string; altText: string; kind: ImageKind; colorId: string | null }[];
  colors: { id: string; code: string; name: string; hex: string }[];
  sizes: { id: string; label: string }[];
  /** stock: InStock, Low or Out; left is the available quantity, given only when low. */
  variants: { id: string; colorId: string; sizeId: string; sku: string; price: number; stock: StockStatus; left: number | null }[];
  attributes: { name: string; value: string }[];
  sizeChart: { name: string; columns: string[]; rows: { size: string; values: string[] }[]; note: string } | null;
  related: ProductCard[];
  rating: number | null;
  reviewCount: number;
}

export interface StoreHome {
  categories: { name: string; slug: string; productCount: number; imageUrl: string | null }[];
  newArrivals: ProductCard[];
  featured: ProductCard[];
  bestSellers: ProductCard[];
  /** Live campaign banners (Batch 9). */
  banners: StoreBanner[];
  /** Collections chosen for the home page, with their live products. */
  collections: StoreCollection[];
}

export type BannerPlacement = 'HomeHero' | 'HomeStrip';

export interface StoreBanner {
  id: string;
  headline: string;
  subheading: string;
  /** Store path (/collections/summer) or https:// address; empty for no link. */
  linkUrl: string;
  buttonText: string;
  imageUrl: string | null;
  imageAlt: string;
  placement: BannerPlacement;
}

export interface StoreCollection {
  name: string;
  slug: string;
  description: string;
  products: ProductCard[];
}

export interface StorePage {
  slug: string;
  title: string;
  /** Markdown, rendered by MarkdownView (never as HTML). */
  body: string;
  updatedAt: string;
}

export interface StoreContent {
  /** Announcement bar text; empty hides the bar. */
  announcement: string;
  footerPages: { slug: string; title: string }[];
}

/** Parses listing query params into a filter (unknown values are ignored). */
export function filterFromParams(params: { get(name: string): string | null }): StoreFilter {
  const list = (name: string) => (params.get(name) ?? '').split(',').map((v) => v.trim()).filter((v) => v !== '');
  const number = (name: string) => {
    const value = Number(params.get(name));
    return params.get(name) !== null && params.get(name) !== '' && Number.isFinite(value) && value >= 0 ? value : null;
  };
  const sort = SORTS.find((s) => s.id === params.get('sort'))?.id ?? 'newest';
  const gender = (['Men', 'Women', 'Unisex', 'Kids'] as const).find((g) => g === params.get('gender')) ?? '';
  const fit = (['Slim', 'Regular', 'Relaxed', 'Oversized'] as const).find((f) => f === params.get('fit')) ?? '';
  return {
    q: (params.get('q') ?? '').trim(),
    colors: list('colors').map((c) => c.toUpperCase()),
    sizes: list('sizes'),
    brands: list('brands'),
    gender,
    fit,
    minPrice: number('minPrice'),
    maxPrice: number('maxPrice'),
    onSale: params.get('onSale') === 'true',
    inStock: params.get('inStock') === 'true',
    sort,
  };
}

/** The filter as URL query params, leaving out defaults so URLs stay short and shareable. */
export function filterToParams(filter: StoreFilter): Record<string, string> {
  const params: Record<string, string> = {};
  if (filter.q) params['q'] = filter.q;
  if (filter.colors.length) params['colors'] = filter.colors.join(',');
  if (filter.sizes.length) params['sizes'] = filter.sizes.join(',');
  if (filter.brands.length) params['brands'] = filter.brands.join(',');
  if (filter.gender) params['gender'] = filter.gender;
  if (filter.fit) params['fit'] = filter.fit;
  if (filter.minPrice !== null) params['minPrice'] = String(filter.minPrice);
  if (filter.maxPrice !== null) params['maxPrice'] = String(filter.maxPrice);
  if (filter.onSale) params['onSale'] = 'true';
  if (filter.inStock) params['inStock'] = 'true';
  if (filter.sort !== 'newest') params['sort'] = filter.sort;
  return params;
}

export function activeFilterCount(filter: StoreFilter): number {
  return filter.colors.length + filter.sizes.length + filter.brands.length + (filter.gender ? 1 : 0) + (filter.fit ? 1 : 0) +
    (filter.minPrice !== null ? 1 : 0) + (filter.maxPrice !== null ? 1 : 0) + (filter.onSale ? 1 : 0) + (filter.inStock ? 1 : 0);
}
