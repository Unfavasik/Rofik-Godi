export const SW_CACHE_VERSION = 'v14';
export const SW_SHELL_CACHE = `rofik-godi-shell-${SW_CACHE_VERSION}`;
export const SW_RUNTIME_CACHE = `rofik-godi-runtime-${SW_CACHE_VERSION}`;
export const SW_CATALOG_DATA_CACHE = `rofik-godi-catalog-data-${SW_CACHE_VERSION}`;
export const SW_CATALOG_MEDIA_CACHE = `rofik-godi-catalog-media-${SW_CACHE_VERSION}`;

export const SW_NETWORK_TIMEOUT_MS = 2500;
export const SW_MAX_CATALOG_MEDIA_ENTRIES = 160;
export const SW_MAX_PREWARM_MEDIA_URLS = 40;

export type SwRequestCategory =
  | 'ignore'
  | 'catalog-data'
  | 'catalog-media'
  | 'navigate'
  | 'versioned-asset'
  | 'runtime-asset';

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

export function isSupabaseHost(url: URL): boolean {
  return url.hostname.endsWith('.supabase.co') || url.hostname.endsWith('.supabase.in');
}

export function isViteDevelopmentPath(pathname: string): boolean {
  return VITE_DEV_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export function isVersionedStaticAssetPath(pathname: string): boolean {
  return /\/assets\/[^/]+-[\w-]{8,}\.(?:js|mjs|css|woff2?|png|svg|webp|jpe?g|avif)$/i.test(pathname);
}

export function isPublicCatalogDataRequest(url: URL, method: string, origin: string): boolean {
  const normalizedMethod = method.toUpperCase();
  const allowedOrigin = isSupabaseHost(url) || url.origin === origin;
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
}

export function isPublicCatalogMediaRequest(url: URL, method: string, origin: string): boolean {
  if (method.toUpperCase() !== 'GET') return false;

  if (isSupabaseHost(url) && url.pathname.startsWith('/storage/v1/object/public/product-images/')) {
    return true;
  }

  if (url.hostname === 'images.unsplash.com') {
    return true;
  }

  if (url.origin === origin) {
    return (
      url.pathname.startsWith('/images/') ||
      url.pathname.startsWith('/brand-logos/') ||
      url.pathname.startsWith('/vehicle-models/')
    );
  }

  return false;
}

export function isGoogleFontsRequest(url: URL, method: string): boolean {
  if (method.toUpperCase() !== 'GET') return false;
  return url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
}

export function isNonCacheableApiPath(pathname: string): boolean {
  return (
    pathname.startsWith('/auth/') ||
    pathname.startsWith('/rest/') ||
    pathname.startsWith('/storage/') ||
    pathname.startsWith('/functions/') ||
    pathname.startsWith('/api/')
  );
}

export function classifySwRequest(input: {
  url: string | URL;
  method?: string;
  mode?: string;
  origin: string;
}): SwRequestCategory {
  let parsed: URL;
  try {
    parsed = typeof input.url === 'string' ? new URL(input.url, input.origin) : input.url;
  } catch {
    return 'ignore';
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return 'ignore';
  }

  const method = (input.method || 'GET').toUpperCase();
  if (parsed.origin === input.origin && isViteDevelopmentPath(parsed.pathname)) {
    return 'ignore';
  }

  if (isPublicCatalogDataRequest(parsed, method, input.origin)) {
    return 'catalog-data';
  }

  if (isPublicCatalogMediaRequest(parsed, method, input.origin)) {
    return 'catalog-media';
  }

  if (method !== 'GET') {
    return 'ignore';
  }

  if (isGoogleFontsRequest(parsed, method)) {
    return 'runtime-asset';
  }

  if (parsed.origin !== input.origin) {
    return 'ignore';
  }

  if (isSupabaseHost(parsed) || isNonCacheableApiPath(parsed.pathname)) {
    return 'ignore';
  }

  if (input.mode === 'navigate') {
    return 'navigate';
  }

  if (isVersionedStaticAssetPath(parsed.pathname)) {
    return 'versioned-asset';
  }

  return 'runtime-asset';
}

export function getCatalogRpcCacheUrl(pathname: string, origin: string): string {
  const slug = pathname.replace(/^\/rest\/v1\/rpc\//, '').replace(/[^a-z0-9_-]/gi, '');
  return new URL(`/__sw_catalog_rpc__/${slug}`, origin).toString();
}

export function isCacheableMediaUrlCandidate(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return false;
  }
  return (
    trimmed.startsWith('/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  );
}

export function collectCatalogMediaUrls(input: {
  products?: ReadonlyArray<{
    image?: string | null;
    additionalImages?: ReadonlyArray<string | null> | null;
    colors?: ReadonlyArray<{ images?: ReadonlyArray<string | null> | null }> | null;
  }>;
  categories?: ReadonlyArray<{ image?: string | null }>;
  banners?: ReadonlyArray<{ imageUrl?: string | null }>;
  limit?: number;
}): string[] {
  const limit = Math.max(0, input.limit ?? SW_MAX_PREWARM_MEDIA_URLS);
  const seen = new Set<string>();
  const result: string[] = [];

  const pushUrl = (candidate?: string | null) => {
    if (result.length >= limit || typeof candidate !== 'string') return;
    const trimmed = candidate.trim();
    if (!isCacheableMediaUrlCandidate(trimmed) || seen.has(trimmed)) return;
    seen.add(trimmed);
    result.push(trimmed);
  };

  // Prioritize primary product cards, category thumbnails, and active hero banners first.
  for (const product of input.products || []) {
    pushUrl(product.image);
  }
  for (const category of input.categories || []) {
    pushUrl(category.image);
  }
  for (const banner of input.banners || []) {
    pushUrl(banner.imageUrl);
  }
  for (const product of input.products || []) {
    for (const extra of product.additionalImages || []) {
      pushUrl(extra);
    }
    for (const color of product.colors || []) {
      for (const colorImg of color.images || []) {
        pushUrl(colorImg);
      }
    }
  }

  return result;
}
