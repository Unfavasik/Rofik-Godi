import { Capacitor } from '@capacitor/core';
import { supabase } from './supabase';
import { clearCustomerNotificationCache } from './localCache';
import { clearSwrCache } from './swrCache';
import { clearServiceWorkerCatalogCache } from './swCatalogSync';

type LocalSignOut = (options: { scope: 'local' }) => Promise<{ error: unknown | null }>;

/** Signs out this browser session only; never revokes the user's other devices. */
export async function signOutCurrentDevice(signOut: LocalSignOut | null): Promise<boolean> {
  if (!signOut) return true;

  if (supabase) {
    try {
      const { data } = await supabase.auth.getSession();
      const userId = data.session?.user.id;
      if (userId) {
        clearCustomerNotificationCache(userId);
        localStorage.removeItem(`work-app:${userId}:preferences:v1`);
        localStorage.removeItem(`rofik-godi:price-drop-alerts:${userId}:v1`);
      }
      const token = userId && Capacitor.isNativePlatform() ? localStorage.getItem(`rofik-godi-push-token:${userId}`) : null;
      if (userId && token && Capacitor.isNativePlatform()) {
        await Promise.race([
          supabase.from('push_devices').delete().eq('user_id', userId).eq('token', token),
          new Promise((resolve) => setTimeout(resolve, 2500)),
        ]);
        localStorage.removeItem(`rofik-godi-push-token:${userId}`);
      }
    } catch {
      // Sign-out should still work if the device is offline; stale FCM tokens are pruned by FCM errors.
    }
  }

  try {
    localStorage.removeItem('rofik-godi:admin-verification:v1');
    localStorage.removeItem('rofik-godi-auth-log');
  } catch {
    // Storage clearing is best-effort.
  }

  clearSwrCache();
  void clearServiceWorkerCatalogCache();

  try {
    const { error } = await signOut({ scope: 'local' });
    return error === null;
  } catch {
    return false;
  }
}
