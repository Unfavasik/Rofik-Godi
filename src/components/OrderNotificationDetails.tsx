import { useCallback, useEffect, useRef, useState } from 'react';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock3,
  FileText,
  MapPin,
  Navigation,
  Package,
  PackageCheck,
  Phone,
  Store,
  Truck,
  X,
} from 'lucide-react';
import { WORKSHOP_INFO } from '../data/products';
import { getMyOrderByNumber } from '../lib/supabaseOrders';
import type { CustomerOrderRecord } from '../types';
import { formatInr, useI18n, type TranslationKey } from '../lib/i18n';
import { isOrderComplete } from '../lib/orderPresentation';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';
import { CUSTOMER_ORDERS_UPDATED_EVENT } from '../lib/localCache';
import { subscribePullToRefresh } from '../lib/pullToRefresh';

const money = formatInr;
const orderDate = (value: string, locale: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  const dateLabel = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(date);
  const timeLabel = new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  }).format(date);
  return `${dateLabel}, ${timeLabel}`;
};

const statusKeys: Record<string, TranslationKey> = {
  NEW: 'status.received',
  CONFIRMED: 'status.confirmed',
  PREPARING: 'status.preparing',
  READY_FOR_PICKUP: 'status.ready',
  PICKED_UP: 'status.completed',
  COMPLETED: 'status.completed',
  CANCELLED: 'status.cancelled',
};
const statusDescriptionKeys: Record<string, TranslationKey> = {
  NEW: 'status.receivedDescription',
  CONFIRMED: 'status.confirmedDescription',
  PREPARING: 'status.preparingDescription',
  READY_FOR_PICKUP: 'status.readyDescription',
  PICKED_UP: 'status.completedDescription',
  COMPLETED: 'status.completedDescription',
  CANCELLED: 'status.cancelledDescription',
};
const stages: TranslationKey[] = ['notification.stageReceived', 'status.confirmed', 'status.ready', 'status.pickedUp'];
const stageFor = (status: string) => {
  if (status === 'CONFIRMED' || status === 'PREPARING') return 1;
  if (status === 'READY_FOR_PICKUP') return 2;
  if (status === 'PICKED_UP' || status === 'COMPLETED') return 3;
  return 0;
};

const screenClass = 'fixed inset-0 z-[70] flex min-h-0 flex-col overflow-hidden bg-[#F2F2F7] font-sans text-[#1C1C1E]';

export function OrderNotificationDetails({
  userId,
  orderNumber,
  initialOrder,
  notificationTitle,
  notificationBody,
  onBuyAgain,
  autoBuyAgain = false,
  onBack,
  onOpenMyOrders,
}: {
  userId: string;
  orderNumber: string;
  initialOrder?: CustomerOrderRecord | null;
  notificationTitle?: string;
  notificationBody?: string;
  onBuyAgain?: (order: CustomerOrderRecord) => Promise<{ error?: string }>;
  autoBuyAgain?: boolean;
  onBack: () => void;
  onOpenMyOrders: (orderSlug?: string) => void;
}) {
  const { t, language } = useI18n();
  const locale = language === 'bn' ? 'bn-IN' : 'en-IN';
  const [viewportHeight, setViewportHeight] = useState<number | null>(null);
  const orderCacheKey = userId && orderNumber ? `user:${userId}:order-number:${orderNumber.toUpperCase()}` : '';
  const initialCachedOrder = !initialOrder && orderCacheKey ? readSwrCache<CustomerOrderRecord>(orderCacheKey) : undefined;
  const [order, setOrder] = useState<CustomerOrderRecord | null>(() => initialOrder || initialCachedOrder || null);
  const [loading, setLoading] = useState(() => !initialOrder && !initialCachedOrder);
  const [loadError, setLoadError] = useState(false);
  const autoBuyAgainHandledRef = useRef(false);
  const [buyAgainLoading, setBuyAgainLoading] = useState(false);
  const [buyAgainError, setBuyAgainError] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    if (!userId || typeof window === 'undefined') return;
    const handleOrdersUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ userId?: string }>).detail;
      if (detail?.userId && detail.userId !== userId) return;
      setRefreshTick((tick) => tick + 1);
    };
    window.addEventListener(CUSTOMER_ORDERS_UPDATED_EVENT, handleOrdersUpdated);
    return () => {
      window.removeEventListener(CUSTOMER_ORDERS_UPDATED_EVENT, handleOrdersUpdated);
    };
  }, [userId]);

  useEffect(() => {
    const updateVisibleHeight = () => {
      const visibleHeight = window.visualViewport?.height || window.innerHeight;
      if (visibleHeight > 0) setViewportHeight(visibleHeight);
    };
    updateVisibleHeight();
    window.addEventListener('resize', updateVisibleHeight);
    window.visualViewport?.addEventListener('resize', updateVisibleHeight);
    return () => {
      window.removeEventListener('resize', updateVisibleHeight);
      window.visualViewport?.removeEventListener('resize', updateVisibleHeight);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const cached = orderCacheKey ? readSwrCache<CustomerOrderRecord>(orderCacheKey) : undefined;
    const fetchOrder = (silent = false) =>
      getMyOrderByNumber(userId, orderNumber)
        .then((result) => {
          if (!active) return;
          setOrder(result);
          if (result && orderCacheKey) writeSwrCache(orderCacheKey, result);
          setLoadError(!result);
        })
        .catch(() => {
          if (active && !silent && !cached && !initialOrder) setLoadError(true);
        })
        .finally(() => {
          if (active) setLoading(false);
        });

    if (initialOrder && refreshTick === 0) {
      setOrder(initialOrder);
      if (orderCacheKey) writeSwrCache(orderCacheKey, initialOrder);
      setLoading(false);
      setLoadError(false);
      const unsubscribePtr = subscribePullToRefresh(() => fetchOrder(true));
      return () => {
        active = false;
        unsubscribePtr();
      };
    }
    if (cached) {
      setOrder(cached);
      setLoading(false);
    } else if (!initialOrder) {
      setLoading(true);
    }
    setLoadError(false);
    void fetchOrder(false);
    const unsubscribePtr = subscribePullToRefresh(() => fetchOrder(true));
    return () => {
      active = false;
      unsubscribePtr();
    };
  }, [initialOrder, orderCacheKey, orderNumber, refreshTick, userId]);

  const viewportStyle = { height: viewportHeight ? `${viewportHeight}px` : '100dvh' };
  const phoneHref = `tel:${WORKSHOP_INFO.phone.replace(/[^+\d]/g, '')}`;
  const mapHref = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${WORKSHOP_INFO.name}, ${WORKSHOP_INFO.address}`)}&travelmode=driving`;
  const openDirections = () => {
    if (!Capacitor.isNativePlatform()) {
      window.open(mapHref, '_blank', 'noopener,noreferrer');
      return;
    }
    void Browser.open({ url: mapHref }).catch(() => window.open(mapHref, '_blank', 'noopener,noreferrer'));
  };
  const handleBuyAgain = useCallback(async () => {
    if (!order || !onBuyAgain || buyAgainLoading) return;
    setBuyAgainLoading(true);
    setBuyAgainError('');
    try {
      const result = await onBuyAgain(order);
      if (result.error) setBuyAgainError(result.error);
    } catch (error) {
      setBuyAgainError(error instanceof Error ? error.message : 'The items could not be added to your cart. Please try again.');
    } finally {
      setBuyAgainLoading(false);
    }
  }, [buyAgainLoading, onBuyAgain, order]);

  useEffect(() => {
    if (!autoBuyAgain || autoBuyAgainHandledRef.current || !order || loading || loadError || !onBuyAgain || !isOrderComplete(order.status)) return;
    autoBuyAgainHandledRef.current = true;
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('buyAgain');
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    } catch {
      // The action still proceeds when history state is unavailable in an embedded WebView.
    }
    void handleBuyAgain();
  }, [autoBuyAgain, handleBuyAgain, loadError, loading, onBuyAgain, order]);

  if (loading) {
    return (
      <main className={screenClass} style={viewportStyle}>
        <OrderHeader orderNumber={orderNumber} onBack={onBack} />
        <div className="relative -mt-px min-h-0 w-full flex-1 overflow-y-auto" aria-label={t('common.loading')}>
          <div className="mx-auto w-full max-w-2xl space-y-3 p-4 sm:p-5">
            <div className="rounded-2xl bg-white ring-1 ring-black/[0.05] p-5 space-y-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <div className="skeleton-shimmer h-10 w-10 rounded-[10px] bg-[#007AFF]/18" />
              <div className="skeleton-shimmer h-6 w-2/3 rounded-lg bg-black/[0.09]" />
              <div className="skeleton-shimmer h-4 w-full rounded bg-[#F2F2F7]" />
            </div>
            <div className="rounded-2xl bg-white ring-1 ring-black/[0.05] p-5 space-y-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <div className="skeleton-shimmer h-4 w-32 rounded bg-black/[0.08]" />
              <div className="skeleton-shimmer h-10 w-full rounded-xl bg-[#F2F2F7]" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="skeleton-shimmer h-24 rounded-2xl bg-white ring-1 ring-black/[0.05]" />
              <div className="skeleton-shimmer h-24 rounded-2xl bg-white ring-1 ring-black/[0.05]" />
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (!order || loadError) {
    return (
      <main className={screenClass} style={viewportStyle}>
        <OrderHeader orderNumber={orderNumber} onBack={onBack} />
        <div className="w-full flex-1">
          <div className="mx-auto w-full max-w-2xl p-4 sm:p-5">
            <div role="alert" className="rounded-2xl border border-[#FF9500]/25 bg-[#FF9500]/[0.08] p-4 text-sm text-[#9A5200]">
              {t('notification.orderLoadFailed')}
            </div>
            <button
              type="button"
              onClick={() => onOpenMyOrders()}
              className="group/cta mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#007AFF] px-4 text-sm font-bold text-white shadow-sm hover:bg-[#0066D6] active:scale-[0.98]"
            >
              <span>{t('notification.openMyOrders')}</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover/cta:translate-x-0.5" />
            </button>
          </div>
        </div>
      </main>
    );
  }

  const cancelled = order.status === 'CANCELLED';
  const activeStage = stageFor(order.status);
  const items = order.order_items || [];
  const units = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const statusTone = cancelled
    ? 'text-[#FF3B30]'
    : order.status === 'COMPLETED' || order.status === 'PICKED_UP'
      ? 'text-[#248A3D]'
      : 'text-[#007AFF]';

  return (
    <main className={screenClass} style={viewportStyle}>
      <OrderHeader orderNumber={order.order_number} onBack={onBack} />

      <div className="relative -mt-px min-h-0 w-full flex-1 overflow-x-hidden overflow-y-auto overscroll-contain">
        <div className="mx-auto w-full max-w-2xl space-y-3.5 px-3 pb-4 pt-4 sm:space-y-4 sm:px-5 sm:pt-5">
        <section className="relative isolate overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
          <PackageCheck aria-hidden="true" className="pointer-events-none absolute right-4 top-6 h-24 w-24 rotate-[-8deg] text-[#007AFF]/[0.06] sm:right-6 sm:h-28 sm:w-28" />
          <div className="relative flex items-center justify-between gap-3">
            <span className="relative ios-icon-tile h-10 w-10 shrink-0 rounded-[10px] bg-[#007AFF] text-white">
              <Truck className="h-5 w-5" strokeWidth={2} />
              <span className="absolute -right-1 -top-1 grid h-4.5 w-4.5 place-items-center rounded-full border-2 border-white bg-[#34C759] text-white">
                <Check className="h-2.5 w-2.5" strokeWidth={3} />
              </span>
            </span>
            <span className={`inline-flex shrink-0 items-center gap-1.5 text-xs font-extrabold ${statusTone}`}>
              {cancelled ? <X className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" strokeWidth={2.8} />}
              <span>{statusKeys[order.status] ? t(statusKeys[order.status]) : order.status.replaceAll('_', ' ').toLowerCase()}</span>
            </span>
          </div>
          <p className="relative mt-4 text-[10px] font-bold uppercase tracking-[0.14em] text-[#007AFF]">
            {t('notification.latestUpdate')}
          </p>
          <h2 className="relative mt-1 max-w-[90%] text-[22px] font-black leading-[1.15] tracking-tight text-[#1C1C1E] sm:text-[26px]">
            {notificationTitle || (statusKeys[order.status] ? t(statusKeys[order.status]) : order.status.replaceAll('_', ' ').toLowerCase())}
          </h2>
          <p className="relative mt-2 max-w-[92%] text-[13.5px] leading-relaxed text-[#636366] sm:text-[14.5px]">
            {notificationBody || (statusDescriptionKeys[order.status] ? t(statusDescriptionKeys[order.status]) : t('notification.statusUpdated'))}
          </p>
          <div className="relative mt-4 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 border-t border-[#E5E5EA] pt-3 text-[11.5px] font-semibold text-[#636366]">
            <span className="inline-flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 shrink-0 text-[#8E8E93]" />
              <span className="font-mono tabular-nums">#{order.order_number}</span>
            </span>
            <span aria-hidden="true" className="text-[#C7C7CC]">·</span>
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Clock3 className="h-3.5 w-3.5 shrink-0 text-[#8E8E93]" />
              <span>{t('notification.placed')} {orderDate(order.created_at, locale)}</span>
            </span>
          </div>
        </section>

        {!cancelled && (
          <section aria-label={t('orders.progress')} className="rounded-2xl bg-white ring-1 ring-black/[0.05] px-4 py-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:px-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="text-[14.5px] font-extrabold text-[#1C1C1E]">{t('notification.progress')}</h3>
              <span className="text-[11.5px] font-extrabold tabular-nums text-[#007AFF]">
                {t('notification.step', { current: activeStage + 1, total: stages.length })}
              </span>
            </div>
            <div className="relative">
              <div className="absolute left-[12.5%] right-[12.5%] top-[17px] h-1.5 rounded-full bg-[#E5E5EA]" aria-hidden="true">
                <span
                  className="block h-full rounded-full bg-[#007AFF] transition-[width] duration-300"
                  style={{ width: `${(activeStage / (stages.length - 1)) * 100}%` }}
                />
              </div>
              <ol className="relative grid grid-cols-4 gap-1">
                {stages.map((stage, index) => {
                  const isDone = index <= activeStage;
                  return (
                    <li key={stage} aria-current={index === activeStage ? 'step' : undefined} className="flex min-w-0 flex-col items-center text-center">
                      <span className={`grid h-[35px] w-[35px] place-items-center rounded-full border-[3px] border-white shadow-sm ${isDone ? 'bg-[#007AFF] text-white' : 'bg-[#E5E5EA] text-[#8E8E93]'}`}>
                        {isDone ? <Check className="h-4 w-4" strokeWidth={3} /> : <span className="text-[11px] font-extrabold tabular-nums">{index + 1}</span>}
                      </span>
                      <span className={`mt-1.5 max-w-full truncate text-[10px] font-bold ${isDone ? 'text-[#1C1C1E]' : 'text-[#8E8E93]'}`}>
                        {t(stage)}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
          </section>
        )}

        <section className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-white ring-1 ring-black/[0.05] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#007AFF] text-white">
              <Package className="h-[18px] w-[18px]" strokeWidth={2} />
            </span>
            <p className="mt-2.5 text-[11.5px] font-semibold text-[#636366]">{t('orders.orderItems')}</p>
            <p className="mt-0.5 text-[18px] font-black tabular-nums text-[#1C1C1E]">
              {t('notification.orderUnits', { count: units })}
            </p>
          </div>
          <div className="rounded-2xl bg-white ring-1 ring-black/[0.05] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#34C759] text-white">
              <span className="text-lg font-black leading-none">₹</span>
            </span>
            <p className="mt-2.5 text-[11.5px] font-semibold text-[#636366]">{t('notification.orderTotal')}</p>
            <p className="mt-0.5 text-[18px] font-black tabular-nums text-[#1C1C1E]">{money(order.total)}</p>
          </div>
        </section>

        <section className="rounded-2xl bg-white ring-1 ring-black/[0.05] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-[14.5px] font-extrabold text-[#1C1C1E]">{t('checkout.orderSummary')}</h3>
            <span className="text-[11px] font-semibold tabular-nums text-[#8E8E93]">
              {t('notification.productCount', { count: items.length })}
            </span>
          </div>
          {items.length ? (
            <div className="divide-y divide-[#E5E5EA]">
              {items.map((item, index) => {
                const options = [
                  item.color,
                  item.selected_thickness && t('orders.thickness', { value: item.selected_thickness }),
                  item.selected_stitch && t('orders.stitch', { value: item.selected_stitch }),
                ].filter(Boolean);
                return (
                  <div key={`${item.product_id || item.product_name}-${index}`} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-1">
                    <div className="grid h-[52px] w-[52px] shrink-0 place-items-center overflow-hidden rounded-2xl bg-[#F2F2F7] text-[#8E8E93]">
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt={item.product_name}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Package className="h-5 w-5" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-extrabold text-[#1C1C1E]">{item.product_name}</p>
                      <p className="mt-0.5 truncate text-[11.5px] text-[#636366]">
                        {options.length ? `${options.join(' · ')} · ` : ''}
                        {t('orders.quantity', { count: item.quantity })}
                      </p>
                      {item.custom_embroidery_text && (
                        <p className="mt-0.5 truncate text-[10.5px] text-[#8E8E93]">
                          {t('orders.embroidery', { value: item.custom_embroidery_text })}
                        </p>
                      )}
                    </div>
                    <p className="shrink-0 text-[13px] font-extrabold tabular-nums text-[#1C1C1E]">
                      {money(Number(item.unit_price || 0) * Number(item.quantity || 0))}
                    </p>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="py-3 text-xs text-[#636366]">{t('orders.noItems')}</p>
          )}
          <div className="mt-3 flex items-center justify-between border-t border-[#E5E5EA] pt-3 text-[12px]">
            <span className="font-medium text-[#636366]">{t('orders.storePickupOrder')}</span>
            <span className="font-extrabold tabular-nums text-[#1C1C1E]">{money(order.total)}</span>
          </div>
        </section>

        <section className="rounded-2xl bg-white ring-1 ring-black/[0.05] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
          <div className="flex items-start gap-3">
            <span className="ios-icon-tile h-9 w-9 shrink-0 rounded-[9px] bg-[#FF3B30] text-white">
              <MapPin className="h-[18px] w-[18px]" strokeWidth={2} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-extrabold text-[#1C1C1E]">
                {t('checkout.pickupAt', { store: order.pickup_store || WORKSHOP_INFO.name })}
              </p>
              <p className="mt-1 text-[12px] leading-relaxed text-[#636366]">{WORKSHOP_INFO.address}</p>
            </div>
            <a
              href={mapHref}
              onClick={(event) => {
                event.preventDefault();
                openDirections();
              }}
              aria-label={t('notification.openMap')}
              className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-2xl bg-[#F2F2F7] text-[#007AFF] transition hover:bg-[#E5E5EA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]"
            >
              <Navigation className="h-5 w-5" />
            </a>
          </div>
        </section>
        </div>
      </div>

      <footer className="shrink-0 border-t border-[#E5E5EA] bg-white/95 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:px-5">
        <div className="mx-auto grid max-w-2xl grid-cols-[1fr_auto] gap-2.5">
          <button
            type="button"
            aria-label={t('notification.openOrderAria', { orderNumber: order.order_number })}
            onClick={() => onOpenMyOrders(order.order_slug)}
            className="group/cta flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#007AFF] px-4 text-sm font-bold text-white shadow-sm transition-all hover:bg-[#0066D6] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#007AFF]/20 active:scale-[0.98]"
          >
            <Store className="h-4.5 w-4.5" />
            <span>{t('notification.openOrder')}</span>
            <span className="sr-only">{t('notification.openOrderSr')}</span>
            <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover/cta:translate-x-0.5" />
          </button>
          <a
            href={phoneHref}
            aria-label={t('notification.callStore')}
            className="grid min-h-12 min-w-12 place-items-center rounded-2xl bg-[#F2F2F7] text-[#007AFF] transition hover:bg-[#E5E5EA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]"
          >
            <Phone className="h-5 w-5" />
          </a>
          {isOrderComplete(order.status) && onBuyAgain && (
            <button
              type="button"
              onClick={() => void handleBuyAgain()}
              disabled={buyAgainLoading}
              className="col-span-2 flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-[#007AFF]/[0.1] px-4 text-xs font-bold text-[#007AFF] transition hover:bg-[#007AFF]/15 disabled:cursor-wait disabled:opacity-60"
            >
              {buyAgainLoading ? <Clock3 className="h-4 w-4 animate-spin" /> : <Package className="h-4 w-4" />}
              <span>{buyAgainLoading ? t('orders.adding') : t('orders.buyAgain')}</span>
            </button>
          )}
          {buyAgainError && (
            <p role="alert" className="col-span-2 rounded-xl bg-[#FF3B30]/[0.1] px-3 py-2 text-xs font-semibold text-[#C62828]">
              {buyAgainError}
            </p>
          )}
        </div>
      </footer>
    </main>
  );
}

function OrderHeader({ orderNumber, onBack }: { orderNumber: string; onBack: () => void }) {
  const { t } = useI18n();
  return (
    <header className="ios-glass-bar relative isolate z-10 shrink-0 overflow-hidden text-[#1C1C1E]">
      <div className="relative z-10 mx-auto flex min-h-[58px] w-full max-w-2xl shrink-0 items-center gap-3 px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 sm:px-5">
        <button
          type="button"
          onClick={onBack}
          aria-label={t('notification.back')}
          className="ios-glass-pill grid h-11 w-11 shrink-0 place-items-center rounded-full text-[#007AFF] transition hover:bg-white/95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]/35 active:scale-95"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#007AFF]">{t('notification.header')}</p>
          <h1 className="truncate text-[19px] font-extrabold leading-tight tracking-tight text-[#1C1C1E] sm:text-[21px]">
            {t('notification.orderUpdate')}
          </h1>
        </div>
        <span className="ios-glass-pill max-w-[44%] shrink-0 truncate rounded-full px-2.5 py-1 font-mono text-xs font-bold tabular-nums text-[#1C1C1E]">
          #{orderNumber}
        </span>
      </div>
    </header>
  );
}
