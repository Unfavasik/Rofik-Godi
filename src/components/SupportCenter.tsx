import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  CircleHelp,
  Headphones,
  LoaderCircle,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  getSupportRequest,
  listMySupportRequests,
  type SupportRequestCursor,
  type SupportRequestRecord,
} from '../lib/supabaseSupport';
import { CustomerSupportRequestForm } from './CustomerSupportRequestForm';
import { SupportConversation } from './SupportConversation';
import { SupportTicketListSkeleton } from './AccountPageSkeleton';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';
import { subscribePullToRefresh } from '../lib/pullToRefresh';

type StatusFilter = 'all' | 'open' | 'in_progress' | 'resolved';

const STATUS_TABS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'open', label: 'Open' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'resolved', label: 'Resolved' },
];

const statusLabel = (status: string) =>
  status.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

const statusDotClass = (status: string) => {
  if (status === 'resolved') return 'bg-[#248A3D]';
  if (status === 'in_progress') return 'bg-[#007AFF]';
  return 'bg-[#C96A00]';
};

const statusTextClass = (status: string) => {
  if (status === 'resolved') return 'text-[#248A3D]';
  if (status === 'in_progress') return 'text-[#007AFF]';
  return 'text-[#C96A00]';
};

const formatDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Time unavailable'
    : new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
};

const mergeRequests = (current: SupportRequestRecord[], incoming: SupportRequestRecord[]) => {
  const byId = new Map(current.map((request) => [request.id, request]));
  incoming.forEach((request) => byId.set(request.id, request));
  return [...byId.values()].sort(
    (left, right) =>
      right.last_message_at.localeCompare(left.last_message_at) || right.id.localeCompare(left.id),
  );
};

export const SupportCenter: React.FC<{
  currentUserId: string;
  customerName?: string;
  isAuthenticated: boolean;
  initialRequestId?: string | null;
  onBack: () => void;
  onOpenLogin?: () => void;
  onSelectRequest: (requestId: string) => void;
}> = ({
  currentUserId,
  customerName,
  isAuthenticated,
  initialRequestId = null,
  onBack,
  onOpenLogin,
  onSelectRequest,
}) => {
  const cacheKey = currentUserId ? `user:${currentUserId}:support-requests` : '';
  const initialCached = cacheKey
    ? readSwrCache<{ data: SupportRequestRecord[]; hasMore: boolean; cursor: SupportRequestCursor | null }>(cacheKey)
    : undefined;
  const [requests, setRequests] = useState<SupportRequestRecord[]>(() => initialCached?.data ?? []);
  const [selectedId, setSelectedId] = useState<string | null>(initialRequestId);
  const [showNewRequest, setShowNewRequest] = useState(false);
  const [loading, setLoading] = useState(() => !initialCached);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(() => initialCached?.hasMore ?? false);
  const [cursor, setCursor] = useState<SupportRequestCursor | null>(() => initialCached?.cursor ?? null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const routedRequestRef = useRef<string | null>(null);

  useEffect(() => setSelectedId(initialRequestId), [initialRequestId]);

  const refresh = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const result = await listMySupportRequests(currentUserId);
        if (result.error) throw result.error;
        setRequests((current) => {
          const next = mergeRequests(current, result.data);
          if (cacheKey) {
            writeSwrCache(cacheKey, { data: next, hasMore: result.hasMore, cursor: result.cursor });
          }
          return next;
        });
        setHasMore(result.hasMore);
        setCursor(result.cursor);
      } catch (loadError) {
        if (!silent) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Your support requests could not be loaded.',
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [cacheKey, currentUserId],
  );

  useEffect(() => {
    const cached = cacheKey
      ? readSwrCache<{ data: SupportRequestRecord[]; hasMore: boolean; cursor: SupportRequestCursor | null }>(cacheKey)
      : undefined;
    if (cached !== undefined) {
      setRequests(cached.data);
      setHasMore(cached.hasMore);
      setCursor(cached.cursor);
      setLoading(false);
    }
    void refresh(Boolean(cached));
    return subscribePullToRefresh(() => refresh(true));
  }, [cacheKey, refresh]);

  useEffect(() => {
    if (!initialRequestId) {
      routedRequestRef.current = null;
      return;
    }
    if (!isAuthenticated || !currentUserId || routedRequestRef.current === initialRequestId) return;
    routedRequestRef.current = initialRequestId;
    void getSupportRequest(initialRequestId, currentUserId)
      .then((result) => {
        if (result.data) setRequests((current) => mergeRequests(current, [result.data!]));
        else if (result.error) setError(result.error.message);
      })
      .catch((loadError) =>
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'The requested support ticket could not be loaded.',
        ),
      );
  }, [currentUserId, initialRequestId, isAuthenticated]);

  useEffect(() => {
    if (!supabase || !currentUserId || !isAuthenticated) return;
    const client = supabase;
    const channel = client
      .channel(`my-support-list-${currentUserId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'customer_support_requests',
          filter: `user_id=eq.${currentUserId}`,
        },
        () => void refresh(true),
      )
      .subscribe();
    return () => {
      void client.removeChannel(channel);
    };
  }, [currentUserId, isAuthenticated, refresh]);

  const statusCounts = useMemo(() => {
    const counts: Record<StatusFilter, number> = {
      all: requests.length,
      open: 0,
      in_progress: 0,
      resolved: 0,
    };
    for (const request of requests) {
      if (request.status === 'resolved') counts.resolved += 1;
      else if (request.status === 'in_progress') counts.in_progress += 1;
      else counts.open += 1;
    }
    return counts;
  }, [requests]);

  const visibleRequests = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return requests.filter((request) => {
      const normalizedStatus =
        request.status === 'resolved'
          ? 'resolved'
          : request.status === 'in_progress'
            ? 'in_progress'
            : 'open';
      if (statusFilter !== 'all' && normalizedStatus !== statusFilter) return false;
      if (!normalized) return true;
      return [request.subject, request.category, request.id, request.order_number || '']
        .join(' ')
        .toLowerCase()
        .includes(normalized);
    });
  }, [query, requests, statusFilter]);

  const loadOlder = async () => {
    if (!cursor || loadingOlder) return;
    setLoadingOlder(true);
    setError('');
    try {
      const result = await listMySupportRequests(currentUserId, cursor);
      if (result.error) throw result.error;
      setRequests((current) => {
        const next = mergeRequests(current, result.data);
        if (cacheKey) {
          writeSwrCache(cacheKey, { data: next, hasMore: result.hasMore, cursor: result.cursor });
        }
        return next;
      });
      setHasMore(result.hasMore);
      setCursor(result.cursor);
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'Older support requests could not be loaded.',
      );
    } finally {
      setLoadingOlder(false);
    }
  };

  const openRequest = (requestId: string) => {
    setShowNewRequest(false);
    setSelectedId(requestId);
    onSelectRequest(requestId);
  };

  const handleRequestCreated = async (requestId: string) => {
    setShowNewRequest(false);
    await refresh(true);
    openRequest(requestId);
  };

  const selectedRequest = requests.find((request) => request.id === selectedId) || null;

  if (!isAuthenticated) {
    return (
      <main className="mx-auto flex min-h-dvh w-full flex-col justify-center bg-[#F2F2F7] px-3.5 py-6">
        <div className="mx-auto w-full max-w-md">
          <button
            type="button"
            onClick={onBack}
            className="mb-3.5 inline-flex min-h-10 w-fit items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[13px] font-semibold text-[#007AFF] ring-1 ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors hover:bg-[#F2F2F7]"
          >
            <ArrowLeft className="h-4 w-4" /> Back to account
          </button>
          <div className="rounded-2xl bg-white p-5 ring-1 ring-black/[0.05] shadow-[0_1px_3px_rgba(0,0,0,0.04)] sm:p-6">
            <span className="ios-icon-tile h-9 w-9 rounded-[9px] bg-[#FF9500]">
              <CircleHelp className="h-[18px] w-[18px]" strokeWidth={2} />
            </span>
            <h1 className="mt-3 text-[20px] font-bold tracking-tight text-[#1C1C1E]">Sign in to view support</h1>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[#636366]">
              Support conversations are private to your account. Sign in to review your requests and reply to the workshop team. আপনার টিকিট দেখতে ও জবাব দিতে সাইন ইন করুন।
            </p>
            <button
              type="button"
              onClick={onOpenLogin}
              className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#007AFF] px-4 py-2.5 text-[14px] font-semibold text-white transition-colors hover:bg-[#0066D6] active:scale-95"
            >
              Sign in
            </button>
          </div>
        </div>
      </main>
    );
  }

  const isMobileSubView = Boolean(selectedId || showNewRequest);

  const handleReturnToList = () => {
    setShowNewRequest(false);
    setSelectedId(null);
    onSelectRequest('');
  };

  return (
    <main className="ios-glass-canvas mx-auto flex min-h-dvh w-full max-w-full flex-1 flex-col overflow-x-hidden pb-[max(1rem,env(safe-area-inset-bottom))]">
      {/* Apple iOS Classic Glass Sticky Header */}
      <header className="ios-glass-bar sticky top-0 z-20 relative isolate px-3 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 sm:px-5">
        <div className="relative z-10 flex w-full items-center justify-between gap-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            {isMobileSubView ? (
              <>
                <button
                  type="button"
                  onClick={handleReturnToList}
                  aria-label="Back to all support requests"
                  className="ios-glass-pill flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-full text-[#007AFF] transition-all hover:bg-white active:scale-95 lg:hidden cursor-pointer"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={onBack}
                  aria-label="Back to account"
                  className="ios-glass-pill hidden min-h-10 min-w-10 shrink-0 items-center justify-center rounded-full text-[#007AFF] transition-all hover:bg-white active:scale-95 lg:flex cursor-pointer"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onBack}
                aria-label="Back to account"
                className="ios-glass-pill flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-full text-[#007AFF] transition-all hover:bg-white active:scale-95 cursor-pointer"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
            )}
            <div className="ios-icon-tile hidden h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#5856D6] text-white sm:flex">
              <Headphones className="h-[18px] w-[18px]" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-[26px] sm:text-[28px] font-bold tracking-[-0.02em] text-[#111827] leading-[1.12]">
                {showNewRequest ? (
                  <>
                    <span className="lg:hidden">New request</span>
                    <span className="hidden lg:inline">My support</span>
                  </>
                ) : selectedId ? (
                  <>
                    <span className="lg:hidden">Support chat</span>
                    <span className="hidden lg:inline">My support</span>
                  </>
                ) : (
                  'My support'
                )}
              </h1>
              <p className="hidden truncate text-[14px] font-normal leading-[1.45] text-[#6B7280] sm:block">
                Your requests, replies and order follow-up in one place.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => void refresh(true)}
              aria-label="Refresh support requests"
              className="ios-glass-pill inline-flex min-h-10 min-w-10 items-center justify-center gap-1.5 rounded-full px-2.5 text-[14px] font-medium tracking-normal text-[#1C1C1E] hover:text-[#007AFF] transition-colors active:scale-95 sm:px-3.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedId(null);
                setShowNewRequest((value) => !value);
              }}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-[#007AFF] hover:bg-[#0066D6] px-3.5 text-[14px] font-semibold tracking-normal text-white transition-all active:scale-95 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span className="sm:hidden">New</span>
              <span className="hidden sm:inline">New request</span>
            </button>
          </div>
        </div>
      </header>

      {/* Full-bleed split layout — matches the admin support inbox */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Left Ticket List Panel */}
        <aside
          aria-label="My support requests"
          className={`${
            isMobileSubView ? 'hidden lg:flex' : 'flex'
          } min-h-0 w-full max-w-full flex-1 flex-col border-[#E5E5EA] bg-white lg:w-[376px] xl:w-[404px] lg:flex-none lg:shrink-0 lg:border-r`}
        >
          {/* Search + Status Filter Strip */}
          <div className="shrink-0 space-y-2.5 border-b border-[#E5E5EA] bg-white px-3.5 py-2.5">
            <label className="flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-[11px] bg-[#767680]/[0.12] px-3 py-1.5 transition focus-within:bg-white focus-within:ring-2 focus-within:ring-[#007AFF]/35">
              <Search className="h-4 w-4 shrink-0 text-[#8E8E93]" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label="Search support requests"
                placeholder="Search requests, orders, topics…"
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

            <div
              className="ios-segmented-track flex items-center gap-0.5 p-[3px]"
              role="tablist"
              aria-label="Filter support requests by status"
            >
              {STATUS_TABS.map((tab) => {
                const active = statusFilter === tab.id;
                const count = statusCounts[tab.id];
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setStatusFilter(tab.id)}
                    className={`inline-flex min-h-7 min-w-0 flex-auto items-center justify-center gap-1 whitespace-nowrap rounded-[8px] px-1 py-1 text-[11px] leading-none transition ${
                      active
                        ? 'ios-segmented-pill-active font-semibold text-[#007AFF]'
                        : 'font-medium text-[#6E6E73] hover:text-[#1C1C1E]'
                    }`}
                  >
                    <span className="truncate">{tab.label}</span>
                    <span
                      className={`shrink-0 tabular-nums text-[10px] ${
                        active ? 'text-[#007AFF]' : 'text-[#8E8E93]'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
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
                onClick={() => void refresh()}
                className="shrink-0 font-semibold text-[#007AFF] hover:underline"
              >
                Retry
              </button>
            </div>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)]">
            {loading && requests.length === 0 ? (
              <SupportTicketListSkeleton />
            ) : visibleRequests.length ? (
              <div className="divide-y divide-[#E5E5EA]/90">
                {visibleRequests.map((request) => {
                  const selected = selectedId === request.id;
                  return (
                    <button
                      key={request.id}
                      type="button"
                      onClick={() => openRequest(request.id)}
                      aria-current={selected ? 'true' : undefined}
                      className={`group relative flex w-full items-start gap-3 px-3.5 py-3 text-left transition-colors ${
                        selected
                          ? 'bg-[#007AFF]/[0.10]'
                          : 'bg-white hover:bg-[#F2F2F7]/75 active:bg-[#E5E5EA]/65'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        {/* Row 1: Subject + Status */}
                        <div className="flex items-center justify-between gap-2">
                          <span className="line-clamp-1 text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] leading-snug">
                            {request.subject}
                          </span>
                          <span
                            className={`inline-flex shrink-0 items-center gap-1.5 text-[11px] font-medium ${statusTextClass(request.status)}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${statusDotClass(request.status)}`}
                              aria-hidden="true"
                            />
                            {statusLabel(request.status)}
                          </span>
                        </div>

                        {/* Row 2: Category + Order */}
                        <p className="mt-0.5 truncate text-[12px] leading-4 text-[#6E6E73]">
                          {request.category}
                          {request.order_number ? ` · Order #${request.order_number}` : ''}
                        </p>

                        {/* Row 3: Updated + Disclosure Chevron */}
                        <div className="mt-1 flex items-center justify-between text-[12px] font-medium tabular-nums text-[#8E8E93]">
                          <span>Updated {formatDate(request.last_message_at)}</span>
                          <ChevronRight
                            className={`h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 ${
                              selected ? 'text-[#007AFF]' : 'text-[#C7C7CC]'
                            }`}
                            aria-hidden="true"
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                <span className="grid h-12 w-12 place-items-center rounded-full bg-[#F2F2F7] text-[#8E8E93]">
                  <CircleHelp className="h-6 w-6" />
                </span>
                <p className="mt-3 text-[15px] font-semibold text-[#1C1C1E]">
                  {requests.length > 0 ? 'No matching requests' : 'No support requests yet'}
                </p>
                <p className="mt-1 max-w-xs text-[13px] leading-relaxed text-[#6E6E73]">
                  {requests.length > 0
                    ? 'Try clearing your search or switching status filters.'
                    : 'Create a request and we’ll keep the conversation here.'}
                </p>
                {requests.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setStatusFilter('all');
                    }}
                    className="mt-4 inline-flex min-h-9 items-center rounded-full bg-[#007AFF] px-4 py-1.5 text-[13px] font-semibold text-white transition hover:bg-[#0066D6]"
                  >
                    Reset filters
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(null);
                      setShowNewRequest(true);
                    }}
                    className="mt-4 inline-flex min-h-9 items-center rounded-full bg-[#007AFF] px-4 py-1.5 text-[13px] font-semibold text-white transition hover:bg-[#0066D6]"
                  >
                    New request
                  </button>
                )}
              </div>
            )}

            {!loading && hasMore && (
              <div className="p-3">
                <button
                  type="button"
                  onClick={() => void loadOlder()}
                  disabled={loadingOlder}
                  className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#F2F2F7] px-3.5 py-2 text-[13px] font-semibold text-[#007AFF] hover:bg-[#E5E5EA] disabled:opacity-50"
                >
                  {loadingOlder && <LoaderCircle className="h-4 w-4 animate-spin text-[#007AFF]" aria-hidden="true" />}
                  {loadingOlder ? 'Loading…' : 'Load older requests'}
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* Right Conversation / New Request Pane */}
        <section
          className={`${
            isMobileSubView ? 'flex' : 'hidden lg:flex'
          } min-h-0 min-w-0 flex-1 flex-col bg-[#F2F2F7]`}
        >
          {showNewRequest ? (
            <div className="mx-auto w-full max-w-2xl flex-1 overflow-y-auto p-3 sm:p-4">
              <CustomerSupportRequestForm
                isAuthenticated
                onOpenLogin={onOpenLogin}
                expectedUserId={currentUserId}
                onOpenSupportRequest={(id) => void handleRequestCreated(id)}
              />
            </div>
          ) : selectedId ? (
            selectedRequest ? (
              <SupportConversation
                requestId={selectedRequest.id}
                currentUserId={currentUserId}
                customerName={customerName}
                variant="ios"
                onChanged={() => void refresh(true)}
              />
            ) : loading ? (
              <SupportTicketListSkeleton />
            ) : (
              <div
                role="alert"
                className="m-3.5 rounded-2xl bg-white p-5 text-[14px] font-medium text-[#1C1C1E] ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
              >
                This support request is not in your account.
              </div>
            )
          ) : (
            <div className="hidden flex-1 flex-col items-center justify-center p-6 text-center lg:flex">
              <span className="ios-icon-tile h-9 w-9 rounded-[9px] bg-[#5856D6]">
                <CircleHelp className="h-[18px] w-[18px]" strokeWidth={2} />
              </span>
              <h2 className="mt-3 text-[17px] font-bold tracking-tight text-[#1C1C1E]">Choose a request</h2>
              <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-[#636366]">
                Select a request from the list to review messages and reply, or start a new support conversation.
              </p>
              <button
                type="button"
                onClick={() => setShowNewRequest(true)}
                className="mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#007AFF] px-4 py-2 text-[14px] font-semibold text-white hover:bg-[#0066D6] active:scale-95"
              >
                <Plus className="h-4 w-4" /> Start new request
              </button>
            </div>
          )}
        </section>
      </div>
    </main>
  );
};
