# Web Instant Update — Consolidated Files

> This single Markdown document consolidates all files from `web_instant_update(1).zip`.

## Contents

- [PROMPT_instant_and_update_push.md](#promptinstantandupdatepushmd)
- [src/components/AdminAppUpdate.tsx](#srccomponentsadminappupdatetsx)
- [src/components/AppUpdatePrompt.tsx](#srccomponentsappupdateprompttsx)
- [src/hooks/useAppUpdate.ts](#srchooksuseappupdatets)
- [src/hooks/useAuth.ts](#srchooksuseauthts)
- [src/lib/cachedSession.ts](#srclibcachedsessionts)
- [src/lib/supabaseAppRelease.ts](#srclibsupabaseappreleasets)
- [src/lib/swrCache.ts](#srclibswrcachets)
- [supabase/migrations/20261127180000_app_releases.sql](#supabasemigrations20261127180000appreleasessql)

## `PROMPT_instant_and_update_push.md`

```markdown
# Task: instant app-like startup + "new APK" push notification (Rofik Godi Center)

Copy these files into the repo, overwriting existing ones where they exist:
- src/lib/cachedSession.ts            (new)
- src/lib/swrCache.ts                 (new: useCachedResource, show saved data first, refresh in place)
- src/hooks/useAuth.ts                (replaces existing: opens instantly from saved session)
- src/hooks/useAppUpdate.ts           (replaces: notification deep link ignores "Later" snooze)
- src/lib/supabaseAppRelease.ts       (replaces: adds announceRelease)
- src/components/AppUpdatePrompt.tsx  (replaces: auto-starts download when URL has ?app_update=1)
- src/components/AdminAppUpdate.tsx   (replaces: checkbox "Send push notification" ON by default)
- supabase/migrations/20261127180000_app_releases.sql (run once if not already run)

Also make sure (if not done yet):
1. <AppUpdatePrompt /> is mounted once in App.tsx root.
2. Admin panel has an "App update" section rendering <AdminAppUpdate notify={...} />.
3. Wherever lists/products/orders/profile are fetched, use useCachedResource(key, fetcher) so the screen shows
   last saved data immediately and swaps in new data when it arrives (include user id in key for private data).
4. Replace Suspense SplashScreen fallbacks for already-visited pages with null (no full-screen loader).

Do not change anything else. Keep all UI text in English.
```

## `src/components/AdminAppUpdate.tsx`

```tsx
import { useEffect, useState } from 'react';
import { Loader2, Rocket, UploadCloud } from 'lucide-react';
import { announceRelease, fetchLatestRelease, publishRelease, uploadApk, type AppRelease } from '../lib/supabaseAppRelease';

/** Admin panel section: upload a new APK and announce it to every installed Android app. */
export const AdminAppUpdate = ({ notify }: { notify: (message: string) => void }) => {
  const [current, setCurrent] = useState<AppRelease | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [versionName, setVersionName] = useState('');
  const [versionCode, setVersionCode] = useState('');
  const [notes, setNotes] = useState('');
  const [force, setForce] = useState(false);
  const [push, setPush] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void fetchLatestRelease().then(setCurrent);
  }, []);

  const code = Number(versionCode);
  const valid = Boolean(file) && versionName.trim().length > 0 && Number.isInteger(code) && code > (current?.versionCode ?? 0);

  const publish = async () => {
    if (!file || !valid) return;
    setBusy(true);
    try {
      const apkUrl = await uploadApk(file, versionName.trim());
      const release = {
        versionCode: code,
        versionName: versionName.trim(),
        minVersionCode: force ? code : 0,
        apkUrl,
        title: 'New update available',
        notes: notes.split('\n').map((line) => line.trim()).filter(Boolean),
      };
      await publishRelease(release);
      setCurrent({ ...release });
      setFile(null);
      setNotes('');
      setForce(false);
      let message = 'Update published. Installed apps will show it on next open.';
      if (push) {
        try {
          const sent = await announceRelease({ versionName: release.versionName, notes: release.notes });
          message = `Update published and notification sent to ${sent} user(s).`;
        } catch (pushError) {
          message = `Update published, but the notification failed: ${pushError instanceof Error ? pushError.message : 'unknown error'}`;
        }
      }
      notify(message);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not publish the update');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mx-auto max-w-2xl space-y-4 p-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Live version</p>
        <p className="mt-1 text-lg font-black text-slate-900">
          {current ? `${current.versionName} (code ${current.versionCode})` : 'Nothing published yet'}
        </p>
      </div>

      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="flex items-center gap-2 text-base font-black text-slate-900"><Rocket className="h-5 w-5 text-[#d9232d]" /> Publish new Android update</h2>
        <label className="block text-xs font-bold text-slate-600">APK file (max 50 MB)
          <input type="file" accept=".apk,application/vnd.android.package-archive" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="mt-1 block w-full text-sm" />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-bold text-slate-600">Version name
            <input value={versionName} onChange={(e) => setVersionName(e.target.value)} placeholder="1.1.59" className="mt-1 min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm" />
          </label>
          <label className="block text-xs font-bold text-slate-600">Version code (must be higher)
            <input value={versionCode} onChange={(e) => setVersionCode(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder={String((current?.versionCode ?? 0) + 1)} className="mt-1 min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm" />
          </label>
        </div>
        <label className="block text-xs font-bold text-slate-600">What's new (one line each)
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} placeholder={'Smoother scrolling\nBetter notifications'} className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm" />
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
          <input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} className="h-4 w-4" />
          Force update (hide the "Later" button)
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
          <input type="checkbox" checked={push} onChange={(e) => setPush(e.target.checked)} className="h-4 w-4" />
          Send a push notification with a Download button to all users
        </label>
        <button type="button" disabled={!valid || busy} onClick={() => void publish()} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#d9232d] text-sm font-extrabold text-white disabled:opacity-50">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
          {busy ? 'Uploading…' : 'Upload and publish'}
        </button>
        <p className="text-[11px] text-slate-400">The new version code must be higher than the live one, and equal to the versionCode inside the APK.</p>
      </div>
    </section>
  );
};
```

## `src/components/AppUpdatePrompt.tsx`

```tsx
import { useEffect, useRef, useState } from 'react';
import { Browser } from '@capacitor/browser';
import { Download, Loader2, Sparkles } from 'lucide-react';
import { useAppUpdate } from '../hooks/useAppUpdate';
import { supabase } from '../lib/supabase';

type Updater = { download: (url: string, fileName: string) => string; progress: () => string };
type Phase = 'idle' | 'downloading' | 'installing' | 'permission' | 'error';

const getUpdater = (): Updater | undefined => (window as unknown as { RGUpdater?: Updater }).RGUpdater;

/** Bottom sheet for a new Android build. Downloads and opens the installer inside the app (APK 1.1.59+). */
export const AppUpdatePrompt = () => {
  const { update, required, dismiss } = useAppUpdate();
  const [phase, setPhase] = useState<Phase>('idle');
  const [percent, setPercent] = useState(0);
  const timer = useRef<number | null>(null);
  const startUpdateRef = useRef<() => Promise<void>>(async () => {});

  const stopPolling = () => {
    if (timer.current !== null) window.clearInterval(timer.current);
    timer.current = null;
  };
  useEffect(() => stopPolling, []);

  // Opened from the "Download" notification button (/home?app_update=1): start downloading right away, once.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!update || autoStarted.current) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('app_update') !== '1') return;
    autoStarted.current = true;
    params.delete('app_update');
    const query = params.toString();
    window.history.replaceState(null, '', window.location.pathname + (query ? `?${query}` : '') + window.location.hash);
    if (getUpdater()) void startUpdateRef.current();
  }, [update]);

  if (!update) return null;

  const resumeAuth = () => { void supabase?.auth.startAutoRefresh(); };

  const poll = () => {
    stopPolling();
    timer.current = window.setInterval(() => {
      const bridge = getUpdater();
      if (!bridge) return;
      const [status, done, total] = bridge.progress().split('|').map(Number);
      if (total > 0) setPercent(Math.min(100, Math.round((done / total) * 100)));
      if (status === 8) { stopPolling(); setPercent(100); setPhase('installing'); window.setTimeout(resumeAuth, 120000); }
      else if (status === 16) { stopPolling(); resumeAuth(); setPhase('error'); }
    }, 500);
  };

  const startUpdate = async () => {
    const bridge = getUpdater();
    if (!bridge) {
      // Older app build without the in-app downloader: open the file in the browser instead.
      Browser.open({ url: update.apkUrl }).catch(() => window.open(update.apkUrl, '_blank'));
      return;
    }
    // Android force-closes the app while installing. Pause Supabase token refresh first so a freshly
    // rotated refresh token is never lost mid-install (that is what logs the user out after an update).
    try {
      await supabase?.auth.stopAutoRefresh();
      await supabase?.auth.getSession();
    } catch { /* ignore */ }
    const result = bridge.download(update.apkUrl, `Rofik_Godi_Center_${update.versionName}.apk`);
    if (result === 'STARTED') { setPercent(0); setPhase('downloading'); poll(); }
    else if (result === 'NEEDS_PERMISSION') { resumeAuth(); setPhase('permission'); }
    else { resumeAuth(); setPhase('error'); }
  };

  startUpdateRef.current = startUpdate;

  const busy = phase === 'downloading' || phase === 'installing';

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/55 p-3 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="app-update-title">
      <div className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#fdecee] text-[#d9232d]">
            <Sparkles className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <h2 id="app-update-title" className="text-base font-black text-slate-900">{update.title || 'New update available'} 🎉</h2>
            <p className="text-xs font-semibold text-slate-500">Rofik Godi Center · version {update.versionName}</p>
          </div>
        </div>

        {!!update.notes?.length && (
          <ul className="mt-4 space-y-1.5 rounded-2xl bg-slate-50 p-3.5 text-[13px] leading-snug text-slate-700">
            {update.notes.map((note) => (
              <li key={note} className="flex gap-2"><span aria-hidden="true">✨</span><span>{note}</span></li>
            ))}
          </ul>
        )}

        {busy && (
          <div className="mt-4" role="status" aria-live="polite">
            <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-[#d9232d] transition-[width] duration-300" style={{ width: `${percent}%` }} />
            </div>
            <p className="mt-2 text-center text-xs font-bold text-slate-600">
              {phase === 'downloading' ? `Downloading… ${percent}%` : 'Download complete. Tap Install on the next screen.'}
            </p>
          </div>
        )}
        {phase === 'permission' && (
          <p className="mt-4 rounded-2xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">
            Turn on "Allow from this source" for Rofik Godi Center, go back, then tap Update now again.
          </p>
        )}
        {phase === 'error' && (
          <p className="mt-4 rounded-2xl bg-red-50 p-3 text-xs font-semibold text-red-700">
            Download failed. Check your internet and try again.
          </p>
        )}

        <p className="mt-3 text-center text-[11px] text-slate-400">
          {getUpdater() ? 'In-app installer ready' : 'Install the latest APK once by hand to enable in-app updates'}
        </p>

        <div className="mt-4 flex gap-2.5">
          {!required && !busy && (
            <button type="button" onClick={dismiss} className="min-h-12 flex-1 rounded-2xl bg-slate-100 text-sm font-extrabold text-slate-700 active:scale-[0.98]">
              Later
            </button>
          )}
          <button type="button" disabled={phase === 'downloading'} onClick={() => void startUpdate()} className="flex min-h-12 flex-[1.4] items-center justify-center gap-2 rounded-2xl bg-[#d9232d] text-sm font-extrabold text-white active:scale-[0.98] disabled:opacity-60">
            {phase === 'downloading' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            {phase === 'downloading' ? 'Downloading…' : phase === 'installing' ? 'Install again' : phase === 'error' ? 'Try again' : 'Update now'}
          </button>
        </div>
      </div>
    </div>
  );
};
```

## `src/hooks/useAppUpdate.ts`

```typescript
import { useCallback, useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { fetchLatestRelease, type AppRelease } from '../lib/supabaseAppRelease';

export type AppUpdateInfo = AppRelease;

export type AppUpdateState = {
  update: AppUpdateInfo | null;
  /** true when the installed app is older than minVersionCode, so "Later" is hidden */
  required: boolean;
  dismiss: () => void;
};

const SNOOZE_KEY = 'rg_update_snooze';
const SNOOZE_MS = 24 * 60 * 60 * 1000;

const readSnooze = (): { code: number; until: number } | null => {
  try {
    const raw = localStorage.getItem(SNOOZE_KEY);
    return raw ? (JSON.parse(raw) as { code: number; until: number }) : null;
  } catch {
    return null;
  }
};

/** Android app only. Compares the installed build (versionCode) with the release published from the admin panel. */
export const useAppUpdate = (): AppUpdateState => {
  const [update, setUpdate] = useState<AppUpdateInfo | null>(null);
  const [required, setRequired] = useState(false);

  const check = useCallback(async () => {
    if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;
    try {
      const [info, latest] = await Promise.all([App.getInfo(), fetchLatestRelease()]);
      const installed = Number(info.build);
      if (!latest || !Number.isFinite(installed) || !latest.apkUrl) return;
      if (latest.versionCode <= installed) {
        setUpdate(null);
        setRequired(false);
        return;
      }
      const mustUpdate = latest.minVersionCode > installed;
      const snooze = readSnooze();
      const fromNotification = new URLSearchParams(window.location.search).get('app_update') === '1';
      if (!mustUpdate && !fromNotification && snooze && snooze.code === latest.versionCode && snooze.until > Date.now()) return;
      setRequired(mustUpdate);
      setUpdate(latest);
    } catch {
      /* offline: stay silent */
    }
  }, []);

  useEffect(() => {
    void check();
    let remove: (() => void) | null = null;
    let active = true;
    if (Capacitor.isNativePlatform()) {
      void App.addListener('appStateChange', ({ isActive }) => {
        if (isActive) void check();
      }).then((handle) => {
        if (active) remove = () => { void handle.remove(); };
        else void handle.remove();
      }).catch(() => {});
    }
    return () => {
      active = false;
      remove?.();
    };
  }, [check]);

  const dismiss = useCallback(() => {
    if (update) {
      try {
        localStorage.setItem(SNOOZE_KEY, JSON.stringify({ code: update.versionCode, until: Date.now() + SNOOZE_MS }));
      } catch { /* ignore */ }
    }
    setUpdate(null);
  }, [update]);

  return { update, required, dismiss };
};
```

## `src/hooks/useAuth.ts`

```typescript
import { useCallback, useEffect, useState } from 'react';
import type { UserProfile } from '../types';
import { supabase } from '../lib/supabase';
import { getMyProfile } from '../lib/supabaseCustomer';
import { readCachedSessionUser } from '../lib/cachedSession';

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
    const cached = JSON.parse(localStorage.getItem(ADMIN_VERIFICATION_KEY) || 'null') as { userId?: string; isAdmin?: boolean } | null;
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

export function useAuth() {
  const [currentUser, setCurrentUser] = useState<UserProfile>(guestUser);
  const [authStatus, setAuthStatus] = useState<AuthStatus>('AUTH_LOADING');
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);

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
    };

    const applySession = (user: { id: string; email?: string; user_metadata?: Record<string, unknown> }) => {
      const currentResolution = ++resolutionId;
      profileSyncId += 1;
      activeUserId = user.id;
      setCurrentUser({
        id: user.id,
        name: String(user.user_metadata?.full_name || 'Rider'),
        email: user.email || '',
        phone: String(user.user_metadata?.phone || ''),
        isGuest: false,
      });
      setAuthStatus('AUTHENTICATED');
      setIsAdmin(null);
      const cachedAdmin = readCachedAdminVerification(user.id);
      const adminPromise = cachedAdmin === null
        ? checkIsAdmin().then((admin) => {
          writeCachedAdminVerification(user.id, admin);
          return admin;
        })
        : Promise.resolve(cachedAdmin);
      void Promise.all([adminPromise, getMyProfile(user.id).catch(() => null)]).then(([admin, profile]) => {
        if (!active || resolutionId !== currentResolution || activeUserId !== user.id) return;
        setIsAdmin(admin);
        if (profile) {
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

    const refreshProfileFromAuthEvent = (user: { id: string; email?: string; user_metadata?: Record<string, unknown> }) => {
      const currentProfileSync = ++profileSyncId;
      void getMyProfile(user.id).catch(() => null).then((profile) => {
        if (!active || profileSyncId !== currentProfileSync || activeUserId !== user.id) return;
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

    const requestWelcomeEmail = (userId: string) => {
      const storageKey = `welcome-email-requested:${userId}`;
      try {
        if (sessionStorage.getItem(storageKey)) return;
        sessionStorage.setItem(storageKey, '1');
      } catch {
        // Session storage can be disabled; the server-side send ledger remains authoritative.
      }
      setTimeout(() => {
        if (!active || !supabase) return;
        void supabase.functions.invoke('send-order-confirmation', { body: { type: 'welcome' } })
          .then(({ error }) => {
            if (error) {
              try { sessionStorage.removeItem(storageKey); } catch { /* best effort */ }
              console.warn('Welcome email request failed');
            }
          })
          .catch(() => {
            try { sessionStorage.removeItem(storageKey); } catch { /* best effort */ }
            console.warn('Welcome email request failed');
          });
      }, 0);
    };

    if (!supabase) {
      clearSession();
      return () => { active = false; };
    }

    // Open instantly from the session Supabase already saved on this phone. Supabase still confirms it in the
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
          requestWelcomeEmail(session.user.id);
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
          applySession(session.user);
          requestWelcomeEmail(session.user.id);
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
        requestWelcomeEmail(data.session.user.id);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [checkIsAdmin]);

  return { currentUser, setCurrentUser, authStatus, setAuthStatus, isAdmin, setIsAdmin, checkIsAdmin };
}
```

## `src/lib/cachedSession.ts`

```typescript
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
```

## `src/lib/supabaseAppRelease.ts`

```typescript
import { supabase } from './supabase';

export type AppRelease = {
  versionCode: number;
  versionName: string;
  minVersionCode: number;
  apkUrl: string;
  title: string;
  notes: string[];
  updatedAt?: string;
};

type Row = {
  version_code: number;
  version_name: string;
  min_version_code: number;
  apk_url: string;
  title: string;
  notes: string[] | null;
  updated_at?: string;
};

const fromRow = (row: Row): AppRelease => ({
  versionCode: row.version_code,
  versionName: row.version_name,
  minVersionCode: row.min_version_code ?? 0,
  apkUrl: row.apk_url,
  title: row.title || 'New update available',
  notes: row.notes ?? [],
  updatedAt: row.updated_at,
});

export async function fetchLatestRelease(): Promise<AppRelease | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('app_releases')
    .select('version_code,version_name,min_version_code,apk_url,title,notes,updated_at')
    .eq('id', 'android')
    .maybeSingle();
  if (error || !data) return null;
  return fromRow(data as Row);
}

/** Admin only: uploads the APK to the public "app-releases" bucket and returns its public URL. */
export async function uploadApk(file: File, versionName: string): Promise<string> {
  if (!supabase) throw new Error('Supabase is not configured');
  if (!/\.apk$/i.test(file.name)) throw new Error('Please choose an .apk file');
  const safe = versionName.replace(/[^0-9A-Za-z._-]/g, '');
  if (!safe) throw new Error('Enter a version name first');
  const path = `Rofik_Godi_Center_${safe}.apk`;
  const { error } = await supabase.storage.from('app-releases').upload(path, file, {
    upsert: true,
    contentType: 'application/vnd.android.package-archive',
    cacheControl: '300',
  });
  if (error) throw new Error(error.message);
  return supabase.storage.from('app-releases').getPublicUrl(path).data.publicUrl;
}

/** Admin only: publishes (or replaces) the single Android release row. */
export async function publishRelease(release: Omit<AppRelease, 'updatedAt'>): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured');
  const { data: userData } = await supabase.auth.getUser();
  const { error } = await supabase.from('app_releases').upsert({
    id: 'android',
    version_code: release.versionCode,
    version_name: release.versionName,
    min_version_code: release.minVersionCode,
    apk_url: release.apkUrl,
    title: release.title,
    notes: release.notes,
    updated_at: new Date().toISOString(),
    updated_by: userData.user?.id ?? null,
  });
  if (error) throw new Error(error.message);
}

/**
 * Admin only: sends a push notification to every user. The Android app shows it with a "Download" button;
 * tapping it opens the app at /home?app_update=1, which starts the in-app download automatically.
 */
export async function announceRelease(release: { versionName: string; notes: string[] }): Promise<number> {
  if (!supabase) throw new Error('Supabase is not configured');
  const { data, error } = await supabase.rpc('admin_send_notification', {
    p_title: 'New app update available',
    p_body: release.notes[0] ? `Version ${release.versionName}: ${release.notes[0]}` : `Version ${release.versionName} is ready. Tap Download to update.`,
    p_kind: 'update',
    p_action_url: '/home?app_update=1',
    p_image_url: null,
    p_user_ids: null,
  });
  if (error) throw new Error(error.message);
  return Number(data || 0);
}
```

## `src/lib/swrCache.ts`

```typescript
import { useEffect, useRef, useState } from 'react';

const PREFIX = 'rofik-godi:swr:v1:';

const readCache = <T,>(key: string): T | null => {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as { data: T }).data : null;
  } catch {
    return null;
  }
};

const writeCache = <T,>(key: string, data: T) => {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify({ savedAt: Date.now(), data }));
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
  const [data, setData] = useState<T | null>(() => (key ? readCache<T>(key) : null));
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  useEffect(() => {
    if (!key) { setData(null); return; }
    setData(readCache<T>(key));
    let cancelled = false;
    setIsRefreshing(true);
    fetcherRef.current()
      .then((fresh) => { if (cancelled) return; setData(fresh); writeCache(key, fresh); setError(null); })
      .catch((reason: unknown) => { if (!cancelled) setError(reason instanceof Error ? reason : new Error('Could not refresh')); })
      .finally(() => { if (!cancelled) setIsRefreshing(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ...refreshOn]);

  return { data, isRefreshing, error, mutate: (next: T) => { setData(next); if (key) writeCache(key, next); } };
}
```

## `supabase/migrations/20261127180000_app_releases.sql`

```sql
-- Android app update announcements, managed from the admin panel.
create table if not exists public.app_releases (
  id text primary key default 'android' check (id = 'android'),
  version_code integer not null check (version_code > 0),
  version_name text not null,
  min_version_code integer not null default 0 check (min_version_code >= 0),
  apk_url text not null,
  title text not null default 'New update available',
  notes text[] not null default '{}',
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

alter table public.app_releases enable row level security;

drop policy if exists "app_releases_public_read" on public.app_releases;
create policy "app_releases_public_read" on public.app_releases
  for select to anon, authenticated using (true);

drop policy if exists "app_releases_admin_insert" on public.app_releases;
create policy "app_releases_admin_insert" on public.app_releases
  for insert to authenticated with check (public.is_admin());

drop policy if exists "app_releases_admin_update" on public.app_releases;
create policy "app_releases_admin_update" on public.app_releases
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "app_releases_admin_delete" on public.app_releases;
create policy "app_releases_admin_delete" on public.app_releases
  for delete to authenticated using (public.is_admin());

-- Public bucket that holds the APK files (Supabase free plan allows up to 50 MB per file).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('app-releases', 'app-releases', true, 52428800, null)
on conflict (id) do update set public = true, file_size_limit = 52428800, allowed_mime_types = null;

drop policy if exists "app_releases_bucket_public_read" on storage.objects;
create policy "app_releases_bucket_public_read" on storage.objects
  for select to anon, authenticated using (bucket_id = 'app-releases');

drop policy if exists "app_releases_bucket_admin_insert" on storage.objects;
create policy "app_releases_bucket_admin_insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'app-releases' and public.is_admin());

drop policy if exists "app_releases_bucket_admin_update" on storage.objects;
create policy "app_releases_bucket_admin_update" on storage.objects
  for update to authenticated using (bucket_id = 'app-releases' and public.is_admin())
  with check (bucket_id = 'app-releases' and public.is_admin());

drop policy if exists "app_releases_bucket_admin_delete" on storage.objects;
create policy "app_releases_bucket_admin_delete" on storage.objects
  for delete to authenticated using (bucket_id = 'app-releases' and public.is_admin());
```
