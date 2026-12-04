import { Category, categoryOptions, formatPeso, mediaUrl } from './catalog.models';

const category = (id: string, name: string, parentId: string | null = null, isActive = true): Category => ({
  id, name, parentId, isActive, slug: id, description: '', sortOrder: 0, productCount: 0,
});

describe('catalog models', () => {
  it('formats pesos with the peso sign, grouping and two decimals', () => {
    expect(formatPeso(1299)).toBe('₱1,299.00');
    expect(formatPeso(799.5)).toBe('₱799.50');
  });

  it('labels subcategories with their main category', () => {
    const options = categoryOptions([category('men', 'Men'), category('tees', 'T-shirts', 'men', false), category('kids', 'Kids')]);
    expect(options).toEqual([
      { id: 'men', label: 'Men', isActive: true },
      { id: 'tees', label: 'Men › T-shirts', isActive: false },
      { id: 'kids', label: 'Kids', isActive: true },
    ]);
  });

  it('turns API image paths into URLs on the API origin', () => {
    expect(mediaUrl('/api/media/products/a/b.png')).toBe('http://localhost:5000/api/media/products/a/b.png');
  });
});
