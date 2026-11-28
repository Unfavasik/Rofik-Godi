import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Download,
  FileText,
  Image as ImageIcon,
  LoaderCircle,
  MessageCircle,
  Paperclip,
  Send,
  X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  getSupportRequest,
  listSupportMessages,
  sendSupportMessage,
  validateSupportFiles,
  withSupportTimeout,
  type SupportMessageCursor,
  type SupportMessageRecord,
  type SupportRequestRecord,
} from '../lib/supabaseSupport';
import { SupportConversationSkeleton } from './AccountPageSkeleton';
import { useUploadProgress } from '../lib/useUploadProgress';
import { UploadProgressBar } from './UploadProgressBar';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';
import { subscribePullToRefresh } from '../lib/pullToRefresh';
import {
  getSupportSendAnticipationTargets,
  SUPPORT_SEND_LAUNCH_MS,
  SUPPORT_SEND_WINDUP_MS,
  type SupportSendPhase,
} from '../lib/motionChoreography';

const QUICK_REPLIES = [
  'Any update on this?',
  'Can I pick up today?',
  'Thanks, that helps!',
];

const formatDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Time unavailable'
    : new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
};

const statusLabel = (status: string) =>
  status.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

const statusDotClass = (status: string) => {
  if (status === 'resolved') return 'bg-emerald-600';
  if (status === 'in_progress') return 'bg-blue-600';
  return 'bg-amber-600';
};

const statusToneClass = (status: string) => {
  if (status === 'resolved') return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  if (status === 'in_progress') return 'bg-blue-50 text-blue-800 border-blue-200';
  return 'bg-amber-50 text-amber-900 border-amber-200';
};

const mergeMessages = (current: SupportMessageRecord[], incoming: SupportMessageRecord[]) => {
  const byId = new Map(current.map((message) => [message.id, message]));
  incoming.forEach((message) => byId.set(message.id, message));
  return [...byId.values()].sort(
    (left, right) => left.created_at.localeCompare(right.created_at) || left.id.localeCompare(right.id),
  );
};

export const SupportConversation: React.FC<{
  requestId: string;
  currentUserId: string;
  customerName?: string;
  isAdmin?: boolean;
  onChanged?: () => void;
}> = ({ requestId, currentUserId, customerName, isAdmin = false, onChanged }) => {
  const threadCacheKey = `user:${currentUserId || 'me'}:support-thread:${requestId}`;
  const initialThread = readSwrCache<{ request: SupportRequestRecord | null; messages: SupportMessageRecord[]; hasOlder: boolean }>(threadCacheKey);
  const [request, setRequest] = useState<SupportRequestRecord | null>(() => initialThread?.request ?? null);
  const [messages, setMessages] = useState<SupportMessageRecord[]>(() => initialThread?.messages ?? []);
  const [draft, setDraft] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(() => !initialThread);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasOlder, setHasOlder] = useState(() => initialThread?.hasOlder ?? false);
  const prefersReducedMotion = useReducedMotion();
  const [sending, setSending] = useState(false);
  const [sendPhase, setSendPhase] = useState<SupportSendPhase>('idle');
  const sendTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const [error, setError] = useState('');
  const [previewAttachment, setPreviewAttachment] = useState<SupportMessageRecord['attachments'][number] | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messageScrollRef = useRef<HTMLDivElement>(null);
  const pendingScrollRef = useRef<{ height: number; top: number } | null>(null);
  const previousMessageCountRef = useRef(0);
  const wasNearBottomRef = useRef(true);
  const attachmentCount = request?.attachment_count ?? 0;
  const customerReplyLocked = !isAdmin && request?.status === 'resolved';
  const attachmentUploadProgress = useUploadProgress('attachments');
  useEffect(
    () => () => {
      sendTimersRef.current.forEach((timerId) => clearTimeout(timerId));
      sendTimersRef.current = [];
    },
    [],
  );

  useEffect(() => {
    const cached = readSwrCache<{ request: SupportRequestRecord | null; messages: SupportMessageRecord[]; hasOlder: boolean }>(threadCacheKey);
    if (cached) {
      setRequest(cached.request);
      setMessages(cached.messages);
      setHasOlder(cached.hasOlder);
      setLoading(false);
    } else {
      setRequest(null);
      setMessages([]);
      setHasOlder(false);
      setLoading(true);
    }
    setPreviewAttachment(null);
    pendingScrollRef.current = null;
    previousMessageCountRef.current = 0;
    wasNearBottomRef.current = true;
  }, [requestId, threadCacheKey]);

  const refresh = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const [requestResult, messageResult] = await Promise.all([
        getSupportRequest(requestId, currentUserId),
        listSupportMessages(requestId, currentUserId),
      ]);
      if (requestResult.error) throw requestResult.error;
      if (messageResult.error) throw messageResult.error;
      setRequest(requestResult.data);
      setHasOlder(messageResult.hasMore);
      setMessages((current) => {
        const nextMessages = mergeMessages(silent ? current : [], messageResult.data);
        writeSwrCache(threadCacheKey, {
          request: requestResult.data,
          messages: nextMessages,
          hasOlder: messageResult.hasMore,
        });
        return nextMessages;
      });
    } catch (loadError) {
      if (!silent) {
        setError(loadError instanceof Error ? loadError.message : 'Conversation could not be loaded.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [currentUserId, requestId, threadCacheKey]);

  useEffect(() => {
    const cached = readSwrCache(threadCacheKey);
    void refresh(Boolean(cached));
    return subscribePullToRefresh(() => refresh(true));
  }, [refresh, threadCacheKey]);

  useEffect(() => {
    const container = messageScrollRef.current;
    if (!container) return;
    if (pendingScrollRef.current) {
      const previous = pendingScrollRef.current;
      container.scrollTop = previous.top + container.scrollHeight - previous.height;
      pendingScrollRef.current = null;
    } else if (messages.length > previousMessageCountRef.current && wasNearBottomRef.current) {
      container.scrollTop = container.scrollHeight;
    }
    previousMessageCountRef.current = messages.length;
    wasNearBottomRef.current = container.scrollHeight - container.scrollTop - container.clientHeight < 80;
  }, [messages]);

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    const channel = client
      .channel(`support-thread-${requestId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'customer_support_messages',
        filter: `request_id=eq.${requestId}`,
      }, () => void refresh(true))
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'customer_support_requests',
        filter: `id=eq.${requestId}`,
      }, () => void refresh(true))
      .subscribe();
    return () => { void client.removeChannel(channel); };
  }, [refresh, requestId]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh(true);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const loadOlder = async () => {
    const oldest = messages[0];
    const cursor: SupportMessageCursor | null = oldest
      ? { createdAt: oldest.created_at, id: oldest.id }
      : null;
    if (!cursor || loadingOlder) return;
    const container = messageScrollRef.current;
    if (container) pendingScrollRef.current = { height: container.scrollHeight, top: container.scrollTop };
    setLoadingOlder(true);
    setError('');
    try {
      const result = await listSupportMessages(requestId, currentUserId, cursor);
      if (result.error) throw result.error;
      setMessages((current) => {
        const nextMessages = mergeMessages(current, result.data);
        writeSwrCache(threadCacheKey, {
          request,
          messages: nextMessages,
          hasOlder: result.hasMore,
        });
        return nextMessages;
      });
      setHasOlder(result.hasMore);
    } catch (loadError) {
      pendingScrollRef.current = null;
      setError(loadError instanceof Error ? loadError.message : 'Older replies could not be loaded.');
    } finally {
      setLoadingOlder(false);
    }
  };

  const handleFiles = (selected: FileList | null) => {
    if (!selected?.length) return;
    const next = [...files, ...Array.from(selected)];
    const validationError = validateSupportFiles(next, attachmentCount);
    if (validationError) {
      setError(validationError);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setError('');
    setFiles(next);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSend = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (customerReplyLocked) return;
    if (sending || (!draft.trim() && files.length === 0)) return;
    setSending(true);
    setError('');
    sendTimersRef.current.forEach((timerId) => clearTimeout(timerId));
    sendTimersRef.current = [];
    // Keep the semantic send phases even when reduced motion is enabled. The
    // choreography helper removes transforms in that mode, but the status still
    // communicates progress instead of jumping straight to an opaque spinner.
    setSendPhase('windup');
    await new Promise<void>((resolve) => {
      const windupTimer = setTimeout(() => {
        setSendPhase('launch');
        const launchTimer = setTimeout(() => {
          setSendPhase('sending');
        }, prefersReducedMotion ? Math.min(SUPPORT_SEND_LAUNCH_MS, 120) : SUPPORT_SEND_LAUNCH_MS);
        sendTimersRef.current.push(launchTimer);
        resolve();
      }, prefersReducedMotion ? Math.min(SUPPORT_SEND_WINDUP_MS, 100) : SUPPORT_SEND_WINDUP_MS);
      sendTimersRef.current.push(windupTimer);
    });
    if (files.length > 0) {
      attachmentUploadProgress.startUpload(files[0].name, {
        totalCount: files.length,
        baseLabel: files.length === 1 ? 'attachment' : 'attachments',
      });
    }
    try {
      const result = await withSupportTimeout(
        sendSupportMessage({
          requestId,
          message: draft,
          files,
          expectedUserId: currentUserId,
        }),
        'Sending the reply timed out. Please try again.',
      );
      if (result.error) {
        attachmentUploadProgress.resetUpload();
        setError(result.error.message);
      } else {
        if (files.length > 0) {
          attachmentUploadProgress.finishUpload('Attachments uploaded');
        }
        setDraft('');
        setFiles([]);
        await refresh(true);
        onChanged?.();
      }
    } catch {
      attachmentUploadProgress.resetUpload();
      setError('Could not send your reply. Please try again.');
    } finally {
      sendTimersRef.current.forEach((timerId) => clearTimeout(timerId));
      sendTimersRef.current = [];
      setSendPhase('idle');
      setSending(false);
    }
  };

  const appendQuickReply = (chip: string) => {
    setDraft((current) => {
      const trimmed = current.trim();
      if (!trimmed) return chip;
      return `${trimmed} ${chip}`.slice(0, 2000);
    });
  };

  if (loading) {
    return <SupportConversationSkeleton />;
  }
  if (!request) {
    return (
      <div
        role="alert"
        className="rounded-3xl border border-rose-200 bg-rose-50/90 p-5 text-sm font-semibold text-rose-800 shadow-2xs"
      >
        {error || 'Support request not found.'}
      </div>
    );
  }

  const awaitingWorkshopReply =
    !isAdmin &&
    request.status !== 'resolved' &&
    messages.length > 0 &&
    messages.every((message) => message.sender_role === 'customer');

  return (
    <section className="flex min-h-0 min-w-0 max-w-full flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_8px_24px_-16px_rgba(15,23,42,0.08)] sm:rounded-3xl">
      <header className="border-b border-slate-200/80 bg-white px-4 py-3.5 sm:px-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-[17px] font-extrabold tracking-tight text-slate-950 sm:text-lg leading-snug">
              {request.subject}
            </h3>
            <p className="mt-1 text-[13px] font-medium text-slate-600 tabular-nums">
              {request.category} · Ref {request.id.slice(0, 8).toUpperCase()}
              {request.order_number ? ` · Order #${request.order_number}` : ''}
            </p>
          </div>
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-bold ${statusToneClass(request.status)}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass(request.status)}`} aria-hidden="true" />
            {statusLabel(request.status)}
          </span>
        </div>
      </header>

      {error && (
        <p role="alert" className="mx-4 mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] font-semibold text-rose-800 sm:mx-5">
          {error}
        </p>
      )}

      <div
        ref={messageScrollRef}
        onScroll={(event) => {
          const node = event.currentTarget;
          wasNearBottomRef.current = node.scrollHeight - node.scrollTop - node.clientHeight < 80;
        }}
        className="min-h-56 flex-1 space-y-4 overflow-y-auto bg-[#F8FAFC] px-3.5 py-4 sm:px-5 sm:py-5"
        aria-label="Support conversation"
      >
        {hasOlder && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => void loadOlder()}
              disabled={loadingOlder}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-[13px] font-bold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              {loadingOlder && <LoaderCircle className="h-4 w-4 animate-spin" />}
              {loadingOlder ? 'Loading older replies…' : 'Load older replies'}
            </button>
          </div>
        )}
        {messages.map((message) => {
          const mine = isAdmin ? message.sender_role === 'admin' : message.sender_role === 'customer';
          const senderLabel = message.sender_role === 'admin' ? 'Workshop team' : customerName?.trim() || 'Customer';
          return (
            <article key={message.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
              <span className="mb-1 px-1 text-[12px] font-semibold text-slate-600">
                {senderLabel}
              </span>
              <div
                className={`max-w-[90%] rounded-2xl px-4 py-3 sm:max-w-[78%] ${
                  mine
                    ? 'rounded-br-sm bg-gradient-to-br from-[#C81E27] to-[#B01620] text-white shadow-sm shadow-rose-950/10'
                    : 'rounded-bl-sm border border-slate-200 bg-white text-slate-900 shadow-2xs'
                }`}
              >
                {message.message && (
                  <p className="whitespace-pre-wrap break-words text-[15px] leading-[1.55] font-normal">
                    {message.message}
                  </p>
                )}
                {message.attachments.length > 0 && (
                  <div className={`${message.message ? 'mt-2.5' : ''} space-y-2`}>
                    {message.attachments.map((attachment) =>
                      attachment.mime_type.startsWith('image/') ? (
                        <div
                          key={attachment.path}
                          className={`overflow-hidden rounded-xl border ${mine ? 'border-white/25 bg-white/15' : 'border-slate-200 bg-slate-50'}`}
                        >
                          {attachment.signed_url ? (
                            <button
                              type="button"
                              onClick={() => setPreviewAttachment(attachment)}
                              className="block w-full cursor-zoom-in text-left"
                              aria-label={`Open ${attachment.name} full screen`}
                            >
                              <img
                                src={attachment.signed_url}
                                alt={attachment.name}
                                className="max-h-56 w-full bg-black/5 object-contain"
                                loading="lazy"
                              />
                              <span
                                className={`flex items-center gap-2 px-3 py-2 text-[12px] font-semibold ${mine ? 'text-white' : 'text-slate-800'}`}
                              >
                                <ImageIcon className="h-4 w-4 shrink-0" />
                                <span className="min-w-0 flex-1 truncate">{attachment.name}</span>
                                <span className="shrink-0 opacity-85">Tap to view</span>
                              </span>
                            </button>
                          ) : (
                            <span className="flex items-center gap-2 px-3 py-2 text-[12px] font-semibold opacity-75">
                              <ImageIcon className="h-4 w-4 shrink-0" />
                              Image unavailable
                            </span>
                          )}
                        </div>
                      ) : (
                        <a
                          key={attachment.path}
                          href={attachment.signed_url || undefined}
                          target="_blank"
                          rel="noreferrer"
                          className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-[12.5px] font-semibold ${mine ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-800'} ${attachment.signed_url ? 'hover:underline' : 'pointer-events-none opacity-65'}`}
                        >
                          <FileText className="h-4 w-4 shrink-0" />
                          <span className="min-w-0 flex-1 truncate">{attachment.name}</span>
                          <span className="shrink-0 opacity-80 tabular-nums">
                            {(attachment.size / (1024 * 1024)).toFixed(1)} MB
                          </span>
                        </a>
                      ),
                    )}
                  </div>
                )}
                <div className="mt-1.5 flex justify-end">
                  <time
                    dateTime={message.created_at}
                    className={`text-[11.5px] font-medium tabular-nums ${mine ? 'text-rose-100/95' : 'text-slate-500'}`}
                  >
                    {formatDate(message.created_at)}
                  </time>
                </div>
              </div>
            </article>
          );
        })}

        {awaitingWorkshopReply && (
          <div className="mx-auto max-w-md rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-center text-[13px] leading-relaxed text-slate-600 shadow-2xs">
            Sent to the workshop team. We’ll notify you here as soon as we reply.
          </div>
        )}

        <div aria-live="polite" className="sr-only">
          {messages.length} loaded messages
        </div>
      </div>

      <form onSubmit={(event) => void handleSend(event)} className="border-t border-slate-200/80 bg-white px-3.5 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-4">
        {!customerReplyLocked && !isAdmin && (
          <div
            className="mb-2.5 flex flex-nowrap items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar"
            aria-label="Quick reply suggestions"
          >
            {QUICK_REPLIES.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => appendQuickReply(chip)}
                className="min-h-10 shrink-0 whitespace-nowrap rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-[13px] font-semibold text-slate-700 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-[#B91822] active:scale-[0.98]"
              >
                {chip}
              </button>
            ))}
          </div>
        )}

        {files.length > 0 && (
          <div className="mb-2.5 flex flex-wrap gap-2">
            {files.map((file, index) => (
              <span
                key={`${file.name}-${index}`}
                className="inline-flex max-w-full items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-3 pr-1.5 text-[12px] font-semibold text-slate-800"
              >
                <span className="max-w-[160px] sm:max-w-48 truncate">{file.name}</span>
                <button
                  type="button"
                  aria-label={`Remove ${file.name}`}
                  onClick={() => setFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                  className="rounded-lg p-1 text-slate-500 hover:bg-white hover:text-[#D9232D]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            ))}
          </div>
        )}

        <UploadProgressBar state={attachmentUploadProgress.state} compact className="mb-2" />

        <div className="flex items-end gap-2 rounded-2xl border border-slate-300/90 bg-slate-50/80 p-1.5 transition-all focus-within:border-[#D9232D] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#D9232D]/15">
          <label
            className={`flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-200/60 hover:text-[#D9232D] ${customerReplyLocked || attachmentCount + files.length >= 3 ? 'pointer-events-none opacity-40' : ''}`}
            title={customerReplyLocked ? 'This request is resolved' : 'Attach a file'}
          >
            <Paperclip className="h-5 w-5" />
            <input
              ref={fileInputRef}
              type="file"
              className="sr-only"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              multiple
              disabled={customerReplyLocked || attachmentCount + files.length >= 3}
              onChange={(event) => handleFiles(event.target.files)}
              aria-label="Attach a file"
            />
          </label>
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            disabled={customerReplyLocked}
            maxLength={2000}
            rows={1}
            placeholder={
              customerReplyLocked
                ? 'This request is resolved. You cannot reply.'
                : isAdmin
                  ? 'Write a reply to the customer…'
                  : 'Write a reply…'
            }
            className="min-h-11 max-h-28 min-w-0 flex-1 resize-none bg-transparent px-1.5 py-2.5 text-[15px] leading-6 text-slate-950 outline-none placeholder:text-slate-500 disabled:cursor-not-allowed disabled:text-slate-500"
            aria-label="Reply message"
          />
          {(() => {
            const replyAnticipation = getSupportSendAnticipationTargets(
              sendPhase,
              prefersReducedMotion,
            );
            const replyDisabled =
              customerReplyLocked ||
              sending ||
              (!draft.trim() && files.length === 0) ||
              attachmentCount + files.length > 3;
            return (
              <motion.button
                type="submit"
                disabled={replyDisabled}
                data-send-phase={sendPhase}
                animate={replyAnticipation.button}
                transition={replyAnticipation.buttonTransition}
                whileTap={
                  prefersReducedMotion || replyDisabled
                    ? undefined
                    : { scaleX: 0.94, scaleY: 0.96, x: -2 }
                }
                className="banner-cta-shine group/cta flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D9232D] to-[#B91822] px-3.5 text-[13px] font-bold text-white shadow-sm shadow-rose-600/20 transition-[filter,box-shadow,opacity] hover:brightness-105 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-45 will-change-transform sm:px-4"
                aria-label="Send reply"
              >
                {sendPhase === 'sending' ? (
                  <LoaderCircle className="h-4.5 w-4.5 animate-spin" />
                ) : (
                  <motion.span
                    animate={replyAnticipation.icon}
                    transition={replyAnticipation.iconTransition}
                    className="inline-flex items-center justify-center will-change-transform"
                  >
                    <Send className="h-4.5 w-4.5 transition-transform duration-150 group-active/cta:-translate-x-1 group-active/cta:translate-y-0.5 group-active/cta:-rotate-12 group-hover/cta:translate-x-0.5" />
                  </motion.span>
                )}
                <span className="hidden sm:inline">
                  {customerReplyLocked
                    ? 'Resolved'
                    : sendPhase === 'windup'
                      ? 'Preparing'
                      : sendPhase === 'launch'
                        ? 'Launching'
                        : sending
                          ? 'Sending'
                          : 'Send'}
                </span>
              </motion.button>
            );
          })()}
        </div>

        <p className="mt-2 flex items-center gap-1.5 text-[12px] font-medium text-slate-600">
          <MessageCircle className="h-3.5 w-3.5 shrink-0 text-slate-500" />
          <span>
            {customerReplyLocked
              ? 'This conversation is closed by the workshop.'
              : 'Private conversation · up to 3 files, 5 MB each'}
          </span>
        </p>
      </form>

      {previewAttachment?.signed_url && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewAttachment.name}`}
          className="fixed inset-0 z-[100] flex flex-col bg-slate-950/95 p-3 text-white sm:p-6"
          onClick={() => setPreviewAttachment(null)}
        >
          <div className="flex items-center justify-between gap-3 pb-3" onClick={(event) => event.stopPropagation()}>
            <p className="min-w-0 truncate text-xs font-bold">{previewAttachment.name}</p>
            <div className="flex shrink-0 items-center gap-2">
              <a
                href={previewAttachment.signed_url}
                download={previewAttachment.name}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-bold text-slate-900"
              >
                <Download className="h-4 w-4" />
                Download
              </a>
              <button
                type="button"
                onClick={() => setPreviewAttachment(null)}
                aria-label="Close image preview"
                className="grid h-11 w-11 place-items-center rounded-xl bg-white/10 text-white hover:bg-white/20"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center" onClick={(event) => event.stopPropagation()}>
            <img
              src={previewAttachment.signed_url}
              alt={previewAttachment.name}
              className="max-h-full max-w-full rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </section>
  );
};
