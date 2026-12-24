import { createClient } from '@supabase/supabase-js';
import { durableAuthStorage } from './durableStorage';

const rawUrl = ((import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '').replace(/\/+$/, '');
const publishableKey = (
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() ||
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  ''
);
const useLocalProxy = (import.meta.env.VITE_LOCAL_SUPABASE_PROXY as string | undefined) === 'true';
const hasValidPublishableKey = publishableKey !== 'your_supabase_publishable_key';

function extractSupabaseProjectRef(supabaseUrl: string): string | null {
  try {
    const { hostname } = new URL(supabaseUrl);
    const match = hostname.match(/^([a-z0-9-]+)\.supabase\.(?:co|in)$/i);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

export function resolveSupabaseClientUrl(baseUrl: string, proxyEnabled = useLocalProxy): string {
  const normalized = baseUrl.trim().replace(/\/+$/, '');
  if (!normalized || !proxyEnabled || typeof window === 'undefined') return normalized;
  const { hostname, origin } = window.location;
  if (hostname === 'localhost' || hostname === '127.0.0.1') {
    return `${origin}/__supabase`;
  }
  return normalized;
}

const projectRef = extractSupabaseProjectRef(rawUrl);
const url = resolveSupabaseClientUrl(rawUrl, useLocalProxy);

export const isSupabaseConfigured = Boolean(rawUrl && publishableKey && hasValidPublishableKey);

if (import.meta.env.DEV && !isSupabaseConfigured) {
  const missingVariables = [
    !rawUrl && 'VITE_SUPABASE_URL',
    (!publishableKey || !hasValidPublishableKey) && 'VITE_SUPABASE_PUBLISHABLE_KEY',
  ].filter(Boolean).join(', ');
  console.warn(`Supabase is not configured. Missing or invalid environment variable(s): ${missingVariables}. The app is running in demo mode.`);
}

export const supabase = isSupabaseConfigured ? createClient(url, publishableKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storage: durableAuthStorage,
    ...(projectRef ? { storageKey: `sb-${projectRef}-auth-token` } : {}),
  },
}) : null;
