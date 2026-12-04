import { ProductCard, StoreProduct, StoreProductList } from '../app/core/store/store.models';

/** Storefront fixtures for unit tests only (never shown in the app). */
export function card(overrides: Partial<ProductCard> = {}): ProductCard {
  return {
    id: 'p-1',
    name: 'Oversized Tee',
    slug: 'oversized-tee',
    brandName: null,
    price: 799,
    maxPrice: 799,
    compareAtPrice: null,
    imageUrl: '/api/media/products/p-1/a.png',
    hoverImageUrl: null,
    colors: [{ code: 'BLK', name: 'Black', hex: '#000000' }],
    isNew: false,
    isBestSeller: false,
    inStock: true,
    rating: null,
    reviewCount: 0,
    ...overrides,
  };
}

export function productList(overrides: Partial<StoreProductList> = {}): StoreProductList {
  return {
    items: [card()],
    page: 1,
    pageSize: 24,
    totalCount: 1,
    facets: {
      colors: [{ code: 'BLK', name: 'Black', hex: '#000000', count: 1 }],
      sizes: [{ label: 'S', count: 1 }, { label: 'M', count: 1 }],
      brands: [{ slug: 'house-label', name: 'House Label', count: 1 }],
      minPrice: 799,
      maxPrice: 799,
    },
    category: null,
    breadcrumb: [],
    ...overrides,
  };
}

export function storeProduct(overrides: Partial<StoreProduct> = {}): StoreProduct {
  return {
    id: 'p-1',
    name: 'Oversized Tee',
    slug: 'oversized-tee',
    description: 'Soft cotton.',
    material: '100% cotton',
    careInstructions: 'Machine wash cold',
    fit: 'Oversized',
    gender: 'Unisex',
    brandName: null,
    breadcrumb: [{ name: 'Men', slug: 'men' }, { name: 'T-shirts', slug: 'men-t-shirts' }],
    price: 799,
    maxPrice: 849,
    compareAtPrice: null,
    isNew: true,
    isBestSeller: false,
    images: [
      { url: '/api/media/black.png', altText: 'Black front', kind: 'Front', colorId: 'blk' },
      { url: '/api/media/white.png', altText: 'White front', kind: 'Front', colorId: 'wht' },
      { url: '/api/media/detail.png', altText: 'Fabric detail', kind: 'Detail', colorId: null },
    ],
    colors: [
      { id: 'blk', code: 'BLK', name: 'Black', hex: '#000000' },
      { id: 'wht', code: 'WHT', name: 'White', hex: '#FFFFFF' },
    ],
    sizes: [{ id: 's', label: 'S' }, { id: 'm', label: 'M' }, { id: 'l', label: 'L' }],
    variants: [
      { id: 'v1', colorId: 'blk', sizeId: 's', sku: 'TS001-BLK-S', price: 849, stock: 'InStock', left: null },
      { id: 'v2', colorId: 'blk', sizeId: 'm', sku: 'TS001-BLK-M', price: 799, stock: 'InStock', left: null },
      { id: 'v3', colorId: 'wht', sizeId: 'l', sku: 'TS001-WHT-L', price: 799, stock: 'InStock', left: null },
    ],
    attributes: [{ name: 'Pattern', value: 'Plain' }],
    sizeChart: { name: 'Tops', columns: ['Chest', 'Length'], rows: [{ size: 'S', values: ['91-96', '68'] }, { size: 'M', values: ['96-101', ''] }], note: 'Measured flat.' },
    related: [card({ id: 'p-2', name: 'Linen Shirt', slug: 'linen-shirt' })],
    rating: null,
    reviewCount: 0,
    ...overrides,
  };
}
