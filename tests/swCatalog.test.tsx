import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { OfflineCatalogBanner } from '../src/components/OfflineCatalogBanner';

// Keep cache-name assertions in sync with the version bumped in public/sw.js.
const SW_CACHE_VERSION =
  fs.readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8').match(/const CACHE_VERSION = '(v\d+)'/)?.[1] ?? '';
const PREV_SW_CACHE_VERSION = `v${Number(SW_CACHE_VERSION.slice(1)) - 1}`;

function createMockCacheStorage() {
  const buckets = new Map<string, Map<string, Response>>();

  const keyOf = (requestOrUrl: RequestInfo | URL) => {
    if (typeof requestOrUrl === 'string') {
      return new URL(requestOrUrl, 'https://rofikgodicenter.pages.dev').toString();
    }
    if (requestOrUrl instanceof URL) {
      return requestOrUrl.toString();
    }
    return new URL(requestOrUrl.url, 'https://rofikgodicenter.pages.dev').toString();
  };

  const openBucket = (name: string) => {
    let map = buckets.get(name);
    if (!map) {
      map = new Map<string, Response>();
      buckets.set(name, map);
    }
    return {
      async match(req: RequestInfo | URL) {
        const hit = map!.get(keyOf(req));
        return hit ? hit.clone() : undefined;
      },
      async put(req: RequestInfo | URL, res: Response) {
        map!.set(keyOf(req), res.clone());
      },
      async add(url: string) {
        const key = keyOf(url);
        map!.set(key, new Response(`cached:${key}`, { status: 200 }));
      },
      async addAll(urls: string[]) {
        for (const url of urls) {
          await this.add(url);
        }
      },
      async keys() {
        return Array.from(map!.keys()).map((u) => new Request(u));
      },
      async delete(req: RequestInfo | URL) {
        return map!.delete(keyOf(req));
      },
    };
  };

  return {
    buckets,
    api: {
      async open(name: string) {
        return openBucket(name);
      },
      async match(req: RequestInfo | URL) {
        for (const name of buckets.keys()) {
          const hit = await openBucket(name).match(req);
          if (hit) return hit;
        }
        return undefined;
      },
      async keys() {
        return Array.from(buckets.keys());
      },
      async delete(name: string) {
        return buckets.delete(name);
      },
    },
  };
}

type SwEvent = Record<string, unknown>;
type SwListener = (event: SwEvent) => void;

function loadServiceWorker(mockFetch: typeof fetch) {
  const swSource = fs.readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8');
  const listeners = new Map<string, SwListener[]>();
  const cacheStorage = createMockCacheStorage();
  let skipWaitingCalled = false;
  let clientsClaimCalled = false;

  const selfObj = {
    location: { origin: 'https://rofikgodicenter.pages.dev' },
    skipWaiting: async () => {
      skipWaitingCalled = true;
    },
    clients: {
      claim: async () => {
        clientsClaimCalled = true;
      },
    },
    addEventListener: (type: string, handler: SwListener) => {
      const existing = listeners.get(type) ?? [];
      existing.push(handler);
      listeners.set(type, existing);
    },
  };

  const sandbox = {
    self: selfObj,
    caches: cacheStorage.api,
    fetch: mockFetch,
    URL,
    Request,
    Response,
    Set,
    Promise,
    setTimeout,
    clearTimeout,
  };

  vm.runInNewContext(swSource, sandbox, { filename: 'public/sw.js' });

  const dispatchExtendable = async (type: string, extra: SwEvent = {}) => {
    const waitPromises: Promise<unknown>[] = [];
    const handlers = listeners.get(type) ?? [];
    for (const handler of handlers) {
      handler({
        ...extra,
        waitUntil: (p: Promise<unknown>) => waitPromises.push(p),
      });
    }
    await Promise.all(waitPromises);
  };

  const dispatchFetch = async (request: Request): Promise<{
    intercepted: boolean;
    response: Response | null;
    waitPromises: Promise<unknown>[];
  }> => {
    const handlers = listeners.get('fetch') ?? [];
    let responded: Promise<Response> | undefined;
    const waitPromises: Promise<unknown>[] = [];
    for (const handler of handlers) {
      handler({
        request,
        waitUntil: (p: Promise<unknown>) => waitPromises.push(p),
        respondWith: (p: Promise<Response> | Response) => {
          responded = Promise.resolve(p);
        },
      });
    }
    return {
      intercepted: responded !== undefined,
      response: responded ? await responded : null,
      waitPromises,
    };
  };

  return {
    cacheStorage,
    dispatchExtendable,
    dispatchFetch,
    wasSkipWaitingCalled: () => skipWaitingCalled,
    wasClientsClaimCalled: () => clientsClaimCalled,
  };
}

describe('public/sw.js catalog offline caching strategy', () => {
  it('installs app shell, cleans obsolete cache versions on activate, and warms catalog media & runtime bundles', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      return new Response(`ok:${url}`, { status: 200 });
    }) as unknown as typeof fetch;

    const sw = loadServiceWorker(fetchMock);
    await sw.cacheStorage.api.open(`rofik-godi-shell-${PREV_SW_CACHE_VERSION}`);

    await sw.dispatchExtendable('install');
    expect(sw.wasSkipWaitingCalled()).toBe(true);
    expect(sw.cacheStorage.buckets.has(`rofik-godi-shell-${SW_CACHE_VERSION}`)).toBe(true);

    await sw.dispatchExtendable('activate');
    expect(sw.wasClientsClaimCalled()).toBe(true);
    expect(sw.cacheStorage.buckets.has(`rofik-godi-shell-${PREV_SW_CACHE_VERSION}`)).toBe(false);

    await sw.dispatchExtendable('message', {
      data: {
        type: 'WARM_CATALOG_MEDIA',
        urls: [
          'https://xyz.supabase.co/storage/v1/object/public/product-images/seat-1.webp',
          '/brand-logos/bajaj.svg',
          'https://xyz.supabase.co/storage/v1/object/sign/private/secret.webp',
        ],
      },
    });

    await sw.dispatchExtendable('message', {
      data: {
        type: 'WARM_RUNTIME_ASSETS',
        urls: [
          '/assets/index-AbCd1234.js',
          '/assets/index-EfGh5678.css',
        ],
      },
    });

    const mediaCache = sw.cacheStorage.buckets.get(`rofik-godi-catalog-media-${SW_CACHE_VERSION}`);
    expect(mediaCache?.has('https://xyz.supabase.co/storage/v1/object/public/product-images/seat-1.webp')).toBe(true);
    expect(mediaCache?.has('https://rofikgodicenter.pages.dev/brand-logos/bajaj.svg')).toBe(true);
    expect(mediaCache?.has('https://xyz.supabase.co/storage/v1/object/sign/private/secret.webp')).toBe(false);

    const runtimeCache = sw.cacheStorage.buckets.get(`rofik-godi-runtime-${SW_CACHE_VERSION}`);
    expect(runtimeCache?.has('https://rofikgodicenter.pages.dev/assets/index-AbCd1234.js')).toBe(true);
    expect(runtimeCache?.has('https://rofikgodicenter.pages.dev/assets/index-EfGh5678.css')).toBe(true);
  });

  it('caches public Supabase catalog endpoints online and serves them offline at the workshop', async () => {
    let online = true;
    const productsPayload = JSON.stringify([{ id: 'prod-1', name: 'Quilted Bike Seat Cover', price: 499 }]);
    const categoriesPayload = JSON.stringify([{ id: 'cat-1', category_key: 'bike', name: 'Bike Covers' }]);
    const bannersPayload = JSON.stringify([{ id: 'ban-1', title: 'Workshop Fitment' }]);

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (!online) throw new Error('net::ERR_INTERNET_DISCONNECTED');
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('/rest/v1/products')) {
        return new Response(productsPayload, { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (url.includes('/rest/v1/storefront_categories')) {
        return new Response(categoriesPayload, { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (url.includes('/rest/v1/rpc/get_active_storefront_banners')) {
        return new Response(bannersPayload, { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (url.includes('/storage/v1/object/public/product-images/')) {
        return new Response('webp-bytes', { status: 200, headers: { 'Content-Type': 'image/webp' } });
      }
      return new Response('<html>app</html>', { status: 200, headers: { 'Content-Type': 'text/html' } });
    }) as unknown as typeof fetch;

    const sw = loadServiceWorker(fetchMock);
    await sw.dispatchExtendable('install');

    const productsReq = new Request(
      'https://xyz.supabase.co/rest/v1/products?select=*&is_active=eq.true&order=display_order.asc',
      { method: 'GET' },
    );
    const categoriesReq = new Request(
      'https://xyz.supabase.co/rest/v1/storefront_categories?select=*&is_active=eq.true',
      { method: 'GET' },
    );
    const bannersReq = new Request(
      'https://xyz.supabase.co/rest/v1/rpc/get_active_storefront_banners',
      { method: 'POST', body: '{}' },
    );
    const imgReq = new Request(
      'https://xyz.supabase.co/storage/v1/object/public/product-images/cover.webp',
      { method: 'GET' },
    );

    const onlineProducts = await sw.dispatchFetch(productsReq);
    await Promise.all(onlineProducts.waitPromises);
    expect(onlineProducts.intercepted).toBe(true);
    expect(await onlineProducts.response?.text()).toBe(productsPayload);

    const onlineCategories = await sw.dispatchFetch(categoriesReq);
    await Promise.all(onlineCategories.waitPromises);
    expect(await onlineCategories.response?.text()).toBe(categoriesPayload);

    const onlineBanners = await sw.dispatchFetch(bannersReq);
    await Promise.all(onlineBanners.waitPromises);
    expect(await onlineBanners.response?.text()).toBe(bannersPayload);

    const onlineImg = await sw.dispatchFetch(imgReq);
    await Promise.all(onlineImg.waitPromises);
    expect(await onlineImg.response?.text()).toBe('webp-bytes');

    // Simulate workshop dead-zone (offline)
    online = false;

    const offlineProducts = await sw.dispatchFetch(productsReq);
    await Promise.all(offlineProducts.waitPromises);
    expect(offlineProducts.response?.status).toBe(200);
    expect(await offlineProducts.response?.text()).toBe(productsPayload);

    const offlineCategories = await sw.dispatchFetch(categoriesReq);
    await Promise.all(offlineCategories.waitPromises);
    expect(offlineCategories.response?.status).toBe(200);
    expect(await offlineCategories.response?.text()).toBe(categoriesPayload);

    const offlineBanners = await sw.dispatchFetch(bannersReq);
    await Promise.all(offlineBanners.waitPromises);
    expect(offlineBanners.response?.status).toBe(200);
    expect(await offlineBanners.response?.text()).toBe(bannersPayload);

    const offlineImg = await sw.dispatchFetch(imgReq);
    await Promise.all(offlineImg.waitPromises);
    expect(offlineImg.response?.status).toBe(200);
    expect(await offlineImg.response?.text()).toBe('webp-bytes');

    // Never intercepts auth or private orders
    const authRes = await sw.dispatchFetch(new Request('https://xyz.supabase.co/auth/v1/user', { method: 'GET' }));
    expect(authRes.intercepted).toBe(false);

    const ordersRes = await sw.dispatchFetch(new Request('https://xyz.supabase.co/rest/v1/orders?select=*', { method: 'GET' }));
    expect(ordersRes.intercepted).toBe(false);

    const adminProductsRes = await sw.dispatchFetch(new Request('https://xyz.supabase.co/rest/v1/products?select=*', { method: 'GET' }));
    expect(adminProductsRes.intercepted).toBe(false);
  });

  it('falls back to cached catalog within timeout when workshop network hangs', async () => {
    vi.useFakeTimers();
    try {
      let hangNetwork = false;
      const productsPayload = JSON.stringify([{ id: 'prod-1', name: 'Cached Cover' }]);
      const fetchMock = vi.fn(() => {
        if (hangNetwork) {
          return new Promise<Response>(() => {
            // Never resolves to simulate stalled 2G workshop signal
          });
        }
        return Promise.resolve(new Response(productsPayload, { status: 200 }));
      }) as unknown as typeof fetch;

      const sw = loadServiceWorker(fetchMock);
      const req = new Request('https://xyz.supabase.co/rest/v1/products?select=*&is_active=eq.true', { method: 'GET' });

      const first = await sw.dispatchFetch(req);
      await Promise.all(first.waitPromises);
      expect(await first.response?.text()).toBe(productsPayload);

      hangNetwork = true;
      const slowPromise = sw.dispatchFetch(req);
      await vi.advanceTimersByTimeAsync(2600);
      const slowResult = await slowPromise;
      expect(slowResult.response?.status).toBe(200);
      expect(await slowResult.response?.text()).toBe(productsPayload);
    } finally {
      vi.useRealTimers();
    }
  });

  it('renders OfflineCatalogBanner only when offline', () => {
    expect(renderToStaticMarkup(<OfflineCatalogBanner visible={false} />)).toBe('');
    const html = renderToStaticMarkup(<OfflineCatalogBanner visible={true} />);
    expect(html).toContain('Offline mode');
    expect(html).toContain('Browsing saved catalog');
  });
});
