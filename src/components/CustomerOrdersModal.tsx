import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  CreditCard,
  FileText,
  LoaderCircle,
  MapPin,
  Navigation,
  Package,
  PackageCheck,
  Phone,
  Printer,
  QrCode,
  ReceiptText,
  ShieldCheck,
  Store,
  Truck,
  X,
} from 'lucide-react';
import type { CustomerOrderRecord, Product } from '../types';
import { WORKSHOP_INFO } from '../data/products';
import type { ProductReviewRecord } from '../lib/supabaseReviews';
import { canCancelCustomerOrder, getCustomerOrderTimeline, getOrderPreviewItems, isOrderComplete } from '../lib/orderPresentation';
import { getCustomerOrderDeepLinkLookupKey } from '../lib/customerOrderDeepLink';
import { cancelMyOrder, getMyOrderBySlug, listMyOrderStatusHistory } from '../lib/supabaseOrders';
import { InvoiceTemplate } from './InvoiceTemplate';
import { GuaranteeTerms } from './GuaranteeTerms';
import { PickupQrCard } from './PickupQrCard';
import { ConfirmDialog } from './ConfirmDialog';
import { CustomerOrderDetailsSkeleton, CustomerOrdersListSkeleton } from './AccountPageSkeleton';
import { formatInr, useI18n, type TranslationKey } from '../lib/i18n';
import type { PreferredLanguage } from '../lib/customerPreferences';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';
import { subscribePullToRefresh } from '../lib/pullToRefresh';

interface CustomerOrdersModalProps {
  orders: CustomerOrderRecord[];
  products?: Product[];
  reviews: ProductReviewRecord[];
  loading: boolean;
  error?: string;
  customerName: string;
  currentUserId: string;
  initialOrderSlug?: string | null;
  onInitialOrderOpened?: () => void;
  onSelectOrderRoute?: (orderSlug: string) => void;
  onBackToOrdersRoute?: () => void;
  onClose: () => void;
  onRefresh?: () => Promise<void> | void;
  onNeedHelp?: (order: CustomerOrderRecord) => void;
  onReview: (order: CustomerOrderRecord, productId: string, productTitle: string, review?: ProductReviewRecord) => void;
  onBuyAgain?: (order: CustomerOrderRecord) => Promise<BuyAgainResult>;
}

type OrderFilter = 'all' | 'active' | 'completed' | 'cancelled';
export type BuyAgainResult = { addedCount: number; skippedItems: string[]; error?: string };

type Translate = ReturnType<typeof useI18n>['t'];
const statusName = (status: string, t: Translate) => {
  const keys: Record<string, TranslationKey> = {
    NEW: 'status.received', CONFIRMED: 'status.confirmed', PREPARING: 'status.preparing',
    READY_FOR_PICKUP: 'status.ready', PICKED_UP: 'status.completed', COMPLETED: 'status.completed', CANCELLED: 'status.cancelled',
  };
  return keys[status] ? t(keys[status]) : status.replaceAll('_', ' ').toLowerCase().replace(/^./, (letter) => letter.toUpperCase());
};

const formatMoney = formatInr;
const formatDate = (value: string, includeTime = false, language: PreferredLanguage = 'en') => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat(language === 'bn' ? 'bn-IN' : 'en-IN', includeTime
    ? { dateStyle: 'medium', timeStyle: 'short' }
    : { dateStyle: 'medium' }).format(date);
};

const statusTone = (status: string) => {
  if (status === 'COMPLETED' || status === 'PICKED_UP') return 'bg-[#34C759]/12 text-[#1E7E34]';
  if (status === 'CANCELLED') return 'bg-[#FF3B30]/12 text-[#D70015]';
  if (status === 'READY_FOR_PICKUP') return 'bg-[#007AFF]/12 text-[#007AFF]';
  return 'bg-[#FF9500]/14 text-[#B25E00]';
};

const OrderStatusBadge = ({ status }: { status: string }) => {
  const { t } = useI18n();
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${statusTone(status)}`}>
    {isOrderComplete(status) ? <CheckCircle2 className="h-3 w-3" /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
    {statusName(status, t)}
  </span>;
};

const ProductThumb = ({ name, image, className = '' }: { name: string; image?: string | null; className?: string }) => (
  <div className={`relative grid shrink-0 place-items-center overflow-hidden rounded-xl border border-black/[0.06] bg-[#F2F2F7] ${className}`}>
    {image
      ? <img src={image} alt={name} loading="lazy" className="h-full w-full object-cover" />
      : <Package className="h-4.5 w-4.5 text-[#8E8E93]" aria-hidden="true" />}
  </div>
);

const OrderTimeline = ({ orderId, status, createdAt }: { orderId: string; status: string; createdAt: string }) => {
  const { t, language } = useI18n();
  const historyCacheKey = `user:order-history:${orderId}`;
  const [history, setHistory] = useState<{ to_status: string; created_at: string }[]>(
    () => readSwrCache<{ to_status: string; created_at: string }[]>(historyCacheKey) ?? [],
  );
  const [historyLoading, setHistoryLoading] = useState(
    () => readSwrCache(historyCacheKey) === undefined,
  );
  const [historyError, setHistoryError] = useState(false);

  useEffect(() => {
    let active = true;
    const cached = readSwrCache<{ to_status: string; created_at: string }[]>(historyCacheKey);
    if (cached !== undefined) {
      setHistory(cached);
      setHistoryLoading(false);
    } else {
      setHistoryLoading(true);
    }
    setHistoryError(false);
    const refreshHistory = () =>
      listMyOrderStatusHistory(orderId)
        .then((rows) => {
          if (active) {
            setHistory(rows);
            writeSwrCache(historyCacheKey, rows);
          }
        })
        .catch(() => {
          if (active && cached === undefined) setHistoryError(true);
        })
        .finally(() => {
          if (active) setHistoryLoading(false);
        });
    void refreshHistory();
    const unsubscribePtr = subscribePullToRefresh(refreshHistory);
    return () => {
      active = false;
      unsubscribePtr();
    };
  }, [historyCacheKey, orderId, status]);

  const steps = getCustomerOrderTimeline(status, createdAt, history);
  const currentIndex = steps.findIndex((step) => step.state === 'current');
  const iconFor = (key: string) => key === 'placed' ? Package
    : key === 'confirmed' ? ShieldCheck
      : key === 'ready' ? MapPin
        : key === 'cancelled' ? X : PackageCheck;

  return (
    <div id="customer-order-progress" aria-label={t('orders.progress')} className="overflow-hidden rounded-2xl ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] bg-white px-3.5 py-3">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div><p className="text-[10px] font-medium uppercase tracking-[0.06em] text-[#8E8E93]">{t('orders.progress')}</p><p className="mt-0.5 text-[14px] font-semibold text-[#1C1C1E]">{statusName(status, t)}</p></div>
        <span className="rounded-full bg-[#007AFF]/12 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#007AFF] tabular-nums">{currentIndex + 1} / {steps.length}</span>
      </div>
      {historyLoading && (
        <p
          role="status"
          className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-[#F2F2F7] px-2.5 py-1 text-[11px] font-medium text-[#636366]"
        >
          <LoaderCircle className="h-3 w-3 animate-spin text-[#007AFF]" aria-hidden="true" />
          {t('orders.loadingDates')}
        </p>
      )}
      {historyError && <p role="alert" className="mb-2 rounded-xl bg-[#FF9500]/12 px-2.5 py-1.5 text-[11px] font-medium text-[#B25E00]">{t('orders.datesFailed')}</p>}
      {!historyLoading && !historyError && history.length === 0 && <p className="mb-2 text-[11px] font-normal text-[#6E6E73]">{t('orders.noChanges')}</p>}
      {status === 'CANCELLED' && <p className="mb-2 rounded-xl bg-[#FF3B30]/10 px-2.5 py-1.5 text-[11px] font-medium text-[#D70015]">{t('orders.cancelledHelp')}</p>}
      <ol className="space-y-0" aria-label={t('orders.progress')}>
        {steps.map((step, index) => {
          const Icon = iconFor(step.key);
          const highlighted = step.state !== 'upcoming';
          const isCancelledStep = step.key === 'cancelled';
          const stepBg = highlighted ? (isCancelledStep ? 'bg-[#FF3B30] text-white' : isOrderComplete(status) ? 'bg-[#34C759] text-white' : 'bg-[#007AFF] text-white') : 'bg-[#F2F2F7] text-[#8E8E93]';
          return <li key={step.key} className="flex gap-2.5">
            <div className="flex w-7 shrink-0 flex-col items-center">
              <span className={`grid h-7 w-7 place-items-center rounded-full ${stepBg} ${step.state === 'current' ? 'ring-2 ring-[#007AFF]/20' : ''}`}>
                {step.state === 'complete' ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Icon className="h-3.5 w-3.5" aria-hidden="true" />}
              </span>
              {index < steps.length - 1 && <span className={`min-h-3 w-0.5 flex-1 ${step.state === 'complete' ? 'bg-[#007AFF]' : 'bg-[#E5E5EA]'}`} />}
            </div>
            <div className={`min-w-0 flex-1 ${index < steps.length - 1 ? 'pb-2.5' : ''}`}>
              <p className={`text-[13px] font-semibold ${highlighted ? 'text-[#1C1C1E]' : 'text-[#8E8E93]'}`}>{step.key === 'placed' ? t('status.received') : step.key === 'confirmed' ? t('status.confirmed') : step.key === 'ready' ? t('status.ready') : step.key === 'cancelled' ? t('status.cancelled') : t('status.completed')}</p>
              <p className="mt-0.5 text-[11px] font-normal text-[#6E6E73]">
                {step.timestamp ? formatDate(step.timestamp, true, language) : step.state === 'current' ? t('orders.currentStatus') : step.state === 'complete' ? t('orders.previousStep') : t('orders.awaitingUpdate')}
              </p>
            </div>
          </li>;
        })}
      </ol>
    </div>
  );
};

export const CustomerOrdersModal: React.FC<CustomerOrdersModalProps> = ({ orders, products = [], reviews, loading, error, customerName, currentUserId, initialOrderSlug, onInitialOrderOpened, onSelectOrderRoute, onBackToOrdersRoute, onClose, onRefresh, onNeedHelp, onReview, onBuyAgain }) => {
  const { t } = useI18n();
  const [filter, setFilter] = useState<OrderFilter>('all');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const initialOrderHandled = useRef<string | null>(null);
  const [directOrder, setDirectOrder] = useState<CustomerOrderRecord | null>(null);
  const [directOrderLoading, setDirectOrderLoading] = useState(false);
  const [directOrderNotFound, setDirectOrderNotFound] = useState(false);
  const [invoiceOrder, setInvoiceOrder] = useState<CustomerOrderRecord | null>(null);
  const selectedOrder = orders.find((order) => order.id === selectedOrderId)
    || (directOrder?.id === selectedOrderId ? directOrder : null);
  const showOrderDetailsSkeleton =
    !selectedOrder && Boolean(initialOrderSlug) && (directOrderLoading || loading) && !directOrderNotFound && !error;
  const completedCount = orders.filter((order) => isOrderComplete(order.status)).length;
  const activeCount = orders.filter((order) => !isOrderComplete(order.status) && order.status !== 'CANCELLED').length;
  const filteredOrders = useMemo(() => orders.filter((order) => {
    if (filter === 'active') return !isOrderComplete(order.status) && order.status !== 'CANCELLED';
    if (filter === 'completed') return isOrderComplete(order.status);
    if (filter === 'cancelled') return order.status === 'CANCELLED';
    return true;
  }), [filter, orders]);

  useEffect(() => {
    if (!onRefresh) return;
    let refreshing = false;
    const refresh = () => {
      if (refreshing || document.visibilityState === 'hidden') return Promise.resolve();
      refreshing = true;
      return Promise.resolve(onRefresh())
        .catch(() => undefined)
        .finally(() => { refreshing = false; });
    };
    const interval = window.setInterval(() => void refresh(), 20000);
    window.addEventListener('focus', refresh);
    const unsubscribePtr = subscribePullToRefresh(() => Promise.resolve(onRefresh()));
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', refresh);
      unsubscribePtr();
    };
  }, [onRefresh]);

  useEffect(() => {
    if (!initialOrderSlug) {
      if (initialOrderHandled.current) {
        initialOrderHandled.current = null;
        setSelectedOrderId(null);
        setDirectOrder(null);
        setDirectOrderNotFound(false);
      }
      setDirectOrderLoading(false);
      return;
    }
    const lookupKey = getCustomerOrderDeepLinkLookupKey(currentUserId, initialOrderSlug);
    if (!lookupKey) return;
    if (loading || !currentUserId) return;
    // Prefer the already-loaded list: on slow connections the direct fetch can
    // take seconds, but the target order usually arrives with the list first.
    const shouldAutoOpenInvoice = () => {
      if (typeof window === 'undefined') return false;
      const params = new URLSearchParams(window.location.search);
      return params.get('view') === 'invoice' || Boolean(params.get('verify'));
    };

    const targetOrder = orders.find((order) => order.order_slug?.toLowerCase() === initialOrderSlug.toLowerCase());
    if (targetOrder) {
      const alreadyOpen = selectedOrderId === targetOrder.id;
      initialOrderHandled.current = lookupKey;
      setDirectOrderLoading(false);
      setDirectOrderNotFound(false);
      if (!alreadyOpen) {
        setDirectOrder(null);
        setSelectedOrderId(targetOrder.id);
        if (shouldAutoOpenInvoice()) {
          setInvoiceOrder(targetOrder);
        }
        onInitialOrderOpened?.();
      }
      return;
    }
    if (initialOrderHandled.current === lookupKey) return;
    const slugCacheKey = `user:${currentUserId}:order-slug:${initialOrderSlug.toLowerCase()}`;
    const cachedOrder = readSwrCache<CustomerOrderRecord>(slugCacheKey);
    if (selectedOrderId && !cachedOrder) setSelectedOrderId(null);
    if (cachedOrder) {
      setDirectOrder(cachedOrder);
      setSelectedOrderId(cachedOrder.id);
      setDirectOrderLoading(false);
      if (shouldAutoOpenInvoice()) {
        setInvoiceOrder(cachedOrder);
      }
      onInitialOrderOpened?.();
    } else {
      setDirectOrder(null);
      setDirectOrderLoading(true);
    }
    setDirectOrderNotFound(false);
    let active = true;
    initialOrderHandled.current = lookupKey;
    void getMyOrderBySlug(currentUserId, initialOrderSlug)
      .then((result) => {
        if (!active) return;
        if (!result) {
          if (!cachedOrder) setDirectOrderNotFound(true);
          return;
        }
        writeSwrCache(slugCacheKey, result);
        setDirectOrder(result);
        setSelectedOrderId(result.id);
        if (!cachedOrder) {
          if (shouldAutoOpenInvoice()) {
            setInvoiceOrder(result);
          }
          onInitialOrderOpened?.();
        }
      })
      .catch(() => { if (active && !cachedOrder) setDirectOrderNotFound(true); })
      .finally(() => { if (active) setDirectOrderLoading(false); });
    return () => { active = false; };
  }, [currentUserId, initialOrderSlug, loading, onInitialOrderOpened, orders, selectedOrderId]);

  const openInvoice = (order: CustomerOrderRecord) => setInvoiceOrder(order);

  return (
    <>
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="customer-orders-title">
      <motion.button type="button" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} aria-label={t('orders.close')} className="fixed inset-0 bg-black/40 backdrop-blur-[2px]" />
      <motion.section
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.99 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        className="ios-glass-canvas relative z-10 flex h-[100dvh] w-full max-w-full flex-col overflow-hidden overflow-x-hidden shadow-2xl sm:h-[85vh] sm:max-h-[760px] sm:max-w-[540px] sm:rounded-[28px] sm:border sm:border-black/[0.08] text-[#1C1C1E]"
      >
        <header className="ios-glass-bar relative isolate shrink-0 overflow-hidden px-3.5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 text-[#1C1C1E] sm:px-4">
          <div className="relative z-10 flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-start gap-2.5">
              {selectedOrder && <button type="button" onClick={() => { setSelectedOrderId(null); onBackToOrdersRoute?.(); }} aria-label={t('orders.backAll')} className="ios-glass-pill mt-0.5 grid h-8.5 w-8.5 shrink-0 place-items-center rounded-full text-[#007AFF] transition hover:bg-white/95 active:scale-95"><ArrowLeft className="h-4 w-4" /></button>}
              <div className="min-w-0">
                <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#007AFF]"><Store className="h-3 w-3 shrink-0" /><span className="truncate">{t('orders.pickupOrders')}</span></p>
                <h2 id="customer-orders-title" className="mt-0.5 truncate text-[17px] font-bold tracking-tight text-[#1C1C1E] sm:text-[18px]">{selectedOrder || showOrderDetailsSkeleton ? t('orders.details') : t('orders.title')}</h2>
                <p className="truncate text-[11px] font-medium text-[#636366]">{selectedOrder ? `Order #${selectedOrder.order_number}` : showOrderDetailsSkeleton ? t('common.loading') : t('orders.subtitle')}</p>
              </div>
            </div>
            <button type="button" onClick={onClose} aria-label={t('orders.close')} className="ios-glass-pill grid h-8.5 w-8.5 shrink-0 place-items-center rounded-full text-[#3C3C43] transition hover:bg-white/95 active:scale-95"><X className="h-4 w-4" /></button>
          </div>
          {!selectedOrder && !showOrderDetailsSkeleton && (
            <div className="relative z-10 mt-2.5 grid grid-cols-3 gap-1.5 sm:gap-2">
              <SummaryTile label={t('orders.all')} value={orders.length} tone="bg-[#007AFF]" icon={<Package className="h-4 w-4" strokeWidth={2} />} />
              <SummaryTile label={t('orders.inProgress')} value={activeCount} tone="bg-[#FF9500]" icon={<Clock3 className="h-4 w-4" strokeWidth={2} />} />
              <SummaryTile label={t('orders.completed')} value={completedCount} tone="bg-[#34C759]" icon={<CheckCircle2 className="h-4 w-4" strokeWidth={2} />} />
            </div>
          )}
        </header>

        <AnimatePresence mode="wait" initial={false}>
          {selectedOrder ? (
            <motion.div key="details" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -8 }} transition={{ duration: 0.16 }} className="relative bg-[#F2F2F7] min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-3 py-3 sm:px-4 sm:py-3.5">
              <div className="relative z-10">
                <OrderDetails order={selectedOrder} products={products} customerName={customerName} reviews={reviews} onRefresh={onRefresh} onInvoice={() => openInvoice(selectedOrder)} onReview={onReview} onBuyAgain={onBuyAgain} onNeedHelp={onNeedHelp ? () => onNeedHelp(selectedOrder) : undefined} />
              </div>
            </motion.div>
          ) : showOrderDetailsSkeleton ? (
            <motion.div key="details-loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.14 }} className="relative bg-[#F2F2F7] min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-3 py-3 sm:px-4 sm:py-3.5">
              <div className="relative z-10">
                <CustomerOrderDetailsSkeleton label={t('common.loading')} />
              </div>
            </motion.div>
          ) : (
            <motion.div key="list" initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 8 }} transition={{ duration: 0.16 }} className="relative bg-[#F2F2F7] min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-3 py-3 sm:px-4 sm:py-3.5">
              <div className="relative z-10">
              {directOrderNotFound && <p role="alert" className="mb-2 rounded-xl bg-[#FF9500]/12 px-3 py-2 text-xs font-medium text-[#B25E00]">{t('orders.notFound')}</p>}
              <div className="mb-2.5 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar" role="tablist" aria-label={t('orders.filterOrders')}>
                {([
                  ['all', 'orders.all', orders.length],
                  ['active', 'orders.inProgress', activeCount],
                  ['completed', 'orders.completed', completedCount],
                  ['cancelled', 'orders.cancelled', orders.filter((order) => order.status === 'CANCELLED').length],
                ] as [OrderFilter, TranslationKey, number][]).map(([value, labelKey, count]) => (
                  <button key={value} type="button" role="tab" aria-selected={filter === value} onClick={() => setFilter(value)} className={`inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition ${filter === value ? 'bg-[#007AFF] text-white shadow-[0_6px_16px_-6px_rgba(0,122,255,0.45)]' : 'bg-white ring-1 ring-black/[0.06] text-[#1C1C1E] hover:bg-white/95'}`}>
                    {t(labelKey)}<span className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${filter === value ? 'bg-white/20 text-white' : 'bg-[#F2F2F7] text-[#636366]'}`}>{count}</span>
                  </button>
                ))}
              </div>
              {error ? (
                <div role="alert" className="rounded-2xl bg-white ring-1 ring-[#FF3B30]/25 px-4 py-4 text-center">
                  <p className="text-sm font-semibold text-[#D70015]">{t('orders.error')}</p>
                  <p className="mt-1 text-xs text-[#6E6E73]">{error}</p>
                  <button type="button" onClick={() => void onRefresh?.()} className="mt-2.5 min-h-9 rounded-full bg-[#007AFF] hover:bg-[#0066D6] px-4 py-1 text-xs font-semibold text-white">{t('orders.tryAgain')}</button>
                </div>
              ) : loading ? (
                <CustomerOrdersListSkeleton count={3} label={t('common.loading')} />
              ) : filteredOrders.length === 0 ? (
                <div className="grid min-h-[200px] place-items-center rounded-2xl bg-white ring-1 ring-black/[0.05] px-4 py-6 text-center shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                  <div><span className="ios-icon-tile mx-auto grid h-11 w-11 place-items-center rounded-[11px] bg-[#007AFF] text-white"><Package className="h-5 w-5" strokeWidth={2} /></span><h3 className="mt-2.5 text-[15px] font-semibold text-[#1C1C1E]">{orders.length ? t('orders.emptyFilter') : t('orders.emptyTitle')}</h3><p className="mx-auto mt-1 max-w-[240px] text-[12px] leading-relaxed text-[#6E6E73]">{orders.length ? t('orders.tryFilter') : t('orders.emptyBody')}</p></div>
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredOrders.map((order, index) => <OrderCard key={order.id} order={order} index={index} onOpen={() => { setSelectedOrderId(order.id); onSelectOrderRoute?.(order.order_slug); }} onInvoice={() => openInvoice(order)} />)}
                </div>
              )}
              <p className="mt-3 flex items-center justify-center gap-1.5 pb-1 text-[11px] font-normal text-[#8E8E93]"><ShieldCheck className="h-3.5 w-3.5 text-[#34C759]" />{t('orders.private')}</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.section>
    </div>
    {invoiceOrder && (
      <div className="fixed inset-0 z-[80] overflow-y-auto bg-[#F2F2F7]">
        <InvoiceTemplate order={invoiceOrder} products={products} onClose={() => setInvoiceOrder(null)} />
      </div>
    )}
    </>
  );
};

const SummaryTile = ({ label, value, icon, tone }: { label: string; value: number; icon: React.ReactNode; tone: string }) => (
  <div className="bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] rounded-2xl px-2.5 py-2 flex items-center gap-2">
    <span className={`ios-icon-tile h-7 w-7 rounded-[7px] text-white shrink-0 ${tone}`}>{icon}</span>
    <div className="min-w-0">
      <span className="block truncate text-[10px] font-medium text-[#6E6E73]">{label}</span>
      <p className="text-[14px] font-bold leading-tight text-[#1C1C1E] tabular-nums">{value}</p>
    </div>
  </div>
);

const OrderCard = ({ order, index, onOpen, onInvoice }: { order: CustomerOrderRecord; index: number; onOpen: () => void; onInvoice: () => void }) => {
  const { t, language } = useI18n();
  const previews = getOrderPreviewItems(order.order_items || []);
  const units = (order.order_items || []).reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const itemCount = (order.order_items || []).length;
  const complete = isOrderComplete(order.status);
  return (
    <motion.article initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index * 0.035, 0.16), duration: 0.22 }} className="overflow-hidden rounded-2xl ring-1 ring-black/[0.05] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition hover:ring-black/[0.1]">
      <button type="button" onClick={onOpen} aria-label={t('orders.viewDetailsFor', { orderNumber: order.order_number })} className="block w-full p-3 text-left sm:p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5"><span className="font-mono text-[11px] font-semibold tracking-wide text-[#1C1C1E]">#{order.order_number}</span><span className="text-[#C7C7CC]">·</span><span className="text-[10.5px] font-medium text-[#6E6E73]">{formatDate(order.created_at, false, language)}</span></div>
            <p className="mt-0.5 truncate text-[13.5px] font-semibold text-[#1C1C1E]">{previews[0]?.product_name || t('orders.storePickupOrder')}{itemCount > 1 ? <span className="font-normal text-[#6E6E73]"> {t('orders.moreItems', { count: itemCount - 1 })}</span> : null}</p>
            <p className="mt-0.5 text-[11px] font-normal text-[#6E6E73]">{t('orders.unitsCount', { count: units })}{order.vehicle_model ? ` · ${order.vehicle_model}` : ''}</p>
          </div>
          <OrderStatusBadge status={order.status} />
        </div>
        <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl bg-[#F2F2F7] p-2">
          <div className="flex min-w-0 items-center">
            {previews.slice(0, 3).map((item, imageIndex) => <ProductThumb key={`${item.product_id}-${imageIndex}`} name={item.product_name} image={item.image_url} className={`h-9 w-9 ${imageIndex ? '-ml-2 ring-2 ring-[#F2F2F7]' : ''}`} />)}
            {previews.length > 3 && <span className="-ml-2 grid h-9 w-9 shrink-0 place-items-center rounded-xl border-2 border-[#F2F2F7] bg-[#007AFF] text-[10px] font-bold text-white">+{previews.length - 3}</span>}
            {!previews.length && <ProductThumb name="Order" className="h-9 w-9" />}
            <span className="ml-2 min-w-0 truncate text-[11px] font-medium text-[#636366]">{previews.length > 1 ? t('orders.productCount', { count: previews.length }) : t('orders.orderItems')}</span>
          </div>
          <div className="shrink-0 text-right"><p className="text-[9.5px] font-medium uppercase tracking-[0.04em] text-[#8E8E93]">{t('orders.total')}</p><p className="mt-0.5 text-[14px] font-bold text-[#1C1C1E] tabular-nums">{formatMoney(order.total)}</p></div>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 text-[11px] font-medium text-[#6E6E73]"><span className="inline-flex items-center gap-1"><CreditCard className="h-3.5 w-3.5 text-[#8E8E93]" />{order.payment_status?.toLowerCase() === 'paid' ? t('orders.paid') : t('orders.payAtStore')}</span><span className="inline-flex items-center gap-0.5 font-semibold text-[#007AFF]">{t('orders.viewDetails')}<ChevronRight className="h-3.5 w-3.5 text-[#C7C7CC]" /></span></div>
        {order.status === 'READY_FOR_PICKUP' && <p className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[#34C759]/12 px-2.5 py-0.5 text-[10px] font-semibold text-[#1E7E34]"><QrCode className="h-3 w-3" />{t('orders.qrReady')}</p>}
      </button>
      {complete && <div className="flex items-center justify-between gap-2 border-t border-[#E5E5EA] bg-[#34C759]/[0.06] px-3.5 py-2"><span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E7E34]"><CheckCircle2 className="h-3.5 w-3.5" />{t('orders.invoiceReady')}</span><button type="button" onClick={onInvoice} className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full bg-white px-3 py-0.5 text-[11px] font-semibold text-[#007AFF] ring-1 ring-black/[0.06] transition hover:bg-[#F2F2F7]"><Printer className="h-3 w-3" />{t('orders.viewInvoice')}</button></div>}
    </motion.article>
  );
};

export const OrderDetails = ({ order: sourceOrder, products = [], customerName, reviews, onRefresh, onInvoice, onReview, onBuyAgain, onNeedHelp }: { order: CustomerOrderRecord; products?: Product[]; customerName: string; reviews: ProductReviewRecord[]; onRefresh?: CustomerOrdersModalProps['onRefresh']; onInvoice: () => void; onReview: CustomerOrdersModalProps['onReview']; onBuyAgain?: CustomerOrdersModalProps['onBuyAgain']; onNeedHelp?: () => void }) => {
  const { t, language } = useI18n();
  const [cancelledAfterSuccess, setCancelledAfterSuccess] = useState(false);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState('');
  const [cancelSubmitting, setCancelSubmitting] = useState(false);
  const cancelRequestLock = useRef(false);
  const [buyAgainSubmitting, setBuyAgainSubmitting] = useState(false);
  const [buyAgainError, setBuyAgainError] = useState('');
  const buyAgainRequestLock = useRef(false);
  useEffect(() => {
    setCancelledAfterSuccess(false);
    setCancelDialogOpen(false);
    setCancelReason('');
    setCancelError('');
    cancelRequestLock.current = false;
    setBuyAgainError('');
    buyAgainRequestLock.current = false;
  }, [sourceOrder.id, sourceOrder.status]);
  const order = cancelledAfterSuccess ? { ...sourceOrder, status: 'CANCELLED' } : sourceOrder;
  const complete = isOrderComplete(order.status);
  const items = useMemo(() => order.order_items || [], [order.order_items]);
  const isPaid = order.payment_status?.toLowerCase() === 'paid';
  const cancelledUnpaid = order.status === 'CANCELLED' && !isPaid;
  const displayedPaymentStatus = isPaid ? t('orders.paid') : cancelledUnpaid ? t('orders.cancelledUnpaid') : t('orders.paymentPending');
  const canCancel = canCancelCustomerOrder(order.status, order.payment_status);
  const paymentMethod = cancelledUnpaid ? t('orders.paymentMethodCancelled') : order.payment_method === 'PAY_ONLINE' ? 'UPI online' : 'Pay at workshop on pickup';
  const phoneHref = `tel:${WORKSHOP_INFO.phone.replace(/[^+\d]/g, '')}`;
  const mapHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${WORKSHOP_INFO.name}, ${WORKSHOP_INFO.address}`)}`;
  const units = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const guaranteeTarget = useMemo(() => {
    for (const item of items) {
      const matched = products.find(
        (p) =>
          (item.product_id && (p.id === item.product_id || p.slug === item.product_id)) ||
          String(p.title || '').trim().toLowerCase() === String(item.product_name || '').trim().toLowerCase(),
      );
      if (matched?.guaranteeValidUntil || matched?.id || item.product_id) {
        return {
          productId: matched?.id || item.product_id || null,
          productSlug: matched?.slug || null,
          guaranteeDate: matched?.guaranteeValidUntil || null,
        };
      }
    }
    return null;
  }, [items, products]);
  const handleCancelOrder = async () => {
    if (cancelRequestLock.current || cancelSubmitting) return;
    cancelRequestLock.current = true;
    setCancelSubmitting(true);
    setCancelError('');
    try {
      const result = await cancelMyOrder(order.order_number, cancelReason);
      if (result.error || !result.data || result.data.status !== 'CANCELLED') {
        setCancelError(result.error?.message || 'The cancellation service did not confirm this order.');
        return;
      }
      setCancelledAfterSuccess(true);
      setCancelDialogOpen(false);
      setCancelReason('');
      try {
        await onRefresh?.();
      } catch {
        // The server has already confirmed cancellation; keep the local status updated.
      }
    } catch (error) {
      setCancelError(error instanceof Error ? error.message : 'This order could not be cancelled. Please try again.');
    } finally {
      cancelRequestLock.current = false;
      setCancelSubmitting(false);
    }
  };
  const handleBuyAgain = async () => {
    if (buyAgainRequestLock.current || buyAgainSubmitting || !onBuyAgain) return;
    buyAgainRequestLock.current = true;
    setBuyAgainSubmitting(true);
    setBuyAgainError('');
    try {
      const result = await onBuyAgain(order);
      if (result.error) setBuyAgainError(result.error);
    } catch (error) {
      setBuyAgainError(error instanceof Error ? error.message : 'The items could not be added to your cart. Please try again.');
    } finally {
      buyAgainRequestLock.current = false;
      setBuyAgainSubmitting(false);
    }
  };
  return (
    <div className="space-y-2.5 pb-2">
      <section className="overflow-hidden rounded-2xl ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] bg-white">
        <div className="flex items-start justify-between gap-2.5 p-3 sm:p-3.5">
          <div className="flex min-w-0 items-center gap-3"><span className={`ios-icon-tile grid h-9 w-9 shrink-0 place-items-center rounded-[9px] text-white ${order.status === 'CANCELLED' ? 'bg-[#FF3B30]' : complete ? 'bg-[#34C759]' : 'bg-[#007AFF]'}`}><Package className="h-[18px] w-[18px]" strokeWidth={2} /></span><div className="min-w-0"><p className="text-[10.5px] font-medium uppercase tracking-[0.04em] text-[#8E8E93]">{formatDate(order.created_at, true, language)}</p><h2 className="mt-0.5 text-[15px] font-bold tracking-tight text-[#1C1C1E]">{statusName(order.status, t)}</h2><p className="mt-0.5 text-[11.5px] leading-snug text-[#6E6E73]">{order.status === 'CANCELLED' ? t('orders.currentlyCancelled') : t('orders.keepUpdatedShort')}</p></div></div>
          <OrderStatusBadge status={order.status} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E5EA] px-3.5 py-2.5"><span className="font-mono text-[11px] font-semibold text-[#1C1C1E]">#{order.order_number}</span><span className="text-[11px] font-medium text-[#6E6E73]">{t('orders.itemsCount', { count: items.length })} · {t('orders.unitsCount', { count: units })}</span>{complete && <button type="button" onClick={onInvoice} className="banner-cta-shine group/cta inline-flex min-h-8 items-center gap-1 rounded-full bg-[#007AFF] hover:bg-[#0066D6] px-3 py-1 text-[11px] font-semibold text-white active:scale-95"><Printer className="h-3 w-3" />{t('orders.viewInvoice')}</button>}</div>
      </section>

      {canCancel && <section className="flex items-center justify-between gap-2.5 rounded-2xl ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] bg-white p-3 sm:p-3.5"><div className="min-w-0"><p className="text-[13px] font-semibold text-[#1C1C1E]">{t('orders.cancelPrompt')}</p><p className="mt-0.5 text-[11px] leading-snug text-[#6E6E73]">{t('orders.cancelInfo')}</p></div><button type="button" onClick={() => { setCancelError(''); setCancelDialogOpen(true); }} className="inline-flex min-h-8.5 shrink-0 items-center justify-center gap-1 rounded-full bg-[#FF3B30]/12 px-3 text-[11.5px] font-semibold text-[#D70015] transition hover:bg-[#FF3B30]/18"><X className="h-3.5 w-3.5" />{t('orders.cancelOrder')}</button></section>}

      {complete && onBuyAgain && <section className="rounded-2xl ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] bg-white p-3 sm:p-3.5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0"><p className="text-[13px] font-semibold text-[#1C1C1E]">{t('orders.buyAgainTitle')}</p><p className="mt-0.5 text-[11.5px] leading-snug text-[#6E6E73]">{t('orders.buyAgainHint')}</p></div>
          <button type="button" onClick={() => void handleBuyAgain()} disabled={buyAgainSubmitting} className="banner-cta-shine group/cta inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#007AFF] hover:bg-[#0066D6] px-3.5 text-[12px] font-semibold text-white shadow-[0_4px_12px_-4px_rgba(0,122,255,0.45)] transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-60">
            {buyAgainSubmitting ? <><LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />{t('orders.adding')}</> : <><Package className="h-3.5 w-3.5 transition-transform duration-200 group-hover/cta:translate-x-0.5" />{t('orders.buyAgain')}</>}
          </button>
        </div>
        {buyAgainError && <p role="alert" className="mt-2 rounded-xl bg-[#FF3B30]/10 px-2.5 py-1.5 text-[11px] font-medium text-[#D70015]">{buyAgainError}</p>}
      </section>}

      <OrderTimeline key={order.id} orderId={order.id} status={order.status} createdAt={order.created_at} />
      <PickupQrCard order={order} onRefresh={onRefresh} />

      <section className="rounded-2xl ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] bg-white p-3 sm:p-3.5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <img src="/images/rofik-godi-store.webp" alt="Rofik Godi Centre storefront" className="h-20 w-full shrink-0 rounded-xl object-cover sm:h-18 sm:w-20" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex items-center gap-2"><span className="ios-icon-tile h-7 w-7 rounded-[7px] bg-[#FF3B30] text-white shrink-0"><MapPin className="h-4 w-4" strokeWidth={2} /></span><h3 className="text-[12px] font-semibold text-[#1C1C1E]">{t('orders.pickupFromStore')}</h3></div>
              <a href={mapHref} target="_blank" rel="noreferrer" className="inline-flex min-h-7 shrink-0 items-center gap-1 rounded-full bg-[#007AFF]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#007AFF] hover:bg-[#007AFF]/18"><Navigation className="h-3 w-3" />{t('orders.openMap')}</a>
            </div>
            <p className="mt-1.5 text-[13px] font-semibold text-[#1C1C1E]">{order.pickup_store || WORKSHOP_INFO.name}</p>
            <p className="mt-0.5 text-[11.5px] leading-snug text-[#6E6E73] break-words">{WORKSHOP_INFO.address}</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5">
              <p className="inline-flex items-center gap-1 text-[11px] text-[#636366]"><Clock3 className="h-3 w-3 shrink-0 text-[#FF9500]" />{WORKSHOP_INFO.workingHours}</p>
              <a href={phoneHref} className="inline-flex items-center gap-1 text-[11px] font-medium text-[#007AFF]"><Phone className="h-3 w-3 shrink-0" />{WORKSHOP_INFO.phone}</a>
            </div>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] bg-white">
        <div className="flex items-center justify-between border-b border-[#E5E5EA] px-3.5 py-2.5"><div className="flex items-center gap-2.5"><span className="ios-icon-tile grid h-8 w-8 place-items-center rounded-[8px] bg-[#007AFF] text-white"><Package className="h-[18px] w-[18px]" strokeWidth={2} /></span><h3 className="text-[14px] font-semibold text-[#1C1C1E]">{t('orders.itemsCount', { count: items.length })}</h3></div><p className="text-[11px] font-medium text-[#6E6E73]">{t('orders.unitsCount', { count: units })}</p></div>
        <div className="divide-y divide-[#E5E5EA] px-3.5">
          {items.map((item, index) => {
            const productReview = reviews.find((review) => review.order_id === order.id && review.product_id === item.product_id);
            const reviewable = complete && Boolean(item.product_id && /^[0-9a-f-]{36}$/i.test(item.product_id));
            return <div key={`${item.product_id || item.product_name}-${index}`} className="flex items-center gap-2.5 py-2.5">
              <ProductThumb name={item.product_name} image={item.image_url} className="h-10 w-10 rounded-xl" />
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-[13px] font-semibold leading-snug text-[#1C1C1E]">{item.product_name}</p>
                <p className="mt-0.5 text-[11px] text-[#6E6E73]">{item.color ? `${item.color} · ` : ''}{t('orders.quantity', { count: item.quantity })}</p>
                {(item.selected_thickness || item.selected_stitch || item.custom_embroidery_text) && <p className="mt-0.5 text-[10.5px] leading-snug text-[#6E6E73]">{[item.selected_thickness && t('orders.thickness', { value: item.selected_thickness }), item.selected_stitch && t('orders.stitch', { value: item.selected_stitch }), item.custom_embroidery_text && t('orders.embroidery', { value: item.custom_embroidery_text })].filter(Boolean).join(' · ')}</p>}
                {productReview?.is_verified_purchase && <p className="mt-0.5 text-[10.5px] font-semibold text-[#34C759]">{t('orders.verifiedPurchase')}</p>}
                {reviewable && <button type="button" onClick={() => onReview(order, item.product_id!, item.product_name, productReview)} className="mt-0.5 min-h-7 text-[11.5px] font-semibold text-[#007AFF] hover:underline">{productReview ? t('orders.editReview') : t('orders.rateItem')}</button>}
              </div>
              <div className="shrink-0 text-right"><p className="text-[13px] font-bold text-[#1C1C1E] tabular-nums">{formatMoney(Number(item.unit_price || 0) * Number(item.quantity || 0))}</p><p className="mt-0.5 text-[10.5px] text-[#8E8E93]">{t('orders.quantity', { count: item.quantity })}</p></div>
            </div>;
          })}
          {!items.length && <p className="py-5 text-center text-xs text-[#6E6E73]">{t('orders.noItems')}</p>}
        </div>
      </section>

      {guaranteeTarget && (
        <GuaranteeTerms
          variant="compact"
          productId={guaranteeTarget.productId}
          productSlug={guaranteeTarget.productSlug}
          guaranteeDate={guaranteeTarget.guaranteeDate}
        />
      )}

      <section className="rounded-2xl ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] bg-white p-3 sm:p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="flex items-center gap-2.5 text-[14px] font-semibold text-[#1C1C1E]"><span className="ios-icon-tile grid h-8 w-8 place-items-center rounded-[8px] bg-[#34C759] text-white"><CreditCard className="h-[18px] w-[18px]" strokeWidth={2} /></span>{t('orders.paymentDetails')}</h3><span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${isPaid ? 'bg-[#34C759]/12 text-[#1E7E34]' : cancelledUnpaid ? 'bg-[#FF3B30]/12 text-[#D70015]' : 'bg-[#FF9500]/14 text-[#B25E00]'}`}>{isPaid ? <CheckCircle2 className="h-3 w-3" /> : cancelledUnpaid ? <X className="h-3 w-3" /> : <Clock3 className="h-3 w-3" />}{isPaid ? t('orders.paymentConfirmed') : cancelledUnpaid ? t('orders.cancelledUnpaid') : t('orders.paymentPending')}</span></div>
        <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2"><div className="border-b border-[#E5E5EA] pb-2 sm:border-b-0 sm:border-r sm:pb-0 sm:pr-3"><p className="text-[10.5px] text-[#8E8E93]">{t('orders.totalAmount')}</p><p className="mt-0.5 text-[18px] font-bold text-[#007AFF] tabular-nums">{formatMoney(order.total)}</p><p className="mt-1.5 text-[10.5px] text-[#8E8E93]">{t('orders.paymentMethod')}</p><p className="mt-0.5 text-[12px] font-semibold text-[#1C1C1E]">{paymentMethod}</p><p className="mt-1.5 text-[10.5px] text-[#8E8E93]">{t('orders.paymentStatus')}</p><p className={`mt-0.5 text-[12px] font-semibold ${isPaid ? 'text-[#34C759]' : cancelledUnpaid ? 'text-[#FF3B30]' : 'text-[#FF9500]'}`}>{isPaid ? t('orders.paid') : cancelledUnpaid ? t('orders.cancelledUnpaid') : t('orders.dueAtPickup')}</p></div><div className="space-y-1 pt-0.5 text-[12px]"><MoneyRow label={t('orders.itemsTotal')} amount={order.subtotal} /><div className="flex items-center justify-between"><span className="text-[#6E6E73]">{t('orders.storePickupOrder')}</span><span className="font-semibold text-[#34C759]">{t('cart.free')}</span></div><MoneyRow label={t('checkout.discount')} amount={-Number(order.discount || 0)} discount /><div className="border-t border-[#E5E5EA] pt-1.5"><MoneyRow label={isPaid ? t('orders.totalPaid') : cancelledUnpaid ? t('orders.cancelledOrderTotal') : t('orders.totalDue')} amount={order.total} /></div></div></div>
      </section>

      <section className="rounded-2xl ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] bg-white p-3 sm:p-3.5">
        <h3 className="flex items-center gap-2.5 text-[14px] font-semibold text-[#1C1C1E]"><span className="ios-icon-tile grid h-8 w-8 place-items-center rounded-[8px] bg-[#5856D6] text-white"><ReceiptText className="h-[18px] w-[18px]" strokeWidth={2} /></span>{t('orders.orderInformation')}</h3>
        <div className="mt-2 divide-y divide-[#E5E5EA] text-[12px]"><InfoRow label={t('checkout.orderId')} value={`#${order.order_number}`} /><InfoRow label={t('orders.orderDate')} value={formatDate(order.created_at, true, language)} /><InfoRow label={t('orders.orderType')} value={t('orders.storePickupOrder')} /><InfoRow label={t('orders.customer')} value={customerName || order.customer_name || '—'} /><InfoRow label={t('orders.paymentStatus')} value={displayedPaymentStatus} /><InfoRow label={t('orders.vehicle')} value={order.vehicle_model || t('orders.notSpecified')} /></div>
      </section>

      <div className="grid grid-cols-2 gap-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:grid-cols-3">
        <button type="button" onClick={() => document.getElementById('customer-order-progress')?.scrollIntoView({ behavior: 'smooth', block: 'center' })} className="flex min-h-10 items-center justify-center gap-1.5 rounded-[12px] bg-white ring-1 ring-black/[0.06] px-3 text-[12px] font-semibold text-[#1C1C1E] hover:bg-[#F2F2F7]"><Truck className="h-3.5 w-3.5 shrink-0 text-[#007AFF]" /><span className="truncate">{t('orders.track')}</span></button>
        <button type="button" onClick={() => { if (onNeedHelp) onNeedHelp(); else window.location.href = `mailto:${WORKSHOP_INFO.email}?subject=${encodeURIComponent(`Help with order ${order.order_number}`)}`; }} className="flex min-h-10 items-center justify-center gap-1.5 rounded-[12px] bg-white ring-1 ring-black/[0.06] px-3 text-[12px] font-semibold text-[#1C1C1E] hover:bg-[#F2F2F7]"><FileText className="h-3.5 w-3.5 shrink-0 text-[#5856D6]" /><span className="truncate">{t('orders.needHelp')}</span></button>
        <a href={phoneHref} className="banner-cta-shine group/cta col-span-2 flex min-h-10 items-center justify-center gap-1.5 rounded-[12px] bg-[#007AFF] hover:bg-[#0066D6] px-3 text-[12px] font-semibold text-white shadow-[0_4px_12px_-4px_rgba(0,122,255,0.45)] transition-all active:scale-95 sm:col-span-1"><Phone className="h-3.5 w-3.5 shrink-0 transition-transform duration-200 group-hover/cta:translate-x-0.5" /><span className="truncate">{t('orders.contactStore')}</span></a>
      </div>
      <ConfirmDialog
        open={cancelDialogOpen}
        title={t('orders.cancelDialogTitle')}
        message={t('orders.cancelMessage', { orderNumber: order.order_number })}
        confirmLabel={cancelSubmitting ? t('orders.cancelling') : t('orders.confirmCancel')}
        cancelLabel={t('orders.keepOrder')}
        confirmDisabled={cancelSubmitting}
        confirmLoading={cancelSubmitting}
        cancelDisabled={cancelSubmitting}
        onConfirm={() => { void handleCancelOrder(); }}
        onCancel={() => {
          if (cancelRequestLock.current) return;
          setCancelDialogOpen(false);
          setCancelReason('');
          setCancelError('');
        }}
      >
        <div className="mt-3 space-y-1.5">
          <label htmlFor="customer-order-cancel-reason" className="block text-xs font-medium text-[#636366]">{t('orders.cancelDialogReason')} <span className="font-normal text-[#8E8E93]">{t('orders.optional')}</span></label>
          <textarea id="customer-order-cancel-reason" value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} maxLength={500} rows={3} disabled={cancelSubmitting} placeholder={t('orders.cancelReasonPlaceholder')} className="w-full resize-y rounded-xl border border-[#E5E5EA] bg-[#F2F2F7] px-3 py-2 text-base sm:text-sm text-[#1C1C1E] outline-none transition placeholder:text-[#8E8E93] focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/20 disabled:opacity-60" />
          {cancelError && <p role="alert" className="text-xs font-medium text-[#FF3B30]">{cancelError}</p>}
        </div>
      </ConfirmDialog>
    </div>
  );
};

const MoneyRow = ({ label, amount, discount = false }: { label: string; amount: number; discount?: boolean }) => <div className="flex items-center justify-between"><span className="font-normal text-[#6E6E73]">{label}</span><span className={`font-semibold tabular-nums ${discount && amount < 0 ? 'text-[#34C759]' : 'text-[#1C1C1E]'}`}>{discount && amount < 0 ? `−${formatMoney(Math.abs(amount))}` : formatMoney(amount)}</span></div>;

const InfoRow = ({ label, value }: { label: string; value: string }) => <div className="flex items-center justify-between gap-3 py-1.5"><span className="text-[#6E6E73]">{label}</span><span className="text-right font-medium text-[#1C1C1E]">{value}</span></div>;
