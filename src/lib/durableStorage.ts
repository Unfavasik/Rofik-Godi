import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';

/**
 * Durable storage for the Supabase auth session.
 *
 * Android WebView localStorage is evicted far more often than a normal
 * browser's (app killed in recents, storage pressure, WebView data cleanup),
 * which signed users out of the APK every few days. Every write is mirrored
 * into native SharedPreferences via @capacitor/preferences, and reads fall
 * back to it when localStorage has lost the entry, so the session survives
 * WebView storage eviction. Existing sessions keep working: the first read
 * that recovers a key from Preferences re-seeds localStorage with it.
 */

const memoryFallback = new Map<string, string>();

const readLocalStorage = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return memoryFallback.get(key) ?? null;
  }
};

export const durableAuthStorage = {
  async getItem(key: string): Promise<string | null> {
    const local = readLocalStorage(key);
    if (local !== null) return local;
    try {
      const { value } = await Preferences.get({ key });
      if (value === null) return memoryFallback.get(key) ?? null;
      // Re-seed localStorage so synchronous readers (session cache) see it too.
      try { localStorage.setItem(key, value); } catch { /* eviction may persist; Preferences still has it */ }
      return value;
    } catch {
      return memoryFallback.get(key) ?? null;
    }
  },
  async setItem(key: string, value: string): Promise<void> {
    memoryFallback.set(key, value);
    try { localStorage.setItem(key, value); } catch { /* keep going; Preferences is the durable copy */ }
    if (Capacitor.isNativePlatform()) {
      try { await Preferences.set({ key, value }); } catch { /* memory + localStorage still hold it */ }
    }
  },
  async removeItem(key: string): Promise<void> {
    memoryFallback.delete(key);
    try { localStorage.removeItem(key); } catch { /* best effort */ }
    try { await Preferences.remove({ key }); } catch { /* best effort */ }
  },
};
