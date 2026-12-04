import { useCallback, useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { fetchLatestRelease, type AppRelease } from '../lib/supabaseAppRelease';
import {
  APP_UPDATE_CHANGED_EVENT,
  getRgUpdater,
  readAppUpdateSnooze,
  writeAppUpdateSnooze,
} from '../lib/appUpdateState';

export type WebApkReleaseState = {
  /** Latest published Android release, or null when inside the APK, snoozed, or nothing published. */
  release: AppRelease | null;
  dismiss: () => void;
};

const isInsideApk = (): boolean => {
  if (typeof window === 'undefined') return false;
  if (getRgUpdater()) return true;
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
};

const readActiveSnoozeCode = (): number | null => {
  if (typeof window === 'undefined') return null;
  const snooze = readAppUpdateSnooze(window.localStorage);
  return snooze && snooze.until > Date.now() ? snooze.code : null;
};

/**
 * Website-side companion to useAppUpdate: surfaces the latest APK release
 * published from the admin panel to browser visitors. Never runs inside the
 * Android app — there the native in-app updater owns the update flow.
 */
export const useWebApkRelease = (): WebApkReleaseState => {
  const [release, setRelease] = useState<AppRelease | null>(null);
  const [snoozedCode, setSnoozedCode] = useState<number | null>(() => readActiveSnoozeCode());
  const [inApk] = useState(() => isInsideApk());

  useEffect(() => {
    if (inApk) return;
    let active = true;
    fetchLatestRelease()
      .then((latest) => {
        if (active) setRelease(latest ?? null);
      })
      .catch(() => {
        /* offline: stay silent */
      });

    const syncSnooze = () => setSnoozedCode(readActiveSnoozeCode());
    window.addEventListener(APP_UPDATE_CHANGED_EVENT, syncSnooze);
    return () => {
      active = false;
      window.removeEventListener(APP_UPDATE_CHANGED_EVENT, syncSnooze);
    };
  }, [inApk]);

  const dismiss = useCallback(() => {
    if (!release) return;
    writeAppUpdateSnooze(window.localStorage, release.versionCode);
    setSnoozedCode(release.versionCode);
  }, [release]);

  const snoozed = Boolean(release && snoozedCode === release.versionCode);
  return { release: !inApk && release && !snoozed ? release : null, dismiss };
};
