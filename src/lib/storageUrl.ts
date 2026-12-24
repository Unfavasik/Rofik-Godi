const readEnv = (key: string): string => {
  const env = (typeof import.meta !== 'undefined' ? (import.meta as { env?: Record<string, unknown> }).env : undefined);
  const value = env?.[key];
  return typeof value === 'string' ? value.trim() : '';
};

export function getCanonicalSupabaseBaseUrl(): string {
  return readEnv('VITE_SUPABASE_URL').replace(/\/+$/, '');
}

export function getSupabasePublishableKey(): string {
  return readEnv('VITE_SUPABASE_PUBLISHABLE_KEY') || readEnv('VITE_SUPABASE_ANON_KEY');
}

export function getLocalProxyAwareSupabaseUrl(): string {
  const rawBaseUrl = getCanonicalSupabaseBaseUrl();
  const useLocalProxy = readEnv('VITE_LOCAL_SUPABASE_PROXY') === 'true';
  if (
    rawBaseUrl &&
    useLocalProxy &&
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  ) {
    return `${window.location.origin}/__supabase`;
  }
  return rawBaseUrl;
}

export function toCanonicalPublicStorageUrl(
  bucket: string,
  objectPath: string,
  fallbackPublicUrl?: string,
): string {
  const normalizedPath = objectPath.replace(/^\/+/, '');
  const baseUrl = getCanonicalSupabaseBaseUrl();
  if (baseUrl && normalizedPath) {
    const encodedPath = normalizedPath
      .split('/')
      .filter(Boolean)
      .map((segment) => encodeURIComponent(segment))
      .join('/');
    return `${baseUrl}/storage/v1/object/public/${bucket}/${encodedPath}`;
  }
  if (fallbackPublicUrl) {
    return fallbackPublicUrl;
  }
  return normalizedPath ? `/storage/v1/object/public/${bucket}/${normalizedPath}` : '';
}

export function extractPublicStorageObjectPath(url: string, bucket: string): string {
  if (!url) return '';
  const marker = `/storage/v1/object/public/${bucket}/`;
  try {
    const parsed = new URL(url, 'https://placeholder.local');
    const idx = parsed.pathname.indexOf(marker);
    if (idx < 0) return '';
    return decodeURIComponent(parsed.pathname.slice(idx + marker.length));
  } catch {
    const idx = url.indexOf(marker);
    if (idx < 0) return '';
    const raw = url.slice(idx + marker.length).split('?')[0].split('#')[0];
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
}
