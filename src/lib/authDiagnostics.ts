import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Lightweight on-device auth audit trail. When a user reports being logged out
 * "out of nowhere", this log shows exactly when the session ended and whether
 * it was an explicit sign-out or the client losing/invalidating the session.
 * Kept tiny on purpose: capped ring buffer in localStorage, no network calls.
 */

const LOG_KEY = 'rofik-godi-auth-log';
const INTENT_KEY = 'rofik-godi-signout-intent';
const MAX_ENTRIES = 40;

export interface AuthDiagnosticEntry {
  at: string;
  event: string;
  detail?: string;
}

const isBrowser = () => typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';

export function markSignOutIntent(): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(INTENT_KEY, String(Date.now()));
  } catch {
    // Storage unavailable; the log entry will simply lack the intent marker.
  }
}

function consumeSignOutIntent(): boolean {
  if (!isBrowser()) return false;
  try {
    const raw = window.localStorage.getItem(INTENT_KEY);
    if (raw === null) return false;
    window.localStorage.removeItem(INTENT_KEY);
    // Only counts as an explicit intent when marked within the last minute.
    return Date.now() - Number(raw) < 60_000;
  } catch {
    return false;
  }
}

function storedSessionKey(): string | null {
  if (!isBrowser()) return null;
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) return key;
    }
  } catch {
    // ignore
  }
  return null;
}

function append(entry: AuthDiagnosticEntry): void {
  if (!isBrowser()) return;
  try {
    const raw = window.localStorage.getItem(LOG_KEY);
    const list: AuthDiagnosticEntry[] = raw ? JSON.parse(raw) : [];
    list.push(entry);
    while (list.length > MAX_ENTRIES) list.shift();
    window.localStorage.setItem(LOG_KEY, JSON.stringify(list));
  } catch {
    // Never let diagnostics break auth.
  }
}

export function readAuthDiagnostics(): AuthDiagnosticEntry[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(LOG_KEY);
    return raw ? (JSON.parse(raw) as AuthDiagnosticEntry[]) : [];
  } catch {
    return [];
  }
}

export function initAuthDiagnostics(supabase: SupabaseClient | null): void {
  if (!isBrowser() || !supabase) return;

  const tokenKey = storedSessionKey();
  let hadStoredSession = false;
  if (tokenKey) {
    try {
      const raw = window.localStorage.getItem(tokenKey);
      const parsed = raw ? JSON.parse(raw) : null;
      hadStoredSession = Boolean(parsed?.session?.access_token ?? parsed?.access_token ?? parsed?.currentSession?.access_token);
    } catch {
      hadStoredSession = false;
    }
  }

  append({
    at: new Date().toISOString(),
    event: 'boot',
    detail: `origin=${window.location.origin} storedSession=${hadStoredSession ? 'yes' : 'no'}`,
  });

  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') return;
    if (event === 'SIGNED_OUT') {
      append({
        at: new Date().toISOString(),
        event,
        detail: consumeSignOutIntent() ? 'explicit sign-out from this device' : 'session ended without a local sign-out request',
      });
      return;
    }
    append({
      at: new Date().toISOString(),
      event,
      detail: session?.user ? `user=${session.user.id.slice(0, 8)}` : 'no session',
    });
  });
}
