import React, { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  CalendarDays,
  CarFront,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Copy,
  CreditCard,
  FileText,
  IndianRupee,
  MoreHorizontal,
  Package,
  Phone,
  Printer,
  Store,
  UserRound,
  XCircle,
} from 'lucide-react';
import type { Product } from '../types';
import { InvoiceTemplate } from './InvoiceTemplate';
import { AdminCustomerAvatar } from './AdminCustomerAvatar';
import {
  completePickupOrderManually,
  getAdminOrderTimelineEvents,
  getNextPickupOrderStatus,
  toCustomerOrderRecord,
  updatePickupOrderStatus,
  verifyPickupPayment,
  type AdminOrderRecord,
} from '../lib/supabaseAdminOrders';
import { getOrderStatusLabel, isOrderComplete } from '../lib/orderPresentation';

const money = (value: number) => `₹${Number(value || 0).toLocaleString('en-IN')}`;
const formatDateTime = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
};

const statusHero = (status: string) => {
  if (status === 'PICKED_UP') return {
    title: 'Order has been picked up',
    description: 'Customer collected the order from the store.',
    icon: CheckCircle2,
    iconBg: 'bg-[#34C759]',
    pillTone: 'bg-[#34C759]/12 text-[#1E7E34]',
  };
  if (status === 'READY_FOR_PICKUP') return {
    title: 'Ready for pickup',
    description: 'Customer can collect this order from the store.',
    icon: Package,
    iconBg: 'bg-[#007AFF]',
    pillTone: 'bg-[#007AFF]/12 text-[#007AFF]',
  };
  if (status === 'COMPLETED') return {
    title: 'Order completed',
    description: 'The order has been successfully completed.',
    icon: CheckCircle2,
    iconBg: 'bg-[#34C759]',
    pillTone: 'bg-[#34C759]/12 text-[#1E7E34]',
  };
  if (status === 'CANCELLED') return {
    title: 'Order cancelled',
    description: 'No further fulfillment action is required.',
    icon: XCircle,
    iconBg: 'bg-[#FF3B30]',
    pillTone: 'bg-[#FF3B30]/12 text-[#D70015]',
  };
  if (status === 'PREPARING') return {
    title: 'Being prepared',
    description: 'The store team is preparing this order.',
    icon: Clock3,
    iconBg: 'bg-[#FF9500]',
    pillTone: 'bg-[#FF9500]/14 text-[#B25E00]',
  };
  if (status === 'CONFIRMED') return {
    title: 'Order confirmed',
    description: 'The store has confirmed this order.',
    icon: CheckCircle2,
    iconBg: 'bg-[#30B0C7]',
    pillTone: 'bg-[#30B0C7]/14 text-[#0C6E81]',
  };
  return {
    title: 'Order received',
    description: 'The order is waiting for store confirmation.',
    icon: Package,
    iconBg: 'bg-[#8E8E93]',
    pillTone: 'bg-[#F2F2F7] text-[#636366]',
  };
};

type DetailTab = 'overview' | 'products' | 'timeline' | 'notes';

export function AdminOrderDetails({
  order,
  products,
  onClose,
  onChanged,
  notify,
}: {
  order: AdminOrderRecord;
  products: Product[];
  onClose: () => void;
  onChanged: () => void;
  notify: (message: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [showInvoice, setShowInvoice] = useState(false);
  const [busyAction, setBusyAction] = useState<'status' | 'payment' | null>(null);
  const prefersReducedMotion = useReducedMotion();
  // On phones the details render as a full opaque page — no dimmed backdrop
  // and no entrance animation — so opening an order feels like a page
  // navigation instead of a translucent drawer sliding over the list.
  const [isDesktopLayout, setIsDesktopLayout] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 640px)').matches,
  );
  useEffect(() => {
    const mediaQuery = window.matchMedia('(min-width: 640px)');
    const handleChange = (event: MediaQueryListEvent) => setIsDesktopLayout(event.matches);
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);
  const productsById = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);
  const timelineEvents = getAdminOrderTimelineEvents(order);
  const nextStatus = getNextPickupOrderStatus(order.status);
  const hero = statusHero(order.status);
  const pendingPayment = order.paymentStatus.toUpperCase() === 'PENDING' && order.status !== 'CANCELLED';
  const hasInvoice = isOrderComplete(order.status);
  const tabs: Array<{ id: DetailTab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'products', label: 'Products' },
    { id: 'timeline', label: 'Timeline' },
    { id: 'notes', label: 'Notes' },
  ];

  const updateStatus = async () => {
    if (!nextStatus || busyAction) return;
    setBusyAction('status');
    try {
      const result = await updatePickupOrderStatus(order.orderNumber, nextStatus);
      if (result.error) {
        notify(result.error.message || 'Order status could not be updated.');
        return;
      }
      notify(`Order moved to ${getOrderStatusLabel(nextStatus)}.`);
      onChanged();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Order status could not be updated.');
    } finally {
      setBusyAction(null);
    }
  };

  const verifyPayment = async () => {
    if (!pendingPayment || busyAction) return;
    const isOnlinePayment = order.paymentMethod.toUpperCase() === 'PAY_ONLINE';
    const reference = isOnlinePayment ? window.prompt('Enter the UPI transaction reference / UTR after checking your payment statement:') : '';
    if (isOnlinePayment && reference === null) return;
    const providerReference = reference?.trim().toUpperCase() || '';
    if (isOnlinePayment && !/^[A-Z0-9/-]{6,64}$/.test(providerReference)) {
      notify('Enter a valid UPI transaction reference (6–64 letters, digits, / or -).');
      return;
    }
    setBusyAction('payment');
    try {
      const result = await verifyPickupPayment(order.orderNumber, providerReference);
      if (result.error) {
        notify(result.error.message || 'Payment could not be verified.');
        return;
      }
      notify('Payment verified.');
      onChanged();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Payment could not be verified.');
    } finally {
      setBusyAction(null);
    }
  };

  const completeWithoutQr = async () => {
    if (order.status !== 'READY_FOR_PICKUP' || busyAction) return;
    setBusyAction('status');
    try {
      const result = await completePickupOrderManually(order.orderNumber, order.status);
      if (result.error) {
        notify(result.partial
          ? `Pickup is recorded, but completion failed: ${result.error.message}`
          : result.error.message || 'Order could not be completed.');
        if (result.partial) onChanged();
        return;
      }
      notify('Order completed without a QR scan.');
      onChanged();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Order could not be completed.');
      onChanged();
    } finally {
      setBusyAction(null);
    }
  };

  const copyOrderNumber = async () => {
    try {
      if (!navigator.clipboard) throw new Error('Clipboard access is unavailable.');
      await navigator.clipboard.writeText(order.orderNumber);
      notify('Order number copied.');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not copy the order number.');
    }
  };

  const notes = [
    ...(order.pickupNote ? [{ label: 'Customer pickup note', text: order.pickupNote, date: null as string | null }] : []),
    ...order.statusHistory
      .filter((event) => event.note && event.note !== 'Order status updated')
      .map((event) => ({ label: `Status note · ${getOrderStatusLabel(event.to_status)}`, text: event.note!, date: event.created_at })),
  ];

  const renderOverview = () => (
    <div className="space-y-3">
      <StatusHero hero={hero} status={order.status} />
      {order.status === 'COMPLETED' && (
        <section className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex min-w-0 items-center gap-3">
            <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#34C759] text-white">
              <FileText className="h-[18px] w-[18px] stroke-[2]" />
            </span>
            <div>
              <h3 className="text-[13px] font-semibold text-[#1C1C1E]">Invoice ready</h3>
              <p className="mt-0.5 text-[11.5px] leading-snug text-[#6E6E73]">The customer invoice is ready to view or print.</p>
            </div>
          </div>
          <button type="button" onClick={() => setShowInvoice(true)} className="inline-flex min-h-9 items-center gap-1.5 rounded-[12px] bg-[#34C759] px-3.5 text-[12px] font-semibold text-white transition hover:opacity-90">
            <Printer className="h-4 w-4 stroke-[2]" />
            <span>Open invoice</span>
          </button>
        </section>
      )}
      <section aria-label="Order information" className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <CustomerInformationCard order={order} />
        <InformationCard icon={Phone} iconBg="bg-[#007AFF]" label="Phone" value={order.phone || '—'} />
        <VehicleInformationCard order={order} />
        <InformationCard icon={Store} iconBg="bg-[#FF3B30]" label="Pickup store" value={order.pickupStore || '—'} />
        <InformationCard icon={IndianRupee} iconBg="bg-[#34C759]" label="Total amount" value={money(order.amount)} strong />
        <InformationCard icon={CreditCard} iconBg="bg-[#5856D6]" label="Payment status" value={order.paymentStatus || 'PENDING'} />
        <InformationCard icon={CheckCircle2} iconBg="bg-[#30B0C7]" label="Order status" value={getOrderStatusLabel(order.status)} />
        <InformationCard icon={CalendarDays} iconBg="bg-[#FF9500]" label="Created at" value={formatDateTime(order.createdAt)} />
      </section>

      <section className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-4">
        <div className="mb-2.5 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#007AFF] text-white">
              <Package className="h-[18px] w-[18px] stroke-[2]" />
            </span>
            <div>
              <h3 className="text-[14px] font-semibold text-[#1C1C1E]">
                Products <span className="text-[#8E8E93]">({order.items.length})</span>
              </h3>
              <p className="text-[11.5px] text-[#6E6E73]">Items saved with this order</p>
            </div>
          </div>
          {order.items.length > 0 && (
            <button type="button" onClick={() => setActiveTab('products')} className="inline-flex min-h-9 items-center gap-0.5 text-[12px] font-semibold text-[#007AFF]">
              <span>View all</span>
              <ChevronRight className="h-4 w-4 text-[#C7C7CC]" />
            </button>
          )}
        </div>
        {order.items.length ? (
          <div className="divide-y divide-[#E5E5EA]">
            {order.items.slice(0, 3).map((item, index) => (
              <OrderProductRow key={`${item.product_id || item.product_name}-${index}`} item={item} product={item.product_id ? productsById.get(item.product_id) : undefined} />
            ))}
            {order.items.length > 3 && <p className="py-2 text-[11px] font-medium text-[#8E8E93]">+{order.items.length - 3} more · open Products to view all</p>}
          </div>
        ) : <EmptyState icon={Package} title="No products on this order" detail="No order-item rows were returned." />}
      </section>

      <PaymentSummary order={order} pendingPayment={pendingPayment} busy={busyAction === 'payment'} onVerify={() => void verifyPayment()} />
    </div>
  );

  const renderProducts = () => (
    <section className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-4">
      <div className="mb-2.5 flex items-end justify-between gap-2.5">
        <div>
          <h3 className="text-[15px] font-semibold text-[#1C1C1E]">Products</h3>
          <p className="mt-0.5 text-[12px] text-[#6E6E73]">
            {order.items.length} {order.items.length === 1 ? 'line item' : 'line items'} · {order.items.reduce((sum, item) => sum + Number(item.quantity || 0), 0)} total units
          </p>
        </div>
        <span className="rounded-full bg-[#F2F2F7] px-2.5 py-0.5 text-[11px] font-semibold text-[#6E6E73]">{order.items.length} items</span>
      </div>
      {order.items.length ? (
        <div className="divide-y divide-[#E5E5EA]">
          {order.items.map((item, index) => (
            <OrderProductRow key={`${item.product_id || item.product_name}-${index}`} item={item} product={item.product_id ? productsById.get(item.product_id) : undefined} roomy />
          ))}
        </div>
      ) : <EmptyState icon={Package} title="No products on this order" detail="No order-item rows were returned." />}
    </section>
  );

  const renderTimeline = () => (
    <section className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-4">
      <div className="mb-3.5 flex items-center gap-3">
        <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#FF9500] text-white">
          <Clock3 className="h-[18px] w-[18px] stroke-[2]" />
        </span>
        <div>
          <h3 className="text-[15px] font-semibold text-[#1C1C1E]">Order timeline</h3>
          <p className="text-[12px] text-[#6E6E73]">Only events recorded by the order system are shown.</p>
        </div>
      </div>
      <ol className="space-y-0">
        {timelineEvents.map((event, index) => {
          const isCurrent = event.status === order.status;
          const isLast = index === timelineEvents.length - 1;
          return (
            <li key={event.id} className="relative flex gap-3 pb-4 last:pb-0">
              {!isLast && <span className="absolute left-[15px] top-8 h-[calc(100%-24px)] w-px bg-[#E5E5EA]" aria-hidden="true" />}
              <span className={`ios-icon-tile relative z-10 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-white ${isCurrent ? 'bg-[#34C759]' : 'bg-[#8E8E93]'}`}>
                {event.kind === 'placed' ? <Package className="h-[18px] w-[18px] stroke-[2]" /> : <Check className="h-[18px] w-[18px] stroke-[2]" />}
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <p className="text-[13px] font-semibold text-[#1C1C1E]">
                    {event.kind === 'placed' ? 'Order placed' : getOrderStatusLabel(event.status)}
                    {isCurrent && <span className="ml-1.5 rounded-full bg-[#34C759]/12 px-2 py-0.5 text-[10px] font-semibold text-[#1E7E34]">Current</span>}
                  </p>
                  <time className="text-[11px] font-normal text-[#8E8E93]">{formatDateTime(event.createdAt)}</time>
                </div>
                {event.note && event.note !== 'Order status updated' && <p className="mt-1 text-[12px] leading-relaxed text-[#6E6E73]">{event.note}</p>}
              </div>
            </li>
          );
        })}
      </ol>
      {timelineEvents.length <= 1 && order.status !== 'NEW' && (
        <p className="mt-4 rounded-xl bg-[#F2F2F7] px-3 py-2 text-[11.5px] leading-relaxed text-[#6E6E73]">Earlier status timestamps are not available for this order. No dates have been inferred.</p>
      )}
      {timelineEvents.length === 1 && order.status === 'NEW' && (
        <p className="mt-4 rounded-xl bg-[#F2F2F7] px-3 py-2 text-[11.5px] text-[#6E6E73]">New status events will appear here as they are recorded.</p>
      )}
    </section>
  );

  const renderNotes = () => (
    <section className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-4">
      <div className="mb-3 flex items-center gap-3">
        <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#5856D6] text-white">
          <FileText className="h-[18px] w-[18px] stroke-[2]" />
        </span>
        <div>
          <h3 className="text-[15px] font-semibold text-[#1C1C1E]">Order notes</h3>
          <p className="text-[12px] text-[#6E6E73]">Customer pickup notes and meaningful notes recorded with status events.</p>
        </div>
      </div>
      {notes.length ? (
        <div className="space-y-2.5">
          {notes.map((note, index) => (
            <article key={`${note.label}-${index}`} className="rounded-xl bg-[#F2F2F7] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[12px] font-semibold text-[#1C1C1E]">{note.label}</p>
                {note.date && <time className="text-[11px] text-[#8E8E93]">{formatDateTime(note.date)}</time>}
              </div>
              <p className="mt-1.5 whitespace-pre-wrap break-words text-[12.5px] leading-relaxed text-[#636366]">{note.text}</p>
            </article>
          ))}
        </div>
      ) : <EmptyState icon={FileText} title="No notes recorded" detail="This order has no customer pickup note or additional status note." />}
    </section>
  );

  const tabContent: Record<DetailTab, () => React.ReactNode> = {
    overview: renderOverview,
    products: renderProducts,
    timeline: renderTimeline,
    notes: renderNotes,
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="admin-order-details-title">
        <motion.button
          type="button"
          aria-label="Close order details"
          onClick={onClose}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
          className="absolute inset-0 bg-black/35 max-sm:hidden"
        />
        <motion.aside
          initial={isDesktopLayout && !prefersReducedMotion ? { x: 24, opacity: 0.92 } : false}
          animate={{ x: 0, opacity: 1 }}
          transition={isDesktopLayout && !prefersReducedMotion ? { duration: 0.2, ease: 'easeOut' } : { duration: 0 }}
          className="relative z-10 flex h-[100dvh] w-full max-w-[540px] flex-col overflow-hidden bg-[#F2F2F7] text-[#1C1C1E] shadow-2xl sm:border-l sm:border-black/[0.08]"
        >
          <header className="ios-glass-bar relative isolate shrink-0 border-b border-black/[0.08] px-3.5 pt-[max(0.65rem,env(safe-area-inset-top))] pb-2.5 text-[#1C1C1E] sm:px-5">
            <div className="relative z-10 flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                aria-label="Back to orders"
                className="inline-flex min-h-9 shrink-0 items-center gap-0.5 text-[16px] font-normal text-[#007AFF] transition hover:opacity-75"
              >
                <ChevronLeft className="h-5 w-5 -ml-1 stroke-[2.25]" />
                <span>Back</span>
              </button>
              <div className="min-w-0 flex-1 text-center sm:text-left">
                <h2 id="admin-order-details-title" className="truncate text-[16px] font-semibold tracking-[-0.015em] text-[#1C1C1E]">Order Details</h2>
                <p className="mt-0.5 flex min-w-0 items-center justify-center gap-1 text-[11px] text-[#6E6E73] sm:justify-start">
                  <span className="shrink-0">Order</span>
                  <span className="truncate font-mono font-semibold text-[#1C1C1E]">#{order.orderNumber}</span>
                </p>
              </div>
              <StatusBadge status={order.status} />
              <details className="relative shrink-0">
                <summary aria-label="Order actions" className="grid h-9 w-9 cursor-pointer list-none place-items-center rounded-full bg-white text-[#007AFF] ring-1 ring-black/[0.06] hover:bg-[#F9F9FB] [&::-webkit-details-marker]:hidden">
                  <MoreHorizontal className="h-4 w-4" />
                </summary>
                <div className="absolute right-0 top-full z-30 mt-1.5 w-52 overflow-hidden rounded-2xl bg-white p-1 text-[#1C1C1E] ring-1 ring-black/[0.08] shadow-xl">
                  <button type="button" onClick={() => void copyOrderNumber()} className="flex min-h-10 w-full items-center gap-2.5 rounded-xl px-2.5 text-left text-[12.5px] font-medium text-[#1C1C1E] hover:bg-[#F2F2F7]">
                    <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#8E8E93] text-white">
                      <Copy className="h-[18px] w-[18px] stroke-[2]" />
                    </span>
                    <span>Copy order number</span>
                  </button>
                  {order.status === 'READY_FOR_PICKUP' && (
                    <button type="button" onClick={() => void completeWithoutQr()} disabled={busyAction !== null} className="flex min-h-10 w-full items-center gap-2.5 rounded-xl px-2.5 text-left text-[12.5px] font-medium text-[#1C1C1E] hover:bg-[#F2F2F7] disabled:opacity-50">
                      <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#34C759] text-white">
                        <Check className="h-[18px] w-[18px] stroke-[2]" />
                      </span>
                      <span>Complete without QR</span>
                    </button>
                  )}
                  {pendingPayment && (
                    <button type="button" onClick={() => void verifyPayment()} disabled={busyAction !== null} className="flex min-h-10 w-full items-center gap-2.5 rounded-xl px-2.5 text-left text-[12.5px] font-medium text-[#1C1C1E] hover:bg-[#F2F2F7]">
                      <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#007AFF] text-white">
                        <CreditCard className="h-[18px] w-[18px] stroke-[2]" />
                      </span>
                      <span>Verify payment</span>
                    </button>
                  )}
                  {hasInvoice && (
                    <button type="button" onClick={() => setShowInvoice(true)} className="flex min-h-10 w-full items-center gap-2.5 rounded-xl px-2.5 text-left text-[12.5px] font-medium text-[#1C1C1E] hover:bg-[#F2F2F7]">
                      <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#5856D6] text-white">
                        <Printer className="h-[18px] w-[18px] stroke-[2]" />
                      </span>
                      <span>Open invoice</span>
                    </button>
                  )}
                </div>
              </details>
            </div>
          </header>

          <nav className="shrink-0 overflow-x-auto border-b border-[#E5E5EA] bg-white px-4 sm:px-5" role="tablist" aria-label="Order details sections">
            <div className="flex min-w-max gap-5">
              {tabs.map((tab) => (
                <button key={tab.id} type="button" role="tab" aria-selected={activeTab === tab.id} aria-controls={`order-tab-${tab.id}`} onClick={() => setActiveTab(tab.id)} className={`relative min-h-10 px-0.5 text-[13px] font-semibold transition-colors ${activeTab === tab.id ? 'text-[#007AFF]' : 'text-[#8E8E93] hover:text-[#1C1C1E]'}`}>
                  {tab.label}
                  {activeTab === tab.id && <motion.span layoutId={prefersReducedMotion ? undefined : 'admin-order-tab-underline'} className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[#007AFF]" />}
                </button>
              ))}
            </div>
          </nav>

          <div className="relative min-h-0 flex-1 overflow-y-auto px-4 py-3.5 sm:px-5 sm:py-4" id={`order-tab-${activeTab}`} role="tabpanel" tabIndex={0} aria-label={`${tabs.find((tab) => tab.id === activeTab)?.label} details`}>
            <motion.div className="relative z-10" key={activeTab} initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 5 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}>
              {tabContent[activeTab]()}
            </motion.div>
          </div>

          <footer className="sticky bottom-0 z-20 shrink-0 border-t border-black/[0.08] bg-white/95 px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] backdrop-blur-xl sm:px-5">
            <div className="flex items-center justify-between gap-2.5">
              {order.status === 'COMPLETED' ? (
                <div className="flex min-h-9 min-w-0 items-center gap-1.5 text-[13px] font-semibold text-[#1E7E34]">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#34C759]" />
                  <span>Completed</span>
                </div>
              ) : hasInvoice ? (
                <button type="button" onClick={() => setShowInvoice(true)} className="inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-[12px] bg-[#F2F2F7] px-3 text-[12.5px] font-semibold text-[#1C1C1E] transition hover:bg-[#E5E5EA] active:scale-[0.98]">
                  <Printer className="h-4 w-4 text-[#007AFF]" />
                  <span>Invoice / Print</span>
                </button>
              ) : order.status === 'CANCELLED' ? (
                <span className="inline-flex min-h-9 items-center gap-1.5 text-[12.5px] font-semibold text-[#FF3B30]">
                  <XCircle className="h-4 w-4" />
                  <span>Order cancelled</span>
                </span>
              ) : (
                <span className="max-w-[42%] text-[11px] font-medium leading-snug text-[#8E8E93]">Invoice available after pickup</span>
              )}

              {order.status === 'COMPLETED' ? (
                <button type="button" onClick={() => setShowInvoice(true)} className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-[12px] bg-[#34C759] px-4 text-[13px] font-semibold text-white transition hover:opacity-90 active:scale-[0.98]">
                  <Printer className="h-4 w-4" />
                  <span>Open invoice</span>
                </button>
              ) : order.status === 'CANCELLED' ? (
                <span className="text-[12px] font-medium text-[#8E8E93]">No further fulfillment</span>
              ) : nextStatus ? (
                <button type="button" onClick={() => void updateStatus()} disabled={busyAction !== null} className="inline-flex min-h-10 min-w-0 items-center justify-center gap-1.5 rounded-[12px] bg-[#007AFF] px-4 text-center text-[13px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6] active:scale-[0.98] disabled:cursor-wait disabled:opacity-60">
                  {busyAction === 'status' ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <ChevronRight className="h-4 w-4" />}
                  {busyAction === 'status' ? 'Updating…' : `Mark ${getOrderStatusLabel(nextStatus)}`}
                </button>
              ) : null}
            </div>
          </footer>
        </motion.aside>
      </div>

      {showInvoice && (
        <div className="fixed inset-0 z-[80] overflow-y-auto bg-[#F2F2F7]">
          <InvoiceTemplate
            order={toCustomerOrderRecord(order)}
            products={products}
            onClose={() => setShowInvoice(false)}
          />
        </div>
      )}
    </>
  );
}

function StatusBadge({ status }: { status: string }) {
  const tone = status === 'COMPLETED' || status === 'PICKED_UP'
    ? 'bg-[#34C759]/12 text-[#1E7E34]'
    : status === 'CANCELLED'
      ? 'bg-[#FF3B30]/12 text-[#D70015]'
      : status === 'READY_FOR_PICKUP'
        ? 'bg-[#007AFF]/12 text-[#007AFF]'
        : 'bg-[#FF9500]/14 text-[#B25E00]';
  return <span className={`max-w-[90px] shrink-0 truncate rounded-full px-2.5 py-1 text-[10px] font-semibold sm:max-w-none ${tone}`}>{getOrderStatusLabel(status)}</span>;
}

function StatusHero({ hero, status }: { hero: ReturnType<typeof statusHero>; status: string }) {
  const Icon = hero.icon;
  return (
    <section className="flex items-center gap-3 rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <span className={`ios-icon-tile inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] text-white ${hero.iconBg}`}>
        <Icon className="h-[18px] w-[18px] stroke-[2]" />
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="text-[14px] font-semibold leading-snug text-[#1C1C1E]">{hero.title}</h3>
        <p className="mt-0.5 text-[12px] leading-snug text-[#6E6E73]">{hero.description}</p>
      </div>
      <span className={`hidden rounded-full px-2.5 py-0.5 text-[10px] font-semibold sm:inline-flex ${hero.pillTone}`}>{getOrderStatusLabel(status)}</span>
    </section>
  );
}

function InformationCard({ icon: Icon, iconBg, label, value, strong = false }: { icon: React.ElementType; iconBg: string; label: string; value: string; strong?: boolean }) {
  return (
    <article className="min-w-0 rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div className="flex items-center gap-2.5">
        <span className={`ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-white ${iconBg}`}>
          <Icon className="h-[18px] w-[18px] stroke-[2]" />
        </span>
        <div className="min-w-0">
          <p className="text-[10.5px] font-medium uppercase tracking-[0.04em] text-[#8E8E93]">{label}</p>
          <p className={`mt-0.5 break-words leading-snug ${strong ? 'text-[15px] font-bold text-[#1C1C1E] tabular-nums' : 'text-[13px] font-semibold text-[#1C1C1E]'}`}>{value}</p>
        </div>
      </div>
    </article>
  );
}

function CustomerInformationCard({ order }: { order: AdminOrderRecord }) {
  return (
    <article className="min-w-0 rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div className="flex items-center gap-2.5">
        <AdminCustomerAvatar
          name={order.customer || 'Customer'}
          initials={order.initials || 'RG'}
          avatarUrl={order.customerAvatarUrl}
          className="h-8 w-8 rounded-[8px] bg-[#007AFF] text-white ring-1 ring-black/[0.06]"
          textClassName="font-mono text-[10px] font-bold"
        />
        <div className="min-w-0">
          <p className="flex items-center gap-1 text-[10.5px] font-medium uppercase tracking-[0.04em] text-[#8E8E93]">
            <UserRound className="h-3 w-3 shrink-0" />
            <span>Customer</span>
          </p>
          <p className="mt-0.5 break-words text-[13px] font-semibold leading-snug text-[#1C1C1E]">
            {order.customer || '—'}
          </p>
        </div>
      </div>
    </article>
  );
}

function VehicleInformationCard({ order }: { order: AdminOrderRecord }) {
  const vehicleLabel = order.vehicleModel || 'Vehicle not specified';
  return (
    <article aria-label="Vehicle" className="min-w-0 rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div className="flex items-center gap-2.5">
        {order.vehicleImage ? (
          <img src={order.vehicleImage} alt={`${order.vehicleCompany || 'Vehicle'} ${vehicleLabel}`} className="h-10 w-14 shrink-0 rounded-lg bg-[#F2F2F7] object-contain p-0.5" />
        ) : (
          <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#30B0C7] text-white">
            <CarFront className="h-[18px] w-[18px] stroke-[2]" />
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-[10.5px] font-medium uppercase tracking-[0.04em] text-[#8E8E93]">{order.vehicleType || 'Vehicle'}</p>
          {order.vehicleCompany && <p className="truncate text-[11px] font-semibold text-[#6E6E73]">{order.vehicleCompany}</p>}
          <p className="break-words text-[13px] font-semibold leading-snug text-[#1C1C1E]">{vehicleLabel}</p>
        </div>
      </div>
    </article>
  );
}

function OrderProductRow({ item, product, roomy = false }: { item: AdminOrderRecord['items'][number]; product?: Product; roomy?: boolean }) {
  const quantity = Number(item.quantity || 0);
  const unitPrice = Number(item.unit_price || 0);
  const image = item.image_url || product?.image;
  return (
    <article className={`flex min-w-0 items-center gap-3 ${roomy ? 'py-3' : 'py-2.5'}`}>
      <div className={`grid shrink-0 place-items-center overflow-hidden rounded-xl bg-[#F2F2F7] ring-1 ring-black/[0.05] ${roomy ? 'h-12 w-12' : 'h-11 w-11'}`}>
        {image ? <img src={image} alt={item.product_name || 'Order product'} loading="lazy" className="h-full w-full object-cover" /> : <Package className="h-[18px] w-[18px] text-[#8E8E93]" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-[13px] font-semibold leading-snug text-[#1C1C1E]">{item.product_name || 'Product'}</p>
        <p className="mt-0.5 text-[11px] text-[#6E6E73]">Qty: {quantity}{item.color ? ` · ${item.color}` : ''}{product?.categoryLabel ? ` · ${product.categoryLabel}` : ''}</p>
        {(item.selected_thickness || item.selected_stitch || item.custom_embroidery_text) && <p className="mt-0.5 text-[11px] leading-snug text-[#6E6E73]">{[item.selected_thickness && `Thickness: ${item.selected_thickness}`, item.selected_stitch && `Stitch: ${item.selected_stitch}`, item.custom_embroidery_text && `Embroidery: ${item.custom_embroidery_text}`].filter(Boolean).join(' · ')}</p>}
        <p className="mt-0.5 text-[11px] text-[#8E8E93] tabular-nums">{money(unitPrice)} each</p>
      </div>
      <p className="shrink-0 text-right text-[13px] font-bold text-[#1C1C1E] tabular-nums">{money(unitPrice * quantity)}</p>
    </article>
  );
}

function PaymentSummary({ order, pendingPayment, busy, onVerify }: { order: AdminOrderRecord; pendingPayment: boolean; busy: boolean; onVerify: () => void }) {
  const paymentStatus = order.paymentStatus || 'PENDING';
  const statusTone = paymentStatus.toUpperCase() === 'PAID' ? 'bg-[#34C759]/12 text-[#1E7E34]' : paymentStatus.toUpperCase() === 'FAILED' ? 'bg-[#FF3B30]/12 text-[#D70015]' : 'bg-[#FF9500]/14 text-[#B25E00]';
  return (
    <section className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-4">
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#34C759] text-white">
            <CreditCard className="h-[18px] w-[18px] stroke-[2]" />
          </span>
          <div>
            <h3 className="text-[14px] font-semibold text-[#1C1C1E]">Payment summary</h3>
            <p className="text-[11.5px] text-[#6E6E73]">{order.paymentMethod.replaceAll('_', ' ') || 'Payment method unavailable'}</p>
          </div>
        </div>
        <span className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${statusTone}`}>{paymentStatus}</span>
      </div>
      <div className="mt-3 space-y-2 border-t border-[#E5E5EA] pt-2.5 text-[12.5px]">
        <MoneyLine label="Subtotal" amount={order.subtotal} />
        <MoneyLine label="Discount" amount={-Math.abs(order.discount)} discount />
        <div className="my-1.5 border-t border-[#E5E5EA]" />
        <MoneyLine label="Total" amount={order.amount} strong />
      </div>
      {pendingPayment && (
        <button type="button" onClick={onVerify} disabled={busy} className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-[12px] bg-[#34C759] px-4 text-[13px] font-semibold text-white transition hover:opacity-90 active:scale-[0.99] disabled:cursor-wait disabled:opacity-60 sm:w-auto">
          {busy ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <CreditCard className="h-4 w-4" />}
          <span>{busy ? 'Verifying…' : 'Verify Payment'}</span>
        </button>
      )}
    </section>
  );
}

function MoneyLine({ label, amount, discount = false, strong = false }: { label: string; amount: number; discount?: boolean; strong?: boolean }) {
  const value = Number(amount || 0);
  const rendered = discount && value < 0 ? `−${money(Math.abs(value))}` : money(value);
  return <div className={`flex items-center justify-between gap-3 ${strong ? 'text-[14px]' : ''}`}><span className={strong ? 'font-bold text-[#1C1C1E]' : 'font-normal text-[#6E6E73]'}>{label}</span><span className={`tabular-nums ${strong ? 'font-bold text-[#1C1C1E]' : 'font-semibold text-[#1C1C1E]'} ${discount && value < 0 ? 'text-[#1E7E34]' : ''}`}>{rendered}</span></div>;
}

function EmptyState({ icon: Icon, title, detail }: { icon: React.ElementType; title: string; detail: string }) {
  return (
    <div className="grid min-h-32 place-items-center rounded-xl bg-[#F2F2F7] px-5 py-6 text-center">
      <div>
        <span className="ios-icon-tile mx-auto inline-flex h-9 w-9 items-center justify-center rounded-[9px] bg-[#8E8E93] text-white">
          <Icon className="h-[18px] w-[18px] stroke-[2]" />
        </span>
        <p className="mt-2.5 text-[13px] font-semibold text-[#1C1C1E]">{title}</p>
        <p className="mt-1 text-[11.5px] leading-relaxed text-[#6E6E73]">{detail}</p>
      </div>
    </div>
  );
}
