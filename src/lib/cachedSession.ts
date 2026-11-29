export type CachedSessionUser = {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
};

/**
 * Reads the signed-in user that Supabase already stored in localStorage (no network).
 * Used to open the app instantly instead of waiting for Supabase to confirm the session.
 */
export function readCachedSessionUser(): CachedSessionUser | null {
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key || !/^sb-.+-auth-token$/.test(key)) continue;
      const parsed = JSON.parse(localStorage.getItem(key) || 'null') as
        | { user?: CachedSessionUser; refresh_token?: string; currentSession?: { user?: CachedSessionUser; refresh_token?: string } }
        | null;
      const user = parsed?.user ?? parsed?.currentSession?.user;
      const refreshToken = parsed?.refresh_token ?? parsed?.currentSession?.refresh_token;
      if (user && typeof user.id === 'string' && refreshToken) {
        return { id: user.id, email: user.email, user_metadata: user.user_metadata };
      }
    }
  } catch {
    // Storage blocked or corrupted: fall back to the normal Supabase session check.
  }
  return null;
}
