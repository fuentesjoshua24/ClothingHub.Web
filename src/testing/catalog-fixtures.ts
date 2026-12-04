import { Brand, Category, Color, ProductDetail, SizeGroup, Variant } from '../app/core/catalog/catalog.models';

/** Catalogue fixtures for unit tests only (never shown in the app). */
export const categories: Category[] = [
  { id: 'c-men', parentId: null, name: 'Men', slug: 'men', description: '', sortOrder: 0, isActive: true, productCount: 0 },
  { id: 'c-tees', parentId: 'c-men', name: 'T-shirts', slug: 'men-t-shirts', description: '', sortOrder: 0, isActive: true, productCount: 3 },
  { id: 'c-women', parentId: null, name: 'Women', slug: 'women', description: '', sortOrder: 1, isActive: true, productCount: 0 },
];

export const brands: Brand[] = [{ id: 'b-1', name: 'House Label', slug: 'house-label', isActive: true, productCount: 2 }];

export const colors: Color[] = [
  { id: 'col-blk', name: 'Black', code: 'BLK', hexCode: '#000000', sortOrder: 0, variantCount: 1 },
  { id: 'col-wht', name: 'White', code: 'WHT', hexCode: '#FFFFFF', sortOrder: 1, variantCount: 0 },
];

export const sizeGroups: SizeGroup[] = [
  {
    id: 'sg-alpha',
    name: 'Alpha',
    productCount: 1,
    sizes: [
      { id: 's-s', label: 'S', sortOrder: 0 },
      { id: 's-m', label: 'M', sortOrder: 1 },
      { id: 's-l', label: 'L', sortOrder: 2 },
    ],
  },
];

export const blackMedium: Variant = {
  id: 'v-1', colorId: 'col-blk', colorName: 'Black', colorHex: '#000000', sizeId: 's-m', sizeLabel: 'M', sizeSortOrder: 1,
  sku: 'TS001-BLK-M', barcode: null, priceOverride: null, isActive: true, lowStockThreshold: null, onHand: 0, reserved: 0, available: 0,
};

export function productDetail(overrides: Partial<ProductDetail> = {}): ProductDetail {
  return {
    id: 'p-1',
    name: 'Oversized Tee',
    slug: 'oversized-tee',
    code: 'TS001',
    description: '',
    categoryId: 'c-tees',
    brandId: null,
    sizeGroupId: 'sg-alpha',
    gender: 'Unisex',
    fit: 'Oversized',
    basePrice: 799,
    compareAtPrice: null,
    material: '100% cotton',
    careInstructions: '',
    status: 'Draft',
    publishedAt: null,
    isFeatured: false,
    isBestSeller: false,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    variants: [],
    images: [],
    attributeValues: [],
    publishProblems: ['add at least one active variant (colour and size)', 'upload at least one image'],
    ...overrides,
  };
}
