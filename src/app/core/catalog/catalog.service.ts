import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { PagedResult } from '../auth/auth.models';
import {
  Attribute,
  Brand,
  Category,
  Color,
  ImageKind,
  ProductDetail,
  ProductListItem,
  ProductStatus,
  SaveAttribute,
  SaveBrand,
  SaveCategory,
  SaveColor,
  SaveProduct,
  SaveSizeChart,
  SaveSizeGroup,
  SizeChart,
  SizeGroup,
  UpdateVariant,
} from './catalog.models';

export interface ProductFilter {
  search?: string;
  categoryId?: string;
  brandId?: string;
  status?: ProductStatus | '';
}

export type ProductAction = 'publish' | 'unpublish' | 'archive' | 'restore';

/**
 * Back-office catalogue endpoints. Reading setup lists needs CATALOG_MANAGE or PRODUCT_VIEW; changes need
 * CATALOG_MANAGE / PRODUCT_* permissions. The API validates everything and computes nothing from the browser.
 */
@Injectable({ providedIn: 'root' })
export class CatalogService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl.replace(/\/$/, '')}/api/admin`;

  // ---- Setup ---------------------------------------------------------------------------------------------
  categories() {
    return this.http.get<Category[]>(`${this.base}/catalog/categories`);
  }
  saveCategory(request: SaveCategory, id?: string) {
    return id
      ? this.http.put<Category>(`${this.base}/catalog/categories/${id}`, request)
      : this.http.post<Category>(`${this.base}/catalog/categories`, request);
  }
  deleteCategory(id: string) {
    return this.http.delete<void>(`${this.base}/catalog/categories/${id}`);
  }

  brands() {
    return this.http.get<Brand[]>(`${this.base}/catalog/brands`);
  }
  saveBrand(request: SaveBrand, id?: string) {
    return id
      ? this.http.put<Brand>(`${this.base}/catalog/brands/${id}`, request)
      : this.http.post<Brand>(`${this.base}/catalog/brands`, request);
  }
  deleteBrand(id: string) {
    return this.http.delete<void>(`${this.base}/catalog/brands/${id}`);
  }

  colors() {
    return this.http.get<Color[]>(`${this.base}/catalog/colors`);
  }
  saveColor(request: SaveColor, id?: string) {
    return id
      ? this.http.put<Color>(`${this.base}/catalog/colors/${id}`, request)
      : this.http.post<Color>(`${this.base}/catalog/colors`, request);
  }
  deleteColor(id: string) {
    return this.http.delete<void>(`${this.base}/catalog/colors/${id}`);
  }

  sizeGroups() {
    return this.http.get<SizeGroup[]>(`${this.base}/catalog/size-groups`);
  }
  saveSizeGroup(request: SaveSizeGroup, id?: string) {
    return id
      ? this.http.put<SizeGroup>(`${this.base}/catalog/size-groups/${id}`, request)
      : this.http.post<SizeGroup>(`${this.base}/catalog/size-groups`, request);
  }
  deleteSizeGroup(id: string) {
    return this.http.delete<void>(`${this.base}/catalog/size-groups/${id}`);
  }

  sizeCharts() {
    return this.http.get<SizeChart[]>(`${this.base}/catalog/size-charts`);
  }
  saveSizeChart(request: SaveSizeChart, id?: string) {
    return id
      ? this.http.put<SizeChart>(`${this.base}/catalog/size-charts/${id}`, request)
      : this.http.post<SizeChart>(`${this.base}/catalog/size-charts`, request);
  }
  deleteSizeChart(id: string) {
    return this.http.delete<void>(`${this.base}/catalog/size-charts/${id}`);
  }

  attributes() {
    return this.http.get<Attribute[]>(`${this.base}/catalog/attributes`);
  }
  saveAttribute(request: SaveAttribute, id?: string) {
    return id
      ? this.http.put<Attribute>(`${this.base}/catalog/attributes/${id}`, request)
      : this.http.post<Attribute>(`${this.base}/catalog/attributes`, request);
  }
  deleteAttribute(id: string) {
    return this.http.delete<void>(`${this.base}/catalog/attributes/${id}`);
  }

  // ---- Products ------------------------------------------------------------------------------------------
  setAttributes(id: string, values: { attributeId: string; value: string }[]) {
    return this.http.put<ProductDetail>(`${this.base}/products/${id}/attributes`, { values });
  }
  products(page: number, pageSize: number, filter: ProductFilter = {}) {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    for (const [key, value] of Object.entries(filter)) {
      if (typeof value === 'string' && value.trim()) params = params.set(key, value.trim());
    }
    return this.http.get<PagedResult<ProductListItem>>(`${this.base}/products`, { params });
  }
  product(id: string) {
    return this.http.get<ProductDetail>(`${this.base}/products/${id}`);
  }
  createProduct(request: SaveProduct) {
    return this.http.post<ProductDetail>(`${this.base}/products`, request);
  }
  updateProduct(id: string, request: SaveProduct) {
    return this.http.put<ProductDetail>(`${this.base}/products/${id}`, request);
  }
  productAction(id: string, action: ProductAction) {
    return this.http.post<ProductDetail>(`${this.base}/products/${id}/${action}`, {});
  }

  generateVariants(id: string, colorIds: string[], sizeIds: string[]) {
    return this.http.post<ProductDetail>(`${this.base}/products/${id}/variants/generate`, { colorIds, sizeIds });
  }
  updateVariant(id: string, variantId: string, request: UpdateVariant) {
    return this.http.put<ProductDetail>(`${this.base}/products/${id}/variants/${variantId}`, request);
  }
  deleteVariant(id: string, variantId: string) {
    return this.http.delete<ProductDetail>(`${this.base}/products/${id}/variants/${variantId}`);
  }

  uploadImage(id: string, file: File, kind: ImageKind, colorId: string | null, altText: string) {
    const form = new FormData();
    form.append('file', file, file.name);
    form.append('kind', kind);
    if (colorId) form.append('colorId', colorId);
    if (altText.trim()) form.append('altText', altText.trim());
    return this.http.post<ProductDetail>(`${this.base}/products/${id}/images`, form);
  }
  updateImage(id: string, imageId: string, request: { altText: string; kind: ImageKind; colorId: string | null }) {
    return this.http.put<ProductDetail>(`${this.base}/products/${id}/images/${imageId}`, request);
  }
  reorderImages(id: string, imageIds: string[]) {
    return this.http.put<ProductDetail>(`${this.base}/products/${id}/images/order`, { imageIds });
  }
  deleteImage(id: string, imageId: string) {
    return this.http.delete<ProductDetail>(`${this.base}/products/${id}/images/${imageId}`);
  }
}
