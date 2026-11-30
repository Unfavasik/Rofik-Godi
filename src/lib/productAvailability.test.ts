import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  getAdminProductsBadge,
  getProductAvailability,
  isProductLowOrOutOfStock,
} from './productAvailability';

test('getAdminProductsBadge omits warning (!) when no products are low or out of stock', () => {
  const healthyCatalog = [
    { inStock: true, stockQuantity: null, lowStockThreshold: 5 },
    { inStock: true, stockQuantity: 12, lowStockThreshold: 5 },
    { inStock: true, stockQuantity: 6, lowStockThreshold: 5 },
  ];
  assert.equal(healthyCatalog.filter(isProductLowOrOutOfStock).length, 0);
  const badge = getAdminProductsBadge(healthyCatalog);
  assert.equal(badge.count, 3);
  assert.doesNotMatch(String(badge.count), /!/);
  assert.match(badge.tone, /bg-\[#F2F2F7\]/);
});

test('getAdminProductsBadge shows (!) only when a product is low stock or out of stock', () => {
  const lowStockCatalog = [
    { inStock: true, stockQuantity: 10, lowStockThreshold: 5 },
    { inStock: true, stockQuantity: 4, lowStockThreshold: 5 },
  ];
  assert.equal(getProductAvailability(lowStockCatalog[1]).state, 'low-stock');
  assert.equal(lowStockCatalog.filter(isProductLowOrOutOfStock).length, 1);
  const lowBadge = getAdminProductsBadge(lowStockCatalog);
  assert.equal(lowBadge.count, '2 · !');
  assert.match(lowBadge.tone, /FF3B30/);

  const hiddenCatalog = [
    { inStock: false, stockQuantity: 10, lowStockThreshold: 5 },
    { inStock: true, stockQuantity: null, lowStockThreshold: 5 },
  ];
  assert.equal(hiddenCatalog.filter(isProductLowOrOutOfStock).length, 1);
  assert.equal(getAdminProductsBadge(hiddenCatalog).count, '2 · !');
});

test('AdminProductManager removes RLS admin_users connection card and aligns low-stock count', () => {
  const managerSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/AdminProductManager.tsx'),
    'utf8',
  );
  assert.doesNotMatch(managerSource, /Supabase connected as/);
  assert.doesNotMatch(managerSource, /RLS admin access depends on the admin_users row/);
  assert.doesNotMatch(managerSource, /AdminConnectionPanel/);
  assert.match(managerSource, /isProductLowOrOutOfStock/);
});
