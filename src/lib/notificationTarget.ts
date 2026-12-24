import { sanitizeUrl } from './security';

const SITE_ORIGIN = 'https://rofikgodicenter.pages.dev';
const ORDER_NUMBER_PATTERN = /\bRGC-[A-Z0-9]{8,32}\b/i;
const CUSTOMER_ORDER_PATH = /^\/(?:my|my-orders?|myorder)(?:\/|$)/i;
const ORDER_SLUG_PATH = /^\/(?:my-orders|myorder|my-order)\/order\/([0-9a-f]{32})$/i;

function hasUnsafeUrlCharacters(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f || code === 0x5c) return true;
  }
  return false;
}

/** Resolve a stored notification action to a safe in-app route. */
export function getNotificationTargetPath(
  actionUrl: unknown,
  siteOrigin = SITE_ORIGIN,
  context: { kind?: unknown; notificationId?: unknown; orderSlug?: unknown } = {},
): string {
  const notificationId =
    typeof context.notificationId === 'string' && /^[0-9a-f-]{36}$/i.test(context.notificationId)
      ? context.notificationId
      : null;
  const isOrderNotification =
    typeof context.kind === 'string' && context.kind.toLowerCase() === 'order';
  const payloadOrderSlug = typeof context.orderSlug === 'string' && /^[0-9a-f]{32}$/i.test(context.orderSlug.trim())
    ? context.orderSlug.trim().toLowerCase()
    : null;
  const payloadOrderPath = payloadOrderSlug ? `/my-order/order/${payloadOrderSlug}` : null;
  const notificationFallback =
    isOrderNotification && notificationId
      ? `/notifications?notification=${encodeURIComponent(notificationId)}`
      : '/notifications';
  if (typeof actionUrl !== 'string' || !actionUrl.trim()) return payloadOrderPath || notificationFallback;
  const trimmed = actionUrl.trim();
  if (trimmed.length > 2048 || hasUnsafeUrlCharacters(trimmed)) return '/notifications';

  try {
    const target = new URL(trimmed, siteOrigin);
    if (target.origin !== siteOrigin) return '/notifications';

    const path = target.pathname;
    // Admin deep links route inside the admin workspace; never rewrite them
    // into the customer order flow.
    if (/^\/admin(?:\/|$)/i.test(path)) return `${path}${target.search}${target.hash}`;
    if (isOrderNotification && payloadOrderPath && !ORDER_SLUG_PATH.test(path)) return payloadOrderPath;
    if (isOrderNotification && notificationId && /^\/(?:profile|account)\/?$/i.test(path)) {
      return notificationFallback;
    }
    const isCustomerOrderPath = CUSTOMER_ORDER_PATH.test(path);
    if (isCustomerOrderPath) {
      const orderNumber =
        target.searchParams.get('order')?.match(ORDER_NUMBER_PATTERN)?.[0] ||
        path.match(ORDER_NUMBER_PATTERN)?.[0];
      if (orderNumber)
        return `/notifications?order=${encodeURIComponent(orderNumber.toUpperCase())}`;
      // A valid opaque order link opens the order detail directly. Never downgrade
      // it to the inbox hop: that recovery depends on the notification still being
      // listed and the order still resolving, so a miss strands the customer on
      // the orders list instead of the detail page.
      if (ORDER_SLUG_PATH.test(path)) return `${path}${target.search}${target.hash}`;
      if (isOrderNotification && notificationId) return notificationFallback;
      return notificationFallback;
    }

    return `${path}${target.search}${target.hash}`;
  } catch {
    return '/notifications';
  }
}

/** Return a validated external https URL when a notification targets an outside website. */
export function getSafeExternalNotificationUrl(
  actionUrl: unknown,
  siteOrigin = SITE_ORIGIN,
): string | null {
  const sanitized = sanitizeUrl(actionUrl, { allowRelative: false, allowHttpLocalhost: false });
  if (!sanitized) return null;
  try {
    const parsed = new URL(sanitized);
    if (parsed.protocol !== 'https:' || !parsed.hostname) return null;
    if (parsed.origin === siteOrigin) return null;
    return parsed.href;
  } catch {
    return null;
  }
}
