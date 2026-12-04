const CACHE_VERSION = 'v17';
const SHELL_CACHE = `rofik-godi-shell-${CACHE_VERSION}`;
const RUNTIME_CACHE = `rofik-godi-runtime-${CACHE_VERSION}`;
const CATALOG_DATA_CACHE = `rofik-godi-catalog-data-${CACHE_VERSION}`;
const CATALOG_MEDIA_CACHE = `rofik-godi-catalog-media-${CACHE_VERSION}`;

const NETWORK_TIMEOUT_MS = 2500;
const MAX_CATALOG_DATA_ENTRIES = 60;
const MAX_CATALOG_MEDIA_ENTRIES = 160;
const MAX_PREWARM_MEDIA_URLS = 40;

const APP_SHELL = [
  '/',
  '/index.html',
  '/splash-skip.js',
  '/site.webmanifest',
  '/',
  '/index.html',
  '/site.webmanifest',
  '/favicon.svg',
  '/images/rofik-center-splash.webp',
  '/icon-192.png',
  '/icon-foreground.png',
  '/icon-maskable-512.png',
];

const READ_ONLY_CATALOG_RPCS = new Set([
  '/rest/v1/rpc/get_active_storefront_banners',
]);

const VITE_DEV_PREFIXES = [
  '/src/',
  '/@vite/',
  '/@id/',
  '/@fs/',
  '/@react-refresh',
  '/node_modules/.vite/',
];

const isSupabaseHost = (url) =>
  url.hostname.endsWith('.supabase.co') || url.hostname.endsWith('.supabase.in');

const isViteDevelopmentPath = (pathname) =>
  VITE_DEV_PREFIXES.some((prefix) => pathname.startsWith(prefix));

const isVersionedAsset = (url) =>
  /\/assets\/[^/]+-[\w-]{8,}\.(?:js|mjs|css|woff2?|png|svg|webp|jpe?g|avif)$/i.test(url.pathname);

const isNonCacheableApiPath = (pathname) =>
  pathname.startsWith('/auth/') ||
  pathname.startsWith('/rest/') ||
  pathname.startsWith('/storage/') ||
  pathname.startsWith('/functions/') ||
  pathname.startsWith('/api/');

const isPublicCatalogDataRequest = (url, method) => {
  const normalizedMethod = method.toUpperCase();
  const allowedOrigin = isSupabaseHost(url) || url.origin === self.location.origin;
  if (!allowedOrigin) return false;

  if (READ_ONLY_CATALOG_RPCS.has(url.pathname)) {
    return normalizedMethod === 'POST' || normalizedMethod === 'GET';
  }

  if (normalizedMethod !== 'GET') return false;

  if (url.pathname === '/rest/v1/products') {
    const isActiveFilter = url.searchParams.get('is_active') === 'eq.true';
    const selectParam = url.searchParams.get('select') || '';
    const isGuaranteeLookup = selectParam.includes('guarantee_valid_until');
    return isActiveFilter || isGuaranteeLookup;
  }

  if (url.pathname === '/rest/v1/product_rating_summary') {
    return true;
  }

  if (url.pathname === '/rest/v1/storefront_categories') {
    return url.searchParams.get('is_active') === 'eq.true';
  }

  if (url.pathname === '/rest/v1/vehicle_models') {
    return url.searchParams.get('is_active') === 'eq.true';
  }

  if (url.pathname === '/rest/v1/reviews') {
    return url.searchParams.get('is_published') === 'eq.true';
  }

  return false;
};

const isPublicCatalogMediaRequest = (url, method) => {
  if (method.toUpperCase() !== 'GET') return false;

  if (isSupabaseHost(url) && url.pathname.startsWith('/storage/v1/object/public/product-images/')) {
    return true;
  }

  if (url.hostname === 'images.unsplash.com') {
    return true;
  }

  if (url.origin === self.location.origin) {
    return (
      url.pathname.startsWith('/images/') ||
      url.pathname.startsWith('/brand-logos/') ||
      url.pathname.startsWith('/vehicle-models/')
    );
  }

  return false;
};

const isGoogleFontsRequest = (url, method) =>
  method.toUpperCase() === 'GET' &&
  (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com');

const classifyRequest = (request) => {
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return { category: 'ignore', url: null };
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { category: 'ignore', url };
  }

  if (url.origin === self.location.origin && isViteDevelopmentPath(url.pathname)) {
    return { category: 'ignore', url };
  }

  if (isPublicCatalogDataRequest(url, request.method)) {
    return { category: 'catalog-data', url };
  }

  if (isPublicCatalogMediaRequest(url, request.method)) {
    return { category: 'catalog-media', url };
  }

  if (request.method !== 'GET') {
    return { category: 'ignore', url };
  }

  if (isGoogleFontsRequest(url, request.method)) {
    return { category: 'runtime-asset', url };
  }

  if (url.origin !== self.location.origin) {
    return { category: 'ignore', url };
  }

  if (isSupabaseHost(url) || isNonCacheableApiPath(url.pathname)) {
    return { category: 'ignore', url };
  }

  if (request.mode === 'navigate') {
    return { category: 'navigate', url };
  }

  if (isVersionedAsset(url)) {
    return { category: 'versioned-asset', url };
  }

  return { category: 'runtime-asset', url };
};

const getCatalogRpcCacheKey = (url) => {
  const slug = url.pathname.replace(/^\/rest\/v1\/rpc\//, '').replace(/[^a-z0-9_-]/gi, '');
  return new Request(new URL(`/__sw_catalog_rpc__/${slug}`, self.location.origin).toString(), {
    method: 'GET',
  });
};

const trimCacheEntries = async (cacheName, maxEntries) => {
  try {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length <= maxEntries) return;
    const excess = keys.length - maxEntries;
    await Promise.all(keys.slice(0, excess).map((key) => cache.delete(key)));
  } catch {
    // Cache trimming is best-effort; never interrupt active responses.
  }
};

const raceWithTimeout = (promise, timeoutMs) =>
  new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs);
    promise
      .then((response) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(response);
        }
      })
      .catch(() => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(null);
        }
      });
  });

const handleCatalogDataRequest = (event, request, url) => {
  const isRpc = READ_ONLY_CATALOG_RPCS.has(url.pathname);
  const cacheKey = isRpc ? getCatalogRpcCacheKey(url) : request;

  const networkPromise = fetch(request).then(async (response) => {
    if (response && response.ok && response.status === 200) {
      const cache = await caches.open(CATALOG_DATA_CACHE);
      await cache.put(cacheKey, response.clone());
      void trimCacheEntries(CATALOG_DATA_CACHE, MAX_CATALOG_DATA_ENTRIES);
    }
    return response;
  });

  event.waitUntil(networkPromise.then(() => undefined).catch(() => {}));

  event.respondWith((async () => {
    const cache = await caches.open(CATALOG_DATA_CACHE);
    const cached = await cache.match(cacheKey, { ignoreVary: true });
    if (cached) {
      const fresh = await raceWithTimeout(networkPromise, NETWORK_TIMEOUT_MS);
      if (fresh && fresh.ok) return fresh;
      return cached;
    }
    try {
      return await networkPromise;
    } catch {
      return new Response(
        JSON.stringify({ message: 'Offline and catalog data is not cached yet.' }),
        {
          status: 503,
          statusText: 'Service Unavailable',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        },
      );
    }
  })());
};

const handleCatalogMediaRequest = (event, request, url) => {
  const isSameOriginStaticMedia = url.origin === self.location.origin;

  const fetchAndCache = async (cache) => {
    const response = await fetch(request);
    if (response && (response.ok || response.type === 'opaque')) {
      await cache.put(request, response.clone());
      void trimCacheEntries(CATALOG_MEDIA_CACHE, MAX_CATALOG_MEDIA_ENTRIES);
    }
    return response;
  };

  event.respondWith((async () => {
    const cache = await caches.open(CATALOG_MEDIA_CACHE);
    const cached = await cache.match(request, { ignoreVary: true });

    if (cached) {
      if (isSameOriginStaticMedia) {
        event.waitUntil(fetchAndCache(cache).then(() => undefined).catch(() => {}));
      }
      return cached;
    }

    try {
      return await fetchAndCache(cache);
    } catch {
      return new Response('', { status: 504, statusText: 'Offline' });
    }
  })());
};

const handleNavigationRequest = (event, request, url) => {
  const isAppShellDoc = url.pathname === '/' || url.pathname === '/index.html';
  // Set only when a cached app shell is actually served to the client, so the
  // background network response can be diffed against what the user is seeing.
  let servedCachedShell = false;
  let servedShellText = null;

  const networkPromise = fetch(request).then(async (response) => {
    if (response && response.ok && response.type === 'basic') {
      const cache = await caches.open(RUNTIME_CACHE);
      await cache.put(request, response.clone());
      if (isAppShellDoc) {
        await cache.put('/index.html', response.clone());
        if (servedCachedShell && servedShellText !== null) {
          try {
            const freshText = await response.clone().text();
            if (freshText !== servedShellText) {
              // A newer deployment is live while the client is running the
              // stale shell; ask the open tab to reload onto the new build.
              const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
              for (const client of clients) {
                client.postMessage({ type: 'APP_SHELL_UPDATED' });
              }
            }
          } catch {
            // Comparison is best-effort; never fail the navigation update.
          }
        }
      }
    }
    return response;
  });

  event.waitUntil(networkPromise.then(() => undefined).catch(() => {}));

  event.respondWith((async () => {
    // RUNTIME_CACHE is refreshed on every successful navigation, so prefer it
    // over the install-time SHELL precache which can hold a stale app shell.
    const runtimeCache = await caches.open(RUNTIME_CACHE);
    const cached =
      (await runtimeCache.match(request, { ignoreVary: true })) ||
      (await runtimeCache.match('/index.html', { ignoreVary: true })) ||
      (await caches.match(request, { ignoreVary: true })) ||
      (await caches.match('/index.html', { ignoreVary: true })) ||
      (await caches.match('/', { ignoreVary: true }));
    if (cached) {
      if (isAppShellDoc) {
        try {
          servedShellText = await cached.clone().text();
          servedCachedShell = true;
        } catch {
          servedCachedShell = false;
        }
      }
      const fresh = await raceWithTimeout(networkPromise, NETWORK_TIMEOUT_MS);
      if (fresh && fresh.ok) return fresh;
      return cached;
    }
    try {
      return await networkPromise;
    } catch {
      return new Response('Offline', {
        status: 503,
        statusText: 'Offline',
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
  })());
};

const warmCatalogMediaUrls = async (rawUrls) => {
  if (!Array.isArray(rawUrls) || rawUrls.length === 0) return;
  const cache = await caches.open(CATALOG_MEDIA_CACHE);
  const candidates = [];
  const seen = new Set();

  for (const raw of rawUrls) {
    if (candidates.length >= MAX_PREWARM_MEDIA_URLS) break;
    if (typeof raw !== 'string') continue;
    let parsed;
    try {
      parsed = new URL(raw, self.location.origin);
    } catch {
      continue;
    }
    if (!isPublicCatalogMediaRequest(parsed, 'GET')) continue;
    const normalized = parsed.toString();
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    candidates.push(normalized);
  }

  for (let index = 0; index < candidates.length; index += 4) {
    const batch = candidates.slice(index, index + 4);
    await Promise.all(
      batch.map(async (url) => {
        try {
          const req = new Request(url, { method: 'GET', mode: 'cors' });
          const existing = await cache.match(req, { ignoreVary: true });
          if (existing) return;
          const res = await fetch(req);
          if (res && (res.ok || res.type === 'opaque')) {
            await cache.put(req, res);
          }
        } catch {
          // Ignore individual media failures so warming never rejects.
        }
      }),
    );
  }

  await trimCacheEntries(CATALOG_MEDIA_CACHE, MAX_CATALOG_MEDIA_ENTRIES);
};

const warmRuntimeAssets = async (rawUrls) => {
  if (!Array.isArray(rawUrls) || rawUrls.length === 0) return;
  const cache = await caches.open(RUNTIME_CACHE);
  const seen = new Set();

  for (const raw of rawUrls) {
    if (seen.size >= 80) break;
    if (typeof raw !== 'string') continue;
    let parsed;
    try {
      parsed = new URL(raw, self.location.origin);
    } catch {
      continue;
    }
    const isAllowed =
      (parsed.origin === self.location.origin &&
        (isVersionedAsset(parsed) || parsed.pathname === '/site.webmanifest')) ||
      isGoogleFontsRequest(parsed, 'GET');
    if (!isAllowed) continue;
    const normalized = parsed.toString();
    if (seen.has(normalized)) continue;
    seen.add(normalized);
  }

  const urls = Array.from(seen);
  for (let index = 0; index < urls.length; index += 6) {
    const batch = urls.slice(index, index + 6);
    await Promise.all(
      batch.map(async (url) => {
        try {
          const isSameOrigin = url.startsWith(self.location.origin);
          const req = new Request(
            url,
            isSameOrigin
              ? { method: 'GET', mode: 'cors', credentials: 'same-origin' }
              : { method: 'GET', mode: 'cors' },
          );
          const existing = await cache.match(req, { ignoreVary: true });
          if (existing) return;
          const res = await fetch(req);
          if (res && (res.ok || res.type === 'opaque')) {
            await cache.put(req, res);
          }
        } catch {
          // Ignore individual runtime warmup errors.
        }
      }),
    );
  }
};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) => Promise.all(APP_SHELL.map((url) => cache.add(url).catch(() => undefined))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  const activeCaches = new Set([
    SHELL_CACHE,
    RUNTIME_CACHE,
    CATALOG_DATA_CACHE,
    CATALOG_MEDIA_CACHE,
  ]);
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => !activeCaches.has(key))
          .map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  const payload = event.data;
  if (!payload || typeof payload !== 'object') return;
  if (payload.type === 'WARM_CATALOG_MEDIA') {
    event.waitUntil(warmCatalogMediaUrls(payload.urls));
  } else if (payload.type === 'WARM_RUNTIME_ASSETS') {
    event.waitUntil(warmRuntimeAssets(payload.urls));
  } else if (payload.type === 'CLEAR_CATALOG_CACHE') {
    event.waitUntil(caches.delete(CATALOG_DATA_CACHE).catch(() => false));
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { category, url } = classifyRequest(request);
  if (category === 'ignore' || !url) return;

  if (category === 'catalog-data') {
    handleCatalogDataRequest(event, request, url);
    return;
  }

  if (category === 'catalog-media') {
    handleCatalogMediaRequest(event, request, url);
    return;
  }

  if (category === 'navigate') {
    handleNavigationRequest(event, request, url);
    return;
  }

  if (category === 'versioned-asset') {
    event.respondWith((async () => {
      const runtimeCache = await caches.open(RUNTIME_CACHE);
      const cached =
        (await runtimeCache.match(request, { ignoreVary: true })) ||
        (await runtimeCache.match(request.url, { ignoreVary: true })) ||
        (await caches.match(request, { ignoreVary: true }));
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response && response.ok && response.type === 'basic') {
          void runtimeCache.put(request, response.clone()).catch(() => {});
        }
        return response;
      } catch {
        return new Response('', { status: 504, statusText: 'Offline' });
      }
    })());
    return;
  }

  // runtime-asset: stale-while-revalidate for static shell metadata & fonts
  const update = fetch(request).then((response) => {
    if (response && (response.ok || response.type === 'opaque')) {
      void caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, response.clone())).catch(() => {});
    }
    return response;
  });
  event.waitUntil(update.then(() => undefined).catch(() => {}));
  event.respondWith((async () => {
    const cached =
      (await caches.match(request, { ignoreVary: true })) ||
      (await caches.match(request.url, { ignoreVary: true })) ||
      (url.pathname === '/site.webmanifest'
        ? await caches.match('/site.webmanifest', { ignoreSearch: true, ignoreVary: true })
        : undefined);
    if (cached) return cached;
    try {
      return await update;
    } catch {
      return new Response('', { status: 504, statusText: 'Offline' });
    }
  })());
});
