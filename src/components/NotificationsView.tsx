import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BellOff,
  CheckCheck,
  ChevronRight,
  ExternalLink,
  MessageCircle,
  Package,
  RotateCcw,
  Settings,
  ShieldAlert,
  Star,
  Tag,
  Trash2,
  Truck,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  deleteMyNotification,
  deleteMyNotifications,
  listMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  markNotificationsRead,
} from '../lib/supabaseCustomer';
import { getNotificationOrderNumber } from '../lib/orderPresentation';
import { listMyOrders } from '../lib/supabaseOrders';
import type { CustomerOrderRecord, Product } from '../types';
import { OrderNotificationDetails } from './OrderNotificationDetails';
import { CouponDetailsView } from './CouponDetailsView';
import { loadCustomerCouponOffers, type CustomerCouponOffer } from '../lib/supabaseCoupons';
import { getCouponOfferForNotification, isCouponNotification } from '../lib/couponDisplay';
import { NewProductNotificationDetails } from './NewProductNotificationDetails';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';
import { SupportNotificationDetails } from './SupportNotificationDetails';
import { subscribePullToRefresh } from '../lib/pullToRefresh';
import {
  getCustomerNotificationCategory,
  getNotificationRowSurfaceClass,
  getSupportRequestIdFromNotification,
  isSupportNotification,
  matchesCustomerNotificationFilter,
  type CustomerNotificationFilter,
} from '../lib/notificationCategory';
import {
  isNotificationEnabledByPreferences,
  readCustomerAppPreferences,
  saveCustomerAppPreferences,
  type CustomerNotificationPreferences,
} from '../lib/customerPreferences';
import { sanitizeUrl } from '../lib/security';
import {
  CUSTOMER_NOTIFICATIONS_UPDATED_EVENT,
  readCustomerNotificationCache,
  writeCustomerNotificationCache,
  type CachedCustomerNotification,
} from '../lib/localCache';
import { getNotificationTargetPath, getSafeExternalNotificationUrl } from '../lib/notificationTarget';
import {
  groupCustomerNotifications,
  NOTIFICATION_GROUP_REPLY_PREVIEW_LIMIT,
  type GroupedNotificationItem,
} from '../lib/notificationGrouping';

type NotificationItem = CachedCustomerNotification & {
  orderNumber?: string | null;
  orderRecord?: CustomerOrderRecord | null;
};

type GroupedNotificationRow = GroupedNotificationItem<NotificationItem>;

const readCachedNotificationItems = (userId: string): NotificationItem[] =>
  readCustomerNotificationCache(userId).map((item) => ({
    ...item,
    orderNumber: getNotificationOrderNumber(`${item.title} ${item.body} ${item.action_url || ''}`),
    orderRecord: null,
  }));

type NotificationFilter = CustomerNotificationFilter;
type NotificationPointerGesture = {
  notificationId: string;
  pointerId: number;
  startX: number;
  startY: number;
  timerId: number | null;
  revealed: boolean;
};

const timeAgo = (value: string) => {
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return '';
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60_000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
};

const dayKeyFormatter = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: 'Asia/Kolkata',
});

const getNotificationDayGroup = (value: string): 'Today' | 'Earlier' => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Earlier';
  return dayKeyFormatter.format(date) === dayKeyFormatter.format(new Date()) ? 'Today' : 'Earlier';
};

const iconFor = (item: NotificationItem) => {
  if (isSupportNotification(item)) return <MessageCircle className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />;
  const value = item.kind.toLowerCase();
  if (value.includes('security')) return <ShieldAlert className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />;
  if (value.includes('order') || value.includes('pickup')) return <Truck className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />;
  if (value.includes('offer') || value.includes('promo') || value.includes('coupon')) return <Tag className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />;
  if (value.includes('review')) return <Star className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />;
  if (value.includes('arrival') || value.includes('product')) return <Package className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />;
  return <Bell className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />;
};

const toneFor = (item: NotificationItem) => {
  if (isSupportNotification(item)) return 'bg-[#5856D6] text-white';
  const value = item.kind.toLowerCase();
  if (value.includes('security')) return 'bg-[#FF3B30] text-white';
  if (value.includes('order') || value.includes('pickup')) return 'bg-[#007AFF] text-white';
  if (value.includes('offer') || value.includes('promo') || value.includes('coupon')) return 'bg-[#AF52DE] text-white';
  if (value.includes('review')) return 'bg-[#FF9500] text-white';
  if (value.includes('arrival') || value.includes('product')) return 'bg-[#30B0C7] text-white';
  return 'bg-[#8E8E93] text-white';
};

export function NotificationsView({
  userId,
  isGuest,
  onBack,
  onNotificationsChanged,
  onOpenShop,
  onOpenProduct,
  products = [],
  onOpenMyOrders,
  onOpenSupportRequest,
  onOpenContactSupport,
  onOpenActionUrl,
  onBuyAgain,
  settingsRouteOpen = false,
  onOpenSettingsRoute,
  onCloseSettingsRoute,
}: {
  userId: string;
  isGuest: boolean;
  onBack: () => void;
  onNotificationsChanged?: () => void;
  settingsRouteOpen?: boolean;
  onOpenSettingsRoute?: () => void;
  onCloseSettingsRoute?: () => void;
  onOpenShop?: () => void;
  onOpenProduct?: (product: Product) => void;
  products?: Product[];
  onOpenMyOrders?: (orderSlug?: string) => void;
  onOpenSupportRequest?: (requestId: string) => void;
  onOpenContactSupport?: () => void;
  onOpenActionUrl?: (path: string) => void;
  onBuyAgain?: (order: CustomerOrderRecord) => Promise<{ error?: string }>;
}) {
  const [filter, setFilter] = useState<NotificationFilter>('All');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [markingAllRead, setMarkingAllRead] = useState(false);
  const [autoBuyAgain] = useState(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('buyAgain') === '1');
  const [selectedNotification, setSelectedNotification] = useState<GroupedNotificationRow | null>(null);
  const [couponOffer, setCouponOffer] = useState<CustomerCouponOffer | null>(null);
  const [couponDetailsLoading, setCouponDetailsLoading] = useState(false);
  const [couponDetailsError, setCouponDetailsError] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [notificationPreferences, setNotificationPreferences] = useState(() => readCustomerAppPreferences(userId).notifications);
  const [items, setItems] = useState<NotificationItem[]>(() => (isGuest ? [] : readCachedNotificationItems(userId)));
  const [itemsOwnerId, setItemsOwnerId] = useState(userId);
  const [loading, setLoading] = useState(() => !isGuest && readCustomerNotificationCache(userId).length === 0);
  const [orderLookupReady, setOrderLookupReady] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [revealedDeleteId, setRevealedDeleteId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const liveNotificationIdsRef = useRef(new Set<string>());
  const pointerGestureRef = useRef<NotificationPointerGesture | null>(null);
  const suppressRowClickRef = useRef(false);
  const handledOrderDeepLinkRef = useRef('');

  useEffect(() => {
    setSelectedNotification(null);
    setFilter('All');
    setUnreadOnly(false);
    setRevealedDeleteId(null);
    setNotificationPreferences(readCustomerAppPreferences(userId).notifications);
    const gesture = pointerGestureRef.current;
    if (gesture?.timerId !== null && gesture?.timerId !== undefined) window.clearTimeout(gesture.timerId);
    pointerGestureRef.current = null;
    suppressRowClickRef.current = false;
  }, [userId, isGuest]);

  useEffect(() => () => {
    const gesture = pointerGestureRef.current;
    if (gesture?.timerId !== null && gesture?.timerId !== undefined) window.clearTimeout(gesture.timerId);
  }, []);

  useEffect(() => {
    let active = true;
    setOrderLookupReady(isGuest || !userId);
    if (isGuest || !userId) {
      setItems([]);
      setItemsOwnerId(userId);
      setLoadError('');
      setLoading(false);
      setOrderLookupReady(true);
      return () => { active = false; };
    }
    setOrderLookupReady(false);
    liveNotificationIdsRef.current.clear();
    const cachedRows = readCachedNotificationItems(userId);
    setItemsOwnerId(userId);
    setItems(cachedRows);
    setLoadError('');
    setLoading(cachedRows.length === 0);
    const timeoutId = window.setTimeout(() => {
      if (!active) return;
      if (cachedRows.length === 0) {
        setLoadError('The request is taking too long. Check your connection and try again.');
        setLoading(false);
      }
      setOrderLookupReady(true);
    }, 15000);
    const fetchNotifications = () =>
      Promise.all([listMyNotifications(userId), listMyOrders(userId)]).then(([rows, orders]) => {
        if (!active) return;
        window.clearTimeout(timeoutId);
        const ordersByNumber = new Map(orders.map((order) => [order.order_number.toUpperCase(), order]));
        const enrichedRows = (rows as NotificationItem[]).map((item) => {
          const orderNumber = getNotificationOrderNumber(`${item.title} ${item.body} ${item.action_url || ''}`);
          const orderRecord = orderNumber ? ordersByNumber.get(orderNumber.toUpperCase()) || null : null;
          const firstProductImage = orderRecord?.order_items.find((orderItem) => orderItem.image_url)?.image_url;
          return {
            ...item,
            orderNumber,
            orderRecord,
            action_url: sanitizeUrl(item.action_url, { allowRelative: true }),
            image_url:
              sanitizeUrl(item.image_url, { allowRelative: true }) ||
              sanitizeUrl(firstProductImage, { allowRelative: true }) ||
              null,
          };
        });
        setItems((current) => {
          const byId = new Map<string, NotificationItem>(enrichedRows.map((item) => [item.id, item] as const));
          for (const item of current) {
            if (liveNotificationIdsRef.current.has(item.id) && !byId.has(item.id)) byId.set(item.id, item);
          }
          return [...byId.values()].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 50);
        });
      }).catch((error) => {
        window.clearTimeout(timeoutId);
        if (active && cachedRows.length === 0) setLoadError(error instanceof Error ? error.message : 'Your notifications could not be loaded.');
      }).finally(() => {
        window.clearTimeout(timeoutId);
        if (active) {
          setLoading(false);
          setOrderLookupReady(true);
        }
      });
    void fetchNotifications();
    const unsubscribePtr = subscribePullToRefresh(fetchNotifications);
    return () => {
      active = false;
      window.clearTimeout(timeoutId);
      unsubscribePtr();
    };
  }, [userId, isGuest, loadAttempt]);

  useEffect(() => {
    if (isGuest || !userId || !supabase) return;
    const notificationClient = supabase;
    const channel = notificationClient
      .channel(`notifications-view-${userId}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'notifications',
        filter: `user_id=eq.${userId}`,
      }, (payload) => {
        const row = payload.new as CachedCustomerNotification;
        if (!row?.id || typeof row.title !== 'string' || typeof row.body !== 'string' || typeof row.created_at !== 'string') return;
        liveNotificationIdsRef.current.add(row.id);
        const orderNumber = getNotificationOrderNumber(`${row.title} ${row.body} ${row.action_url || ''}`);
        const incoming: NotificationItem = {
          ...row,
          action_url: sanitizeUrl(row.action_url, { allowRelative: true }),
          image_url: sanitizeUrl(row.image_url, { allowRelative: true }),
          orderNumber,
          orderRecord: null,
        };
        setItems((current) => {
          if (current.some((item) => item.id === incoming.id)) return current;
          return [incoming, ...current].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 50);
        });
      })
      .subscribe();
    const syncWhenVisible = () => {
      if (document.visibilityState === 'visible') setLoadAttempt((attempt) => attempt + 1);
    };
    const syncOnEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ userId?: string }>).detail;
      if (detail?.userId && detail.userId !== userId) return;
      setLoadAttempt((attempt) => attempt + 1);
    };
    window.addEventListener('focus', syncWhenVisible);
    document.addEventListener('visibilitychange', syncWhenVisible);
    window.addEventListener(CUSTOMER_NOTIFICATIONS_UPDATED_EVENT, syncOnEvent);
    return () => {
      window.removeEventListener('focus', syncWhenVisible);
      document.removeEventListener('visibilitychange', syncWhenVisible);
      window.removeEventListener(CUSTOMER_NOTIFICATIONS_UPDATED_EVENT, syncOnEvent);
      void notificationClient.removeChannel(channel);
    };
  }, [userId, isGuest]);

  useEffect(() => {
    if (isGuest || !userId || itemsOwnerId !== userId) return;
    writeCustomerNotificationCache(userId, items);
  }, [items, itemsOwnerId, isGuest, userId]);

  useEffect(() => {
    let active = true;
    if (!selectedNotification || !isCouponNotification(selectedNotification)) {
      setCouponOffer(null);
      setCouponDetailsError('');
      setCouponDetailsLoading(false);
      return () => { active = false; };
    }
    const cachedOffers = readSwrCache<CustomerCouponOffer[]>('public:customer-coupons');
    const cachedMatch = cachedOffers ? getCouponOfferForNotification(selectedNotification, cachedOffers) : null;
    if (cachedOffers !== undefined) {
      setCouponOffer(cachedMatch);
      setCouponDetailsLoading(false);
    } else {
      setCouponOffer(null);
      setCouponDetailsLoading(true);
    }
    setCouponDetailsError('');
    const fetchCouponDetails = () =>
      loadCustomerCouponOffers().then(({ data, error }) => {
        if (!active) return;
        if (!error) writeSwrCache('public:customer-coupons', data);
        const matchedOffer = getCouponOfferForNotification(selectedNotification, data);
        setCouponOffer(matchedOffer);
        setCouponDetailsError(error || (matchedOffer ? '' : 'This coupon is no longer active or its details are unavailable.'));
      }).catch(() => {
        if (active && cachedOffers === undefined) setCouponDetailsError('Coupon details could not be loaded. Please try again.');
      }).finally(() => {
        if (active) setCouponDetailsLoading(false);
      });
    void fetchCouponDetails();
    const unsubscribePtr = subscribePullToRefresh(fetchCouponDetails);
    return () => {
      active = false;
      unsubscribePtr();
    };
  }, [selectedNotification]);

  const enabledItems = useMemo(
    () => items.filter((item) => isNotificationEnabledByPreferences(notificationPreferences, item)),
    [items, notificationPreferences],
  );
  const groupedEnabledItems = useMemo(
    () => groupCustomerNotifications(enabledItems, NOTIFICATION_GROUP_REPLY_PREVIEW_LIMIT),
    [enabledItems],
  );
  const categoryItems = useMemo(
    () => groupedEnabledItems.filter((item) => matchesCustomerNotificationFilter(item, filter)),
    [groupedEnabledItems, filter],
  );
  const visible = useMemo(
    () => (unreadOnly ? categoryItems.filter((item) => item.unreadCount > 0) : categoryItems),
    [categoryItems, unreadOnly],
  );
  const groupedNotifications = useMemo(() => {
    const today: GroupedNotificationRow[] = [];
    const earlier: GroupedNotificationRow[] = [];
    for (const item of visible) {
      if (getNotificationDayGroup(item.created_at) === 'Today') {
        today.push(item);
      } else {
        earlier.push(item);
      }
    }
    return [
      { label: 'Today' as const, items: today },
      { label: 'Earlier' as const, items: earlier },
    ].filter((group) => group.items.length > 0);
  }, [visible]);

  const announcedProduct = useMemo(() => {
    if (!selectedNotification) return null;
    const kind = selectedNotification.kind.toLowerCase();
    const isProductArrival = kind.includes('product') || kind.includes('arrival') || /\/product\//i.test(selectedNotification.action_url || '');
    if (!isProductArrival) return null;
    const actionPath = selectedNotification.action_url || '';
    let slug = '';
    try { slug = new URL(actionPath, window.location.origin).pathname.split('/').filter(Boolean).at(-1) || ''; } catch { /* Ignore malformed action URLs. */ }
    const byLink = products.find((product) => product.slug === slug || product.id === slug);
    if (byLink) return byLink;
    const announcementText = `${selectedNotification.title} ${selectedNotification.body}`.toLowerCase();
    return products.find((product) => announcementText.includes(product.title.toLowerCase())) || null;
  }, [selectedNotification, products]);

  const counts = useMemo(() => ({
    All: groupedEnabledItems.length,
    Orders: groupedEnabledItems.filter((item) => getCustomerNotificationCategory(item) === 'Orders').length,
    Offers: groupedEnabledItems.filter((item) => getCustomerNotificationCategory(item) === 'Offers').length,
    Support: groupedEnabledItems.filter((item) => getCustomerNotificationCategory(item) === 'Support').length,
    System: groupedEnabledItems.filter((item) => getCustomerNotificationCategory(item) === 'System').length,
  }), [groupedEnabledItems]);
  const totalUnreadCount = useMemo(
    () => groupedEnabledItems.filter((item) => item.unreadCount > 0).length,
    [groupedEnabledItems],
  );
  const categoryUnreadCount = useMemo(
    () => categoryItems.filter((item) => item.unreadCount > 0).length,
    [categoryItems],
  );
  const hasUnreadSupport = groupedEnabledItems.some(
    (item) => item.unreadCount > 0 && getCustomerNotificationCategory(item) === 'Support',
  );

  const openNotification = useCallback((item: GroupedNotificationRow) => {
    setSelectedNotification(item);
    const idsToMarkRead = item.unreadIds.length > 0 ? item.unreadIds : (!item.read_at ? [item.id] : []);
    if (idsToMarkRead.length > 0 && !isGuest) {
      const idSet = new Set(idsToMarkRead);
      const readAt = new Date().toISOString();
      setItems((current) =>
        current.map((entry) => (idSet.has(entry.id) ? { ...entry, read_at: readAt } : entry)),
      );
      const markPromise = idsToMarkRead.length > 1
        ? markNotificationsRead(idsToMarkRead, userId)
        : markNotificationRead(idsToMarkRead[0], userId);
      void markPromise.then(() => onNotificationsChanged?.());
    }
  }, [isGuest, onNotificationsChanged, userId]);

  const handleMarkAllRead = async () => {
    if (isGuest || markingAllRead || totalUnreadCount === 0) return;
    const readAt = new Date().toISOString();
    const previousItems = items;
    setDeleteError('');
    setMarkingAllRead(true);
    setItems((current) => current.map((entry) => (entry.read_at ? entry : { ...entry, read_at: readAt })));
    try {
      const result = await markAllNotificationsRead(userId);
      if (supabase && result?.error) {
        setItems(previousItems);
        setDeleteError('Could not mark notifications as read. Please try again.');
        return;
      }
      onNotificationsChanged?.();
    } catch {
      if (supabase) {
        setItems(previousItems);
        setDeleteError('Could not mark notifications as read. Please try again.');
      }
    } finally {
      setMarkingAllRead(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedNotificationId = params.get('notification');
    const requestedOrder = getNotificationOrderNumber(params.get('order') || '');
    if ((!requestedOrder && !requestedNotificationId) || loading) return;
    if ((requestedOrder || requestedNotificationId) && !orderLookupReady) return;
    const deepLinkKey = requestedNotificationId ? `${userId}:notification:${requestedNotificationId}` : `${userId}:order:${requestedOrder}`;
    if (handledOrderDeepLinkRef.current === deepLinkKey) return;
    handledOrderDeepLinkRef.current = deepLinkKey;
    const matchingByOrder = requestedOrder
      ? groupedEnabledItems.find((item) => item.orderNumber?.toUpperCase() === requestedOrder)
      : null;
    const orderSlug = matchingByOrder?.orderRecord?.order_slug;
    if (orderSlug && /^[0-9a-f]{32}$/i.test(orderSlug) && onOpenMyOrders) {
      if (matchingByOrder) openNotification(matchingByOrder);
      onOpenMyOrders(orderSlug.toLowerCase());
      return;
    }
    if (requestedNotificationId) {
      const matchingById = groupedEnabledItems.find(
        (item) => item.id === requestedNotificationId || item.groupedIds.includes(requestedNotificationId),
      );
      if (matchingById) {
        const notificationOrderSlug = matchingById.orderRecord?.order_slug;
        if (notificationOrderSlug && /^[0-9a-f]{32}$/i.test(notificationOrderSlug) && onOpenMyOrders) {
          openNotification(matchingById);
          onOpenMyOrders(notificationOrderSlug.toLowerCase());
          return;
        }
        const notificationKind = matchingById.kind.toLowerCase();
        const isProductNotification = notificationKind.includes('product') || notificationKind.includes('arrival');
        const actionPath = getNotificationTargetPath(matchingById.action_url);
        if (isProductNotification && /^\/shop\/products\/[^/?#]+/i.test(actionPath)) {
          openNotification(matchingById);
          onOpenActionUrl?.(actionPath);
          return;
        }
        if (matchingById.action_url && onOpenActionUrl) {
          openNotification(matchingById);
          onOpenActionUrl(actionPath);
          return;
        }
        openNotification(matchingById);
      }
      return;
    }
    if (matchingByOrder) {
      openNotification(matchingByOrder);
      return;
    }
    const createdAt = new Date().toISOString();
    setSelectedNotification({
      id: `order-deep-link-${requestedOrder}`,
      kind: 'order',
      title: 'Order update',
      body: `Order #${requestedOrder}`,
      action_url: null,
      image_url: null,
      read_at: createdAt,
      created_at: createdAt,
      expires_at: null,
      orderNumber: requestedOrder,
      orderRecord: null,
      groupedIds: [`order-deep-link-${requestedOrder}`],
      unreadIds: [],
      totalCount: 1,
      unreadCount: 0,
      supportRequestId: null,
      isSupportGroup: false,
      displayTitle: 'Order update',
      recentReplies: [],
    });
  }, [groupedEnabledItems, loading, onOpenActionUrl, onOpenMyOrders, openNotification, orderLookupReady, userId]);

  const handleNotificationRowClick = (item: GroupedNotificationRow) => {
    if (suppressRowClickRef.current) {
      suppressRowClickRef.current = false;
      return;
    }
    if (revealedDeleteId === item.id) {
      setRevealedDeleteId(null);
      return;
    }
    setRevealedDeleteId(null);
    openNotification(item);
  };

  const startNotificationGesture = (event: React.PointerEvent<HTMLButtonElement>, item: NotificationItem) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const previous = pointerGestureRef.current;
    if (previous?.timerId !== null && previous?.timerId !== undefined) window.clearTimeout(previous.timerId);
    const gesture: NotificationPointerGesture = {
      notificationId: item.id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      timerId: null,
      revealed: false,
    };
    gesture.timerId = window.setTimeout(() => {
      if (pointerGestureRef.current !== gesture) return;
      gesture.revealed = true;
      setRevealedDeleteId(item.id);
    }, 520);
    pointerGestureRef.current = gesture;
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Pointer capture may be unavailable in a test or older browser. */ }
  };

  const moveNotificationGesture = (event: React.PointerEvent<HTMLButtonElement>) => {
    const gesture = pointerGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const deltaX = event.clientX - gesture.startX;
    const deltaY = event.clientY - gesture.startY;
    if (Math.abs(deltaY) > 12 && Math.abs(deltaY) > Math.abs(deltaX)) {
      if (gesture.timerId !== null) window.clearTimeout(gesture.timerId);
      gesture.timerId = null;
      return;
    }
    if (Math.abs(deltaX) > 10 && gesture.timerId !== null) {
      window.clearTimeout(gesture.timerId);
      gesture.timerId = null;
    }
    if (deltaX < -44) {
      gesture.revealed = true;
      setRevealedDeleteId(gesture.notificationId);
    } else if (deltaX > 44 && revealedDeleteId === gesture.notificationId) {
      gesture.revealed = true;
      setRevealedDeleteId(null);
    }
  };

  const finishNotificationGesture = (event: React.PointerEvent<HTMLButtonElement>) => {
    const gesture = pointerGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    if (gesture.timerId !== null) window.clearTimeout(gesture.timerId);
    if (gesture.revealed) {
      suppressRowClickRef.current = true;
      window.setTimeout(() => { suppressRowClickRef.current = false; }, 250);
    }
    pointerGestureRef.current = null;
  };

  const handleDeleteNotification = async (event: React.MouseEvent, item: GroupedNotificationRow) => {
    event.stopPropagation();
    setDeleteError('');
    setDeletingId(item.id);
    const idsToDelete = item.groupedIds.length > 0 ? item.groupedIds : [item.id];
    const idSet = new Set(idsToDelete);
    try {
      const result = idsToDelete.length > 1
        ? await deleteMyNotifications(idsToDelete, userId)
        : await deleteMyNotification(idsToDelete[0], userId);
      if (supabase && result.error) {
        setDeleteError('Could not delete this notification. Please try again.');
        return;
      }
      setItems((current) => current.filter((entry) => !idSet.has(entry.id)));
      setRevealedDeleteId(null);
      onNotificationsChanged?.();
    } catch {
      if (supabase) {
        setDeleteError('Could not delete this notification. Please try again.');
      } else {
        setItems((current) => current.filter((entry) => !idSet.has(entry.id)));
        setRevealedDeleteId(null);
      }
    } finally {
      setDeletingId(null);
    }
  };

  if (showSettings || settingsRouteOpen) {
    return (
      <NotificationSettingsView
        userId={userId}
        onBack={settingsRouteOpen && onCloseSettingsRoute ? onCloseSettingsRoute : () => setShowSettings(false)}
        onSaved={(preferences) => setNotificationPreferences(preferences)}
      />
    );
  }

  if (selectedNotification) {
    // Only ticket-linked notifications (action_url /support/<id>) open the ticket
    // details screen; admin-facing "New customer support request" notifications
    // point at /admin/activity and fall through to the generic details view.
    if (isSupportNotification(selectedNotification) && getSupportRequestIdFromNotification(selectedNotification)) {
      return (
        <SupportNotificationDetails
          requestId={getSupportRequestIdFromNotification(selectedNotification)}
          userId={userId}
          isAuthenticated={!isGuest}
          notificationBody={selectedNotification.body}
          notificationCreatedAt={selectedNotification.created_at}
          fallbackReplies={selectedNotification.recentReplies}
          isUnread={selectedNotification.unreadCount > 0}
          onBack={() => setSelectedNotification(null)}
          onViewConversation={(requestId) => {
            setSelectedNotification(null);
            onOpenSupportRequest?.(requestId);
          }}
          onContactSupport={() => {
            setSelectedNotification(null);
            onOpenContactSupport?.();
          }}
        />
      );
    }
    if (selectedNotification.orderNumber) {
      return (
        <OrderNotificationDetails
          key={selectedNotification.orderNumber}
          userId={userId}
          orderNumber={selectedNotification.orderNumber}
          initialOrder={selectedNotification.orderRecord}
          notificationTitle={selectedNotification.title}
          notificationBody={selectedNotification.body}
          onBuyAgain={onBuyAgain}
          autoBuyAgain={autoBuyAgain}
          onBack={() => setSelectedNotification(null)}
          onOpenMyOrders={(orderSlug) => {
            setSelectedNotification(null);
            onOpenMyOrders?.(orderSlug);
          }}
        />
      );
    }
    if (isCouponNotification(selectedNotification)) {
      if (couponOffer) {
        return (
          <CouponDetailsView
            key={couponOffer.code}
            offer={couponOffer}
            onBack={() => setSelectedNotification(null)}
            onShopNow={() => {
              setSelectedNotification(null);
              onOpenShop?.();
            }}
          />
        );
      }
      return (
        <main className="ios-glass-canvas bg-[#F2F2F7] min-h-dvh w-full max-w-full overflow-x-hidden pb-[max(2rem,env(safe-area-inset-bottom))] font-sans text-[#1C1C1E]">
          <header className="ios-glass-bar sticky top-0 z-20 relative isolate overflow-hidden pt-[env(safe-area-inset-top)]">
            <div className="relative z-10 mx-auto flex min-h-[52px] w-full max-w-2xl items-center gap-2.5 px-3 py-1.5 sm:px-5">
              <button
                type="button"
                onClick={() => setSelectedNotification(null)}
                aria-label="Back to notifications"
                className="ios-glass-pill grid h-10 w-10 shrink-0 place-items-center rounded-full text-[#007AFF] transition-colors hover:bg-white/95 active:scale-95"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <h1 className="truncate text-[18px] sm:text-[19px] font-extrabold tracking-tight text-[#1C1C1E]">
                Coupon Details
              </h1>
            </div>
          </header>
          <section className="mx-auto max-w-2xl px-4 py-4 sm:px-5">
            {couponDetailsLoading ? (
              <div className="space-y-3 rounded-2xl bg-white ring-1 ring-black/[0.05] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]" aria-busy="true" aria-label="Loading offer details">
                <div className="skeleton-shimmer mx-auto h-9 w-9 rounded-[9px] bg-[#AF52DE]/20" />
                <div className="skeleton-shimmer mx-auto h-4 w-44 rounded-lg bg-black/[0.09]" />
                <div className="skeleton-shimmer mx-auto h-3.5 w-60 max-w-full rounded bg-black/[0.05]" />
              </div>
            ) : (
              <div className="rounded-2xl bg-white ring-1 ring-black/[0.05] px-5 py-7 text-center shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <div className="mx-auto ios-icon-tile h-9 w-9 rounded-[9px] bg-[#AF52DE] text-white">
                  <Tag className="h-[18px] w-[18px]" strokeWidth={2} />
                </div>
                <h2 className="mt-3 text-base font-extrabold text-[#1C1C1E]">Offer details unavailable</h2>
                <p role="status" className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#636366]">
                  {couponDetailsError || 'This coupon is no longer active.'}
                </p>
                <button
                  type="button"
                  onClick={() => onOpenShop?.()}
                  className="group/cta mt-4 inline-flex min-h-11 items-center gap-2 rounded-2xl bg-[#007AFF] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#0066D6] active:scale-95"
                >
                  <span>Shop Now</span>
                  <ChevronRight className="h-4 w-4 transition-transform duration-200 group-hover/cta:translate-x-0.5" />
                </button>
              </div>
            )}
          </section>
        </main>
      );
    }
    if (announcedProduct) {
      return (
        <NewProductNotificationDetails
          product={announcedProduct}
          createdAt={selectedNotification.created_at}
          onBack={() => setSelectedNotification(null)}
          onViewProduct={(product) => onOpenProduct?.(product)}
        />
      );
    }
    const detailCategory = getCustomerNotificationCategory(selectedNotification);
    return (
      <main className="ios-glass-canvas bg-[#F2F2F7] min-h-dvh w-full max-w-full overflow-x-hidden pb-[max(2rem,env(safe-area-inset-bottom))] font-sans text-[#1C1C1E]">
        <header className="ios-glass-bar sticky top-0 z-20 relative isolate overflow-hidden pt-[env(safe-area-inset-top)]">
          <div className="relative z-10 mx-auto flex min-h-[52px] w-full max-w-2xl items-center gap-2.5 px-3 py-1.5 sm:px-5">
            <button
              type="button"
              onClick={() => setSelectedNotification(null)}
              aria-label="Back to notifications"
              className="ios-glass-pill grid h-10 w-10 shrink-0 place-items-center rounded-full text-[#007AFF] transition-colors hover:bg-white/95 active:scale-95"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <h1 className="truncate text-[18px] sm:text-[19px] font-extrabold tracking-tight text-[#1C1C1E]">
              Notification Details
            </h1>
          </div>
        </header>
        <div className="mx-auto max-w-2xl px-3.5 py-3.5 sm:px-5 sm:py-4">
          <section className="rounded-2xl bg-white ring-1 ring-black/[0.05] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
            {selectedNotification.image_url && (
              <img
                src={selectedNotification.image_url}
                alt={selectedNotification.title}
                referrerPolicy="no-referrer"
                className="mb-3.5 max-h-[210px] w-full rounded-xl border border-[#E5E5EA] object-cover"
              />
            )}
            <div className="flex items-center gap-3">
              <div className={`ios-icon-tile h-9 w-9 shrink-0 rounded-[9px] ${toneFor(selectedNotification)}`}>
                {iconFor(selectedNotification)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-[#8E8E93]">
                  <span className="font-bold text-[#007AFF]">{detailCategory}</span>
                  <span aria-hidden="true" className="text-[#C7C7CC]">·</span>
                  <time dateTime={selectedNotification.created_at} className="tabular-nums">
                    {timeAgo(selectedNotification.created_at)}
                  </time>
                </p>
                <h2 className="mt-0.5 text-[17px] sm:text-[19px] font-extrabold leading-tight tracking-tight text-[#1C1C1E]">
                  {selectedNotification.title}
                </h2>
              </div>
            </div>
            <p className="mt-3 border-t border-[#E5E5EA] pt-3 text-[13px] leading-relaxed text-[#636366]">
              {selectedNotification.body}
            </p>
            {selectedNotification.action_url && (() => {
              const externalUrl = getSafeExternalNotificationUrl(selectedNotification.action_url);
              if (externalUrl) {
                return (
                  <a
                    href={externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group/cta mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[#007AFF] px-5 text-xs font-bold text-white shadow-sm hover:bg-[#0066D6] active:scale-[0.98]"
                  >
                    <span>Open link</span>
                    <ExternalLink className="h-4 w-4 transition-transform duration-200 group-hover/cta:translate-x-0.5" />
                  </a>
                );
              }
              return (
                <button
                  type="button"
                  onClick={() => onOpenActionUrl?.(getNotificationTargetPath(selectedNotification.action_url))}
                  className="group/cta mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[#007AFF] px-5 text-xs font-bold text-white shadow-sm hover:bg-[#0066D6] active:scale-[0.98]"
                >
                  <span>View details</span>
                  <ChevronRight className="h-4 w-4 transition-transform duration-200 group-hover/cta:translate-x-0.5" />
                </button>
              );
            })()}
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="ios-glass-canvas bg-[#F2F2F7] min-h-dvh w-full max-w-full overflow-x-hidden pb-[max(2rem,env(safe-area-inset-bottom))] text-[#1C1C1E] font-sans">
      <header className="ios-glass-bar sticky top-0 z-30 relative isolate overflow-hidden pt-[env(safe-area-inset-top)]">
        <div className="relative z-10 mx-auto flex min-h-[52px] w-full max-w-2xl items-center gap-2 px-3 py-1.5 sm:px-5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            className="ios-glass-pill grid h-10 w-10 shrink-0 place-items-center rounded-full text-[#007AFF] transition-colors hover:bg-white/95 active:scale-95"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[26px] sm:text-[28px] font-bold tracking-[-0.02em] text-[#111827] leading-[1.12]">
              Notifications
            </h1>
            {!isGuest && !loading && (
              <p className="text-[14px] font-normal leading-[1.45] text-[#6B7280] tabular-nums">
                {totalUnreadCount > 0 ? (
                  <span className="text-[#007AFF] font-medium">{totalUnreadCount} unread</span>
                ) : (
                  'All caught up'
                )}
              </p>
            )}
          </div>
          {!isGuest && totalUnreadCount > 0 && (
            <button
              type="button"
              onClick={() => void handleMarkAllRead()}
              disabled={markingAllRead}
              className="ios-glass-pill inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[14px] font-semibold tracking-normal text-[#1C1C1E] transition-colors hover:bg-white/95 active:scale-95 disabled:opacity-50 whitespace-nowrap"
            >
              <CheckCheck className="h-4 w-4 shrink-0 text-[#007AFF]" aria-hidden="true" />
              <span>Mark all read</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => (onOpenSettingsRoute ? onOpenSettingsRoute() : setShowSettings(true))}
            aria-label="Notification settings"
            className="ios-glass-pill grid h-10 w-10 shrink-0 place-items-center rounded-full text-[#007AFF] transition-colors hover:bg-white/95 active:scale-95"
          >
            <Settings className="h-4.5 w-4.5" />
          </button>
        </div>

      </header>

      <div className="relative">
        <div className="mx-auto w-full max-w-2xl pt-2.5">
          <div
            role="tablist"
            aria-label="Notification categories"
            className="no-scrollbar flex max-w-full items-center gap-1.5 overflow-x-auto px-3 sm:px-5"
          >
            {(['All', 'Orders', 'Offers', 'Support', 'System'] as NotificationFilter[]).map((name) => {
              const isActive = filter === name;
              return (
                <button
                  key={name}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setFilter(name);
                    setRevealedDeleteId(null);
                  }}
                  className={`relative inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[14px] font-medium tracking-normal transition-all whitespace-nowrap cursor-pointer sm:gap-1.5 sm:px-3.5 ${
                    isActive
                      ? 'bg-[#007AFF] text-white font-semibold shadow-[0_6px_16px_-6px_rgba(0,122,255,0.5)]'
                      : 'ios-glass-pill text-[#1C1C1E] hover:bg-white/95'
                  }`}
                >
                  <span>{name}</span>
                  <span
                    className={`text-[12px] font-medium tabular-nums ${
                      isActive ? 'text-white/90' : 'text-[#6B7280]'
                    }`}
                  >
                    {counts[name]}
                  </span>
                  {name === 'Support' && hasUnreadSupport && (
                    <span
                      aria-label="Unread support reply"
                      className={`h-1.5 w-1.5 rounded-full ${isActive ? 'bg-white' : 'bg-[#FF3B30]'}`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2 px-3 sm:px-5">
            {!isGuest ? (
              <button
                type="button"
                onClick={() => {
                  setUnreadOnly((current) => !current);
                  setRevealedDeleteId(null);
                }}
                aria-pressed={unreadOnly}
                className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1 text-[14px] font-medium tracking-normal transition-colors whitespace-nowrap cursor-pointer ${
                  unreadOnly
                    ? 'border-[#007AFF]/25 bg-[#007AFF]/[0.08] text-[#007AFF] font-semibold shadow-2xs'
                    : 'border-black/[0.06] bg-white text-[#1C1C1E] shadow-2xs hover:bg-[#F2F2F7]'
                }`}
              >
                <span>Unread only</span>
                <span
                  className={`text-[12px] font-medium tabular-nums ${
                    unreadOnly ? 'text-[#007AFF]' : 'text-[#6B7280]'
                  }`}
                >
                  {categoryUnreadCount}
                </span>
              </button>
            ) : (
              <span />
            )}

            {!loading && !loadError && (
              <p className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280] tabular-nums">
                {visible.length === 0
                  ? 'No notifications'
                  : `${visible.length} ${visible.length === 1 ? 'notification' : 'notifications'}`}
              </p>
            )}
          </div>
        </div>

        <div className="relative z-10 mx-auto w-full max-w-2xl px-3 pt-1 sm:px-5">

        {deleteError && (
          <p role="alert" className="mt-3 rounded-2xl border border-[#FF3B30]/25 bg-[#FF3B30]/[0.08] px-3.5 py-2.5 text-xs font-semibold text-[#C62828]">
            {deleteError}
          </p>
        )}

        {loading ? (
          <NotificationsSkeleton />
        ) : loadError ? (
          <section role="alert" className="mt-3 rounded-2xl bg-white ring-1 ring-black/[0.05] px-4 py-7 text-center shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="mx-auto ios-icon-tile h-9 w-9 rounded-[9px] bg-[#FF3B30] text-white">
              <BellOff className="h-[18px] w-[18px]" strokeWidth={2} />
            </div>
            <h2 className="mt-2.5 text-[15px] font-extrabold text-[#1C1C1E]">Notifications could not be loaded</h2>
            <p className="mx-auto mt-1 max-w-sm text-xs text-[#636366]">{loadError}</p>
            <button
              type="button"
              onClick={() => setLoadAttempt((attempt) => attempt + 1)}
              className="mt-3.5 inline-flex min-h-10 items-center gap-1.5 rounded-2xl bg-[#007AFF] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#0066D6] active:scale-95"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Try again</span>
            </button>
          </section>
        ) : visible.length === 0 ? (
          items.length > 0 && enabledItems.length === 0 ? (
            <section className="mt-3 rounded-2xl bg-white ring-1 ring-black/[0.05] px-4 py-7 text-center shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <div className="mx-auto ios-icon-tile h-9 w-9 rounded-[9px] bg-[#FF9500] text-white">
                <BellOff className="h-[18px] w-[18px]" strokeWidth={2} />
              </div>
              <h2 className="mt-2.5 text-[14.5px] font-extrabold text-[#1C1C1E]">Notifications are turned off</h2>
              <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-[#636366]">
                Every notification category is muted in your settings, so nothing appears here. Turn them back on to see order updates, offers and replies again.
              </p>
              <button
                type="button"
                onClick={() => (onOpenSettingsRoute ? onOpenSettingsRoute() : setShowSettings(true))}
                className="mt-3.5 inline-flex min-h-10 items-center gap-2 rounded-2xl bg-[#007AFF] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#0066D6] active:scale-95"
              >
                <span>Open notification settings</span>
              </button>
            </section>
          ) : enabledItems.length > 0 ? (
            <section className="mt-3 rounded-2xl bg-white ring-1 ring-black/[0.05] px-4 py-7 text-center shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <div className="mx-auto ios-icon-tile h-9 w-9 rounded-[9px] bg-[#8E8E93] text-white">
                <Bell className="h-[18px] w-[18px]" strokeWidth={2} />
              </div>
              <h2 className="mt-2.5 text-[14.5px] font-extrabold text-[#1C1C1E]">
                {unreadOnly ? 'No unread notifications' : `No ${filter.toLowerCase()} notifications`}
              </h2>
              <p className="mx-auto mt-1 max-w-xs text-xs text-[#636366]">
                {unreadOnly
                  ? 'Every notification in this view has already been read.'
                  : 'Try switching categories or showing all notifications.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setFilter('All');
                  setUnreadOnly(false);
                }}
                className="mt-3.5 inline-flex min-h-10 items-center gap-1.5 rounded-2xl bg-[#F2F2F7] px-3.5 py-1.5 text-xs font-bold text-[#007AFF] hover:bg-[#E5E5EA] active:scale-95"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset filters</span>
              </button>
            </section>
          ) : (
            <section className="mt-3 rounded-2xl bg-white ring-1 ring-black/[0.05] px-4 py-7 text-center shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <div className="mx-auto ios-icon-tile h-9 w-9 rounded-[9px] bg-[#8E8E93] text-white">
                <Bell className="h-[18px] w-[18px]" strokeWidth={2} />
              </div>
              <h2 className="mt-2.5 text-[14.5px] font-extrabold text-[#1C1C1E]">
                {isGuest ? 'Sign in to see your notifications' : 'You’re all caught up'}
              </h2>
              <p className="mx-auto mt-1 max-w-xs text-xs text-[#636366]">
                {isGuest
                  ? 'Account notifications will appear here after you sign in.'
                  : 'New updates for your account will appear here.'}
              </p>
            </section>
          )
        ) : (
          <div className="mt-3 space-y-4">
            {groupedNotifications.map((group) => (
              <section key={group.label} aria-label={`${group.label} notifications`} className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                    {group.label}
                  </h2>
                  <span className="text-[12px] font-medium tabular-nums text-[#6B7280]">
                    {group.items.length}
                  </span>
                </div>

                <div className="space-y-2">
                  {group.items.map((item) => {
                    const isDeleteRevealed = revealedDeleteId === item.id;
                    const categoryLabel = getCustomerNotificationCategory(item);
                    const isUnread = item.unreadCount > 0;
                    const olderReplyCount = Math.max(0, item.totalCount - item.recentReplies.length);
                    return (
                      <article
                        key={item.id}
                        data-testid={item.isSupportGroup ? 'grouped-support-notification' : 'notification-row'}
                        data-reply-group-count={item.totalCount}
                        className={`relative isolate overflow-hidden rounded-2xl ring-1 transition-shadow ${
                          isUnread
                            ? 'ring-[#007AFF]/20 shadow-[0_2px_8px_-4px_rgba(0,122,255,0.16)]'
                            : 'ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
                        }`}
                      >
                        <div
                          style={{ transform: isDeleteRevealed ? 'translateX(-76px)' : 'translateX(0)' }}
                          className={`relative z-10 flex w-full items-center transition-transform duration-200 ${getNotificationRowSurfaceClass(isUnread)}`}
                        >
                          <button
                            type="button"
                            onClick={() => handleNotificationRowClick(item)}
                            onPointerDown={(event) => startNotificationGesture(event, item)}
                            onPointerMove={moveNotificationGesture}
                            onPointerUp={finishNotificationGesture}
                            onPointerCancel={finishNotificationGesture}
                            aria-label={`Open notification: ${item.displayTitle}. Press and hold or swipe left to reveal delete.`}
                            aria-expanded={isDeleteRevealed}
                            style={{ touchAction: 'pan-y' }}
                            className="flex min-w-0 flex-1 items-start gap-2.5 px-3 py-2.5 text-left sm:px-3.5"
                          >
                            <div className="relative shrink-0">
                              <div className={`ios-icon-tile h-9 w-9 overflow-hidden rounded-[10px] ${toneFor(item)}`}>
                                {item.image_url ? (
                                  <img
                                    src={item.image_url}
                                    alt=""
                                    referrerPolicy="no-referrer"
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  iconFor(item)
                                )}
                              </div>
                              {item.isSupportGroup && (
                                <span
                                  aria-hidden="true"
                                  className={`absolute -bottom-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums text-white ring-2 ring-white ${
                                    isUnread ? 'bg-[#007AFF]' : 'bg-[#636366]'
                                  }`}
                                >
                                  {item.totalCount > 9 ? '9+' : item.totalCount}
                                </span>
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5 text-[12px] font-medium tracking-[0.02em] text-[#6B7280]">
                                <span className={isUnread ? 'font-semibold text-[#007AFF]' : 'text-[#6B7280]'}>
                                  {categoryLabel}
                                </span>
                                <span aria-hidden="true" className="text-[#C7C7CC]">·</span>
                                <time className="tabular-nums text-[#6B7280]" dateTime={item.created_at}>
                                  {timeAgo(item.created_at)}
                                </time>
                                {isUnread && (
                                  <>
                                    <span aria-hidden="true" className="text-[#C7C7CC]">·</span>
                                    <span className="font-semibold text-[#007AFF] tabular-nums">
                                      {item.unreadCount > 1 ? `${item.unreadCount} new` : 'Unread'}
                                    </span>
                                  </>
                                )}
                              </div>

                              <h3 className="mt-0.5 line-clamp-2 text-[15px] font-semibold leading-snug tracking-[-0.01em] text-[#1C1C1E]">
                                {item.displayTitle}
                              </h3>

                              {item.isSupportGroup && item.recentReplies.length > 0 ? (
                                <div
                                  data-testid="grouped-notification-replies"
                                  className={`mt-2 overflow-hidden rounded-xl ring-1 ring-black/[0.05] ${
                                    isUnread ? 'bg-white/90' : 'bg-[#F2F2F7]/85'
                                  }`}
                                >
                                  {olderReplyCount > 0 && (
                                    <div className="border-b border-black/[0.05] px-2.5 py-1 text-[11px] font-medium tabular-nums text-[#8E8E93]">
                                      +{olderReplyCount} earlier {olderReplyCount === 1 ? 'reply' : 'replies'}
                                    </div>
                                  )}
                                  <div className="divide-y divide-black/[0.05]">
                                    {item.recentReplies.map((reply) => (
                                      <div
                                        key={reply.id}
                                        data-testid="grouped-notification-reply-line"
                                        className="flex items-baseline justify-between gap-2.5 px-2.5 py-1.5"
                                      >
                                        <p
                                          className={`min-w-0 flex-1 truncate text-[13px] leading-[1.38] ${
                                            reply.isUnread
                                              ? 'font-semibold text-[#1C1C1E]'
                                              : 'font-normal text-[#636366]'
                                          }`}
                                        >
                                          {reply.body}
                                        </p>
                                        <time
                                          dateTime={reply.created_at}
                                          className="shrink-0 text-[11px] font-medium tabular-nums text-[#8E8E93]"
                                        >
                                          {timeAgo(reply.created_at)}
                                        </time>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              ) : (
                                <p className="mt-0.5 line-clamp-2 text-[14px] font-normal leading-[1.45] text-[#3C3C43]">
                                  {item.body}
                                </p>
                              )}
                            </div>
                          </button>

                          <div className="flex shrink-0 items-center gap-0.5 pr-2 sm:pr-2.5">
                            <button
                              type="button"
                              disabled={deletingId === item.id}
                              aria-label={`Quick delete notification: ${item.displayTitle}`}
                              title="Delete notification"
                              onClick={(event) => void handleDeleteNotification(event, item)}
                              className="grid h-11 w-11 place-items-center rounded-xl text-[#8E8E93] transition-colors hover:bg-[#FF3B30]/10 hover:text-[#FF3B30] active:scale-95 disabled:cursor-wait disabled:opacity-50"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <ChevronRight className="hidden h-4 w-4 text-[#C7C7CC] sm:block" aria-hidden="true" />
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={deletingId === item.id}
                          aria-label={`Delete notification: ${item.displayTitle}`}
                          title="Delete notification"
                          onFocus={() => setRevealedDeleteId(item.id)}
                          onClick={(event) => void handleDeleteNotification(event, item)}
                          className={`absolute inset-y-0 right-0 z-0 flex w-[76px] flex-col items-center justify-center gap-1 bg-[#FF3B30] text-white transition-opacity duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white disabled:cursor-wait disabled:opacity-70 ${
                            isDeleteRevealed ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
                          }`}
                        >
                          <Trash2 className="h-5 w-5" />
                          <span className="text-[10px] font-extrabold">Delete</span>
                        </button>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
        </div>
      </div>
    </main>
  );
}

function NotificationsSkeleton() {
  return (
    <div
      data-testid="notifications-skeleton"
      aria-busy="true"
      aria-label="Loading notifications"
      className="mt-3 space-y-2.5"
    >
      <div className="flex items-center justify-between px-1">
        <div className="skeleton-shimmer h-3 w-16 rounded bg-black/[0.08]" />
        <div className="skeleton-shimmer h-3 w-6 rounded bg-black/[0.06]" />
      </div>
      {[0, 1, 2, 3].map((row) => (
        <div
          key={row}
          className="flex items-start gap-2.5 rounded-2xl bg-white ring-1 ring-black/[0.05] p-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
        >
          <div className="skeleton-shimmer h-8 w-8 shrink-0 rounded-[8px] bg-[#007AFF]/15" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="skeleton-shimmer h-3 w-24 rounded bg-black/[0.06]" />
            <div className="skeleton-shimmer h-3.5 w-3/4 rounded-md bg-black/[0.09]" />
            <div className="skeleton-shimmer h-3 w-full rounded bg-[#F2F2F7]" />
          </div>
          <div className="skeleton-shimmer h-8 w-8 shrink-0 rounded-lg bg-[#F2F2F7]" />
        </div>
      ))}
    </div>
  );
}

function NotificationSettingsView({
  userId,
  onBack,
  onSaved,
}: {
  userId: string;
  onBack: () => void;
  onSaved: (preferences: CustomerNotificationPreferences) => void;
}) {
  const [preferences, setPreferences] = useState<CustomerNotificationPreferences>(() => readCustomerAppPreferences(userId).notifications);
  const [saved, setSaved] = useState(false);

  const rows = [
    {
      key: 'offers' as const,
      title: 'Festival Discounts & Coupons',
      description: 'Alerts about seasonal flash sales & discounts',
      icon: <Tag className="h-[18px] w-[18px]" strokeWidth={2} />,
      tone: 'bg-[#AF52DE]',
    },
    {
      key: 'orderUpdates' as const,
      title: 'Order Status & Tracking',
      description: 'Realtime updates when stitching starts or completes',
      icon: <Truck className="h-[18px] w-[18px]" strokeWidth={2} />,
      tone: 'bg-[#007AFF]',
    },
    {
      key: 'workshopAlerts' as const,
      title: 'Support & Workshop Replies',
      description: 'Responses to your support requests',
      icon: <MessageCircle className="h-[18px] w-[18px]" strokeWidth={2} />,
      tone: 'bg-[#5856D6]',
    },
    {
      key: 'systemUpdates' as const,
      title: 'Product & Account Updates',
      description: 'New products, profile and service notices',
      icon: <Package className="h-[18px] w-[18px]" strokeWidth={2} />,
      tone: 'bg-[#8E8E93]',
    },
  ];

  const save = () => {
    const savedPreferences = saveCustomerAppPreferences(userId, { notifications: preferences });
    setPreferences(savedPreferences.notifications);
    setSaved(true);
    onSaved(savedPreferences.notifications);
  };

  return (
    <main className="ios-glass-canvas bg-[#F2F2F7] min-h-dvh w-full max-w-full overflow-x-hidden pb-[max(2rem,env(safe-area-inset-bottom))] text-[#1C1C1E] font-sans">
      <header className="ios-glass-bar sticky top-0 z-20 relative isolate overflow-hidden pt-[env(safe-area-inset-top)]">
        <div className="relative z-10 mx-auto flex min-h-[52px] w-full max-w-2xl items-center gap-2.5 px-3 py-1.5 sm:px-5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            className="ios-glass-pill grid h-10 w-10 shrink-0 place-items-center rounded-full text-[#007AFF] transition-colors hover:bg-white/95 active:scale-95"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-[18px] sm:text-[19px] font-extrabold leading-tight tracking-tight text-[#1C1C1E]">
              Notification Settings
            </h1>
            <p className="text-[11.5px] text-[#636366]">Choose what appears in your in-app inbox</p>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-2xl space-y-4 px-3 pt-4 sm:px-5">
        <section className="flex items-center gap-3 rounded-2xl bg-white ring-1 ring-black/[0.05] p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-4">
          <div className="ios-icon-tile h-9 w-9 shrink-0 rounded-[9px] bg-[#5856D6] text-white">
            <Bell className="h-[18px] w-[18px]" strokeWidth={2} />
          </div>
          <div className="min-w-0">
            <h2 className="text-[14.5px] font-extrabold leading-snug text-[#1C1C1E]">Stay Updated</h2>
            <p className="mt-0.5 text-[12px] leading-relaxed text-[#636366]">
              Get important updates about your orders, offers and more.
            </p>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] divide-y divide-[#E5E5EA] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          {rows.map((row) => (
            <article
              key={row.key}
              className="flex items-center justify-between gap-2.5 px-3.5 py-3"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className={`ios-icon-tile h-8 w-8 shrink-0 rounded-[8px] text-white ${row.tone}`}>
                  {row.icon}
                </div>
                <div className="min-w-0">
                  <h3 className="text-[13px] font-bold text-[#1C1C1E]">{row.title}</h3>
                  <p className="mt-0.5 text-[11.5px] leading-snug text-[#636366]">{row.description}</p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={preferences[row.key]}
                aria-label={`${row.title} notifications`}
                onClick={() => {
                  setSaved(false);
                  setPreferences({ ...preferences, [row.key]: !preferences[row.key] });
                }}
                className="flex min-h-10 min-w-11 shrink-0 items-center justify-end"
              >
                <span
                  aria-hidden="true"
                  className={`relative h-6 w-11 rounded-full transition-colors ${
                    preferences[row.key] ? 'bg-[#34C759]' : 'bg-[#E5E5EA]'
                  }`}
                >
                  <span
                    className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-md transition-transform ${
                      preferences[row.key] ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </span>
              </button>
            </article>
          ))}
        </section>

        {saved && (
          <p role="status" className="rounded-xl border border-[#34C759]/25 bg-[#34C759]/[0.1] px-3 py-2 text-xs font-semibold leading-relaxed text-[#1B7A37]">
            Notification preferences saved on this device. They control which categories appear in your in-app inbox.
          </p>
        )}

        <p className="px-1 text-[11px] leading-relaxed text-[#636366]">
          These preferences filter your in-app inbox, unread badge, and push notifications. WhatsApp delivery is not affected.
        </p>

        <button
          type="button"
          onClick={save}
          className="min-h-11 w-full rounded-2xl bg-[#007AFF] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-all hover:bg-[#0066D6] active:scale-[0.98]"
        >
          Save Preferences
        </button>
      </div>
    </main>
  );
}
