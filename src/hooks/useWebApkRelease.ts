import { useCallback, useEffect, useState } from 'react';
import { fetchLatestRelease, type AppRelease } from '../lib/supabaseAppRelease';
import {
  APP_UPDATE_CHANGED_EVENT,
  readAppUpdateSnooze,
  writeAppUpdateSnooze,
} from '../lib/appUpdateState';
import {
  hasRecentAndroidActivity,
  isInsideAndroidApk,
  shouldShowWebApkRelease,
} from '../lib/webApkVisibility';

export type WebApkReleaseState = {
  /** Latest published Android release, or null when inside the APK, snoozed, already active in APK, or unpublished. */
  release: AppRelease | null;
  dismiss: () => void;
};

const readActiveSnoozeCode = (): number | null => {
  if (typeof window === 'undefined') return null;
  const snooze = readAppUpdateSnooze(window.localStorage);
  return snooze && snooze.until > Date.now() ? snooze.code : null;
};

/**
 * Website-side companion to useAppUpdate: surfaces the latest APK release
 * published from the admin panel to browser visitors. It stays hidden inside
 * the Android app and for an account that recently used the APK — there the
 * native in-app updater already owns the update flow.
 */
export const useWebApkRelease = (userId: string, isGuest: boolean): WebApkReleaseState => {
  const [release, setRelease] = useState<AppRelease | null>(null);
  const [snoozedCode, setSnoozedCode] = useState<number | null>(() => readActiveSnoozeCode());
  const [inApk] = useState(() => isInsideAndroidApk());
  const [hasApkActivity, setHasApkActivity] = useState(false);

  useEffect(() => {
    if (inApk) return;
    let active = true;
    setHasApkActivity(false);
    void Promise.all([
      fetchLatestRelease(),
      !isGuest && userId ? hasRecentAndroidActivity(userId) : Promise.resolve(false),
    ])
      .then(([latest, recentAndroidActivity]) => {
        if (!active) return;
        setRelease(latest ?? null);
        setHasApkActivity(recentAndroidActivity);
      })
      .catch(() => {
        /* offline: stay silent and fail open for account activity */
      });

    const syncSnooze = () => setSnoozedCode(readActiveSnoozeCode());
    window.addEventListener(APP_UPDATE_CHANGED_EVENT, syncSnooze);
    return () => {
      active = false;
      window.removeEventListener(APP_UPDATE_CHANGED_EVENT, syncSnooze);
    };
  }, [inApk, isGuest, userId]);

  const dismiss = useCallback(() => {
    if (!release) return;
    writeAppUpdateSnooze(window.localStorage, release.versionCode);
    setSnoozedCode(release.versionCode);
  }, [release]);

  const snoozed = Boolean(release && snoozedCode === release.versionCode);
  const visible = shouldShowWebApkRelease({
    isInsideApk: inApk,
    isGuest,
    hasRecentAndroidActivity: hasApkActivity,
  });
  return { release: visible && release && !snoozed ? release : null, dismiss };
};
