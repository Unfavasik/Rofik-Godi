import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Info,
  Mail,
  MessageSquareText,
  Package,
  Paperclip,
  Phone,
  RefreshCw,
  Search,
  UserRound,
  X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { AdminCustomer } from '../lib/supabaseAdmin';
import type { AdminOrderRecord } from '../lib/supabaseAdminOrders';
import {
  loadAdminSupportInbox,
  markAdminActivityRead,
  markAllAdminActivityRead,
  updateAdminSupportRequestStatus,
  type SupportRequestStatus,
} from '../lib/supabaseAdminActivity';
import {
  filterAdminSupportThreads,
  formatWhatsAppListTime,
  getAdminSupportCounts,
  getSupportStatusLabel,
  type AdminSupportFilter,
  type AdminSupportThread,
} from '../lib/adminSupportInbox';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';
import { subscribePullToRefresh } from '../lib/pullToRefresh';
import { AdminCustomerAvatar } from './AdminCustomerAvatar';
import { SupportConversation } from './SupportConversation';

const SUPPORT_CACHE_KEY = 'admin:support:inbox:v1';

const FILTER_TABS: Array<{ id: AdminSupportFilter; label: string; shortLabel?: string }> = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'open', label: 'Open' },
  { id: 'in_progress', label: 'In progress', shortLabel: 'Active' },
  { id: 'resolved', label: 'Resolved' },
];

const statusTextTone = (status: SupportRequestStatus) => {
  if (status === 'resolved') return 'text-[#248A3D]';
  if (status === 'in_progress') return 'text-[#007AFF]';
  return 'text-[#C96A00]';
};

const formatFullDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
};

export interface AdminSupportInboxProps {
  adminUserId: string;
  customers: AdminCustomer[];
  orders: AdminOrderRecord[];
  initialSupportRequestId?: string | null;
  onSelectRequest?: (requestId: string | null) => void;
  onOpenCustomer?: (customerId: string) => void;
  onOpenOrder?: (orderNumber: string) => void;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export const AdminSupportInbox: React.FC<AdminSupportInboxProps> = ({
  adminUserId,
  customers,
  orders,
  initialSupportRequestId = null,
  onSelectRequest,
  onOpenCustomer,
  onOpenOrder,
  notify,
}) => {
  const cachedInbox = readSwrCache<{ threads: AdminSupportThread[] }>(SUPPORT_CACHE_KEY);
  const [threads, setThreads] = useState<AdminSupportThread[]>(() => cachedInbox?.threads ?? []);
  const [selectedId, setSelectedId] = useState<string | null>(initialSupportRequestId);
  const [filter, setFilter] = useState<AdminSupportFilter>('all');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(() => !cachedInbox);
  const [refreshing, setRefreshing] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [markAllBusy, setMarkAllBusy] = useState(false);
  const [showInfoStrip, setShowInfoStrip] = useState(false);
  const [error, setError] = useState('');
  const [tabScroll, setTabScroll] = useState({ left: false, right: false });
  const tabStripRef = useRef<HTMLDivElement | null>(null);
  const activeTabRef = useRef<HTMLButtonElement | null>(null);
  const customersRef = useRef(customers);
  customersRef.current = customers;

  const syncTabScroll = useCallback(() => {
    const el = tabStripRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setTabScroll({ left: el.scrollLeft > 4, right: maxScroll - el.scrollLeft > 4 });
  }, []);

  useEffect(() => {
    syncTabScroll();
    const onResize = () => syncTabScroll();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [syncTabScroll, threads.length]);

  useEffect(() => {
    activeTabRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [filter]);

  const orderNumbersHint = useMemo(() => {
    const map: Record<string, string> = {};
    for (const order of orders) {
      if (order.id && order.orderNumber) {
        map[order.id] = order.orderNumber;
      }
    }
    return map;
  }, [orders]);
  const orderNumbersRef = useRef(orderNumbersHint);
  orderNumbersRef.current = orderNumbersHint;

  useEffect(() => {
    setSelectedId(initialSupportRequestId);
  }, [initialSupportRequestId]);

  const refresh = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const result = await loadAdminSupportInbox({
        customersHint: customersRef.current,
        orderNumbersHint: orderNumbersRef.current,
      });
      if (result.error) {
        if (!silent) setError(result.error.message);
      } else {
        setThreads(result.data);
        writeSwrCache(SUPPORT_CACHE_KEY, { threads: result.data });
      }
    } catch {
      if (!silent) {
        setError('Support chats could not be loaded. Check your connection and try again.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const cached = readSwrCache<{ threads: AdminSupportThread[] }>(SUPPORT_CACHE_KEY);
    if (cached) {
      setThreads(cached.threads);
      setLoading(false);
    }
    void refresh(Boolean(cached));
    return subscribePullToRefresh(() => refresh(true));
  }, [refresh]);

  useEffect(() => {
    if (!customers.length) return;
    void refresh(true);
  }, [customers.length, refresh]);

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    const channel = client
      .channel('admin-whatsapp-support-inbox')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'customer_support_requests' },
        () => void refresh(true),
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'customer_support_messages' },
        () => void refresh(true),
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'admin_activity_events' },
        () => void refresh(true),
      )
      .subscribe();
    return () => {
      void client.removeChannel(channel);
    };
  }, [refresh]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh(true);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const counts = useMemo(() => getAdminSupportCounts(threads), [threads]);
  const visibleThreads = useMemo(
    () => filterAdminSupportThreads(threads, { filter, query }),
    [filter, query, threads],
  );
  const selectedThread = useMemo(
    () => (selectedId ? threads.find((thread) => thread.id === selectedId) || null : null),
    [selectedId, threads],
  );

  const markThreadAsRead = useCallback((thread: AdminSupportThread) => {
    if (!thread.unreadEventIds.length) return;
    const idsToMark = [...thread.unreadEventIds];
    setThreads((current) => {
      const next = current.map((item) =>
        item.id === thread.id ? { ...item, unreadCount: 0, unreadEventIds: [] } : item,
      );
      writeSwrCache(SUPPORT_CACHE_KEY, { threads: next });
      return next;
    });
    void Promise.all(idsToMark.map((eventId) => markAdminActivityRead(eventId)));
  }, []);

  useEffect(() => {
    if (selectedThread && selectedThread.unreadEventIds.length > 0) {
      markThreadAsRead(selectedThread);
    }
  }, [markThreadAsRead, selectedThread]);

  const openThread = (thread: AdminSupportThread) => {
    setSelectedId(thread.id);
    setShowInfoStrip(false);
    markThreadAsRead(thread);
    onSelectRequest?.(thread.id);
  };

  const closeActiveChatOnMobile = () => {
    setSelectedId(null);
    setShowInfoStrip(false);
    onSelectRequest?.(null);
  };

  const handleMarkAllRead = async () => {
    if (markAllBusy || counts.unread === 0) return;
    setMarkAllBusy(true);
    const result = await markAllAdminActivityRead('customer');
    if (result.error) {
      notify(result.error.message, 'error');
    } else {
      setThreads((current) => {
        const next = current.map((item) => ({ ...item, unreadCount: 0, unreadEventIds: [] }));
        writeSwrCache(SUPPORT_CACHE_KEY, { threads: next });
        return next;
      });
      notify('All support chats marked as read', 'success');
    }
    setMarkAllBusy(false);
  };

  const handleStatusChange = async (nextStatus: SupportRequestStatus) => {
    if (!selectedThread || statusBusy || selectedThread.status === nextStatus) return;
    setStatusBusy(true);
    const result = await updateAdminSupportRequestStatus(selectedThread.id, nextStatus);
    if (result.error) {
      notify(result.error.message, 'error');
    } else {
      setThreads((current) => {
        const next = current.map((item) =>
          item.id === selectedThread.id ? { ...item, status: nextStatus } : item,
        );
        writeSwrCache(SUPPORT_CACHE_KEY, { threads: next });
        return next;
      });
      notify(`Chat marked as ${getSupportStatusLabel(nextStatus).toLowerCase()}`, 'success');
      void refresh(true);
    }
    setStatusBusy(false);
  };

  const hasActiveChat = Boolean(selectedId);

  return (
    <section
      aria-label="Support chats inbox"
      data-testid="admin-support-whatsapp"
      className="flex min-h-0 w-full max-w-full flex-1 flex-col overflow-hidden bg-white lg:flex-row"
    >
      {/* Left Pane: iOS Messages Chat List */}
      <aside
        aria-label="Customer support conversations"
        className={`${
          hasActiveChat ? 'hidden lg:flex' : 'flex'
        } min-h-0 w-full max-w-full flex-col border-[#E5E5EA] bg-white lg:w-[376px] xl:w-[404px] lg:shrink-0 lg:border-r`}
      >
        {/* iOS Search + Actions Strip (replaces the old "Support Chats" title header) */}
        <div className="shrink-0 space-y-2.5 border-b border-[#E5E5EA] bg-white px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <label className="flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-[11px] bg-[#767680]/[0.12] px-3 py-1.5 transition focus-within:bg-white focus-within:ring-2 focus-within:ring-[#007AFF]/35">
              <Search className="h-4 w-4 shrink-0 text-[#8E8E93]" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search name, Gmail, phone, subject…"
                aria-label="Search support chats"
                className="min-w-0 flex-1 bg-transparent text-[14px] text-[#1C1C1E] outline-none placeholder:text-[#8E8E93]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#8E8E93]/30 text-white transition hover:bg-[#8E8E93]/50"
                >
                  <X className="h-3 w-3 stroke-[2.5]" />
                </button>
              )}
            </label>

            {counts.unread > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                disabled={markAllBusy}
                title="Mark all support chats as read"
                aria-label="Mark all chats read"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-[#007AFF] ring-1 ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition hover:bg-[#007AFF]/[0.08] active:scale-[0.96] disabled:opacity-50"
              >
                <CheckCheck className={`h-4 w-4 ${markAllBusy ? 'animate-pulse' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={() => void refresh(true)}
              disabled={refreshing}
              aria-label="Refresh support chats"
              title="Refresh support chats"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-[#007AFF] ring-1 ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition hover:bg-[#007AFF]/[0.08] active:scale-[0.96] disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="relative">
            <div
              ref={tabStripRef}
              onScroll={syncTabScroll}
              className="no-scrollbar overflow-x-auto"
            >
              <div
                className="ios-segmented-track flex w-max items-center gap-0.5 p-[3px]"
                role="tablist"
                aria-label="Filter support chats"
              >
                {FILTER_TABS.map((tab) => {
                  const active = filter === tab.id;
                  const tabCount = counts[tab.id];
                  return (
                    <button
                      key={tab.id}
                      ref={active ? activeTabRef : undefined}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setFilter(tab.id)}
                      className={`inline-flex min-h-7 flex-none items-center justify-center gap-1 whitespace-nowrap rounded-[8px] px-2.5 py-1 text-[11px] leading-none transition ${
                        active
                          ? 'ios-segmented-pill-active font-semibold text-[#007AFF]'
                          : 'font-medium text-[#6E6E73] hover:text-[#1C1C1E]'
                      }`}
                    >
                      <span>
                        <span className="hidden sm:inline">{tab.label}</span>
                        <span className="sm:hidden">{tab.shortLabel ?? tab.label}</span>
                      </span>
                      <span
                        className={`shrink-0 tabular-nums text-[10px] ${
                          active ? 'text-[#007AFF]' : 'text-[#8E8E93]'
                        }`}
                      >
                        {tabCount}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-y-0 left-0 w-6 rounded-l-[12px] bg-gradient-to-r from-[#F2F2F7] to-transparent transition-opacity ${
                tabScroll.left ? 'opacity-100' : 'opacity-0'
              }`}
            />
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-y-0 right-0 w-6 rounded-r-[12px] bg-gradient-to-l from-[#F2F2F7] to-transparent transition-opacity ${
                tabScroll.right ? 'opacity-100' : 'opacity-0'
              }`}
            />
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mx-3.5 mt-2.5 flex items-center justify-between gap-2 rounded-xl bg-[#FF3B30]/10 px-3 py-2 text-[12.5px] font-semibold text-[#D70015]"
          >
            <span className="min-w-0 truncate">{error}</span>
            <button
              type="button"
              onClick={() => void refresh(false)}
              className="shrink-0 font-semibold text-[#007AFF] hover:underline"
            >
              Retry
            </button>
          </div>
        )}

        {/* Scrollable iOS Messages Chat Rows */}
        <div
          className="min-h-0 flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)]"
          data-testid="support-chat-list"
        >
          {loading && threads.length === 0 ? (
            <div className="divide-y divide-[#E5E5EA]/70">
              {[0, 1, 2, 3, 4].map((index) => (
                <div key={index} className="flex items-center gap-3 px-4 py-3">
                  <div className="h-12 w-12 shrink-0 rounded-full bg-[#E5E5EA] animate-shimmer" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="h-3.5 w-32 rounded-full bg-[#E5E5EA] animate-shimmer" />
                      <div className="h-3 w-12 rounded-full bg-[#E5E5EA] animate-shimmer" />
                    </div>
                    <div className="h-3 w-44 rounded-full bg-[#F2F2F7] animate-shimmer" />
                    <div className="h-3 w-52 rounded-full bg-[#F2F2F7] animate-shimmer" />
                  </div>
                </div>
              ))}
            </div>
          ) : visibleThreads.length > 0 ? (
            visibleThreads.map((thread, index) => {
              const isSelected = selectedId === thread.id;
              const isUnread = thread.unreadCount > 0;
              const isLast = index === visibleThreads.length - 1;
              return (
                <button
                  key={thread.id}
                  type="button"
                  onClick={() => openThread(thread)}
                  aria-current={isSelected ? 'true' : undefined}
                  aria-label={`Open chat with ${thread.customerName}${thread.customerEmail ? `, ${thread.customerEmail}` : ''}, subject ${thread.subject}`}
                  className={`group relative flex w-full items-center gap-3 pl-3.5 pr-3 py-3 text-left transition-colors ${
                    isSelected
                      ? 'bg-[#007AFF]/[0.10]'
                      : 'bg-white hover:bg-[#F2F2F7]/75 active:bg-[#E5E5EA]/65'
                  }`}
                >
                  <AdminCustomerAvatar
                    name={thread.customerName}
                    initials={thread.initials}
                    avatarUrl={thread.avatarUrl}
                    className={`h-12 w-12 rounded-full ${thread.avatarToneClass} ring-1 ring-black/[0.06]`}
                    textClassName="text-[14px] font-bold tracking-tight"
                  />

                  <div
                    className={`min-w-0 flex-1 ${
                      isLast ? '' : 'pb-0.5'
                    }`}
                  >
                    {/* Row 1: Customer Name + iOS Timestamp + Disclosure Chevron */}
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`truncate text-[15px] leading-snug tracking-[-0.01em] text-[#1C1C1E] ${
                          isUnread ? 'font-bold' : 'font-semibold'
                        }`}
                      >
                        {thread.customerName}
                      </span>
                      <span className="flex shrink-0 items-center gap-0.5">
                        <time
                          dateTime={thread.lastMessageAt}
                          className={`text-[12px] tabular-nums ${
                            isUnread
                              ? 'font-semibold text-[#007AFF]'
                              : 'font-normal text-[#8E8E93]'
                          }`}
                        >
                          {formatWhatsAppListTime(thread.lastMessageAt)}
                        </time>
                        <ChevronRight
                          className={`h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 ${
                            isSelected ? 'text-[#007AFF]' : 'text-[#C7C7CC]'
                          }`}
                          aria-hidden="true"
                        />
                      </span>
                    </div>

                    {/* Row 2: Customer Gmail / Email + Subject */}
                    <p className="mt-0.5 truncate text-[12px] leading-4 text-[#6E6E73]">
                      {thread.customerEmail ? (
                        <>
                          <span>{thread.customerEmail}</span>
                          <span aria-hidden="true" className="mx-1 text-[#AEAEB2]">
                            ·
                          </span>
                          <span className="font-medium text-[#3C3C43]">{thread.subject}</span>
                        </>
                      ) : (
                        <span className="font-medium text-[#3C3C43]">{thread.subject}</span>
                      )}
                    </p>

                    {/* Row 3: Latest Message Preview + Status / iOS Unread Badge */}
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span
                        className={`flex min-w-0 items-center gap-1 truncate text-[13px] leading-snug ${
                          isUnread ? 'font-medium text-[#1C1C1E]' : 'font-normal text-[#8E8E93]'
                        }`}
                      >
                        {thread.lastMessageSenderRole === 'admin' && (
                          <CheckCheck
                            className="h-3.5 w-3.5 shrink-0 text-[#007AFF]"
                            aria-hidden="true"
                          />
                        )}
                        {thread.lastMessageHasAttachment && (
                          <Paperclip
                            className="h-3.5 w-3.5 shrink-0 text-[#8E8E93]"
                            aria-hidden="true"
                          />
                        )}
                        <span className="truncate">
                          {thread.lastMessageSenderRole === 'admin' ? 'You: ' : ''}
                          {thread.lastMessageText}
                        </span>
                      </span>

                      <span className="flex shrink-0 items-center gap-1.5">
                        <span
                          className={`text-[11px] font-medium ${statusTextTone(thread.status)}`}
                        >
                          {getSupportStatusLabel(thread.status)}
                        </span>
                        {isUnread && (
                          <span
                            className="grid h-5 min-w-5 place-items-center rounded-full bg-[#007AFF] px-1.5 text-[11px] font-bold leading-none text-white tabular-nums"
                            aria-label={`${thread.unreadCount} unread`}
                          >
                            {thread.unreadCount > 99 ? '99+' : thread.unreadCount}
                          </span>
                        )}
                      </span>
                    </div>
                  </div>

                  {/* Authentic Apple iOS inset hairline separator aligned with text */}
                  {!isLast && !isSelected && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute right-0 bottom-0 left-[74px] h-px bg-[#E5E5EA]/90"
                    />
                  )}
                </button>
              );
            })
          ) : (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-full bg-[#F2F2F7] text-[#8E8E93]">
                <MessageSquareText className="h-6 w-6" />
              </span>
              <p className="mt-3 text-[15px] font-semibold text-[#1C1C1E]">
                {threads.length > 0 ? 'No matching chats' : 'No support chats yet'}
              </p>
              <p className="mt-1 max-w-xs text-[13px] leading-relaxed text-[#6E6E73]">
                {threads.length > 0
                  ? 'Try searching a different name, Gmail address, or switch your status filter.'
                  : 'Customer support requests will appear here as soon as someone messages you.'}
              </p>
              {threads.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setFilter('all');
                  }}
                  className="mt-4 inline-flex min-h-9 items-center rounded-full bg-[#007AFF] px-4 py-1.5 text-[13px] font-semibold text-white transition hover:bg-[#0066D6]"
                >
                  Reset filters
                </button>
              )}
            </div>
          )}
        </div>
      </aside>

      {/* Right Pane: Active iOS Messages Conversation */}
      <div
        className={`${
          hasActiveChat ? 'flex' : 'hidden lg:flex'
        } min-h-0 min-w-0 flex-1 flex-col bg-[#F2F2F7]`}
      >
        {selectedThread ? (
          <>
            {/* Frosted Apple iOS Navigation Header */}
            <header className="shrink-0 border-b border-[#E5E5EA] bg-[#F9F9FB]/92 px-3 py-2.5 backdrop-blur-xl sm:px-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
                  <button
                    type="button"
                    onClick={closeActiveChatOnMobile}
                    aria-label="Back to support chats"
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-[#007AFF] transition hover:bg-[#007AFF]/10 active:scale-[0.95] lg:hidden"
                  >
                    <ChevronLeft className="h-6 w-6 stroke-[2.25]" />
                  </button>

                  <AdminCustomerAvatar
                    name={selectedThread.customerName}
                    initials={selectedThread.initials}
                    avatarUrl={selectedThread.avatarUrl}
                    className={`h-10 w-10 rounded-full ${selectedThread.avatarToneClass} ring-1 ring-black/[0.06]`}
                    textClassName="text-[13px] font-bold tracking-tight"
                  />

                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-[15.5px] font-bold leading-tight tracking-[-0.015em] text-[#1C1C1E]">
                      {selectedThread.customerName}
                    </h3>
                    <p className="mt-0.5 truncate text-[12px] text-[#6E6E73]">
                      {selectedThread.customerEmail || selectedThread.customerPhone || selectedThread.category}
                      {selectedThread.customerEmail && selectedThread.customerPhone
                        ? ` · ${selectedThread.customerPhone}`
                        : ''}
                    </p>
                  </div>
                </div>

                {/* Inline Status Selector & Info Toggle */}
                <div className="flex shrink-0 items-center gap-1.5">
                  <label className="relative inline-flex items-center">
                    <span className="sr-only">Conversation status</span>
                    <select
                      aria-label="Conversation status"
                      disabled={statusBusy}
                      value={selectedThread.status}
                      onChange={(event) =>
                        void handleStatusChange(event.target.value as SupportRequestStatus)
                      }
                      className="min-h-9 max-w-[104px] cursor-pointer appearance-none rounded-[11px] bg-white py-1.5 pl-2.5 pr-7 text-[12px] font-semibold text-[#1C1C1E] ring-1 ring-black/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)] outline-none transition focus:ring-2 focus:ring-[#007AFF]/35 disabled:opacity-50 sm:max-w-none sm:pl-3 sm:pr-8 sm:text-[12.5px]"
                    >
                      <option value="open">Open</option>
                      <option value="in_progress">In progress</option>
                      <option value="resolved">Resolved</option>
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-[#8E8E93] sm:right-2.5" />
                  </label>

                  <button
                    type="button"
                    onClick={() => setShowInfoStrip((current) => !current)}
                    aria-expanded={showInfoStrip}
                    aria-label="Toggle customer and request details"
                    title="Customer & ticket info"
                    className={`grid h-9 w-9 place-items-center rounded-full transition ${
                      showInfoStrip
                        ? 'bg-[#007AFF] text-white shadow-xs shadow-[#007AFF]/25'
                        : 'bg-white text-[#007AFF] ring-1 ring-black/[0.07] shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:bg-[#007AFF]/[0.08]'
                    }`}
                  >
                    <Info className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Compact Topic Strip Always Visible Under Header */}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E5EA]/90 pt-2 text-[12px] text-[#6E6E73]">
                <p className="min-w-0 truncate">
                  <span className="font-semibold text-[#1C1C1E]">{selectedThread.subject}</span>
                  <span aria-hidden="true" className="mx-1.5 text-[#AEAEB2]">
                    ·
                  </span>
                  <span>{selectedThread.category}</span>
                  <span aria-hidden="true" className="mx-1.5 text-[#AEAEB2]">
                    ·
                  </span>
                  <span className="tabular-nums text-[#8E8E93]">
                    Ref {selectedThread.id.slice(0, 8).toUpperCase()}
                  </span>
                </p>
                <div className="flex shrink-0 items-center gap-2.5">
                  {selectedThread.orderNumber && onOpenOrder && (
                    <button
                      type="button"
                      onClick={() => onOpenOrder(selectedThread.orderNumber!)}
                      className="inline-flex items-center gap-1 font-semibold text-[#007AFF] hover:underline"
                    >
                      <Package className="h-3.5 w-3.5" />
                      Order #{selectedThread.orderNumber}
                    </button>
                  )}
                  {selectedThread.userId && onOpenCustomer && (
                    <button
                      type="button"
                      onClick={() => onOpenCustomer(selectedThread.userId)}
                      className="inline-flex items-center gap-1 font-semibold text-[#007AFF] hover:underline"
                    >
                      <UserRound className="h-3.5 w-3.5" />
                      Profile
                    </button>
                  )}
                </div>
              </div>

              {/* Expandable iOS Grouped Contact Info Card */}
              {showInfoStrip && (
                <div className="mt-2.5 grid grid-cols-1 gap-2.5 rounded-2xl bg-white p-3 text-[12.5px] ring-1 ring-black/[0.06] shadow-[0_1px_3px_rgba(0,0,0,0.03)] sm:grid-cols-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[#007AFF]/10 text-[#007AFF]">
                      <Mail className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-[#8E8E93]">Gmail / Email</p>
                      <p className="truncate font-semibold text-[#1C1C1E]">
                        {selectedThread.customerEmail || 'Not available'}
                      </p>
                    </div>
                  </div>
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[#34C759]/12 text-[#248A3D]">
                      <Phone className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-[#8E8E93]">Phone</p>
                      <p className="truncate font-semibold tabular-nums text-[#1C1C1E]">
                        {selectedThread.customerPhone || 'Not available'}
                      </p>
                    </div>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-[#8E8E93]">Opened</p>
                    <p className="truncate font-semibold tabular-nums text-[#1C1C1E]">
                      {formatFullDate(selectedThread.createdAt)}
                    </p>
                  </div>
                </div>
              )}
            </header>

            {/* Live iOS Messages Conversation */}
            <div className="flex min-h-0 flex-1 flex-col">
              <SupportConversation
                requestId={selectedThread.id}
                currentUserId={adminUserId}
                customerName={selectedThread.customerName}
                isAdmin
                variant="ios"
                hideHeader
                onChanged={() => void refresh(true)}
              />
            </div>
          </>
        ) : selectedId ? (
          <div className="flex flex-1 flex-col items-center justify-center bg-[#F2F2F7] p-6 text-center">
            <button
              type="button"
              onClick={closeActiveChatOnMobile}
              className="mb-4 inline-flex min-h-9 items-center gap-1 rounded-full bg-white px-4 py-1.5 text-[13px] font-semibold text-[#007AFF] ring-1 ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.04)] lg:hidden"
            >
              <ChevronLeft className="h-4 w-4" /> Back to chats
            </button>
            <p className="text-[15px] font-semibold text-[#1C1C1E]">
              {loading ? 'Opening conversation…' : 'Support conversation not found'}
            </p>
            <p className="mt-1 max-w-xs text-[13px] text-[#6E6E73]">
              {loading
                ? 'Loading customer details and messages.'
                : 'Select another customer conversation from the list.'}
            </p>
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center bg-[#F2F2F7] px-8 py-12 text-center">
            <span className="grid h-16 w-16 place-items-center rounded-[20px] bg-[#007AFF]/12 text-[#007AFF] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
              <MessageSquareText className="h-8 w-8" />
            </span>
            <h3 className="mt-4 text-[21px] font-bold tracking-[-0.025em] text-[#1C1C1E]">
              Rofik Godi Support Desk
            </h3>
            <p className="mt-2 max-w-md text-[14px] leading-relaxed text-[#6E6E73]">
              Select any customer conversation on the left to read messages, view their Gmail and
              order details, attach photos, and reply directly in real time.
            </p>
            <p className="mt-5 text-[12.5px] font-medium text-[#8E8E93] tabular-nums">
              {counts.open + counts.in_progress} active conversations · {counts.unread} unread
            </p>
          </div>
        )}
      </div>
    </section>
  );
};
