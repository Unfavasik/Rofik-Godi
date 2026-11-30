import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Product } from '../types';
import { getPopularPickProducts } from './popularPicks';

const makeProduct = (overrides: Partial<Product>): Product => ({
  id: 'p1',
  title: 'Test Cover',
  slug: 'test-cover',
  category: 'bike',
  categoryLabel: 'Bike Covers',
  price: 499,
  originalPrice: 699,
  rating: 0,
  reviewCount: 0,
  image: 'https://example.com/p1.webp',
  description: '',
  features: [],
  inStock: true,
  materials: [],
  colors: [],
  stitchPatterns: [],
  compatibility: [],
  thicknessOptions: [],
  ...overrides,
});

test('getPopularPickProducts returns empty array when no products are marked Popular picks', () => {
  const catalog = [
    makeProduct({ id: 'p1', isPopularPick: false }),
    makeProduct({ id: 'p2', isBestseller: true }),
  ];
  assert.deepEqual(getPopularPickProducts(catalog), []);
});

test('getPopularPickProducts returns only visible products marked isPopularPick', () => {
  const catalog = [
    makeProduct({ id: 'p1', title: 'Not Popular', isPopularPick: false }),
    makeProduct({ id: 'p2', title: 'Popular Visible', isPopularPick: true, inStock: true }),
    makeProduct({ id: 'p3', title: 'Popular Hidden', isPopularPick: true, inStock: false }),
    makeProduct({ id: 'p4', title: 'Second Popular', isPopularPick: true, inStock: true }),
  ];
  const result = getPopularPickProducts(catalog);
  assert.deepEqual(
    result.map((p) => p.id),
    ['p2', 'p4'],
  );
});

test('App.tsx renders popularPickProducts instead of slicing all catalogProducts', () => {
  const appSource = readFileSync(join(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.match(appSource, /popularPickProducts\.map/);
  assert.doesNotMatch(appSource, /catalogProducts\.slice\(0,\s*4\)\.map/);
});
