import { useCallback, useEffect, useState } from 'react';
import type { UserProfile } from '../types';
import { supabase } from '../lib/supabase';
import { getMyProfile } from '../lib/supabaseCustomer';
import { clearSwrCache, readSwrCache, writeSwrCache } from '../lib/swrCache';
import { readCachedSessionUser, type CachedSessionUser } from '../lib/cachedSession';
import { requestWelcomeEmailIfEligible, type WelcomeEmailSessionLike } from '../lib/welcomeEmail';
import { safeJsonParse } from '../lib/security';

export type AuthStatus = 'AUTH_LOADING' | 'AUTHENTICATED' | 'UNAUTHENTICATED';

const guestUser = (): UserProfile => ({
  id: 'guest-user',
  name: 'Guest Rider',
  email: '',
  phone: '',
  isGuest: true,
});

const ADMIN_VERIFICATION_KEY = 'rofik-godi:admin-verification:v1';

const readCachedAdminVerification = (userId: string): boolean | null => {
  try {
    const cached = safeJsonParse<{ userId?: string; isAdmin?: boolean }>(localStorage.getItem(ADMIN_VERIFICATION_KEY), 4096);
    return cached?.userId === userId && typeof cached.isAdmin === 'boolean' ? cached.isAdmin : null;
  } catch {
    return null;
  }
};

const writeCachedAdminVerification = (userId: string, isAdmin: boolean) => {
  try {
    localStorage.setItem(ADMIN_VERIFICATION_KEY, JSON.stringify({ userId, isAdmin }));
  } catch {
    // Session storage is optional; server-side checks still protect every admin operation.
  }
};

const clearCachedAdminVerification = () => {
  try { localStorage.removeItem(ADMIN_VERIFICATION_KEY); } catch { /* best effort */ }
};

type CachedAuthProfile = {
  full_name?: string;
  phone?: string;
  avatar_url?: string | null;
  vehicle_model?: string | null;
};

const buildUserFromSession = (user: CachedSessionUser): UserProfile => {
  const cachedProfile = readSwrCache<CachedAuthProfile>(`user:${user.id}:auth-profile`);
  return {
    id: user.id,
    name: cachedProfile?.full_name?.trim() || String(user.user_metadata?.full_name || 'Rider'),
    email: user.email || '',
    phone: cachedProfile?.phone || String(user.user_metadata?.phone || ''),
    avatar: cachedProfile?.avatar_url || undefined,
    vehicle: cachedProfile?.vehicle_model || undefined,
    isGuest: false,
  };
};

const hasPendingOAuthCallbackInUrl = (): boolean => {
  if (typeof window === 'undefined') return false;
  const pathname = window.location?.pathname || '';
  const search = window.location?.search || '';
  const hash = window.location?.hash || '';
  return (
    pathname.startsWith('/auth/callback') ||
    /[?&]code=/.test(search) ||
    /access_token=/.test(hash)
  );
};

export function useAuth() {
  const [currentUser, setCurrentUser] = useState<UserProfile>(() => {
    if (!supabase) return guestUser();
    const cachedUser = readCachedSessionUser();
    return cachedUser ? buildUserFromSession(cachedUser) : guestUser();
  });
  const [authStatus, setAuthStatus] = useState<AuthStatus>(() => {
    if (!supabase) return 'UNAUTHENTICATED';
    if (readCachedSessionUser()) return 'AUTHENTICATED';
    return hasPendingOAuthCallbackInUrl() ? 'AUTH_LOADING' : 'UNAUTHENTICATED';
  });
  const [isAdmin, setIsAdmin] = useState<boolean | null>(() => {
    if (!supabase) return false;
    const cachedUser = readCachedSessionUser();
    return cachedUser ? readCachedAdminVerification(cachedUser.id) : null;
  });

  const checkIsAdmin = useCallback(async (): Promise<boolean> => {
    if (!supabase) return false;
    try {
      const { data, error } = await supabase.rpc('is_admin');
      return !error && data === true;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    let active = true;
    let resolutionId = 0;
    let profileSyncId = 0;
    let initialSessionResolved = false;
    let activeUserId: string | null = null;

    const clearSession = () => {
      resolutionId += 1;
      profileSyncId += 1;
      activeUserId = null;
      initialSessionResolved = true;
      setCurrentUser(guestUser());
      setAuthStatus('UNAUTHENTICATED');
      setIsAdmin(false);
      clearCachedAdminVerification();
      clearSwrCache();
    };

    const applySession = (user: CachedSessionUser) => {
      const currentResolution = ++resolutionId;
      profileSyncId += 1;
      activeUserId = user.id;
      setCurrentUser(buildUserFromSession(user));
      setAuthStatus('AUTHENTICATED');
      const cachedAdmin = readCachedAdminVerification(user.id);
      setIsAdmin(cachedAdmin);
      const adminPromise = checkIsAdmin().then((admin) => {
        if (active && resolutionId === currentResolution && activeUserId === user.id) {
          writeCachedAdminVerification(user.id, admin);
        }
        return admin;
      });
      void Promise.all([adminPromise, getMyProfile(user.id).catch(() => null)]).then(([admin, profile]) => {
        if (!active || resolutionId !== currentResolution || activeUserId !== user.id) return;
        setIsAdmin(admin);
        if (profile) {
          writeSwrCache(`user:${user.id}:auth-profile`, {
            full_name: profile.full_name,
            phone: profile.phone,
            avatar_url: profile.avatar_url,
            vehicle_model: profile.vehicle_model,
          });
          setCurrentUser((current) => current.id === user.id ? {
            ...current,
            name: profile.full_name?.trim() || current.name,
            phone: profile.phone || current.phone,
            avatar: profile.avatar_url || undefined,
            vehicle: profile.vehicle_model || current.vehicle,
          } : current);
        }
      });
    };

    const refreshProfileFromAuthEvent = (user: CachedSessionUser) => {
      const currentProfileSync = ++profileSyncId;
      void getMyProfile(user.id).catch(() => null).then((profile) => {
        if (!active || profileSyncId !== currentProfileSync || activeUserId !== user.id) return;
        if (profile) {
          writeSwrCache(`user:${user.id}:auth-profile`, {
            full_name: profile.full_name,
            phone: profile.phone,
            avatar_url: profile.avatar_url,
            vehicle_model: profile.vehicle_model,
          });
        }
        setCurrentUser((current) => current.id === user.id ? {
          ...current,
          name: profile?.full_name?.trim() || String(user.user_metadata?.full_name || current.name),
          email: user.email || current.email,
          phone: profile?.phone || String(user.user_metadata?.phone || current.phone),
          avatar: profile ? profile.avatar_url || undefined : current.avatar,
          vehicle: profile?.vehicle_model || current.vehicle,
        } : current);
      });
    };

    const requestWelcomeEmail = (session: WelcomeEmailSessionLike | null | undefined) => {
      if (!session?.user?.id || !session.access_token) return;
      setTimeout(() => {
        if (!active || !supabase) return;
        void requestWelcomeEmailIfEligible(supabase, session);
      }, 0);
    };

    if (!supabase) {
      clearSession();
      return () => { active = false; };
    }

    // Open instantly from the session Supabase already saved on this device. Supabase still confirms it in the
    // background; if it turns out to be invalid the INITIAL_SESSION handler below signs the user out cleanly.
    const cachedUser = readCachedSessionUser();
    if (cachedUser) applySession(cachedUser);

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'INITIAL_SESSION') {
        if (initialSessionResolved) return;
        initialSessionResolved = true;
        if (session?.user) queueMicrotask(() => {
          if (!active) return;
          if (activeUserId !== session.user.id) applySession(session.user);
          requestWelcomeEmail(session);
        });
        else clearSession();
        return;
      }
      if (event === 'SIGNED_OUT') {
        clearSession();
        return;
      }
      if (event === 'TOKEN_REFRESHED') return;
      if (event === 'SIGNED_IN' && session?.user) {
        initialSessionResolved = true;
        queueMicrotask(() => {
          if (!active) return;
          if (activeUserId !== session.user.id) applySession(session.user);
          else refreshProfileFromAuthEvent(session.user);
          requestWelcomeEmail(session);
        });
        return;
      }
      if (event === 'USER_UPDATED' && session?.user) {
        queueMicrotask(() => { if (active) refreshProfileFromAuthEvent(session.user); });
      }
    });

    // Fallback for clients that resolve getSession before dispatching INITIAL_SESSION.
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active || initialSessionResolved) return;
      initialSessionResolved = true;
      if (error || !data.session?.user) clearSession();
      else {
        if (activeUserId !== data.session.user.id) applySession(data.session.user);
        requestWelcomeEmail(data.session);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [checkIsAdmin]);

  return { currentUser, setCurrentUser, authStatus, setAuthStatus, isAdmin, setIsAdmin, checkIsAdmin };
}
