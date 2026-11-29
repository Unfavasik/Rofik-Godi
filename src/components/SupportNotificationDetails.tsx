import React, { useEffect, useState } from 'react';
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
} from 'lucide-react';
import {
  getSupportRequest,
  listSupportMessages,
  type SupportMessageRecord,
  type SupportRequestRecord,
} from '../lib/supabaseSupport';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';

type SupportNotificationDetailsProps = {
  requestId: string | null;
  userId: string;
  isAuthenticated: boolean;
  notificationBody: string;
  notificationCreatedAt: string;
  isUnread: boolean;
  onBack: () => void;
  onViewConversation: (requestId: string) => void;
  onContactSupport: () => void;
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

export function SupportNotificationDetails({
  requestId,
  userId,
  isAuthenticated,
  notificationBody,
  notificationCreatedAt,
  isUnread,
  onBack,
  onViewConversation,
  onContactSupport,
}: SupportNotificationDetailsProps) {
  const notifCacheKey = requestId && isAuthenticated && userId ? `user:${userId}:support-notif:${requestId}` : '';
  const initialCachedNotif = notifCacheKey
    ? readSwrCache<{ request: SupportRequestRecord | null; latestReply: SupportMessageRecord | null; latestMessageIsWorkshopReply: boolean }>(notifCacheKey)
    : undefined;
  const [request, setRequest] = useState<SupportRequestRecord | null>(() => initialCachedNotif?.request ?? null);
  const [latestReply, setLatestReply] = useState<SupportMessageRecord | null>(() => initialCachedNotif?.latestReply ?? null);
  const [latestMessageIsWorkshopReply, setLatestMessageIsWorkshopReply] = useState(() => initialCachedNotif?.latestMessageIsWorkshopReply ?? false);
  const [loading, setLoading] = useState(() => Boolean(requestId && isAuthenticated && !initialCachedNotif));
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!requestId || !isAuthenticated || !userId) {
      setRequest(null);
      setLatestReply(null);
      setLatestMessageIsWorkshopReply(false);
      setLoading(false);
      return () => { active = false; };
    }
    const cached = notifCacheKey
      ? readSwrCache<{ request: SupportRequestRecord | null; latestReply: SupportMessageRecord | null; latestMessageIsWorkshopReply: boolean }>(notifCacheKey)
      : undefined;
    if (cached) {
      setRequest(cached.request);
      setLatestReply(cached.latestReply);
      setLatestMessageIsWorkshopReply(cached.latestMessageIsWorkshopReply);
      setLoading(false);
    } else {
      setLoading(true);
      setRequest(null);
      setLatestReply(null);
      setLatestMessageIsWorkshopReply(false);
    }
    setError('');
    void Promise.all([getSupportRequest(requestId, userId), listSupportMessages(requestId, userId)])
      .then(([requestResult, messageResult]) => {
        if (!active) return;
        if (requestResult.error) throw requestResult.error;
        if (messageResult.error) throw messageResult.error;
        const thread = messageResult.data;
        const isWorkshopReply = thread.at(-1)?.sender_role === 'admin';
        const reply = [...thread].reverse().find((message) => message.sender_role === 'admin') || null;
        setRequest(requestResult.data);
        setLatestMessageIsWorkshopReply(isWorkshopReply);
        setLatestReply(reply);
        if (notifCacheKey) {
          writeSwrCache(notifCacheKey, {
            request: requestResult.data,
            latestReply: reply,
            latestMessageIsWorkshopReply: isWorkshopReply,
          });
        }
      })
      .catch((loadError) => {
        if (active && !cached) setError(loadError instanceof Error ? loadError.message : 'Support ticket details could not be loaded.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [isAuthenticated, notifCacheKey, requestId, userId]);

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
  const replyText = latestReply?.message?.trim() || notificationBody || 'The workshop team has sent a new update.';
  const replyTime = latestReply?.created_at || notificationCreatedAt;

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
                Latest reply <span className="font-medium text-[#8E8E93]">(preview)</span>
              </h3>
            </div>
            <span className="text-[11px] font-medium tabular-nums text-[#8E8E93]">{relativeTime(replyTime)}</span>
          </div>
          <div className="mt-3 rounded-2xl bg-[#F2F2F7] px-3.5 py-3 text-[13px] leading-relaxed text-[#1C1C1E]">
            {replyText}
          </div>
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
