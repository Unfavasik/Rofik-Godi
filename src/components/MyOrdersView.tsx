import { useMemo, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Download,
  FileText,
  ImageOff,
  MapPin,
  Package,
  PackageCheck,
  Search,
  ShieldCheck,
  ShoppingBag,
  X,
} from 'lucide-react';
import type { CustomerOrderRecord, Product } from '../types';
import type { ProductReviewRecord } from '../lib/supabaseReviews';
import { downloadOrderInvoice } from '../lib/orderInvoice';
import { getOrderStatusLabel, isOrderComplete } from '../lib/orderPresentation';

interface MyOrdersViewProps {
  orders: CustomerOrderRecord[];
  loading: boolean;
  products: Product[];
  reviews: ProductReviewRecord[];
  customerName?: string;
  onClose: () => void;
  onShop: () => void;
  onReview: (payload: { productId: string; orderId: string; orderNumber: string; productTitle: string; review?: ProductReviewRecord }) => void;
}

type OrderFilter = 'All orders' | 'In progress' | 'Completed' | 'Cancelled';
const filters: OrderFilter[] = ['All orders', 'In progress', 'Completed', 'Cancelled'];
const steps = [
  { key: 'NEW', label: 'Order placed' },
  { key: 'CONFIRMED', label: 'Confirmed' },
  { key: 'PREPARING', label: 'Being prepared' },
  { key: 'READY_FOR_PICKUP', label: 'Ready for pickup' },
  { key: 'PICKED_UP', label: 'Picked up' },
  { key: 'COMPLETED', label: 'Completed' },
];
const statusIndex: Record<string, number> = { NEW: 0, CONFIRMED: 1, PREPARING: 2, READY_FOR_PICKUP: 3, PICKED_UP: 4, COMPLETED: 5 };
const formatMoney = (amount: number) => `₹${Number(amount || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const formatDate = (date: string, withTime = false) => {
  const value = new Date(date);
  return Number.isNaN(value.getTime()) ? 'Date unavailable' : value.toLocaleString('en-IN', withTime
    ? { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }
    : { day: 'numeric', month: 'short', year: 'numeric' });
};
const isComplete = isOrderComplete;
const statusCopy = getOrderStatusLabel;

export function MyOrdersView({ orders, loading, products, reviews, customerName, onClose, onShop, onReview }: MyOrdersViewProps) {
  const [filter, setFilter] = useState<OrderFilter>('All orders');
  const [query, setQuery] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const productById = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);
  const selectedOrder = orders.find((order) => order.id === selectedOrderId) || null;
  const counts = useMemo(() => ({
    'All orders': orders.length,
    'In progress': orders.filter((order) => !isComplete(order.status) && order.status !== 'CANCELLED').length,
    Completed: orders.filter((order) => isComplete(order.status)).length,
    Cancelled: orders.filter((order) => order.status === 'CANCELLED').length,
  }), [orders]);
  const visibleOrders = useMemo(() => orders.filter((order) => {
    const matchesFilter = filter === 'All orders'
      || (filter === 'In progress' && !isComplete(order.status) && order.status !== 'CANCELLED')
      || (filter === 'Completed' && isComplete(order.status))
      || (filter === 'Cancelled' && order.status === 'CANCELLED');
    const search = query.trim().toLowerCase();
    const matchesSearch = !search || `${order.order_number} ${order.order_items.map((item) => item.product_name).join(' ')}`.toLowerCase().includes(search);
    return matchesFilter && matchesSearch;
  }), [filter, orders, query]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 10, scale: 0.99 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#101114]/70 p-0 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="my-orders-title"
    >
      <div className="ios-glass-canvas flex h-full w-full max-w-full sm:max-w-[800px] flex-col overflow-hidden overflow-x-hidden shadow-[0_24px_80px_rgba(15,23,42,0.28)] sm:h-[min(660px,88vh)] sm:rounded-[28px] sm:border sm:border-white/75 text-[#1C1C1E]">
        <header className="ios-glass-bar relative isolate shrink-0 overflow-hidden px-3.5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 text-[#1C1C1E] sm:px-5 sm:pb-3.5">
          <div className="relative z-10 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]"><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#007AFF]" /> <span className="truncate">Your ride, in good hands</span></p>
              <h2 id="my-orders-title" className="mt-1 text-[26px] sm:text-[28px] font-bold tracking-[-0.02em] leading-[1.12] text-[#111827]">My orders<span className="text-[#007AFF]">.</span></h2>
              <p className="mt-0.5 text-[14px] font-normal leading-[1.45] text-[#6B7280]">Track your fitment, revisit past orders and keep every receipt close.</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Close orders" className="ios-glass-pill flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#1C1C1E] transition hover:bg-white/95 active:scale-95"><X className="h-4 w-4" /></button>
          </div>
          <div className="relative z-10 mt-2.5 grid grid-cols-3 gap-1.5 sm:max-w-[440px] sm:gap-2">
            <SummaryStat label="Total orders" value={orders.length} tone="bg-[#007AFF]" icon={<ShoppingBag className="h-[18px] w-[18px]" strokeWidth={2} />} />
            <SummaryStat label="In progress" value={counts['In progress']} tone="bg-[#FF9500]" icon={<Clock3 className="h-[18px] w-[18px]" strokeWidth={2} />} />
            <SummaryStat label="Completed" value={counts.Completed} tone="bg-[#34C759]" icon={<BadgeCheck className="h-[18px] w-[18px]" strokeWidth={2} />} />
          </div>
        </header>

        <div className="relative grid min-h-0 flex-1 grid-cols-1 bg-[#F2F2F7] md:grid-cols-[minmax(280px,0.82fr)_minmax(0,1.3fr)]">
          <section className={`relative z-10 min-h-0 min-w-0 flex-col overflow-x-hidden border-[#E5E5EA] bg-transparent md:border-r ${selectedOrder ? 'hidden md:flex' : 'flex'}`} aria-label="Order list">
            <div className="shrink-0 px-3.5 py-2.5 sm:px-4">
              <label className="flex min-h-10 items-center gap-2 rounded-full border border-black/[0.08] bg-white px-3 text-[#6B7280] focus-within:border-[#007AFF] focus-within:ring-2 focus-within:ring-[#007AFF]/20">
                <Search className="h-3.5 w-3.5 shrink-0 text-[#8E8E93]" />
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find an order or product" className="min-w-0 flex-1 bg-transparent text-[14px] font-normal leading-[1.45] text-[#1C1C1E] outline-none placeholder:text-[#6B7280]" aria-label="Find an order or product" />
                {query && <button type="button" onClick={() => setQuery('')} aria-label="Clear search" className="grid min-h-9 min-w-9 -mr-1.5 place-items-center text-[#8E8E93] hover:text-[#1C1C1E]"><X className="h-3.5 w-3.5" /></button>}
              </label>
              <div className="no-scrollbar mt-2.5 flex max-w-full gap-1.5 overflow-x-auto" role="tablist" aria-label="Filter orders">
                {filters.map((name) => <button key={name} type="button" role="tab" aria-selected={filter === name} onClick={() => setFilter(name)} className={`min-h-9 shrink-0 rounded-full px-3 py-1.5 text-[14px] font-medium tracking-normal transition ${filter === name ? 'bg-[#007AFF] text-white font-semibold shadow-[0_6px_16px_-6px_rgba(0,122,255,0.45)]' : 'bg-white ring-1 ring-black/[0.06] text-[#1C1C1E] hover:bg-white/95'}`}>{name}<span className={`ml-1.5 text-[12px] ${filter === name ? 'text-white/90' : 'text-[#6B7280]'}`}>{counts[name]}</span></button>)}
              </div>
            </div>
            <div className="no-scrollbar min-h-0 min-w-0 flex-1 space-y-2 overflow-x-hidden overflow-y-auto p-3 sm:p-3.5">
              {loading ? <LoadingOrders /> : visibleOrders.length === 0 ? <EmptyOrders hasOrders={orders.length > 0} onShop={onShop} /> : visibleOrders.map((order) => (
                <OrderCard key={order.id} order={order} products={productById} selected={selectedOrderId === order.id} onSelect={() => setSelectedOrderId(order.id)} />
              ))}
            </div>
            <div className="hidden shrink-0 items-center gap-2 border-t border-[#E5E5EA] bg-white/90 px-4 py-2.5 text-[11px] font-medium text-[#6E6E73] md:flex"><ShieldCheck className="h-3.5 w-3.5 text-[#34C759]" /> Securely linked to your account</div>
          </section>

          <section className={`relative z-10 no-scrollbar min-h-0 min-w-0 flex-col overflow-x-hidden overflow-y-auto bg-transparent ${selectedOrder ? 'flex' : 'hidden md:flex'}`} aria-label="Order details">
            {selectedOrder ? <OrderDetails
              order={selectedOrder}
              products={productById}
              reviews={reviews}
              customerName={customerName}
              onBack={() => setSelectedOrderId(null)}
              onReview={onReview}
            /> : <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
              <div className="ios-icon-tile flex h-12 w-12 items-center justify-center rounded-[12px] bg-[#007AFF] text-white shadow-[0_6px_16px_-4px_rgba(0,122,255,0.35)]"><Package className="h-6 w-6" strokeWidth={2} /></div>
              <h3 className="mt-4 text-[17px] font-semibold tracking-tight text-[#1C1C1E]">Every order has a story.</h3>
              <p className="mt-1.5 max-w-[260px] text-[12.5px] leading-relaxed text-[#6E6E73]">Choose an order to see product details, fitment status and your invoice.</p>
              <div className="mt-4 flex items-center gap-2 rounded-full bg-white ring-1 ring-black/[0.06] px-3.5 py-1.5 text-[11.5px] font-medium text-[#636366]"><ArrowLeft className="h-3.5 w-3.5 text-[#007AFF]" /> Select an order from the list</div>
            </div>}
          </section>
        </div>
      </div>
    </motion.div>
  );
}

function SummaryStat({ label, value, icon, tone }: { label: string; value: number; icon: ReactNode; tone: string }) {
  return <div className="bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] min-w-0 overflow-hidden flex items-center gap-2.5 rounded-2xl px-2.5 py-2 sm:px-3"><span className={`ios-icon-tile flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-white ${tone}`}>{icon}</span><span className="min-w-0"><b className="block text-[14px] font-bold leading-none text-[#1C1C1E] tabular-nums sm:text-[16px]">{value}</b><span className="mt-1 block truncate text-[10px] font-medium text-[#6E6E73]">{label}</span></span></div>;
}

function OrderCard({ order, products, selected, onSelect }: { order: CustomerOrderRecord; products: Map<string, Product>; selected: boolean; onSelect: () => void }) {
  const complete = isComplete(order.status);
  const cancelled = order.status === 'CANCELLED';
  const itemCount = order.order_items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const firstNames = order.order_items.slice(0, 2).map((item) => item.product_name).filter(Boolean);
  return <article className={`group relative overflow-hidden rounded-2xl bg-white transition duration-200 ${selected ? 'ring-2 ring-[#007AFF] shadow-[0_2px_10px_rgba(0,122,255,0.12)]' : 'ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:ring-black/[0.1]'}`}>
    <button type="button" onClick={onSelect} className="w-full p-3.5 text-left" aria-label={`View details for order ${order.order_number}`}>
      <div className="flex items-start gap-2.5">
        <div className="flex shrink-0 -space-x-2.5 pt-0.5">
          {order.order_items.slice(0, 3).map((item, index) => <ProductThumb key={`${item.product_id || item.product_name}-${index}`} item={item} product={item.product_id ? products.get(item.product_id) : undefined} size="small" />)}
          {order.order_items.length === 0 && <ProductThumb size="small" />}
          {order.order_items.length > 3 && <span className="z-10 flex h-9 w-9 items-center justify-center rounded-xl border-2 border-white bg-[#007AFF] text-[9.5px] font-bold text-white">+{order.order_items.length - 3}</span>}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2"><span className="truncate font-mono text-[12px] font-medium tracking-[0.04em] text-[#6B7280]">#{order.order_number}</span><StatusBadge status={order.status} /></div>
          <h3 className="mt-1 line-clamp-1 text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">{firstNames[0] || 'Store pickup order'}{order.order_items.length > 1 && <span className="font-normal text-[#6B7280]"> + {order.order_items.length - 1} more</span>}</h3>
          <p className="mt-0.5 text-[13px] font-normal leading-[1.45] text-[#6B7280]">{formatDate(order.created_at)} <span className="px-0.5">·</span> {itemCount} {itemCount === 1 ? 'item' : 'items'}</p>
        </div>
      </div>
      <div className="mt-2.5 flex items-end justify-between border-t border-[#E5E5EA] pt-2.5">
        <div><p className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">Order total</p><p className="mt-0.5 text-[16px] font-semibold tracking-[-0.01em] text-[#1C1C1E] tabular-nums">{formatMoney(order.total)}</p></div>
        <span className={`inline-flex items-center gap-0.5 text-[14px] font-semibold tracking-normal transition ${selected ? 'text-[#007AFF]' : 'text-[#007AFF]'}`}>{cancelled ? 'Details' : complete ? 'View details' : 'Track order'}<ChevronRight className="h-4 w-4 text-[#C7C7CC]" /></span>
      </div>
    </button>
  </article>;
}

function ProductThumb({ item, product, size = 'large' }: { item?: CustomerOrderRecord['order_items'][number]; product?: Product; size?: 'small' | 'large' }) {
  const src = item?.image_url || product?.image || '';
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = Boolean(src) && failedSrc === src;
  const box = size === 'small' ? 'h-9 w-9 rounded-lg' : 'h-10.5 w-10.5 rounded-lg';
  if (src && !failed) return <span className={`relative block shrink-0 overflow-hidden border-2 border-white bg-[#F2F2F7] shadow-sm ${box}`}><img src={src} alt={item?.product_name || product?.title || 'Product'} onError={() => setFailedSrc(src)} className="h-full w-full object-cover" loading="lazy" /></span>;
  return <span className={`flex shrink-0 items-center justify-center border-2 border-white bg-[#F2F2F7] text-[#8E8E93] shadow-sm ${box}`} role="img" aria-label={item?.product_name ? `Product image unavailable for ${item.product_name}` : 'Product image unavailable'}>{failed ? <ImageOff className={size === 'small' ? 'h-4 w-4' : 'h-4.5 w-4.5'} /> : <Package className={size === 'small' ? 'h-4 w-4' : 'h-4.5 w-4.5'} strokeWidth={1.5} />}</span>;
}

function OrderDetails({ order, products, reviews, customerName, onBack, onReview }: {
  order: CustomerOrderRecord;
  products: Map<string, Product>;
  reviews: ProductReviewRecord[];
  customerName?: string;
  onBack: () => void;
  onReview: MyOrdersViewProps['onReview'];
}) {
  const cancelled = order.status === 'CANCELLED';
  const complete = isComplete(order.status);
  const currentStep = statusIndex[order.status] ?? 0;
  return <motion.div key={order.id} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} className="flex min-h-full flex-col">
    <div className="ios-glass-bar sticky top-0 z-10 flex items-center justify-between px-3 py-1.5 sm:px-4 sm:py-2">
      <button type="button" onClick={onBack} className="inline-flex min-h-8.5 items-center gap-1 rounded-full px-2 py-1 text-[13px] font-medium text-[#007AFF] hover:bg-black/[0.04] md:hidden"><ArrowLeft className="h-4 w-4" />All orders</button>
      <span className="hidden text-[11px] font-semibold uppercase tracking-[0.06em] text-[#8E8E93] md:inline">Order details</span>
      <span className="ml-auto font-mono text-[11px] font-semibold text-[#6E6E73]">#{order.order_number}</span>
    </div>
    <div className="mx-auto w-full max-w-[560px] space-y-2.5 p-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:space-y-3 sm:p-4 sm:pb-6">
      <section className="relative overflow-hidden rounded-2xl bg-white p-4 text-[#1C1C1E] ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="relative flex items-start justify-between gap-2.5">
          <div className="min-w-0">
            <p className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">{cancelled ? 'Order update' : complete ? 'All set' : 'We’re on it'}</p>
            <h1 className="mt-0.5 text-[26px] font-bold tracking-[-0.02em] leading-[1.12] text-[#111827]">{cancelled ? 'Order cancelled' : complete ? 'Order completed' : 'Your order is moving.'}</h1>
            <p className="mt-0.5 max-w-[340px] text-[14px] font-normal leading-[1.45] text-[#6B7280]">{cancelled ? 'This order was cancelled. Need a hand? Contact our workshop.' : complete ? 'Your order is complete. Thanks for riding with us.' : 'We’ll update you here as your order gets prepared for pickup.'}</p>
          </div>
          <div className={`ios-icon-tile flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-white ${cancelled ? 'bg-[#FF3B30]' : complete ? 'bg-[#34C759]' : 'bg-[#007AFF]'}`}>
            {cancelled ? <X className="h-4.5 w-4.5" /> : complete ? <CheckCircle2 className="h-4.5 w-4.5" /> : <PackageCheck className="h-4.5 w-4.5" />}
          </div>
        </div>
        {!cancelled && <div className="relative mt-3.5 rounded-xl bg-[#F2F2F7] px-2 py-2.5 sm:px-3">
          <div className="relative grid grid-cols-6 gap-1">{steps.map((step, index) => {
            const done = index <= currentStep;
            return <div key={step.key} className="min-w-0 flex flex-col items-center text-center"><span className={`relative z-10 flex h-5.5 w-5.5 items-center justify-center rounded-full ${done ? complete ? 'bg-[#34C759] text-white' : 'bg-[#007AFF] text-white' : 'bg-white text-[#8E8E93] ring-1 ring-black/[0.08]'}`}>{done ? <Check className="h-3 w-3 stroke-[2.5]" /> : <span className="text-[9px] font-semibold">{index + 1}</span>}</span><span className={`mt-1 text-[8.5px] font-medium leading-3 break-words ${done ? 'text-[#1C1C1E] font-semibold' : 'text-[#8E8E93]'}`}>{step.label}</span></div>;
          })}</div>
        </div>}
        <div className="relative mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-normal text-[#8E8E93]"><span>Placed {formatDate(order.created_at, true)}</span>{complete && <span className="inline-flex items-center gap-1 font-medium text-[#34C759]"><CheckCircle2 className="h-3.5 w-3.5" />Fulfilled</span>}</div>
      </section>

      <section className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="flex items-end justify-between gap-2.5 border-b border-[#E5E5EA] px-4 py-3"><div><p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#6E6E73]">In this order</p><h2 className="mt-0.5 text-[15px] font-semibold text-[#1C1C1E]">{order.order_items.length} {order.order_items.length === 1 ? 'product' : 'products'}</h2></div><span className="text-[12px] font-medium text-[#6E6E73]">Qty {order.order_items.reduce((sum, item) => sum + Number(item.quantity || 0), 0)} total</span></div>
        <div className="divide-y divide-[#E5E5EA] px-4">{order.order_items.map((item, index) => {
          const product = item.product_id ? products.get(item.product_id) : undefined;
          const review = item.product_id ? reviews.find((entry) => entry.order_id === order.id && entry.product_id === item.product_id) : undefined;
          return <div key={`${item.product_id || item.product_name}-${index}`} className="flex items-center gap-3 py-2.5">
            <ProductThumb item={item} product={product} />
            <div className="min-w-0 flex-1"><h3 className="line-clamp-2 text-[13px] font-semibold leading-snug text-[#1C1C1E]">{item.product_name || 'Product'}</h3><p className="mt-0.5 text-[11.5px] font-normal text-[#6E6E73]">{item.color ? `${item.color} · ` : ''}Qty {item.quantity}</p>{review?.is_verified_purchase && <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#34C759]"><BadgeCheck className="h-3.5 w-3.5" />Verified purchase · Reviewed</p>}{complete && item.product_id && <button type="button" onClick={() => onReview({ productId: item.product_id!, orderId: order.id, orderNumber: order.order_number, productTitle: item.product_name, review })} className="mt-1.5 block rounded-full bg-[#007AFF]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#007AFF] transition hover:bg-[#007AFF]/18">{review ? 'Edit review' : 'Rate & review'}</button>}</div>
            <div className="text-right tabular-nums"><p className="text-[13px] font-semibold text-[#1C1C1E]">{formatMoney(Number(item.unit_price || 0) * Number(item.quantity || 0))}</p><p className="mt-0.5 text-[11px] text-[#8E8E93]">{formatMoney(item.unit_price)} each</p></div>
          </div>;
        })}</div>
        <div className="border-t border-[#E5E5EA] bg-[#FAFAFC] px-4 py-3">
          <PriceRow label="Subtotal" amount={order.subtotal} />
          {Number(order.discount) > 0 && <PriceRow label="Savings" amount={-Number(order.discount)} highlight />}
          <div className="mt-1.5 flex items-center justify-between border-t border-[#E5E5EA] pt-2.5"><span className="text-[13px] font-semibold text-[#1C1C1E]">Total</span><span className="text-[17px] font-bold tracking-tight text-[#1C1C1E] tabular-nums">{formatMoney(order.total)}</span></div>
          {complete && <div className="mt-3 grid gap-2 sm:grid-cols-2"><button type="button" onClick={() => {
            const productOverrideDate = order.order_items.map((item) => (item.product_id ? products.get(item.product_id)?.guaranteeValidUntil : null)).find(Boolean) ?? null;
            void downloadOrderInvoice(order, customerName || order.customer_name, { productOverrideDate, products: Array.from(products.values()) });
          }} className="group/cta inline-flex min-h-10 items-center justify-center gap-1.5 rounded-[12px] bg-[#007AFF] hover:bg-[#0066D6] px-3.5 text-[12.5px] font-semibold text-white shadow-[0_4px_12px_-4px_rgba(0,122,255,0.45)] transition-all active:scale-[0.98]"><Download className="h-3.5 w-3.5 transition-transform duration-200 group-hover/cta:translate-x-0.5" />Download invoice PDF</button><div className="flex min-h-10 items-center justify-center gap-1.5 rounded-[12px] bg-white ring-1 ring-black/[0.06] px-2.5 text-[11.5px] font-semibold text-[#6E6E73]"><ShieldCheck className="h-3.5 w-3.5 text-[#34C759]" />Payment {order.payment_status.toLowerCase()}</div></div>}
          {!complete && !cancelled && <p className="mt-2.5 inline-flex items-center gap-1.5 text-[11px] font-normal text-[#8E8E93]"><FileText className="h-3.5 w-3.5" />Invoice unlocks when your order is complete</p>}
        </div>
      </section>

      <section className="grid gap-2.5 sm:grid-cols-2">
        <InfoCard icon={<MapPin className="h-[18px] w-[18px]" strokeWidth={2} />} tone="bg-[#FF3B30]" label="Pickup details" title={order.pickup_store || 'Workshop pickup'} detail={order.vehicle_model ? `Fitment for ${order.vehicle_model}` : 'Bring your vehicle for a perfect fit.'} />
        <InfoCard icon={<ShieldCheck className="h-[18px] w-[18px]" strokeWidth={2} />} tone="bg-[#34C759]" label="Order placed by" title={customerName || order.customer_name || 'Customer'} detail={`${order.customer_phone || 'Phone not provided'} · ${order.payment_method.replaceAll('_', ' ').toLowerCase()}`} />
      </section>
      {complete && <div className="flex items-center justify-between gap-2.5 rounded-2xl ring-1 ring-black/[0.05] bg-white px-4 py-3"><p className="text-[12.5px] font-normal text-[#6E6E73]">Love the fit? Leave a quick product review.</p><button type="button" onClick={() => {
        const item = order.order_items.find((row) => row.product_id);
        if (!item?.product_id) return;
        const review = reviews.find((entry) => entry.order_id === order.id && entry.product_id === item.product_id);
        onReview({ productId: item.product_id, orderId: order.id, orderNumber: order.order_number, productTitle: item.product_name, review });
      }} className="inline-flex shrink-0 items-center gap-1 text-[12.5px] font-semibold text-[#007AFF]">Write a review<ArrowRight className="h-3.5 w-3.5" /></button></div>}
    </div>
  </motion.div>;
}

function StatusBadge({ status }: { status: string }) {
  const cancelled = status === 'CANCELLED';
  const complete = isComplete(status);
  const tone = cancelled ? 'bg-[#FF3B30]/12 text-[#D70015]' : complete ? 'bg-[#34C759]/12 text-[#1E7E34]' : 'bg-[#FF9500]/14 text-[#B25E00]';
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold leading-none ${tone}`}><span className={`h-1.5 w-1.5 rounded-full ${cancelled ? 'bg-[#FF3B30]' : complete ? 'bg-[#34C759]' : 'bg-[#FF9500]'}`} />{statusCopy(status)}</span>;
}

function PriceRow({ label, amount, highlight = false }: { label: string; amount: number; highlight?: boolean }) {
  return <div className="flex items-center justify-between py-1"><span className="text-[12px] font-normal text-[#6E6E73]">{label}</span><span className={`text-[12px] font-semibold tabular-nums ${highlight ? 'text-[#34C759]' : 'text-[#1C1C1E]'}`}>{highlight ? `−${formatMoney(Math.abs(amount))}` : formatMoney(amount)}</span></div>;
}

function InfoCard({ icon, label, title, detail, tone = 'bg-[#007AFF]' }: { icon: ReactNode; label: string; title: string; detail: string; tone?: string }) {
  return <div className="min-w-0 rounded-2xl ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] bg-white p-3.5"><div className="flex items-center gap-2.5"><span className={`ios-icon-tile h-8 w-8 rounded-[8px] text-white shrink-0 ${tone}`}>{icon}</span><div className="min-w-0"><span className="block text-[10.5px] font-medium uppercase tracking-[0.04em] text-[#8E8E93]">{label}</span><p className="truncate text-[14px] font-semibold text-[#1C1C1E]">{title}</p></div></div><p className="mt-2 line-clamp-2 text-[12px] leading-relaxed text-[#6E6E73]">{detail}</p></div>;
}

function LoadingOrders() {
  return (
    <div className="space-y-2.5" role="status" aria-live="polite" aria-label="Loading orders">
      <span className="sr-only">Loading orders…</span>
      {[0, 1, 2].map((key) => (
        <div
          key={key}
          className="overflow-hidden rounded-2xl ring-1 ring-black/[0.05] bg-white p-3 sm:p-3.5 space-y-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
        >
          <div className="flex items-start gap-2.5">
            <div className="flex shrink-0 -space-x-2">
              <div className="skeleton-shimmer h-9 w-9 rounded-lg border-2 border-white bg-black/[0.08]" />
              <div className="skeleton-shimmer h-9 w-9 rounded-lg border-2 border-white bg-black/[0.06]" />
            </div>
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="skeleton-shimmer h-3 w-20 rounded bg-black/[0.08]" />
                <div className="skeleton-shimmer h-4 w-18 rounded-full bg-black/[0.06]" />
              </div>
              <div className="skeleton-shimmer h-3.5 w-40 max-w-full rounded bg-black/[0.08]" />
              <div className="skeleton-shimmer h-2.5 w-28 rounded bg-black/[0.05]" />
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-[#E5E5EA] pt-2">
            <div className="space-y-1">
              <div className="skeleton-shimmer h-2 w-14 rounded bg-black/[0.05]" />
              <div className="skeleton-shimmer h-3.5 w-16 rounded bg-black/[0.08]" />
            </div>
            <div className="skeleton-shimmer h-3.5 w-16 rounded bg-black/[0.05]" />
          </div>
        </div>
      ))}
    </div>
  );
}

function EmptyOrders({ hasOrders, onShop }: { hasOrders: boolean; onShop: () => void }) {
  return <div className="flex min-h-[240px] flex-col items-center justify-center rounded-2xl bg-white ring-1 ring-black/[0.05] px-5 text-center"><span className="ios-icon-tile flex h-12 w-12 items-center justify-center rounded-[14px] bg-[#007AFF] text-white"><Package className="h-5.5 w-5.5" /></span><h3 className="mt-3 text-[15px] font-semibold text-[#1C1C1E]">{hasOrders ? 'No orders match' : 'Your next ride starts here.'}</h3><p className="mt-1 max-w-[240px] text-[12.5px] leading-relaxed text-[#6E6E73]">{hasOrders ? 'Try another filter or search for a different product.' : 'Your orders will show up here as soon as you place one.'}</p>{!hasOrders && <button type="button" onClick={onShop} className="group/cta mt-4 inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#007AFF] hover:bg-[#0066D6] px-4 py-1.5 text-[13px] font-semibold text-white shadow-[0_4px_12px_-4px_rgba(0,122,255,0.45)] active:scale-95">Explore products<ChevronRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover/cta:translate-x-0.5" /></button>}</div>;
}
