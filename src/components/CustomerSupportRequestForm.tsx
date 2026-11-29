import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Check,
  ChevronDown,
  FileText,
  ImagePlus,
  LoaderCircle,
  LockKeyhole,
  Package,
  Paperclip,
  Plus,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  createCustomerSupportRequest,
  listMySupportOrderChoices,
  validateSupportFiles,
  withSupportTimeout,
  type SupportOrderChoice,
  type SupportRequestCategory,
} from '../lib/supabaseSupport';
import { useUploadProgress } from '../lib/useUploadProgress';
import { UploadProgressBar } from './UploadProgressBar';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';
import {
  getSupportSendAnticipationTargets,
  SUPPORT_SEND_LAUNCH_MS,
  SUPPORT_SEND_WINDUP_MS,
  type SupportSendPhase,
} from '../lib/motionChoreography';

const categories: SupportRequestCategory[] = [
  'Order issue',
  'Product question',
  'Payment',
  'Pickup / installation',
  'Other',
];

const QUICK_MESSAGE_PROMPTS: Record<SupportRequestCategory, string[]> = {
  'Order issue': ['Please share an update on my order status.', 'I need to adjust pickup details for this order.'],
  'Product question': ['Will this seat cover fit my bike model?', 'Do you have matching cushion thickness options?'],
  'Payment': ['My UPI payment was debited; please confirm status.', 'I need an updated invoice for my order.'],
  'Pickup / installation': ['What time can I visit for seat installation?', 'Is workshop fitting available today?'],
  'Other': ['Please call me back regarding my recent inquiry.'],
};

export const CustomerSupportRequestForm: React.FC<{
  isAuthenticated: boolean;
  expectedUserId?: string;
  initialRelatedOrderId?: string | null;
  onOpenLogin?: () => void;
  onOpenSupportRequest?: (requestId: string) => void;
  onComposerFocusChange?: (focused: boolean) => void;
  compact?: boolean;
}> = ({
  isAuthenticated,
  expectedUserId,
  initialRelatedOrderId,
  onOpenLogin,
  onOpenSupportRequest,
  onComposerFocusChange,
  compact = false,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [category, setCategory] = useState<SupportRequestCategory>('Order issue');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [relatedOrderId, setRelatedOrderId] = useState('');
  const orderChoicesKey = `user:${expectedUserId || 'me'}:support-order-choices`;
  const [orders, setOrders] = useState<SupportOrderChoice[]>(
    () => (isAuthenticated ? readSwrCache<SupportOrderChoice[]>(orderChoicesKey) ?? [] : []),
  );
  const [ordersLoading, setOrdersLoading] = useState(
    () => Boolean(isAuthenticated && readSwrCache(orderChoicesKey) === undefined),
  );
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [sendPhase, setSendPhase] = useState<SupportSendPhase>('idle');
  const [isComposerFocused, setIsComposerFocused] = useState(false);
  const sendTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const [error, setError] = useState('');
  const [attachmentError, setAttachmentError] = useState('');
  const [requestId, setRequestId] = useState('');
  const attachmentUploadProgress = useUploadProgress('attachments');
  useEffect(
    () => () => {
      sendTimersRef.current.forEach((timerId) => clearTimeout(timerId));
      sendTimersRef.current = [];
    },
    [],
  );
  const messageLimit = compact ? 500 : 2000;
  const selectedOrder = orders.find((order) => order.id === relatedOrderId);
  const requestSubject = compact
    ? `${category === 'Order issue' ? 'Order / Pickup' : category}${selectedOrder ? ` · #${selectedOrder.order_number}` : ''}`
    : subject.trim();
  const canSubmit = compact
    ? message.trim().length >= 10
    : subject.trim().length >= 3 && message.trim().length >= 10;

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    const cached = readSwrCache<SupportOrderChoice[]>(orderChoicesKey);
    if (cached !== undefined) {
      setOrders(cached);
      if (initialRelatedOrderId && cached.some((order) => order.id === initialRelatedOrderId)) {
        setRelatedOrderId(initialRelatedOrderId);
      }
      setOrdersLoading(false);
    } else {
      setOrdersLoading(true);
    }
    void listMySupportOrderChoices(expectedUserId).then((result) => {
      if (!active) return;
      setOrders(result.data);
      if (!result.error) writeSwrCache(orderChoicesKey, result.data);
      if (initialRelatedOrderId && result.data.some((order) => order.id === initialRelatedOrderId)) {
        setRelatedOrderId(initialRelatedOrderId);
      }
      if (result.error && cached === undefined) setError(result.error.message);
    }).catch(() => {
      if (active && cached === undefined) setError('Your orders could not be loaded; you can still submit without linking an order.');
    }).finally(() => { if (active) setOrdersLoading(false); });
    return () => { active = false; };
  }, [expectedUserId, initialRelatedOrderId, isAuthenticated, orderChoicesKey]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || !canSubmit) return;
    setSubmitting(true);
    setError('');
    setAttachmentError('');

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
        createCustomerSupportRequest({
          category,
          subject: requestSubject,
          message,
          relatedOrderId: relatedOrderId || null,
          files,
          expectedUserId,
        }),
        'Support request timed out. Please try again.',
      );
      if (result.error) {
        attachmentUploadProgress.resetUpload();
        setError(result.error.message);
      } else if (result.id) {
        if (files.length > 0) {
          attachmentUploadProgress.finishUpload(
            result.attachmentError ? 'Saved (attachment retry available)' : 'Attachments uploaded',
          );
        }
        setRequestId(result.id);
        setAttachmentError(result.attachmentError?.message || '');
        setSubject('');
        setMessage('');
        setRelatedOrderId('');
        setFiles([]);
      } else {
        attachmentUploadProgress.resetUpload();
        setError('Your request could not be confirmed. Please try again.');
      }
    } catch {
      attachmentUploadProgress.resetUpload();
      setError('Support is temporarily unavailable. Please try again or use phone/WhatsApp.');
    } finally {
      sendTimersRef.current.forEach((timerId) => clearTimeout(timerId));
      sendTimersRef.current = [];
      setSendPhase('idle');
      setSubmitting(false);
    }
  };

  const handleFiles = (selected: FileList | null) => {
    if (!selected?.length) return;
    const next = [...files, ...Array.from(selected)];
    const validationError = validateSupportFiles(next);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError('');
    setFiles(next);
  };

  const applyQuickPrompt = (prompt: string) => {
    setMessage((current) => {
      const trimmed = current.trim();
      if (!trimmed) return prompt;
      const next = `${trimmed} ${prompt}`;
      return next.slice(0, messageLimit);
    });
  };

  if (!isAuthenticated) {
    return (
      <div className="rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
        <div className="flex items-start gap-3.5">
          <span className="ios-icon-tile h-9 w-9 rounded-[9px] bg-[#FF9500]">
            <LockKeyhole className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h4 className="text-[16px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
              Send a tracked support request
            </h4>
            <p className="mt-1 text-[14px] font-normal leading-[1.45] text-[#3C3C43]">
              Sign in so our team can link your message to your account and orders.
            </p>
            <button
              type="button"
              onClick={onOpenLogin}
              className="btn-squash-stretch banner-cta-shine group/cta mt-3.5 inline-flex min-h-11 items-center justify-center rounded-[12px] bg-[#007AFF] px-4 py-2.5 text-[15px] font-semibold tracking-normal text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition-colors hover:bg-[#0066D6]"
            >
              Sign in to continue
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (requestId) {
    return (
      <div
        className="rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5"
        role="status"
      >
        <div className="flex items-start gap-3.5">
          <span className="ios-icon-tile h-9 w-9 rounded-[9px] bg-[#34C759]">
            <Check className="h-[18px] w-[18px]" strokeWidth={2.2} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h4 className="text-[17px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">Request received</h4>
            <p className="mt-1 text-[14px] font-normal leading-[1.45] text-[#3C3C43]">
              Reference: <span className="font-mono font-semibold text-[#1C1C1E]">{requestId.slice(0, 8).toUpperCase()}</span>. Our team can now see your request in the support inbox.
            </p>
            {attachmentError && (
              <p role="alert" className="mt-2.5 rounded-xl bg-[#FF9500]/12 px-3.5 py-2.5 text-[14px] font-normal leading-[1.45] text-[#9A5200]">
                Your request was saved, but an attachment could not be uploaded: {attachmentError}. Open the request to retry with a reply.
              </p>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {onOpenSupportRequest && (
                <button
                  type="button"
                  onClick={() => onOpenSupportRequest(requestId)}
                  className="inline-flex min-h-11 items-center justify-center rounded-[12px] bg-[#007AFF] px-4 py-2 text-[15px] font-semibold tracking-normal text-white transition-colors hover:bg-[#0066D6]"
                >
                  Open request
                </button>
              )}
              <button
                type="button"
                onClick={() => { setRequestId(''); setAttachmentError(''); }}
                className="min-h-11 px-2 text-[15px] font-medium tracking-normal text-[#007AFF] hover:opacity-75"
              >
                Send another request
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const quickPrompts = QUICK_MESSAGE_PROMPTS[category] ?? [];
  const anticipationTargets = getSupportSendAnticipationTargets(sendPhase, prefersReducedMotion);
  const isFocusStaged = isComposerFocused || submitting;

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      onFocusCapture={() => {
        setIsComposerFocused(true);
        onComposerFocusChange?.(true);
      }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setIsComposerFocused(false);
          onComposerFocusChange?.(false);
        }
      }}
      data-focus-staged={isFocusStaged ? 'true' : 'false'}
      className={`min-w-0 max-w-full overflow-hidden rounded-2xl bg-white transition-[box-shadow,ring-color] duration-200 ${
        isFocusStaged
          ? 'ring-2 ring-[#007AFF]/25 shadow-[0_8px_28px_-14px_rgba(0,122,255,0.22)]'
          : 'ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
      }`}
    >
      {!compact && (
        <div className="border-b border-[#E5E5EA] px-4 py-3.5 sm:px-5">
          <h4 className="text-[17px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
            Send a support request
          </h4>
          <p className="mt-1 text-[14px] font-normal leading-[1.45] text-[#6B7280]">
            A private message to the workshop team. Please do not include card or payment details. / আপনার অনুরোধটি শুধু আপনি ও ওয়ার্কশপ টিম দেখতে পারবেন। কার্ড বা পেমেন্টের তথ্য দেবেন না।
          </p>
        </div>
      )}

      <div className="divide-y divide-[#E5E5EA]">
        {/* iOS Grouped Topic Section */}
        <div className="space-y-3 p-4 sm:px-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
              {compact ? 'Subject' : 'Category'}
            </span>
            <span className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">Choose a topic</span>
          </div>

          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label="Quick topic selection"
          >
            {categories.map((item) => {
              const active = category === item;
              const displayLabel = compact && item === 'Order issue' ? 'Order / Pickup' : item;
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => setCategory(item)}
                  className={`btn-squash-stretch min-h-9 rounded-full px-3.5 py-1.5 text-[14px] font-medium tracking-normal transition-all whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#007AFF] font-semibold text-white shadow-[0_2px_8px_-2px_rgba(0,122,255,0.45)]'
                      : 'bg-[#F2F2F7] text-[#1C1C1E] hover:bg-[#E5E5EA]'
                  }`}
                >
                  {displayLabel}
                </button>
              );
            })}
          </div>

          <label className="block">
            <span className="sr-only">{compact ? 'Subject' : 'Category'}</span>
            <span className="relative block">
              {compact && (
                <FileText className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E8E93]" />
              )}
              <select
                aria-label={compact ? 'Support subject' : 'Support category'}
                value={category}
                onChange={(event) => setCategory(event.target.value as SupportRequestCategory)}
                className={`min-h-11 w-full appearance-none rounded-xl bg-[#F2F2F7]/85 py-2.5 text-[15px] font-normal leading-[1.45] text-[#1C1C1E] outline-none transition-all focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 ${
                  compact ? 'pl-10 pr-9' : 'px-3.5 pr-9'
                }`}
              >
                {categories.map((item) => (
                  <option key={item} value={item}>
                    {compact && item === 'Order issue' ? 'Order / Pickup' : item}
                  </option>
                ))}
              </select>
              <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[#8E8E93]" />
            </span>
          </label>
        </div>

        {/* iOS Grouped Order Row */}
        <div className="space-y-2.5 p-4 sm:px-5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="support-order-select" className="flex items-center gap-2.5 text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
              <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#FF9500]">
                <Package className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
              </span>
              <span>{compact ? 'Order ID' : 'Link an order'}</span>
              <span className="text-[14px] font-normal text-[#6B7280]">(optional)</span>
            </label>
            {selectedOrder && (
              <button
                type="button"
                onClick={() => setRelatedOrderId('')}
                className="min-h-8 px-1 text-[14px] font-medium tracking-normal text-[#007AFF] hover:opacity-75"
              >
                Clear
              </button>
            )}
          </div>

          {ordersLoading ? (
            <div
              data-testid="support-order-picker-skeleton"
              aria-busy="true"
              className="space-y-1.5"
            >
              <div className="skeleton-shimmer h-11 w-full rounded-xl bg-black/[0.08]" />
            </div>
          ) : null}

          <span className={`relative block ${ordersLoading ? 'sr-only' : ''}`}>
            {compact && (
              <FileText className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E8E93]" />
            )}
            <select
              id="support-order-select"
              aria-label={compact ? 'Order ID' : 'Related order'}
              value={relatedOrderId}
              onChange={(event) => setRelatedOrderId(event.target.value)}
              disabled={ordersLoading}
              className={`min-h-11 w-full appearance-none rounded-xl bg-[#F2F2F7]/85 py-2.5 text-[15px] font-normal leading-[1.45] text-[#1C1C1E] outline-none transition-all focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 disabled:opacity-60 ${
                compact ? 'pl-10 pr-9' : 'px-3.5 pr-9'
              }`}
            >
              <option value="">
                {ordersLoading ? 'Loading your orders…' : compact ? 'Choose an order (optional)' : 'No order selected'}
              </option>
              {orders.map((order) => (
                <option key={order.id} value={order.id}>
                  #{order.order_number} · {order.status.replaceAll('_', ' ')} · ₹{Number(order.total).toLocaleString('en-IN')}
                </option>
              ))}
            </select>
            <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[#8E8E93]" />
          </span>

          {selectedOrder && !ordersLoading && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#007AFF]/[0.08] px-3.5 py-2 text-[14px]">
              <span className="font-semibold text-[#1C1C1E]">
                Linked Order #{selectedOrder.order_number}
              </span>
              <span className="font-semibold text-[#007AFF] tabular-nums">
                {selectedOrder.status.replaceAll('_', ' ')} · ₹{Number(selectedOrder.total).toLocaleString('en-IN')}
              </span>
            </div>
          )}
        </div>

        {!compact && (
          <div className="p-4 sm:px-5">
            <label className="block space-y-2">
              <span className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">Subject</span>
              <input
                aria-label="Support subject"
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                minLength={3}
                maxLength={120}
                required
                placeholder="What do you need help with?"
                className="min-h-11 w-full rounded-xl bg-[#F2F2F7]/85 px-3.5 py-2.5 text-[15px] font-normal leading-[1.45] text-[#1C1C1E] outline-none transition-all placeholder:text-[#6B7280] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35"
              />
            </label>
          </div>
        )}

        {/* iOS Grouped Message Input */}
        <div className="space-y-2.5 p-4 sm:px-5">
          <label className="block space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">Message</span>
              <span className="text-[12px] font-medium tracking-[0.04em] text-[#6B7280] tabular-nums">
                {message.length}/{messageLimit}
              </span>
            </div>
            <textarea
              aria-label="Support message"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              minLength={10}
              maxLength={messageLimit}
              required
              rows={3}
              placeholder={compact ? 'Tell us how we can help…' : 'Describe the issue and any helpful order details…'}
              className={`w-full resize-none rounded-xl bg-[#F2F2F7]/85 px-3.5 py-3 text-[15px] font-normal leading-[1.45] text-[#1C1C1E] outline-none transition-all placeholder:text-[#6B7280] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 ${
                compact ? 'min-h-28' : 'min-h-24'
              }`}
            />
          </label>

          {quickPrompts.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-0.5">
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => applyQuickPrompt(prompt)}
                  className="btn-squash-stretch min-h-9 rounded-full bg-[#F2F2F7] px-3 py-1.5 text-left text-[14px] font-medium tracking-normal text-[#3C3C43] transition-colors hover:bg-[#007AFF]/12 hover:text-[#007AFF]"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* iOS Grouped Attachments */}
        <div className="p-4 sm:px-5">
          {compact ? (
            <CompactSupportAttachments
              files={files}
              onFiles={handleFiles}
              onRemove={(index) => setFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))}
            />
          ) : (
            <div className="space-y-2">
              <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl bg-[#F2F2F7] px-3.5 py-2 text-[14px] font-medium tracking-normal text-[#007AFF] transition-colors hover:bg-[#007AFF]/12">
                <Paperclip className="h-4 w-4" /> Add photos or PDF
                <input
                  type="file"
                  className="sr-only"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  multiple
                  onChange={(event) => handleFiles(event.target.files)}
                  aria-label="Attach photos or PDF"
                />
              </label>
              <p className="text-[12px] font-medium tracking-[0.04em] text-[#6B7280]">Up to 3 files · 5 MB each · JPEG, PNG, WebP or PDF</p>
              {files.length > 0 && (
                <ul className="space-y-1.5 pt-1">
                  {files.map((file, index) => (
                    <li
                      key={`${file.name}-${index}`}
                      className="flex items-center gap-2.5 rounded-xl bg-[#F2F2F7] px-3 py-2 text-[14px] font-medium text-[#1C1C1E]"
                    >
                      <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#007AFF]">
                        <FileText className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1 truncate">{file.name}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${file.name}`}
                        onClick={() => setFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                        className="rounded-full p-1 text-[#6B7280] transition-colors hover:bg-black/5 hover:text-[#FF3B30]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Submit & Privacy Footer */}
        <div className="space-y-3 p-4 sm:px-5">
          {compact && (
            <p className="flex items-center gap-2.5 text-[14px] font-normal leading-[1.45] text-[#6B7280]">
              <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#34C759]">
                <ShieldCheck className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
              </span>
              <span>Private message. Please don’t include payment details. / ব্যক্তিগত তথ্য বা কার্ডের বিবরণ দেবেন না।</span>
            </p>
          )}

          {error && (
            <p role="alert" className="rounded-xl bg-[#FF3B30]/10 px-3.5 py-2.5 text-[14px] font-medium leading-[1.45] text-[#D70015]">
              {error}
            </p>
          )}

          <UploadProgressBar state={attachmentUploadProgress.state} compact />

          <motion.button
            type="submit"
            disabled={submitting || !canSubmit}
            data-testid="support-send-button"
            data-send-phase={sendPhase}
            animate={anticipationTargets.button}
            transition={anticipationTargets.buttonTransition}
            whileHover={
              prefersReducedMotion || submitting || !canSubmit
                ? undefined
                : { scaleX: 1.01, scaleY: 0.99 }
            }
            whileTap={
              prefersReducedMotion || submitting || !canSubmit
                ? undefined
                : { scaleX: 0.96, scaleY: 0.96, x: -2 }
            }
            className="banner-cta-shine group/cta inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#007AFF] px-4 py-3 text-[15px] font-semibold tracking-normal text-white shadow-[0_6px_18px_-6px_rgba(0,122,255,0.5)] transition-[background-color,box-shadow,opacity] hover:bg-[#0066D6] disabled:cursor-not-allowed disabled:opacity-45 will-change-transform"
          >
            {sendPhase === 'sending' ? (
              <LoaderCircle className="h-4.5 w-4.5 animate-spin" />
            ) : (
              <motion.span
                data-testid="support-send-icon"
                animate={anticipationTargets.icon}
                transition={anticipationTargets.iconTransition}
                className="inline-flex items-center justify-center will-change-transform"
              >
                <Send className="h-4.5 w-4.5 transition-transform duration-150 group-active/cta:-translate-x-1 group-active/cta:translate-y-0.5 group-active/cta:-rotate-12 group-hover/cta:translate-x-0.5" />
              </motion.span>
            )}
            <span>
              {sendPhase === 'windup'
                ? 'Preparing…'
                : sendPhase === 'launch'
                  ? 'Launching…'
                  : submitting
                    ? 'Sending…'
                    : compact
                      ? 'Send Message'
                      : 'Submit request'}
            </span>
          </motion.button>
        </div>
      </div>
    </form>
  );
};

function CompactSupportAttachments({
  files,
  onFiles,
  onRemove,
}: {
  files: File[];
  onFiles: (files: FileList | null) => void;
  onRemove: (index: number) => void;
}) {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2.5">
        <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#34C759]">
          <ImagePlus className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
        </span>
        <div>
          <p className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
            Add photo or screenshot <span className="text-[14px] font-normal text-[#6B7280]">(optional)</span>
          </p>
          <p className="text-[12px] font-medium tracking-[0.04em] text-[#6B7280]">JPG, PNG, WebP · up to 5 MB each</p>
        </div>
      </div>
      <div className="flex max-w-full gap-2.5 overflow-x-auto pb-0.5">
        {files.length < 3 && (
          <label className="flex h-[72px] w-[72px] shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-[#007AFF]/50 bg-[#007AFF]/[0.06] text-[#007AFF] transition-colors hover:bg-[#007AFF]/[0.12]">
            <Plus className="h-5 w-5" />
            <span className="text-[12px] font-medium">Add Image</span>
            <input
              type="file"
              className="sr-only"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={(event) => {
                onFiles(event.target.files);
                event.target.value = '';
              }}
              aria-label="Add support photos"
            />
          </label>
        )}
        {files.map((file, index) => (
          <SupportImagePreview
            key={`${file.name}-${file.lastModified}-${index}`}
            file={file}
            onRemove={() => onRemove(index)}
          />
        ))}
      </div>
    </div>
  );
}

function SupportImagePreview({ file, onRemove }: { file: File; onRemove: () => void }) {
  const [preview, setPreview] = useState('');
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <div className="relative h-[72px] w-[72px] shrink-0 overflow-hidden rounded-2xl bg-[#F2F2F7] ring-1 ring-black/[0.08]">
      {preview ? (
        <img src={preview} alt={file.name} className="h-full w-full object-cover" />
      ) : (
        <ImagePlus className="m-auto h-6 w-6 text-[#8E8E93]" />
      )}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${file.name}`}
        className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-xs transition-colors hover:bg-[#FF3B30]"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
