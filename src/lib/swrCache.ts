import { useEffect, useRef, useState } from 'react';
import { safeJsonParse } from './security';

const SESSION_PREFIX = 'rofik-godi:swr:v1:';
const memoryCache = new Map<string, { data: unknown; savedAt: number }>();
const loadedImageUrls = new Set<string>();

function getStorage(kind: 'sessionStorage' | 'localStorage'): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    return window[kind] ?? null;
  } catch {
    return null;
  }
}

function readEntryFromStorage<T>(storage: Storage | null, key: string): { data: T; savedAt: number } | undefined {
  if (!storage) return undefined;
  try {
    const raw = storage.getItem(`${SESSION_PREFIX}${key}`);
    if (!raw) return undefined;
    const parsed = safeJsonParse<{ data?: T; savedAt?: unknown }>(raw, 2_000_000);
    if (!parsed || typeof parsed !== 'object' || typeof parsed.savedAt !== 'number' || !('data' in parsed)) {
      return undefined;
    }
    return { data: parsed.data as T, savedAt: parsed.savedAt };
  } catch {
    return undefined;
  }
}

const SENSITIVE_KEY_PATTERNS = [
  /^user:pickup-qr:/i,
  /^admin:/i,
  /:pickup-qr:/i,
  /:orders(?::|$)/i,
  /:order-detail(?::|$)/i,
  /:support(?::|$)/i,
  /:customer-profile(?::|$)/i,
  /:activity(?::|$)/i,
  /:campaigns?(?::|$)/i,
];

function isSensitiveCacheKey(key: string): boolean {
  return SENSITIVE_KEY_PATTERNS.some((pattern) => pattern.test(key));
}

function readStoredEntry<T>(key: string): { data: T; savedAt: number } | undefined {
  if (isSensitiveCacheKey(key)) return undefined;
  return (
    readEntryFromStorage<T>(getStorage('sessionStorage'), key) ??
    readEntryFromStorage<T>(getStorage('localStorage'), key)
  );
}

export function readSwrCache<T>(key: string, maxAgeMs?: number): T | undefined {
  let entry = memoryCache.get(key) as { data: T; savedAt: number } | undefined;
  if (!entry) {
    entry = readStoredEntry<T>(key);
    if (entry) memoryCache.set(key, entry);
  }
  if (!entry) return undefined;
  if (typeof maxAgeMs === 'number' && maxAgeMs >= 0 && Date.now() - entry.savedAt > maxAgeMs) {
    return undefined;
  }
  return entry.data;
}

export function writeSwrCache<T>(key: string, data: T): T {
  const entry = { data, savedAt: Date.now() };
  memoryCache.set(key, entry);
  if (isSensitiveCacheKey(key)) return data;
  const serialized = JSON.stringify(entry);
  for (const kind of ['sessionStorage', 'localStorage'] as const) {
    const storage = getStorage(kind);
    if (!storage) continue;
    try {
      storage.setItem(`${SESSION_PREFIX}${key}`, serialized);
    } catch {
      // In-memory cache remains active when storage is unavailable or full.
    }
  }
  return data;
}

export function invalidateSwrCache(key: string): void {
  memoryCache.delete(key);
  for (const kind of ['sessionStorage', 'localStorage'] as const) {
    const storage = getStorage(kind);
    if (!storage) continue;
    try {
      storage.removeItem(`${SESSION_PREFIX}${key}`);
    } catch {
      // Ignore storage errors.
    }
  }
}

export function invalidateSwrCachePrefix(prefix: string): void {
  for (const key of Array.from(memoryCache.keys())) {
    if (key.startsWith(prefix)) memoryCache.delete(key);
  }
  const fullPrefix = `${SESSION_PREFIX}${prefix}`;
  for (const kind of ['sessionStorage', 'localStorage'] as const) {
    const storage = getStorage(kind);
    if (!storage) continue;
    try {
      for (let i = storage.length - 1; i >= 0; i -= 1) {
        const storageKey = storage.key(i);
        if (storageKey && storageKey.startsWith(fullPrefix)) {
          storage.removeItem(storageKey);
        }
      }
    } catch {
      // Ignore storage errors.
    }
  }
}

export function clearSwrCache(): void {
  memoryCache.clear();
  loadedImageUrls.clear();
  for (const kind of ['sessionStorage', 'localStorage'] as const) {
    const storage = getStorage(kind);
    if (!storage) continue;
    try {
      for (let i = storage.length - 1; i >= 0; i -= 1) {
        const storageKey = storage.key(i);
        if (storageKey && storageKey.startsWith(SESSION_PREFIX)) {
          storage.removeItem(storageKey);
        }
      }
    } catch {
      // Ignore storage errors.
    }
  }
}

export function isImageLoaded(src?: string | null): boolean {
  if (!src) return false;
  return loadedImageUrls.has(src);
}

export function markImageLoaded(src?: string | null): void {
  if (!src) return;
  loadedImageUrls.add(src);
}

const readLocalCache = <T,>(key: string): T | null => {
  if (isSensitiveCacheKey(key)) return null;
  try {
    const storage = typeof localStorage !== 'undefined' ? localStorage : null;
    if (!storage) return null;
    const raw = storage.getItem(SESSION_PREFIX + key);
    if (!raw) return null;
    const parsed = safeJsonParse<{ data?: T }>(raw, 2_000_000);
    return parsed && typeof parsed === 'object' && 'data' in parsed ? (parsed.data as T) : null;
  } catch {
    return null;
  }
};

const writeLocalCache = <T,>(key: string, data: T) => {
  if (isSensitiveCacheKey(key)) return;
  try {
    const storage = typeof localStorage !== 'undefined' ? localStorage : null;
    if (!storage) return;
    storage.setItem(SESSION_PREFIX + key, JSON.stringify({ savedAt: Date.now(), data }));
  } catch {
    // Storage full or blocked: the live data still works.
  }
};

/**
 * Stale-while-revalidate: returns the last saved data immediately (no loading screen),
 * then fetches fresh data and replaces it as soon as it arrives. Pass a null key to disable
 * (for example while the user id is unknown). Include the user id in the key for private data.
 */
export function useCachedResource<T>(key: string | null, fetcher: () => Promise<T>, refreshOn: unknown[] = []) {
  const [data, setData] = useState<T | null>(() => (key ? readLocalCache<T>(key) : null));
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  useEffect(() => {
    if (!key) { setData(null); return; }
    setData(readLocalCache<T>(key));
    let cancelled = false;
    setIsRefreshing(true);
    fetcherRef.current()
      .then((fresh) => { if (cancelled) return; setData(fresh); writeLocalCache(key, fresh); setError(null); })
      .catch((reason: unknown) => { if (!cancelled) setError(reason instanceof Error ? reason : new Error('Could not refresh')); })
      .finally(() => { if (!cancelled) setIsRefreshing(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ...refreshOn]);

  return { data, isRefreshing, error, mutate: (next: T) => { setData(next); if (key) writeLocalCache(key, next); } };
}
