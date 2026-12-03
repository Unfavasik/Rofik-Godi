import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  FileText,
  Headphones,
  MessageCircle,
  Package,
  Paperclip,
} from 'lucide-react';
import {
  getSupportRequest,
  listSupportMessages,
  type SupportMessageRecord,
  type SupportRequestRecord,
} from '../lib/supabaseSupport';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';
import { subscribePullToRefresh } from '../lib/pullToRefresh';
import {
  DEFAULT_RECENT_REPLY_PREVIEW_LIMIT,
  getRecentSupportRepliesPreview,
} from '../lib/supportReplyPreview';

type SupportNotificationDetailsProps = {
  requestId: string | null;
  userId: string;
  isAuthenticated: boolean;
  notificationBody: string;
  notificationCreatedAt: string;
  fallbackReplies?: Array<{ id: string; body: string; created_at: string }>;
  isUnread: boolean;
  onBack: () => void;
  onViewConversation: (requestId: string) => void;
  onContactSupport: () => void;
};

type SupportNotifCachePayload = {
  request: SupportRequestRecord | null;
  messages?: SupportMessageRecord[];
  latestReply?: SupportMessageRecord | null;
  latestMessageIsWorkshopReply?: boolean;
};

const statusLabel = (status: string) =>
  status.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

const formatDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Time unavailable'
    : new Intl.DateTimeFormat('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(date);
};

const relativeTime = (value: string) => {
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return '';
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60_000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours} hr${hours === 1 ? '' : 's'} ago` : `${Math.floor(hours / 24)} days ago`;
};

const readCachedSupportNotif = (
  notifCacheKey: string,
  threadCacheKey: string,
): {
  request: SupportRequestRecord | null;
  messages: SupportMessageRecord[];
  hasCache: boolean;
} => {
  if (!notifCacheKey && !threadCacheKey) {
    return { request: null, messages: [], hasCache: false };
  }
  const notifCached = notifCacheKey ? readSwrCache<SupportNotifCachePayload>(notifCacheKey) : undefined;
  const threadCached = threadCacheKey
    ? readSwrCache<{ request?: SupportRequestRecord | null; messages?: SupportMessageRecord[] }>(threadCacheKey)
    : undefined;

  if (notifCached) {
    const messages = Array.isArray(notifCached.messages)
      ? notifCached.messages
      : Array.isArray(threadCached?.messages)
        ? threadCached.messages
        : notifCached.latestReply
          ? [notifCached.latestReply]
          : [];
    return {
      request: notifCached.request ?? threadCached?.request ?? null,
      messages,
      hasCache: true,
    };
  }

  if (threadCached && Array.isArray(threadCached.messages)) {
    return {
      request: threadCached.request ?? null,
      messages: threadCached.messages,
      hasCache: true,
    };
  }

  return { request: null, messages: [], hasCache: false };
};

export function SupportNotificationDetails({
  requestId,
  userId,
  isAuthenticated,
  notificationBody,
  notificationCreatedAt,
  fallbackReplies,
  isUnread,
  onBack,
  onViewConversation,
  onContactSupport,
}: SupportNotificationDetailsProps) {
  const notifCacheKey = requestId && isAuthenticated && userId ? `user:${userId}:support-notif:${requestId}` : '';
  const threadCacheKey = requestId && isAuthenticated && userId ? `user:${userId}:support-thread:${requestId}` : '';
  const initialCached = readCachedSupportNotif(notifCacheKey, threadCacheKey);
  const [request, setRequest] = useState<SupportRequestRecord | null>(() => initialCached.request);
  const [messages, setMessages] = useState<SupportMessageRecord[]>(() => initialCached.messages);
  const [loading, setLoading] = useState(() => Boolean(requestId && isAuthenticated && !initialCached.hasCache));
  const [error, setError] = useState('');

  const loadSupportDetails = useCallback(
    async (hasWarmCache: boolean, isMounted: () => boolean) => {
      if (!requestId || !isAuthenticated || !userId) return;
      try {
        const [requestResult, messageResult] = await Promise.all([
          getSupportRequest(requestId, userId),
          listSupportMessages(requestId, userId),
        ]);
        if (!isMounted()) return;
        if (requestResult.error) throw requestResult.error;
        if (messageResult.error) throw messageResult.error;
        const thread = messageResult.data;
        const isWorkshopReply = thread.at(-1)?.sender_role === 'admin';
        const reply = [...thread].reverse().find((message) => message.sender_role === 'admin') || null;
        setRequest(requestResult.data);
        setMessages(thread);
        setError('');
        if (notifCacheKey) {
          writeSwrCache<SupportNotifCachePayload>(notifCacheKey, {
            request: requestResult.data,
            messages: thread,
            latestReply: reply,
            latestMessageIsWorkshopReply: isWorkshopReply,
          });
        }
      } catch (loadError) {
        if (isMounted() && !hasWarmCache) {
          setError(loadError instanceof Error ? loadError.message : 'Support ticket details could not be loaded.');
        }
      } finally {
        if (isMounted()) setLoading(false);
      }
    },
    [isAuthenticated, notifCacheKey, requestId, userId],
  );

  useEffect(() => {
    let active = true;
    const isMounted = () => active;
    if (!requestId || !isAuthenticated || !userId) {
      setRequest(null);
      setMessages([]);
      setLoading(false);
      setError('');
      return () => { active = false; };
    }
    const cached = readCachedSupportNotif(notifCacheKey, threadCacheKey);
    if (cached.hasCache) {
      setRequest(cached.request);
      setMessages(cached.messages);
      setLoading(false);
    } else {
      setLoading(true);
      setRequest(null);
      setMessages([]);
    }
    setError('');
    void loadSupportDetails(cached.hasCache, isMounted);
    const unsubscribePtr = subscribePullToRefresh(() => loadSupportDetails(true, isMounted));
    return () => {
      active = false;
      unsubscribePtr();
    };
  }, [isAuthenticated, loadSupportDetails, notifCacheKey, requestId, threadCacheKey, userId]);

  const effectiveMessages = useMemo<SupportMessageRecord[]>(() => {
    if (messages.length > 0) return messages;
    if (!fallbackReplies?.length) return [];
    return fallbackReplies.map((reply) => ({
      id: reply.id,
      request_id: requestId || 'support',
      sender_user_id: 'workshop',
      sender_role: 'admin',
      message: reply.body,
      attachments: [],
      is_initial: false,
      created_at: reply.created_at,
    }));
  }, [fallbackReplies, messages, requestId]);

  const preview = useMemo(
    () =>
      getRecentSupportRepliesPreview(effectiveMessages, {
        limit: DEFAULT_RECENT_REPLY_PREVIEW_LIMIT,
        fallbackBody: notificationBody,
        fallbackCreatedAt: notificationCreatedAt,
      }),
    [effectiveMessages, notificationBody, notificationCreatedAt],
  );

  const latestMessageIsWorkshopReply = messages.length > 0 ? preview.latestIsWorkshopReply : false;
  const statusTone =
    request?.status === 'resolved' || latestMessageIsWorkshopReply
      ? 'text-emerald-700'
      : request?.status === 'in_progress'
        ? 'text-blue-700'
        : 'text-amber-700';
  const ticketStatus =
    request?.status === 'resolved'
      ? 'Resolved'
      : latestMessageIsWorkshopReply
        ? 'Replied'
        : request
          ? statusLabel(request.status)
          : '';
  const replyTime = preview.latestTimestamp || notificationCreatedAt;

  return (
    <main className="ios-glass-canvas bg-[#F2F2F7] min-h-dvh w-full max-w-full overflow-x-hidden pb-[max(2rem,env(safe-area-inset-bottom))] font-sans text-[#1C1C1E]">
      <header className="ios-glass-bar sticky top-0 z-20 relative isolate overflow-hidden pt-[env(safe-area-inset-top)] text-[#1C1C1E]">
        <div className="relative z-10 mx-auto flex min-h-[58px] w-full max-w-2xl items-center gap-3 px-3 py-2 sm:px-5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to notifications"
            className="ios-glass-pill grid h-11 w-11 shrink-0 place-items-center rounded-full text-[#007AFF] transition-colors hover:bg-white/95 active:scale-95"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="min-w-0 flex-1 truncate text-[19px] sm:text-[21px] font-extrabold tracking-tight text-[#1C1C1E]">
            Notification Details
          </h1>
          <button
            type="button"
            onClick={onContactSupport}
            aria-label="Contact support"
            className="ios-glass-pill grid h-11 w-11 shrink-0 place-items-center rounded-full text-[#007AFF] transition-colors hover:bg-white/95 active:scale-95"
          >
            <Headphones className="h-5 w-5" />
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-2xl space-y-3.5 px-3 pt-4 sm:px-5 sm:pt-5">
        <section className="rounded-2xl bg-white ring-1 ring-black/[0.05] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="ios-icon-tile h-10 w-10 rounded-[10px] bg-[#5856D6] text-white">
              <Bell className="h-5 w-5" strokeWidth={2} />
            </div>
            <div className="flex items-center gap-2 text-xs font-bold text-[#636366]">
              <span className="text-[#5856D6]">Support update</span>
              <span aria-hidden="true" className="text-[#C7C7CC]">·</span>
              <span className="tabular-nums">{relativeTime(replyTime)}</span>
              {isUnread && (
                <>
                  <span aria-hidden="true" className="text-[#C7C7CC]">·</span>
                  <span className="text-[#34C759]">New reply</span>
                </>
              )}
            </div>
          </div>
          <h2 className="mt-3.5 text-[20px] font-extrabold leading-[1.18] tracking-tight text-[#1C1C1E] sm:text-[22px]">
            Workshop replied to your support request
          </h2>
          <p className="mt-2 text-[13.5px] leading-relaxed text-[#636366]">
            {notificationBody || 'The workshop team has replied to your request.'}
          </p>
        </section>

        <section className="rounded-2xl bg-white ring-1 ring-black/[0.05] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
          <div className="flex items-center gap-2.5">
            <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#5856D6] text-white">
              <FileText className="h-[18px] w-[18px]" strokeWidth={2} />
            </span>
            <h3 className="text-[14px] font-extrabold text-[#1C1C1E]">Support request information</h3>
          </div>
          {loading ? (
            <div role="status" aria-label="Loading ticket details" className="mt-3 grid grid-cols-2 gap-3 rounded-2xl bg-[#F2F2F7] p-3.5">
              {[0, 1, 2, 3].map((slot) => (
                <div key={slot} className="space-y-1.5">
                  <div className="skeleton-shimmer h-2.5 w-16 rounded bg-black/[0.06]" />
                  <div className="skeleton-shimmer h-4 w-24 rounded bg-black/[0.09]" />
                </div>
              ))}
            </div>
          ) : !isAuthenticated ? (
            <div className="mt-3 rounded-2xl bg-[#F2F2F7] p-3.5 text-xs leading-5 text-[#636366]">
              Sign in to view your private support request details.
            </div>
          ) : request ? (
            <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-4 rounded-2xl bg-[#F2F2F7] p-3.5">
              <div className="flex items-start gap-2.5">
                <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#5856D6] text-white">
                  <FileText className="h-[18px] w-[18px]" strokeWidth={2} />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#636366]">Ticket ID</p>
                  <p className="truncate font-mono text-[12.5px] font-bold tabular-nums text-[#1C1C1E]">
                    #{request.id.slice(0, 8).toUpperCase()}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#34C759] text-white">
                  <CheckCircle2 className="h-[18px] w-[18px]" strokeWidth={2} />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#636366]">Status</p>
                  <p className={`mt-0.5 text-[12.5px] font-extrabold ${statusTone}`}>{ticketStatus}</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#AF52DE] text-white">
                  <CircleHelp className="h-[18px] w-[18px]" strokeWidth={2} />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#636366]">Category</p>
                  <p className="truncate text-[12.5px] font-semibold text-[#1C1C1E]">{request.category}</p>
                </div>
              </div>
              {request.order_number && (
                <div className="flex items-start gap-2.5">
                  <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#007AFF] text-white">
                    <Package className="h-[18px] w-[18px]" strokeWidth={2} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-[#636366]">Related order</p>
                    <p className="truncate font-mono text-[12.5px] font-semibold tabular-nums text-[#1C1C1E]">
                      #{request.order_number}
                    </p>
                  </div>
                </div>
              )}
              <div className="col-span-2 flex items-start gap-2.5">
                <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#FF9500] text-white">
                  <CalendarDays className="h-[18px] w-[18px]" strokeWidth={2} />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#636366]">Submitted on</p>
                  <p className="text-[12.5px] font-semibold tabular-nums text-[#1C1C1E]">
                    {formatDate(request.created_at)}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div role={error ? 'alert' : 'status'} className="mt-3 rounded-2xl bg-[#F2F2F7] p-3.5 text-xs leading-5 text-[#636366]">
              {error || 'Ticket details are not available for this notification.'}
            </div>
          )}
        </section>

        <section className="rounded-2xl bg-white ring-1 ring-black/[0.05] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#34C759] text-white">
                <MessageCircle className="h-[18px] w-[18px]" strokeWidth={2} />
              </span>
              <h3 className="text-[14px] font-extrabold text-[#1C1C1E]">
                {preview.items.length > 1 ? 'Latest replies' : 'Latest reply'}{' '}
                <span className="font-medium text-[#8E8E93] tabular-nums">
                  ({preview.items.length > 1 ? `last ${preview.items.length}` : 'preview'})
                </span>
              </h3>
            </div>
            <span className="text-[11px] font-medium tabular-nums text-[#8E8E93]">{relativeTime(replyTime)}</span>
          </div>

          {loading ? (
            <div
              role="status"
              aria-label="Loading recent replies"
              className="mt-3 space-y-2.5 rounded-2xl bg-[#F2F2F7] p-3"
            >
              <div className="flex flex-col items-start">
                <div className="skeleton-shimmer h-12 w-3/4 rounded-2xl rounded-bl-[5px] bg-white/90" />
              </div>
              <div className="flex flex-col items-end">
                <div className="skeleton-shimmer h-10 w-2/3 rounded-2xl rounded-br-[5px] bg-[#007AFF]/20" />
              </div>
              <div className="flex flex-col items-start">
                <div className="skeleton-shimmer h-11 w-4/5 rounded-2xl rounded-bl-[5px] bg-white/90" />
              </div>
            </div>
          ) : (
            <div
              data-testid="latest-replies-preview"
              data-reply-count={preview.items.length}
              className="mt-3 rounded-2xl bg-[#F2F2F7] p-3"
            >
              {preview.hiddenCount > 0 && (
                <p className="mb-2.5 text-center text-[11px] font-medium tabular-nums text-[#8E8E93]">
                  Showing last {preview.items.length} of {preview.totalCount} messages
                </p>
              )}
              <div>
                {preview.items.map((item, index) => {
                  const isCustomer = item.senderRole === 'customer';
                  const timeText = relativeTime(item.createdAt);
                  return (
                    <article
                      key={item.id}
                      data-testid="reply-preview-item"
                      data-sender-role={item.senderRole}
                      className={`flex flex-col ${isCustomer ? 'items-end' : 'items-start'} ${
                        index === 0 ? '' : item.isConsecutive ? 'mt-1.5' : 'mt-3'
                      }`}
                    >
                      {item.showSenderLabel && (
                        <span
                          className={`mb-1 px-1 text-[11px] font-semibold ${
                            isCustomer ? 'text-[#007AFF]' : 'text-[#636366]'
                          }`}
                        >
                          {item.senderLabel}
                        </span>
                      )}
                      <div
                        className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-[1.45] sm:max-w-[82%] ${
                          isCustomer
                            ? 'rounded-br-[5px] bg-[#007AFF] text-white shadow-[0_1px_3px_rgba(0,122,255,0.22)]'
                            : 'rounded-bl-[5px] bg-white text-[#1C1C1E] ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
                        }`}
                      >
                        {item.text && (
                          <p className="whitespace-pre-wrap break-words line-clamp-4">{item.text}</p>
                        )}
                        {item.attachmentLabel && (
                          <p
                            className={`flex items-center gap-1.5 text-[12px] font-medium ${
                              item.text ? 'mt-1.5' : ''
                            } ${isCustomer ? 'text-white/90' : 'text-[#636366]'}`}
                          >
                            <Paperclip className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{item.attachmentLabel}</span>
                          </p>
                        )}
                        {timeText && (
                          <div className="mt-1 flex justify-end">
                            <time
                              dateTime={item.createdAt}
                              className={`text-[10.5px] font-medium tabular-nums ${
                                isCustomer ? 'text-white/80' : 'text-[#8E8E93]'
                              }`}
                            >
                              {timeText}
                            </time>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            disabled={!requestId}
            onClick={() => requestId && onViewConversation(requestId)}
            className="group/cta flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#007AFF] px-5 text-sm font-bold text-white shadow-sm transition-all hover:bg-[#0066D6] active:scale-[0.98] disabled:opacity-50"
          >
            <MessageCircle className="h-4.5 w-4.5" />
            <span>View Conversation</span>
            <ChevronRight className="h-4 w-4 transition-transform duration-200 group-hover/cta:translate-x-0.5" />
          </button>
          <button
            type="button"
            onClick={onContactSupport}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white ring-1 ring-black/[0.06] text-sm font-bold text-[#007AFF] transition-colors hover:bg-[#F2F2F7] active:scale-[0.99]"
          >
            <Headphones className="h-4.5 w-4.5" />
            <span>Contact Support</span>
          </button>
        </div>
      </div>
    </main>
  );
}
