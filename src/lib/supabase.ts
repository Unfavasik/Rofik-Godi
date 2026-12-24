import { createClient } from '@supabase/supabase-js';
import { durableAuthStorage } from './durableStorage';

const metaEnv = (typeof import.meta !== 'undefined' ? (import.meta as { env?: Record<string, unknown> }).env : undefined) || {};
const rawUrl = (typeof metaEnv.VITE_SUPABASE_URL === 'string' ? metaEnv.VITE_SUPABASE_URL.trim() : '').replace(/\/+$/, '');
const publishableKey = (
  (typeof metaEnv.VITE_SUPABASE_PUBLISHABLE_KEY === 'string' ? metaEnv.VITE_SUPABASE_PUBLISHABLE_KEY.trim() : '') ||
  (typeof metaEnv.VITE_SUPABASE_ANON_KEY === 'string' ? metaEnv.VITE_SUPABASE_ANON_KEY.trim() : '') ||
  ''
);
const useLocalProxy = metaEnv.VITE_LOCAL_SUPABASE_PROXY === 'true';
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

if (metaEnv.DEV && !isSupabaseConfigured) {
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
