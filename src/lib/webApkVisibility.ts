import { Capacitor } from '@capacitor/core';
import { supabase } from './supabase';

/** A recently active Android APK session is represented by the user's own push device row. */
export const ANDROID_ACTIVITY_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

export type WebApkVisibilityInput = {
  isInsideApk: boolean;
  isGuest: boolean;
  hasRecentAndroidActivity: boolean;
};

export const shouldShowWebApkRelease = ({
  isInsideApk,
  isGuest,
  hasRecentAndroidActivity,
}: WebApkVisibilityInput): boolean => {
  if (isInsideApk) return false;
  if (isGuest) return true;
  return !hasRecentAndroidActivity;
};

export const isInsideAndroidApk = (): boolean => {
  if (typeof window !== 'undefined' && (window as Window & { RGUpdater?: unknown }).RGUpdater) return true;
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
};

/**
 * Checks only the currently authenticated user's own Android device rows. RLS on
 * push_devices prevents this query from seeing another account's devices; a
 * failed/offline check fails open so the download card is not accidentally hidden.
 */
export const hasRecentAndroidActivity = async (userId: string, now = Date.now()): Promise<boolean> => {
  if (!supabase || !userId) return false;
  try {
    const cutoff = new Date(now - ANDROID_ACTIVITY_WINDOW_MS).toISOString();
    const { data, error } = await supabase
      .from('push_devices')
      .select('id')
      .eq('user_id', userId)
      .eq('platform', 'android')
      .gte('last_seen_at', cutoff)
      .limit(1);
    return !error && Array.isArray(data) && data.length > 0;
  } catch {
    return false;
  }
};
