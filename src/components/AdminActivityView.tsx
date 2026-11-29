import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  BellRing,
  Check,
  CheckCheck,
  ChevronDown,
  CircleHelp,
  Clock3,
  History,
  LoaderCircle,
  Megaphone,
  MessageSquareText,
  Package,
  RefreshCw,
  Search,
  ShoppingBag,
  Star,
  Tag,
  UserRoundPlus,
  X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { SupportConversation } from './SupportConversation';
import { AdminSupportReplyPreview } from './AdminSupportReplyPreview';
import {
  loadAdminActivityEvents,
  markAdminActivityRead,
  markAllAdminActivityRead,
  updateAdminSupportRequestStatus,
  type AdminActivityEvent,
  type ActivityFeedSource,
  type SupportRequestStatus,
} from '../lib/supabaseAdminActivity';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';
import { subscribePullToRefresh } from '../lib/pullToRefresh';

type FeedFilter = 'all' | 'orders' | 'support' | 'reviews' | 'customers' | 'products' | 'coupons' | 'campaigns';
type FeedCategory = Exclude<FeedFilter, 'all'>;
type FeedMode = 'notifications' | 'log';

const filterOptions: Array<{ id: FeedFilter; label: string }> = [
  { id: 'all', label: 'All activity' },
  { id: 'orders', label: 'Orders' },
  { id: 'support', label: 'Support' },
  { id: 'reviews', label: 'Reviews' },
  { id: 'customers', label: 'Customers' },
  { id: 'products', label: 'Products' },
  { id: 'coupons', label: 'Coupons' },
  { id: 'campaigns', label: 'Campaigns' },
];

const eventCategory = (event: AdminActivityEvent): FeedCategory => {
  if (event.event_type.startsWith('coupon_')) return 'coupons';
  if (event.entity_type === 'coupon') return 'coupons';
  if (event.entity_type === 'product') return 'products';
  if (event.entity_type === 'campaign') return 'campaigns';
  if (event.entity_type === 'support_request') return 'support';
  if (event.entity_type === 'review') return 'reviews';
  if (event.entity_type === 'customer') return 'customers';
  return 'orders';
};

const categoryPresentation: Record<
  FeedCategory,
  { label: string; iconBg: string; badgeTone: string; icon: typeof ShoppingBag }
> = {
  orders: {
    label: 'Order',
    iconBg: 'bg-[#007AFF]',
    badgeTone: 'bg-[#007AFF]/12 text-[#007AFF]',
    icon: ShoppingBag,
  },
  support: {
    label: 'Support',
    iconBg: 'bg-[#5856D6]',
    badgeTone: 'bg-[#5856D6]/12 text-[#5856D6]',
    icon: MessageSquareText,
  },
  reviews: {
    label: 'Review',
    iconBg: 'bg-[#FF9500]',
    badgeTone: 'bg-[#FF9500]/14 text-[#B25E00]',
    icon: Star,
  },
  customers: {
    label: 'Customer',
    iconBg: 'bg-[#34C759]',
    badgeTone: 'bg-[#34C759]/12 text-[#1E7E34]',
    icon: UserRoundPlus,
  },
  products: {
    label: 'Product',
    iconBg: 'bg-[#30B0C7]',
    badgeTone: 'bg-[#30B0C7]/14 text-[#0C6E81]',
    icon: Package,
  },
  coupons: {
    label: 'Coupon',
    iconBg: 'bg-[#AF52DE]',
    badgeTone: 'bg-[#AF52DE]/12 text-[#8944AB]',
    icon: Tag,
  },
  campaigns: {
    label: 'Campaign',
    iconBg: 'bg-[#FF3B30]',
    badgeTone: 'bg-[#FF3B30]/12 text-[#D70015]',
    icon: Megaphone,
  },
};

const formatDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Time unavailable';
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
};

const formatMoney = (value: unknown) => {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
    : '—';
};

const textValue = (value: unknown, fallback = '') =>
  value === null || value === undefined || value === '' ? fallback : String(value);

const statusLabel = (value: unknown) => {
  const status = textValue(value, 'open');
  return status.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
};

const eventDescription = (event: AdminActivityEvent) => {
  const details = event.details;
  switch (event.event_type) {
    case 'order_created':
      return `New order #${textValue(details.order_number, event.entity_id.slice(0, 8))} from ${event.customer_name}`;
    case 'order_status_changed':
      return `Order #${textValue(details.order_number)} changed from ${statusLabel(details.old_status)} to ${statusLabel(details.status)}`;
    case 'order_payment_changed':
      return `Payment for order #${textValue(details.order_number)} changed from ${statusLabel(details.old_payment_status)} to ${statusLabel(details.payment_status)}`;
    case 'coupon_redeemed':
      return `Coupon ${textValue(details.coupon_code, 'offer')} used on order #${textValue(details.order_number)}`;
    case 'review_created':
      return `${event.customer_name} left a ${textValue(details.rating, 'new')}-star review for ${textValue(details.product_name, 'a product')}`;
    case 'customer_registered':
      return `${event.customer_name} created a customer account`;
    case 'support_request_created':
      return `${event.customer_name} sent a ${textValue(details.category, 'support')} request`;
    case 'support_request_status_changed':
      return `Support request status changed to ${statusLabel(details.status)}`;
    case 'support_request_message_received':
      return `${event.customer_name} replied to “${textValue(details.subject, 'a support request')}”`;
    case 'support_reply_sent':
      return `The workshop team replied to “${textValue(details.subject, 'a support request')}”`;
    case 'customer_profile_updated':
      return `${event.customer_name} updated account details`;
    case 'product_created':
    case 'product_updated':
    case 'product_deleted':
      return `Product “${textValue(details.name, 'Catalog item')}” ${event.event_type.replace('product_', '')}`;
    case 'coupon_created':
    case 'coupon_updated':
    case 'coupon_deleted':
      return `Coupon “${textValue(details.code, 'Offer')}” ${event.event_type.replace('coupon_', '')}`;
    case 'notification_campaign_sent':
      return `“${textValue(details.campaign_title, event.title)}” sent to ${textValue(details.recipient_count, '0')} customers`;
    default:
      return event.body || event.title;
  }
};

const searchText = (event: AdminActivityEvent) =>
  [
    event.title,
    event.body,
    event.actor_name,
    event.actor_email,
    event.customer_name,
    event.customer_email,
    event.customer_phone,
    event.entity_id,
    ...Object.values(event.details).filter(
      (value) => typeof value === 'string' || typeof value === 'number',
    ),
  ]
    .join(' ')
    .toLowerCase();

const mergeEventRows = (current: AdminActivityEvent[], incoming: AdminActivityEvent[]) => {
  const byId = new Map(current.map((event) => [event.id, event]));
  incoming.forEach((event) => byId.set(event.id, event));
  return [...byId.values()].sort((left, right) =>
    right.created_at.localeCompare(left.created_at) || right.id.localeCompare(left.id),
  );
};

export const AdminActivityView: React.FC<{
  onViewOrder: (event: AdminActivityEvent) => void | Promise<void>;
  onViewReview: (event: AdminActivityEvent) => void;
  onViewCustomer: (event: AdminActivityEvent) => void;
  onViewProduct: (event: AdminActivityEvent) => void;
  onViewCoupon: (event: AdminActivityEvent) => void;
  onViewCampaign: (event: AdminActivityEvent) => void;
  adminUserId: string;
  notify: (message: string) => void;
  supportOnly?: boolean;
  initialSupportRequestId?: string | null;
}> = ({ onViewOrder, onViewReview, onViewCustomer, onViewProduct, onViewCoupon, onViewCampaign, adminUserId, notify, supportOnly = false, initialSupportRequestId = null }) => {
  const initialActivityCache = readSwrCache<{ events: AdminActivityEvent[]; hasMore: boolean }>('admin:activity:customer');
  const [events, setEvents] = useState<AdminActivityEvent[]>(() => initialActivityCache?.events ?? []);
  const [mode, setMode] = useState<FeedMode>('notifications');
  const [filter, setFilter] = useState<FeedFilter>('all');
  const [query, setQuery] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(() => !initialActivityCache);
  const [busy, setBusy] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(() => initialActivityCache?.hasMore ?? false);
  const [error, setError] = useState('');
  const [selectedSupport, setSelectedSupport] = useState<AdminActivityEvent | null>(null);

  // The bell page shows customer-initiated events only; admin's own actions
  // live in the activity log so the admin never gets notified about themselves.
  const feedSource: ActivityFeedSource = mode === 'log' ? 'admin' : 'customer';

  const refresh = useCallback(
    async (silent = false, source: ActivityFeedSource = feedSource) => {
      if (!silent) setLoading(true);
      setError('');
      try {
        const result = await loadAdminActivityEvents(200, undefined, source);
        if (result.error) setError(result.error.message);
        else {
          const nextHasMore = result.data.length === 200;
          setEvents((current) => {
            const next = mergeEventRows(current, result.data);
            writeSwrCache(`admin:activity:${source}`, { events: next, hasMore: nextHasMore });
            return next;
          });
          setHasMore(nextHasMore);
        }
      } catch {
        if (!silent) setError('Activity could not be loaded. Check your connection and try again.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [feedSource],
  );

  const loadOlder = async () => {
    const oldest = events[events.length - 1];
    if (!oldest || loadingOlder) return;
    setLoadingOlder(true);
    setError('');
    try {
      const result = await loadAdminActivityEvents(200, { createdAt: oldest.created_at, id: oldest.id }, feedSource);
      if (result.error) setError(result.error.message);
      else {
        const nextHasMore = result.data.length === 200;
        setEvents((current) => {
          const next = mergeEventRows(current, result.data);
          writeSwrCache(`admin:activity:${feedSource}`, { events: next, hasMore: nextHasMore });
          return next;
        });
        setHasMore(nextHasMore);
      }
    } catch {
      setError('Older activity could not be loaded. Please try again.');
    } finally {
      setLoadingOlder(false);
    }
  };

  useEffect(() => {
    const cached = readSwrCache<{ events: AdminActivityEvent[]; hasMore: boolean }>(`admin:activity:${feedSource}`);
    if (cached) {
      setEvents(cached.events);
      setHasMore(cached.hasMore);
      setLoading(false);
    }
    void refresh(Boolean(cached), feedSource);
    return subscribePullToRefresh(() => refresh(true, feedSource));
  }, [feedSource, refresh]);

  const switchMode = (next: FeedMode) => {
    if (next === mode) return;
    const nextSource: ActivityFeedSource = next === 'log' ? 'admin' : 'customer';
    const cached = readSwrCache<{ events: AdminActivityEvent[]; hasMore: boolean }>(`admin:activity:${nextSource}`);
    setMode(next);
    setFilter('all');
    setQuery('');
    setUnreadOnly(false);
    setSelectedSupport(null);
    if (cached) {
      setEvents(cached.events);
      setHasMore(cached.hasMore);
      setLoading(false);
    } else {
      setEvents([]);
      setHasMore(false);
      setLoading(true);
    }
  };

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh(true);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    if (!initialSupportRequestId || selectedSupport || !events.length) return;
    const matchingEvent = events.find(
      (event) => event.entity_type === 'support_request' && event.entity_id === initialSupportRequestId,
    );
    if (matchingEvent) {
      setFilter('support');
      setSelectedSupport(matchingEvent);
      void markAdminActivityRead(matchingEvent.id);
    }
  }, [events, initialSupportRequestId, selectedSupport]);

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    const channel = client
      .channel('admin-activity-feed')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'admin_activity_events',
        },
        () => {
          void refresh(true);
        },
      )
      .subscribe();
    return () => {
      void client.removeChannel(channel);
    };
  }, [refresh]);

  const visibleEvents = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return events.filter((event) => {
      if (supportOnly && eventCategory(event) !== 'support') return false;
      if (!supportOnly && filter !== 'all' && eventCategory(event) !== filter) return false;
      if (unreadOnly && event.read_at) return false;
      return !normalizedQuery || searchText(event).includes(normalizedQuery);
    });
  }, [events, filter, query, unreadOnly, supportOnly]);
  const unreadCount = events.filter((event) => !event.read_at).length;
  const counts = useMemo(
    () => ({
      all: events.length,
      orders: events.filter((event) => eventCategory(event) === 'orders').length,
      support: events.filter((event) => eventCategory(event) === 'support').length,
      reviews: events.filter((event) => eventCategory(event) === 'reviews').length,
      customers: events.filter((event) => eventCategory(event) === 'customers').length,
      products: events.filter((event) => eventCategory(event) === 'products').length,
      coupons: events.filter((event) => eventCategory(event) === 'coupons').length,
      campaigns: events.filter((event) => eventCategory(event) === 'campaigns').length,
    }),
    [events],
  );

  const markRead = async (eventId: string) => {
    const result = await markAdminActivityRead(eventId);
    if (result.error) {
      setError(result.error.message);
      return false;
    }
    const timestamp = new Date().toISOString();
    setEvents((current) =>
      current.map((event) =>
        event.id === eventId ? { ...event, read_at: event.read_at || timestamp } : event,
      ),
    );
    setSelectedSupport((current) =>
      current?.id === eventId ? { ...current, read_at: current.read_at || timestamp } : current,
    );
    return true;
  };

  const handleMarkAllRead = async () => {
    setBusy(true);
    const result = await markAllAdminActivityRead(feedSource);
    if (result.error) setError(result.error.message);
    else {
      const timestamp = new Date().toISOString();
      setEvents((current) =>
        current.map((event) => ({ ...event, read_at: event.read_at || timestamp })),
      );
    }
    setBusy(false);
  };

  const handleView = async (event: AdminActivityEvent) => {
    await markRead(event.id);
    if (event.entity_type === 'order') {
      await onViewOrder(event);
    } else if (event.entity_type === 'review') {
      onViewReview(event);
    } else if (event.entity_type === 'customer') {
      onViewCustomer(event);
    } else if (event.entity_type === 'product') {
      onViewProduct(event);
    } else if (event.entity_type === 'coupon') {
      onViewCoupon(event);
    } else if (event.entity_type === 'campaign') {
      onViewCampaign(event);
    } else if (event.entity_type === 'support_request') {
      setSelectedSupport(event);
    }
  };

  const handleSupportStatusChange = async (status: SupportRequestStatus) => {
    if (!selectedSupport) return;
    setBusy(true);
    const result = await updateAdminSupportRequestStatus(selectedSupport.entity_id, status);
    if (result.error) {
      setError(result.error.message);
      notify(result.error.message);
    } else {
      setSelectedSupport((current) =>
        current ? { ...current, details: { ...current.details, status } } : null,
      );
      notify('Support request status updated.');
      await refresh(true);
    }
    setBusy(false);
  };

  return (
    <main className="mx-auto w-full max-w-[1040px] overflow-x-hidden pb-8">
      <header className="mb-4 flex flex-col gap-3 rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:flex-row sm:items-center sm:justify-between sm:p-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="ios-icon-tile mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#007AFF] text-white">
            <Activity className="h-[18px] w-[18px] stroke-[2]" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#6E6E73]">
              {supportOnly ? 'Admin support' : mode === 'log' ? 'Admin activity' : 'Admin notifications'}
            </p>
            <h2 className="mt-0.5 text-[22px] font-bold tracking-[-0.025em] text-[#1C1C1E] md:text-[26px]">
              {supportOnly ? 'Support conversations' : mode === 'log' ? 'Activity log' : 'All notifications'}
            </h2>
            <p className="mt-0.5 max-w-2xl text-[13px] leading-relaxed text-[#6E6E73]">
              {supportOnly
                ? 'Open a customer conversation, reply, attach images and update its status.'
                : mode === 'log'
                  ? 'Every change made from the admin panel — orders, products, coupons, campaigns and customer updates.'
                  : 'New orders, support requests, reviews and account activity from your customers.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-[#007AFF]/10 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-[#007AFF]">
            {unreadCount} unread
          </span>
          <button
            type="button"
            onClick={() => void refresh()}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-[12px] bg-[#F2F2F7] px-3 py-1.5 text-xs font-semibold text-[#1C1C1E] transition hover:bg-[#E5E5EA]"
            aria-label="Refresh activity"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#007AFF] ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            type="button"
            onClick={() => void handleMarkAllRead()}
            disabled={busy || unreadCount === 0}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-[12px] bg-[#007AFF] px-3 py-1.5 text-xs font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <CheckCheck className="h-4 w-4" /> Mark all read
          </button>
        </div>
      </header>

      {!supportOnly && (
        <div className="mb-3.5 inline-flex max-w-full flex-wrap rounded-[12px] bg-[#E5E5EA]/75 p-1" role="tablist" aria-label="Switch between notifications and activity log">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'notifications'}
            onClick={() => switchMode('notifications')}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-xs font-semibold transition ${mode === 'notifications' ? 'bg-white text-[#1C1C1E] shadow-[0_1px_3px_rgba(0,0,0,0.08)]' : 'text-[#636366] hover:text-[#1C1C1E]'}`}
          >
            <BellRing className="h-3.5 w-3.5" /> Notifications
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'log'}
            onClick={() => switchMode('log')}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-xs font-semibold transition ${mode === 'log' ? 'bg-white text-[#1C1C1E] shadow-[0_1px_3px_rgba(0,0,0,0.08)]' : 'text-[#636366] hover:text-[#1C1C1E]'}`}
          >
            <History className="h-3.5 w-3.5" /> Activity log
          </button>
        </div>
      )}

      <section className="mb-3.5 rounded-2xl bg-white p-2.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-3">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter activity type">
            {!supportOnly && filterOptions.map((option) => (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={filter === option.id}
                onClick={() => setFilter(option.id)}
                className={`min-h-8 rounded-[10px] px-2.5 py-1 text-[11px] font-semibold transition ${filter === option.id ? 'bg-[#007AFF] text-white shadow-xs' : 'bg-[#F2F2F7] text-[#636366] hover:bg-[#E5E5EA]'}`}
              >
                {option.label}
                <span
                  className={`ml-1.5 tabular-nums ${filter === option.id ? 'text-white/80' : 'text-[#8E8E93]'}`}
                >
                  {counts[option.id]}
                </span>
              </button>
            ))}
          </div>
          <div className="flex min-w-0 items-center gap-2">
            <label className="flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-[10px] bg-[#F2F2F7] px-3 py-1.5 ring-1 ring-black/[0.05] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#007AFF]/35 sm:w-56 sm:flex-none">
              <Search className="h-3.5 w-3.5 shrink-0 text-[#8E8E93]" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search activity…"
                className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-[#8E8E93] sm:text-xs"
                aria-label="Search activity"
              />
            </label>
            <button
              type="button"
              aria-pressed={unreadOnly}
              onClick={() => setUnreadOnly((value) => !value)}
              className={`min-h-9 shrink-0 rounded-[10px] px-3 py-1.5 text-xs font-semibold transition ${unreadOnly ? 'bg-[#007AFF]/12 text-[#007AFF] ring-1 ring-[#007AFF]/30' : 'bg-[#F2F2F7] text-[#636366] hover:bg-[#E5E5EA]'}`}
            >
              Unread
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="mb-4 flex items-center justify-between gap-3 rounded-2xl bg-[#FF3B30]/10 px-4 py-3 text-xs font-semibold text-[#D70015] ring-1 ring-[#FF3B30]/20"
        >
          {error}
          <button type="button" onClick={() => void refresh()} className="shrink-0 text-[#007AFF] underline">
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          <div className="flex items-center justify-center gap-2 py-4 text-sm font-semibold text-[#636366]">
            <LoaderCircle className="h-5 w-5 animate-spin text-[#007AFF]" /> Loading activity…
          </div>
          {[0, 1, 2].map((row) => (
            <div
              key={row}
              className="rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
            >
              <div className="flex gap-3.5">
                <div className="h-9 w-9 shrink-0 rounded-[9px] bg-black/[0.08] animate-shimmer" />
                <div className="flex-1 space-y-2.5">
                  <div className="h-3.5 w-28 rounded-full bg-black/[0.08] animate-shimmer" />
                  <div className="h-4 w-56 rounded-full bg-black/[0.08] animate-shimmer" />
                  <div className="h-3 w-full max-w-md rounded-full bg-black/[0.05] animate-shimmer" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : visibleEvents.length ? (
        <div className="space-y-3">
          {visibleEvents.map((event) => {
            const category = categoryPresentation[eventCategory(event)];
            const Icon = category.icon;
            const items = Array.isArray(event.details.items)
              ? (event.details.items as Array<Record<string, unknown>>)
              : [];
            const reviewText = textValue(event.details.review_text);
            const supportSubject = textValue(event.details.subject);
            const isSupport = event.entity_type === 'support_request';
            const isOrder = event.entity_type === 'order';
            const isReview = event.entity_type === 'review';
            const isCustomer = event.entity_type === 'customer';
            const isProduct = event.entity_type === 'product';
            const isCoupon = event.entity_type === 'coupon';
            const isCampaign = event.entity_type === 'campaign';
            return (
              <article
                key={event.id}
                className={`rounded-2xl bg-white p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition sm:p-4 ${event.read_at ? 'ring-1 ring-black/[0.05]' : 'ring-1 ring-[#007AFF]/40'}`}
              >
                <div className="flex gap-3">
                  <div
                    className={`ios-icon-tile relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] text-white ${category.iconBg}`}
                  >
                    <Icon className="h-[18px] w-[18px] stroke-[2]" />
                    {!event.read_at && (
                      <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#007AFF]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${category.badgeTone}`}
                      >
                        {category.label}
                      </span>
                      {!event.read_at && (
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-[#007AFF]">
                          New
                        </span>
                      )}
                      <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-[#8E8E93]">
                        <Clock3 className="h-3 w-3" />
                        {formatDate(event.created_at)}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-[14px] font-semibold text-[#1C1C1E]">
                      {event.title}
                    </h3>
                    <p className="mt-0.5 text-[12.5px] leading-5 text-[#636366]">
                      {eventDescription(event)}
                    </p>
                    <p className="mt-1 text-[11.5px] text-[#6E6E73]">
                      <span className="font-semibold text-[#1C1C1E]">{event.actor_name}</span>
                      {event.actor_email && <span> · {event.actor_email}</span>}
                      {event.customer_name && event.actor_user_id !== event.subject_user_id && (
                        <span> · for {event.customer_name}</span>
                      )}
                    </p>
                    {isSupport && event.event_type === 'support_request_message_received' && <AdminSupportReplyPreview details={event.details} />}

                    {isOrder && (
                      <div className="mt-2.5 rounded-xl bg-[#F2F2F7] p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#1C1C1E]">
                            <Package className="h-3.5 w-3.5 text-[#007AFF]" /> Order #
                            {textValue(event.details.order_number, '—')}
                          </span>
                          <span className="text-[13px] font-bold text-[#1C1C1E] tabular-nums">
                            {formatMoney(event.details.total)}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-[#6E6E73]">
                          <span>
                            Order:{' '}
                            <b className="font-semibold text-[#1C1C1E]">{statusLabel(event.details.status)}</b>
                          </span>
                          <span>
                            Payment:{' '}
                            <b className="font-semibold text-[#1C1C1E]">
                              {statusLabel(event.details.payment_status)}
                            </b>
                          </span>
                          {textValue(event.details.payment_method) && (
                            <span>
                              Method: {textValue(event.details.payment_method).replaceAll('_', ' ')}
                            </span>
                          )}
                        </div>
                        {items.length > 0 && (
                          <p className="mt-2 border-t border-[#E5E5EA] pt-2 text-[11.5px] leading-5 text-[#636366]">
                            {items
                              .map(
                                (item) =>
                                  `${textValue(item.product_name, 'Product')} × ${textValue(item.quantity, '1')}`,
                              )
                              .join(' · ')}
                          </p>
                        )}
                        {textValue(event.details.coupon_code) && (
                          <p className="mt-1 text-[11px] font-semibold text-[#1E7E34]">
                            Coupon {textValue(event.details.coupon_code)} · saved{' '}
                            {formatMoney(event.details.discount)}
                          </p>
                        )}
                      </div>
                    )}

                    {isReview && (
                      <div className="mt-2.5 rounded-xl bg-[#F2F2F7] p-3">
                        <div className="flex flex-wrap items-center gap-2 text-[12.5px] font-semibold text-[#1C1C1E]">
                          <span>{textValue(event.details.product_name, 'Product review')}</span>
                          <span className="inline-flex items-center gap-1 text-[#FF9500]">
                            <Star className="h-3.5 w-3.5 fill-current" />
                            {textValue(event.details.rating)}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${event.details.is_published ? 'bg-[#34C759]/12 text-[#1E7E34]' : 'bg-[#FF9500]/14 text-[#B25E00]'}`}
                          >
                            {event.details.is_published ? 'Published' : 'Pending'}
                          </span>
                        </div>
                        {reviewText && (
                          <blockquote className="mt-1.5 border-l-2 border-[#007AFF]/40 pl-2.5 text-[12px] italic leading-5 text-[#636366]">
                            “{reviewText}”
                          </blockquote>
                        )}
                      </div>
                    )}

                    {isSupport && (
                      <div className="mt-2.5 rounded-xl bg-[#F2F2F7] p-3">
                        <div className="flex flex-wrap items-center gap-2 text-[12.5px] font-semibold text-[#1C1C1E]">
                          <CircleHelp className="h-3.5 w-3.5 text-[#5856D6]" />
                          {supportSubject || 'Support request'}
                          <span className="ml-auto rounded-full bg-white px-2.5 py-0.5 text-[10.5px] font-semibold text-[#5856D6] ring-1 ring-black/[0.05]">
                            {statusLabel(event.details.status)}
                          </span>
                        </div>
                        <p className="mt-1.5 line-clamp-2 whitespace-pre-wrap text-[12px] leading-5 text-[#636366]">
                          {textValue(
                            event.event_type === 'support_request_message_received' ? event.body : event.details.message,
                            event.body,
                          )}
                        </p>
                        <p className="mt-1.5 break-all text-[11px] text-[#6E6E73]">
                          {event.customer_email}
                          {event.customer_phone ? ` · ${event.customer_phone}` : ''}
                        </p>
                      </div>
                    )}

                    {isCustomer && (
                      <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-[#F2F2F7] px-3 py-1.5 text-[12px] font-semibold text-[#1C1C1E]">
                        <UserRoundPlus className="h-3.5 w-3.5 text-[#34C759]" />
                        {event.customer_email || 'New customer account'}
                        {event.customer_phone ? ` · ${event.customer_phone}` : ''}
                      </p>
                    )}

                    {isProduct && (
                      <p className="mt-2.5 rounded-xl bg-[#F2F2F7] px-3 py-2 text-[12px] font-semibold text-[#1C1C1E]">
                        {textValue(event.details.name, 'Product')}
                        {event.details.price !== undefined && ` · ${formatMoney(event.details.price)}`}
                        {textValue(event.details.category) && ` · ${textValue(event.details.category)}`}
                        {Array.isArray(event.details.changed_fields) && event.details.changed_fields.length > 0 && ` · Updated: ${(event.details.changed_fields as string[]).join(', ')}`}
                      </p>
                    )}

                    {isCoupon && (
                      <p className="mt-2.5 rounded-xl bg-[#F2F2F7] px-3 py-2 text-[12px] font-semibold text-[#1C1C1E]">
                        {textValue(event.details.code, 'Coupon')}
                        {event.details.discount_value !== undefined && ` · ${textValue(event.details.discount_value)} ${textValue(event.details.discount_type)}`}
                        {event.details.is_enabled !== undefined && ` · ${event.details.is_enabled ? 'Enabled' : 'Disabled'}`}
                        {Array.isArray(event.details.changed_fields) && event.details.changed_fields.length > 0 && ` · Updated: ${(event.details.changed_fields as string[]).join(', ')}`}
                      </p>
                    )}

                    {isCampaign && (
                      <p className="mt-2.5 rounded-xl bg-[#F2F2F7] px-3 py-2 text-[12px] font-semibold text-[#1C1C1E]">
                        {textValue(event.details.campaign_title, event.title)} · {textValue(event.details.recipient_count, '0')} recipients
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => void handleView(event)}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-[12px] bg-[#007AFF] px-3.5 py-1.5 text-xs font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6]"
                      >
                        {isOrder
                          ? 'View order'
                          : isReview
                            ? 'View review'
                            : isSupport
                              ? 'View request'
                              : isProduct
                                ? 'View product'
                                : isCoupon
                                  ? 'View coupon'
                                  : isCampaign
                                    ? 'View campaign'
                                    : 'View customer'}
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                      {!event.read_at && (
                        <button
                          type="button"
                          onClick={() => void markRead(event.id)}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-[10px] bg-[#F2F2F7] px-3 py-1.5 text-xs font-semibold text-[#1C1C1E] hover:bg-[#E5E5EA]"
                        >
                          <Check className="h-3.5 w-3.5 text-[#007AFF]" /> Mark read
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
          <p className="pt-2 text-center text-[11.5px] text-[#8E8E93]">
            Showing the latest {events.length} activity events.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-white px-5 py-10 text-center ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <span className="ios-icon-tile mx-auto inline-flex h-9 w-9 items-center justify-center rounded-[9px] bg-[#8E8E93] text-white">
            <BellRing className="h-[18px] w-[18px] stroke-[2]" />
          </span>
          <h3 className="mt-3 text-[15px] font-semibold text-[#1C1C1E]">No activity matches this view</h3>
          <p className="mt-1 text-[12.5px] text-[#6E6E73]">
            Try another filter or check back when a customer places an order or sends a request.
          </p>
        </div>
      )}

      {!loading && events.length > 0 && (
        <div className="mt-4 flex flex-col items-center gap-2">
          {hasMore ? (
            <button type="button" onClick={() => void loadOlder()} disabled={loadingOlder} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#007AFF] ring-1 ring-black/[0.08] shadow-xs hover:bg-[#F2F2F7] disabled:opacity-50">
              {loadingOlder && <LoaderCircle className="h-3.5 w-3.5 animate-spin" />}
              {loadingOlder ? 'Loading older activity…' : 'Load older activity'}
            </button>
          ) : (
            <p className="text-[11.5px] text-[#8E8E93]">All available activity loaded · {events.length} events</p>
          )}
          {query.trim() && <p className="text-[11px] text-[#8E8E93]">Search covers the activity currently loaded. Load older activity to search further back.</p>}
        </div>
      )}

      {selectedSupport && (
        <div
          className="fixed inset-0 z-[90] flex items-end justify-center overflow-hidden bg-black/35 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedSupport(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="support-detail-title"
            className="flex max-h-[92dvh] w-full max-w-full flex-col overflow-hidden rounded-t-[24px] bg-[#F2F2F7] text-[#1C1C1E] ring-1 ring-black/[0.08] shadow-2xl sm:max-w-3xl sm:rounded-[24px]"
          >
            <header className="ios-glass-bar relative isolate shrink-0 border-b border-black/[0.08] px-4 py-3 text-[#1C1C1E] sm:px-5">
              <div className="relative z-10 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#007AFF]">
                    Customer support · {formatDate(selectedSupport.created_at)}
                  </p>
                  <h2 id="support-detail-title" className="mt-0.5 break-words text-[17px] font-bold text-[#1C1C1E]">
                    {textValue(selectedSupport.details.subject, 'Support request')}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSupport(null)}
                  aria-label="Close support request"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-black/[0.06] text-[#1C1C1E] hover:bg-black/[0.1] active:scale-95"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </header>
            <div className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5">
              <div className="relative z-10 space-y-4">
              <div className="grid grid-cols-1 gap-2.5 rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:grid-cols-2">
                <div className="min-w-0">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[#8E8E93]">
                    Customer
                  </p>
                  <p className="mt-0.5 break-words text-[13px] font-semibold text-[#1C1C1E]">
                    {selectedSupport.customer_name}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[#8E8E93]">
                    Category
                  </p>
                  <p className="mt-0.5 break-words text-[13px] font-semibold text-[#1C1C1E]">
                    {textValue(selectedSupport.details.category)}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[#8E8E93]">
                    Email
                  </p>
                  <p className="mt-0.5 break-all text-[12.5px] text-[#636366]">
                    {selectedSupport.customer_email || '—'}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[#8E8E93]">
                    Phone
                  </p>
                  <p className="mt-0.5 text-[12.5px] text-[#636366]">
                    {selectedSupport.customer_phone || '—'}
                  </p>
                </div>
              </div>
              <div className="min-h-[260px] sm:min-h-[300px]">
                <SupportConversation
                  requestId={selectedSupport.entity_id}
                  currentUserId={adminUserId}
                  customerName={selectedSupport.customer_name}
                  isAdmin
                  onChanged={() => void refresh(true)}
                />
              </div>
              <label className="block max-w-xs space-y-1.5">
                <span className="text-xs font-semibold text-[#1C1C1E]">Request status</span>
                <span className="relative block">
                  <select
                    disabled={busy}
                    value={textValue(selectedSupport.details.status, 'open')}
                    onChange={(event) =>
                      void handleSupportStatusChange(event.target.value as SupportRequestStatus)
                    }
                    className="min-h-9 w-full appearance-none rounded-[12px] bg-white px-3 py-2 pr-9 text-base font-semibold text-[#1C1C1E] ring-1 ring-black/[0.06] outline-none focus:ring-2 focus:ring-[#007AFF]/35 disabled:opacity-50 sm:text-xs"
                  >
                    <option value="open">Open</option>
                    <option value="in_progress">In progress</option>
                    <option value="resolved">Resolved</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-2.5 h-4 w-4 text-[#8E8E93]" />
                </span>
              </label>
              <p className="text-[11.5px] leading-5 text-[#8E8E93]">
                Replies appear in the customer’s private support thread and inbox. Status changes also send an in-app update and are recorded in this activity feed.
              </p>
              </div>
            </div>
          </section>
        </div>
      )}
    </main>
  );
};
