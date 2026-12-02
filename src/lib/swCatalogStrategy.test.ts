import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifySwRequest,
  collectCatalogMediaUrls,
  getCatalogRpcCacheUrl,
} from './swCatalogStrategy';

const ORIGIN = 'https://rofikgodicenter.pages.dev';
const SUPABASE_ORIGIN = 'https://xyzcompany.supabase.co';

test('classifies public Supabase catalog endpoints as catalog-data', () => {
  assert.equal(
    classifySwRequest({
      url: `${SUPABASE_ORIGIN}/rest/v1/products?select=*&is_active=eq.true&order=display_order.asc`,
      method: 'GET',
      origin: ORIGIN,
    }),
    'catalog-data',
  );

  assert.equal(
    classifySwRequest({
      url: `${SUPABASE_ORIGIN}/rest/v1/product_rating_summary?select=product_id,average_rating,review_count`,
      method: 'GET',
      origin: ORIGIN,
    }),
    'catalog-data',
  );

  assert.equal(
    classifySwRequest({
      url: `${SUPABASE_ORIGIN}/rest/v1/storefront_categories?select=id,name&is_active=eq.true`,
      method: 'GET',
      origin: ORIGIN,
    }),
    'catalog-data',
  );

  assert.equal(
    classifySwRequest({
      url: `${SUPABASE_ORIGIN}/rest/v1/vehicle_models?select=id,brand,name&is_active=eq.true`,
      method: 'GET',
      origin: ORIGIN,
    }),
    'catalog-data',
  );

  assert.equal(
    classifySwRequest({
      url: `${SUPABASE_ORIGIN}/rest/v1/reviews?select=id,rating&is_published=eq.true`,
      method: 'GET',
      origin: ORIGIN,
    }),
    'catalog-data',
  );

  assert.equal(
    classifySwRequest({
      url: `${SUPABASE_ORIGIN}/rest/v1/rpc/get_active_storefront_banners`,
      method: 'POST',
      origin: ORIGIN,
    }),
    'catalog-data',
  );
});

test('never caches auth, orders, admin product lists, or mutations', () => {
  assert.equal(
    classifySwRequest({
      url: `${SUPABASE_ORIGIN}/auth/v1/user`,
      method: 'GET',
      origin: ORIGIN,
    }),
    'ignore',
  );

  assert.equal(
    classifySwRequest({
      url: `${SUPABASE_ORIGIN}/rest/v1/orders?select=*&user_id=eq.123`,
      method: 'GET',
      origin: ORIGIN,
    }),
    'ignore',
  );

  // Admin product query lacks is_active=eq.true filter
  assert.equal(
    classifySwRequest({
      url: `${SUPABASE_ORIGIN}/rest/v1/products?select=*&order=display_order.asc`,
      method: 'GET',
      origin: ORIGIN,
    }),
    'ignore',
  );

  assert.equal(
    classifySwRequest({
      url: `${SUPABASE_ORIGIN}/rest/v1/products?id=eq.1`,
      method: 'PATCH',
      origin: ORIGIN,
    }),
    'ignore',
  );

  assert.equal(
    classifySwRequest({
      url: `${SUPABASE_ORIGIN}/rest/v1/rpc/create_store_pickup_order_v3`,
      method: 'POST',
      origin: ORIGIN,
    }),
    'ignore',
  );
});

test('classifies public product images and local media assets as catalog-media', () => {
  assert.equal(
    classifySwRequest({
      url: `${SUPABASE_ORIGIN}/storage/v1/object/public/product-images/covers/hero.webp`,
      method: 'GET',
      origin: ORIGIN,
    }),
    'catalog-media',
  );

  assert.equal(
    classifySwRequest({
      url: `${ORIGIN}/brand-logos/bajaj.svg`,
      method: 'GET',
      origin: ORIGIN,
    }),
    'catalog-media',
  );

  assert.equal(
    classifySwRequest({
      url: `${ORIGIN}/vehicle-models/pulsar.webp`,
      method: 'GET',
      origin: ORIGIN,
    }),
    'catalog-media',
  );

  // Private/signed storage URLs must never be cached
  assert.equal(
    classifySwRequest({
      url: `${SUPABASE_ORIGIN}/storage/v1/object/sign/support-attachments/doc.png`,
      method: 'GET',
      origin: ORIGIN,
    }),
    'ignore',
  );
});

test('classifies navigation, versioned assets, and builds deterministic RPC cache key', () => {
  assert.equal(
    classifySwRequest({
      url: `${ORIGIN}/shop`,
      method: 'GET',
      mode: 'navigate',
      origin: ORIGIN,
    }),
    'navigate',
  );

  assert.equal(
    classifySwRequest({
      url: `${ORIGIN}/assets/ShopView-AbCd1234.js`,
      method: 'GET',
      origin: ORIGIN,
    }),
    'versioned-asset',
  );

  assert.equal(
    getCatalogRpcCacheUrl('/rest/v1/rpc/get_active_storefront_banners', ORIGIN),
    `${ORIGIN}/__sw_catalog_rpc__/get_active_storefront_banners`,
  );
});

test('collectCatalogMediaUrls prioritizes primary images, skips data URLs, and respects cap', () => {
  const urls = collectCatalogMediaUrls({
    products: [
      {
        image: 'https://xyzcompany.supabase.co/storage/v1/object/public/product-images/a.webp',
        additionalImages: ['/images/b.webp', 'data:image/png;base64,abc'],
        colors: [{ images: ['/images/c.webp'] }],
      },
      {
        image: 'https://xyzcompany.supabase.co/storage/v1/object/public/product-images/a.webp',
        additionalImages: ['/images/d.webp'],
      },
    ],
    categories: [{ image: '/images/cat.webp' }],
    banners: [{ imageUrl: '/images/banner.webp' }],
    limit: 4,
  });

  assert.deepEqual(urls, [
    'https://xyzcompany.supabase.co/storage/v1/object/public/product-images/a.webp',
    '/images/cat.webp',
    '/images/banner.webp',
    '/images/b.webp',
  ]);
});
