import type { Product } from '../types';
import { safeJsonParse, sanitizeUrl } from './security';
import { clearServiceWorkerCatalogCache } from './swCatalogSync';

const PUBLIC_CATALOG_KEY = 'rofik-godi:public-catalog:v2';
export const CATALOG_CHANGED_EVENT = 'rofik-godi:catalog-changed';
export const notifyCatalogChanged = () => {
  clearServiceWorkerCatalogCache();
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CATALOG_CHANGED_EVENT));
};
export const CUSTOMER_NOTIFICATIONS_UPDATED_EVENT = 'rofik-godi:customer-notifications-updated';
export const CUSTOMER_ORDERS_UPDATED_EVENT = 'rofik-godi:customer-orders-updated';
export const notifyCustomerNotificationsUpdated = (userId?: string) => {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(CUSTOMER_NOTIFICATIONS_UPDATED_EVENT, { detail: { userId } }));
  } catch {
    // Listeners still sync via Realtime and focus events when CustomEvent is unavailable.
  }
};
export const notifyCustomerOrdersUpdated = (userId?: string) => {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(CUSTOMER_ORDERS_UPDATED_EVENT, { detail: { userId } }));
  } catch {
    // Listeners still sync via focus and polling when CustomEvent is unavailable.
  }
};
const NOTIFICATION_CACHE_VERSION = 1;
const NOTIFICATION_LIMIT = 50;

export type CachedCustomerNotification = {
  id: string;
  kind: string;
  title: string;
  body: string;
  action_url: string | null;
  image_url?: string | null;
  read_at: string | null;
  created_at: string;
  expires_at?: string | null;
};

const notificationListKey = (userId: string) => `rofik-godi:user:${userId}:notifications:v${NOTIFICATION_CACHE_VERSION}`;
const notificationCountKey = (userId: string) => `rofik-godi:user:${userId}:notification-count:v${NOTIFICATION_CACHE_VERSION}`;

export function readPublicCatalogCache(): Product[] | null {
  try {
    const raw = localStorage.getItem(PUBLIC_CATALOG_KEY);
    if (!raw) return null;
    const parsed = safeJsonParse<{ products?: unknown }>(raw, 2_000_000);
    if (parsed === null || typeof parsed !== 'object' || !Array.isArray(parsed.products)) return null;
    const products = parsed.products.filter((item): item is Product =>
      item !== null && typeof item === 'object' &&
      'id' in item && typeof item.id === 'string' &&
      'title' in item && typeof item.title === 'string' &&
      'slug' in item && typeof item.slug === 'string',
    );
    return products;
  } catch {
    return null;
  }
}

export function writePublicCatalogCache(products: Product[]) {
  try {
    localStorage.setItem(PUBLIC_CATALOG_KEY, JSON.stringify({ version: 2, savedAt: Date.now(), products }));
  } catch {
    // The live catalog remains available when browser storage is full or disabled.
  }
}

export function readCustomerNotificationCache(userId: string): CachedCustomerNotification[] {
  try {
    const raw = localStorage.getItem(notificationListKey(userId));
    if (!raw) return [];
    const parsed = safeJsonParse<unknown>(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is CachedCustomerNotification => {
        if (item === null || typeof item !== 'object') return false;
        const row = item as Record<string, unknown>;
        if (typeof row.id !== 'string' || typeof row.kind !== 'string' || typeof row.title !== 'string' ||
            typeof row.body !== 'string' || typeof row.created_at !== 'string') return false;
        return true;
      })
      .slice(0, NOTIFICATION_LIMIT)
      .map((item) => ({
        ...item,
        action_url: sanitizeUrl(item.action_url, { allowRelative: true }),
        image_url: sanitizeUrl(item.image_url, { allowRelative: true }),
      }));
  } catch {
    return [];
  }
}

export function writeCustomerNotificationCache(userId: string, notifications: CachedCustomerNotification[]) {
  try {
    const safeRows = notifications.slice(0, NOTIFICATION_LIMIT).map((item) => ({
      id: item.id,
      kind: item.kind,
      title: item.title,
      body: item.body,
      action_url: sanitizeUrl(item.action_url, { allowRelative: true }),
      image_url: sanitizeUrl(item.image_url, { allowRelative: true }),
      read_at: item.read_at || null,
      created_at: item.created_at,
      expires_at: item.expires_at || null,
    }));
    localStorage.setItem(notificationListKey(userId), JSON.stringify(safeRows));
  } catch {
    // Realtime and server data remain authoritative when local storage is unavailable.
  }
}

export function readCustomerNotificationCountCache(userId: string): number | null {
  try {
    const raw = localStorage.getItem(notificationCountKey(userId));
    if (raw === null) return null;
    const value = Number(raw);
    return Number.isInteger(value) && value >= 0 ? value : null;
  } catch {
    return null;
  }
}

export function writeCustomerNotificationCountCache(userId: string, count: number) {
  try {
    localStorage.setItem(notificationCountKey(userId), String(Math.max(0, Math.floor(count))));
  } catch {
    // The unread badge will be recalculated from Supabase on the next load.
  }
}

export function clearCustomerNotificationCache(userId: string) {
  try {
    localStorage.removeItem(notificationListKey(userId));
    localStorage.removeItem(notificationCountKey(userId));
  } catch {
    // Sign-out should continue even if browser storage cannot be cleared.
  }
}
