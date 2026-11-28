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
import { VignetteBarBackdrop } from './VignetteBarBackdrop';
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
  if (status === 'resolved') return 'bg-emerald-600';
  if (status === 'in_progress') return 'bg-blue-600';
  return 'bg-amber-600';
};

const statusTextClass = (status: string) => {
  if (status === 'resolved') return 'text-emerald-800';
  if (status === 'in_progress') return 'text-blue-800';
  return 'text-amber-900';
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
      <main className="mx-auto flex min-h-dvh w-full flex-col justify-center bg-gradient-to-br from-[#F8FAFC] via-[#F4F6FB] to-[#FFF5F6] px-3.5 py-6">
        <div className="mx-auto w-full max-w-md">
          <button
            type="button"
            onClick={onBack}
            className="mb-3.5 inline-flex min-h-10 w-fit items-center gap-2 rounded-xl border border-slate-200/85 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-2xs transition-colors hover:bg-rose-50 hover:text-[#D9232D]"
          >
            <ArrowLeft className="h-4 w-4" /> Back to account
          </button>
          <div className="rounded-2xl border border-amber-200/80 bg-white/95 p-5 shadow-[0_10px_28px_-16px_rgba(15,23,42,0.08)] backdrop-blur-md sm:p-6">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-200/70">
              <CircleHelp className="h-5 w-5" />
            </span>
            <h1 className="mt-3 text-lg font-black tracking-tight text-slate-900">Sign in to view support</h1>
            <p className="mt-1.5 text-[13px] leading-relaxed text-slate-600">
              Support conversations are private to your account. Sign in to review your requests and reply to the workshop team. আপনার টিকিট দেখতে ও জবাব দিতে সাইন ইন করুন।
            </p>
            <button
              type="button"
              onClick={onOpenLogin}
              className="banner-cta-shine group/cta mt-4 inline-flex min-h-11 items-center justify-center rounded-xl bg-gradient-to-r from-[#D9232D] to-[#B91822] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm shadow-rose-600/20 transition-all hover:brightness-105 hover:shadow-md active:scale-95"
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
    <main className="mx-auto flex min-h-dvh w-full max-w-full flex-1 flex-col overflow-x-hidden bg-[#F8FAFC] pb-[max(1rem,env(safe-area-inset-bottom))]">
      {/* Compact Single-Row Edge-to-Edge Vignette Header */}
      <header className="sticky top-0 z-20 relative isolate overflow-hidden border-b border-white/10 bg-[#090808] px-3 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 sm:px-5">
        <VignetteBarBackdrop variant="top" />
        <div className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between gap-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            {isMobileSubView ? (
              <>
                <button
                  type="button"
                  onClick={handleReturnToList}
                  aria-label="Back to all support requests"
                  className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/14 text-white backdrop-blur-md transition-all hover:bg-white/22 active:scale-95 lg:hidden"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={onBack}
                  aria-label="Back to account"
                  className="hidden min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/14 text-white backdrop-blur-md transition-all hover:bg-white/22 active:scale-95 lg:flex"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onBack}
                aria-label="Back to account"
                className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/14 text-white backdrop-blur-md transition-all hover:bg-white/22 active:scale-95"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
            )}
            <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/18 bg-white/14 text-[#FF4D58] backdrop-blur-md sm:flex">
              <Headphones className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-[17px] font-extrabold tracking-tight text-white sm:text-xl leading-tight">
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
              <p className="hidden truncate text-[12px] font-medium text-white/75 sm:block">
                Your requests, replies and order follow-up in one place.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => void refresh(true)}
              aria-label="Refresh support requests"
              className="inline-flex min-h-10 min-w-10 items-center justify-center gap-1.5 rounded-full border border-white/20 bg-white/14 px-2.5 text-xs font-bold text-white backdrop-blur-md transition-colors hover:bg-white/22 active:scale-95 sm:px-3.5 whitespace-nowrap shrink-0"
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
              className="banner-cta-shine group/cta inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#D9232D] to-[#B91822] px-3.5 text-[13px] font-bold text-white shadow-sm shadow-rose-950/30 transition-all hover:brightness-105 active:scale-95 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4 transition-transform duration-200 group-hover/cta:scale-110" />
              <span className="sm:hidden">New</span>
              <span className="hidden sm:inline">New request</span>
            </button>
          </div>
        </div>
      </header>

      <div className="flex flex-1 flex-col">
        <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col space-y-3 px-3 pt-3 sm:px-5 sm:pt-4">
        {error && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] font-semibold text-rose-800"
          >
            <span>{error}</span>
            <button type="button" onClick={() => void refresh()} className="min-h-9 shrink-0 font-bold underline">
              Retry
            </button>
          </div>
        )}

        {/* Status Filter Tabs — visible on list view and desktop split view */}
        <div
          className={`${isMobileSubView ? 'hidden lg:flex' : 'flex'} items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar`}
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
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3.5 py-2 text-[13px] font-bold transition-all whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[#C81E27] bg-[#C81E27] text-white shadow-xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:text-slate-950'
                }`}
              >
                <span>{tab.label}</span>
                <span className={`tabular-nums text-[12px] font-semibold ${active ? 'text-white/90' : 'text-slate-500'}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 min-h-0 lg:min-h-[65vh] flex-1 gap-3 lg:grid-cols-[330px_minmax(0,1fr)]">
          {/* Left Ticket List Panel */}
          <aside
            className={`${isMobileSubView ? 'hidden lg:flex' : 'flex'} min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_8px_24px_-16px_rgba(15,23,42,0.08)]`}
          >
            <div className="border-b border-slate-100 p-3">
              <label className="flex min-h-11 items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 focus-within:border-[#D9232D] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#D9232D]/10 transition-all">
                <Search className="h-4 w-4 text-slate-500 shrink-0" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  aria-label="Search support requests"
                  placeholder="Search requests, orders, topics…"
                  className="min-w-0 flex-1 bg-transparent text-[15px] sm:text-[13px] font-medium text-slate-900 outline-none placeholder:text-slate-500"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-200/60 hover:text-slate-800"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </label>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto">
              {loading && requests.length === 0 ? (
                <SupportTicketListSkeleton />
              ) : visibleRequests.length ? (
                <div className="divide-y divide-slate-100 p-2">
                  {visibleRequests.map((request) => {
                    const selected = selectedId === request.id;
                    return (
                      <button
                        key={request.id}
                        type="button"
                        onClick={() => openRequest(request.id)}
                        className={`group w-full rounded-xl p-3.5 text-left transition-colors ${
                          selected
                            ? 'bg-rose-50/90 ring-1 ring-inset ring-rose-200'
                            : 'bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <span className="line-clamp-1 text-[15px] font-bold text-slate-950 leading-snug">
                            {request.subject}
                          </span>
                          <span
                            className={`inline-flex shrink-0 items-center gap-1.5 text-[12px] font-bold ${statusTextClass(request.status)}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass(request.status)}`} aria-hidden="true" />
                            {statusLabel(request.status)}
                          </span>
                        </div>
                        <p className="mt-1 text-[13px] font-medium text-slate-600">
                          {request.category}
                          {request.order_number ? ` · Order #${request.order_number}` : ''}
                        </p>
                        <div className="mt-2 flex items-center justify-between text-[12px] font-medium text-slate-500 tabular-nums">
                          <span>Updated {formatDate(request.last_message_at)}</span>
                          <ChevronRight className={`h-4 w-4 transition-transform ${selected ? 'text-[#D9232D] translate-x-0.5' : 'text-slate-400 group-hover:text-slate-700'}`} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="px-5 py-10 text-center">
                  <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                    <CircleHelp className="h-5 w-5" />
                  </span>
                  <p className="mt-3 text-[15px] font-bold text-slate-900">
                    {requests.length > 0 ? 'No matching requests' : 'No support requests yet'}
                  </p>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-slate-600">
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
                      className="mt-4 min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-[13px] font-bold text-slate-800 hover:bg-slate-50"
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
                      className="banner-cta-shine mt-4 min-h-11 rounded-xl bg-gradient-to-r from-[#D9232D] to-[#B91822] px-4 py-2 text-[13px] font-bold text-white shadow-sm hover:brightness-105 active:scale-95"
                    >
                      New request
                    </button>
                  )}
                </div>
              )}

              {!loading && hasMore && (
                <div className="p-3 pt-1">
                  <button
                    type="button"
                    onClick={() => void loadOlder()}
                    disabled={loadingOlder}
                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-[13px] font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    {loadingOlder && <LoaderCircle className="h-4 w-4 animate-spin text-[#D9232D]" aria-hidden="true" />}
                    {loadingOlder ? 'Loading…' : 'Load older requests'}
                  </button>
                </div>
              )}
            </div>
          </aside>

          {/* Right Conversation / New Request Pane */}
          <section
            className={`${isMobileSubView ? 'flex' : 'hidden lg:flex'} min-h-0 lg:min-h-[65vh] min-w-0 flex-1 flex-col`}
          >
            {showNewRequest ? (
              <div className="mx-auto w-full max-w-2xl">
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
                  onChanged={() => void refresh(true)}
                />
              ) : loading ? (
                <SupportTicketListSkeleton />
              ) : (
                <div
                  role="alert"
                  className="rounded-2xl border border-slate-200 bg-white p-5 text-[14px] font-medium text-slate-700 shadow-2xs"
                >
                  This support request is not in your account.
                </div>
              )
            ) : (
              <div className="hidden flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center lg:flex">
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-rose-50 text-[#D9232D]">
                  <CircleHelp className="h-6 w-6" />
                </span>
                <h2 className="mt-3 text-base font-extrabold tracking-tight text-slate-900">Choose a request</h2>
                <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-slate-600">
                  Select a request from the list to review messages and reply, or start a new support conversation.
                </p>
                <button
                  type="button"
                  onClick={() => setShowNewRequest(true)}
                  className="banner-cta-shine group/cta mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D9232D] to-[#B91822] px-4 py-2 text-[13px] font-bold text-white shadow-sm shadow-rose-600/20 hover:brightness-105 hover:shadow-md active:scale-95"
                >
                  <Plus className="h-4 w-4 transition-transform duration-200 group-hover/cta:scale-110" /> Start new request
                </button>
              </div>
            )}
          </section>
        </div>
        </div>
      </div>
    </main>
  );
};
