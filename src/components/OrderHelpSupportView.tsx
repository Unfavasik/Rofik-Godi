import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Bike,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock3,
  Copy,
  CreditCard,
  ExternalLink,
  Headset,
  HelpCircle,
  Info,
  LoaderCircle,
  MapPin,
  MessageCircle,
  Package,
  PackageOpen,
  Paperclip,
  Phone,
  Printer,
  Send,
  ShieldCheck,
  Store,
  Ticket,
  X,
} from 'lucide-react';
import type { ComponentType } from 'react';
import type { CustomerOrderRecord, Product } from '../types';
import { WORKSHOP_INFO } from '../data/products';
import { isOrderComplete } from '../lib/orderPresentation';
import { GuaranteeTerms } from './GuaranteeTerms';
import { InvoiceTemplate } from './InvoiceTemplate';
import { StoreLocationView } from './StoreLocationView';
import {
  ORDER_HELP_TOPICS,
  buildOrderHelpWhatsappUrl,
  filterOrderSupportRequests,
  getOrderHelpStatusGuidance,
  getOrderStepProgress,
  getTopicResolutionGuide,
  type OrderHelpTopicId,
} from '../lib/orderHelpLogic';
import {
  createCustomerSupportRequest,
  listMySupportRequests,
  validateSupportFiles,
  type SupportRequestCategory,
  type SupportRequestRecord,
} from '../lib/supabaseSupport';
import { useUploadProgress } from '../lib/useUploadProgress';
import { UploadProgressBar } from './UploadProgressBar';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';
import { subscribePullToRefresh } from '../lib/pullToRefresh';

export interface OrderHelpSupportViewProps {
  order?: CustomerOrderRecord | null;
  products?: Product[];
  loading?: boolean;
  currentUserId?: string;
  isAuthenticated?: boolean;
  onBack: () => void;
  onOpenLiveChat: (
    orderId?: string,
    options?: {
      category?: SupportRequestCategory;
      subject?: string;
      message?: string;
    },
  ) => void;
  onOpenSupportRequest?: (requestId: string) => void;
  onOpenSupportRequests?: () => void;
  onOpenStoreMap?: () => void;
}

const FALLBACK_SKELETON_ORDER: CustomerOrderRecord = {
  id: '',
  order_number: 'RGC-LOADING',
  order_slug: '',
  customer_name: '',
  customer_phone: '',
  payment_method: 'PAY_AT_STORE',
  payment_status: 'PENDING',
  status: 'NEW',
  subtotal: 0,
  discount: 0,
  total: 0,
  vehicle_model: '',
  fulfillment_method: 'STORE_PICKUP',
  pickup_store: 'Rofik Godi Centre',
  created_at: new Date(0).toISOString(),
  order_items: [],
};

const formatDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : new Intl.DateTimeFormat('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }).format(date);
};

const formatShortOrderDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : new Intl.DateTimeFormat('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(date);
};

const renderOrderStepIcon = (step: ReturnType<typeof getOrderStepProgress>[number]) => {
  if (step.state === 'cancelled') return <X className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />;
  if (step.state === 'done') return <Check className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />;
  if (step.key === 'ready') return <Store className="h-3.5 w-3.5 stroke-[2.15]" aria-hidden="true" />;
  if (step.key === 'completed') return <CheckCircle2 className="h-3.5 w-3.5 stroke-[2.15]" aria-hidden="true" />;
  return <Package className="h-3.5 w-3.5 stroke-[2.15]" aria-hidden="true" />;
};

const statusPillTone = (tone: 'emerald' | 'blue' | 'amber' | 'rose') => {
  if (tone === 'rose') return 'border-[#FF3B30]/20 bg-[#FF3B30]/10 text-[#FF3B30]';
  if (tone === 'emerald') return 'border-[#34C759]/25 bg-[#34C759]/10 text-[#1F7A38]';
  if (tone === 'blue') return 'border-[#007AFF]/20 bg-[#007AFF]/10 text-[#007AFF]';
  return 'border-[#FF9500]/25 bg-[#FF9500]/10 text-[#B26200]';
};

const statusBannerTone = (tone: 'emerald' | 'blue' | 'amber' | 'rose') => {
  if (tone === 'rose') return 'border-[#FF3B30]/20 bg-[#FF3B30]/[0.06] text-[#1C1C1E]';
  if (tone === 'emerald') return 'border-[#34C759]/25 bg-[#34C759]/[0.08] text-[#1C1C1E]';
  if (tone === 'blue') return 'border-[#007AFF]/20 bg-[#007AFF]/[0.06] text-[#1C1C1E]';
  return 'border-[#FF9500]/25 bg-[#FF9500]/[0.08] text-[#1C1C1E]';
};

const topicIcons: Record<
  OrderHelpTopicId,
  ComponentType<{ className?: string; strokeWidth?: number }>
> = {
  order_status: Package,
  payment_issue: CreditCard,
  change_order: ArrowLeftRight,
  pickup_store: Store,
  return_exchange: PackageOpen,
  other_help: HelpCircle,
};

const topicIconTone: Record<OrderHelpTopicId, string> = {
  order_status: 'bg-[#007AFF] text-white',
  payment_issue: 'bg-[#5856D6] text-white',
  change_order: 'bg-[#FF9500] text-white',
  pickup_store: 'bg-[#34C759] text-white',
  return_exchange: 'bg-[#FF3B30] text-white',
  other_help: 'bg-[#8E8E93] text-white',
};

const ticketStatusBadge = (status: SupportRequestRecord['status']) => {
  if (status === 'resolved') {
    return {
      label: 'Resolved',
      className: 'border-[#34C759]/25 bg-[#34C759]/10 text-[#1F7A38]',
    };
  }
  if (status === 'in_progress') {
    return {
      label: 'In Progress',
      className: 'border-[#007AFF]/20 bg-[#007AFF]/10 text-[#007AFF]',
    };
  }
  return {
    label: 'Open',
    className: 'border-[#FF9500]/25 bg-[#FF9500]/10 text-[#B26200]',
  };
};

export function OrderHelpSupportView({
  order,
  products = [],
  loading = false,
  currentUserId,
  isAuthenticated = true,
  onBack,
  onOpenLiveChat,
  onOpenSupportRequest,
  onOpenSupportRequests,
  onOpenStoreMap,
}: OrderHelpSupportViewProps) {
  const safeOrder = order ?? FALLBACK_SKELETON_ORDER;
  const isSkeleton = loading || !order;

  const [copied, setCopied] = useState(false);
  const [itemsExpanded, setItemsExpanded] = useState(false);
  const [selectedTopicId, setSelectedTopicId] = useState<OrderHelpTopicId>('order_status');
  const [subject, setSubject] = useState(() =>
    getTopicResolutionGuide('order_status', safeOrder).defaultSubject,
  );
  const [message, setMessage] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [createdTicketId, setCreatedTicketId] = useState<string | null>(null);
  const ticketCacheKey = currentUserId && order?.id ? `user:${currentUserId}:order-help-tickets:${order.id}` : '';
  const [orderTickets, setOrderTickets] = useState<SupportRequestRecord[]>(
    () => (ticketCacheKey ? readSwrCache<SupportRequestRecord[]>(ticketCacheKey) ?? [] : []),
  );
  const [ticketsLoading, setTicketsLoading] = useState(
    () => Boolean(ticketCacheKey && readSwrCache(ticketCacheKey) === undefined),
  );
  const [isInternalStoreMapOpen, setIsInternalStoreMapOpen] = useState(false);
  const [isInternalInvoiceOpen, setIsInternalInvoiceOpen] = useState(false);
  const attachmentUploadProgress = useUploadProgress('attachments');

  const resolutionPanelRef = useRef<HTMLElement | null>(null);
  const messageTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const items = useMemo(() => safeOrder.order_items || [], [safeOrder.order_items]);
  const firstImage = items.find((item) => item.image_url)?.image_url || null;
  const statusGuidance = useMemo(() => getOrderHelpStatusGuidance(safeOrder), [safeOrder]);
  const canViewInvoice = useMemo(
    () => isOrderComplete(safeOrder.status) || statusGuidance.isPaid,
    [safeOrder.status, statusGuidance.isPaid],
  );
  const guaranteeTarget = useMemo(() => {
    for (const item of items) {
      const matched = products.find(
        (p) =>
          (item.product_id && (p.id === item.product_id || p.slug === item.product_id)) ||
          String(p.title || '').trim().toLowerCase() ===
            String(item.product_name || '').trim().toLowerCase(),
      );
      if (matched?.guaranteeValidUntil || matched?.id || item.product_id) {
        return {
          productId: matched?.id || item.product_id || null,
          productSlug: matched?.slug || null,
          guaranteeDate: matched?.guaranteeValidUntil || null,
        };
      }
    }
    return null;
  }, [items, products]);
  const progressSteps = useMemo(() => getOrderStepProgress(safeOrder.status), [safeOrder.status]);
  const resolution = useMemo(
    () => getTopicResolutionGuide(selectedTopicId, safeOrder),
    [selectedTopicId, safeOrder],
  );

  const phoneHref = `tel:${WORKSHOP_INFO.phone.replace(/[^+\d]/g, '')}`;
  const phoneAltHref = `tel:${WORKSHOP_INFO.phoneAlt.replace(/[^+\d]/g, '')}`;
  const whatsappHref = useMemo(
    () => buildOrderHelpWhatsappUrl(WORKSHOP_INFO.whatsapp, safeOrder, selectedTopicId, message),
    [safeOrder, selectedTopicId, message],
  );

  const handleOpenStoreMap = () => {
    if (onOpenStoreMap) {
      onOpenStoreMap();
      return;
    }
    setIsInternalStoreMapOpen(true);
  };

  useEffect(() => {
    if (!order) return;
    setSubject(getTopicResolutionGuide(selectedTopicId, order).defaultSubject);
  }, [selectedTopicId, order]);

  useEffect(() => {
    if (!isAuthenticated || !currentUserId || !order) return;
    let active = true;
    const cached = ticketCacheKey ? readSwrCache<SupportRequestRecord[]>(ticketCacheKey) : undefined;
    if (cached !== undefined) {
      setOrderTickets(cached);
      setTicketsLoading(false);
    } else {
      setTicketsLoading(true);
    }
    const refreshOrderTickets = () =>
      listMySupportRequests(currentUserId)
        .then((res) => {
          if (!active) return;
          const filtered = filterOrderSupportRequests(res.data, order);
          setOrderTickets(filtered);
          if (ticketCacheKey) writeSwrCache(ticketCacheKey, filtered);
        })
        .catch(() => {
          // Non-blocking: user can still submit or open chat if ticket history fails.
        })
        .finally(() => {
          if (active) setTicketsLoading(false);
        });
    void refreshOrderTickets();
    const unsubscribePtr = subscribePullToRefresh(refreshOrderTickets);
    return () => {
      active = false;
      unsubscribePtr();
    };
  }, [currentUserId, isAuthenticated, order, createdTicketId, ticketCacheKey]);

  const copyOrderId = async () => {
    if (!order) return;
    try {
      await navigator.clipboard.writeText(order.order_number);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard access can be blocked; the visible order ID remains available.
    }
  };

  const handleSelectTopic = (topicId: OrderHelpTopicId) => {
    setSelectedTopicId(topicId);
    setCreatedTicketId(null);
    setSubmitError('');
    const nextGuide = getTopicResolutionGuide(topicId, safeOrder);
    setSubject(nextGuide.defaultSubject);
    if (typeof window !== 'undefined' && resolutionPanelRef.current) {
      const prefersReducedMotion =
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      resolutionPanelRef.current.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'nearest',
      });
    }
  };

  const handlePickPrompt = (promptText: string) => {
    setMessage(promptText);
    setCreatedTicketId(null);
    setSubmitError('');
    window.setTimeout(() => {
      messageTextareaRef.current?.focus();
    }, 60);
  };

  const handleFileChange = (selected: FileList | null) => {
    if (!selected?.length) return;
    const incoming = Array.from(selected);
    const validation = validateSupportFiles(incoming, files.length);
    if (validation) {
      setFileError(validation);
      return;
    }
    setFileError('');
    setFiles((prev) => [...prev, ...incoming].slice(0, 3));
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, idx) => idx !== index));
    setFileError('');
  };

  const canSubmitInline =
    !isSkeleton &&
    isAuthenticated &&
    subject.trim().length >= 3 &&
    message.trim().length >= 10 &&
    !submitting;

  const handleInlineSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!order) return;
    if (!isAuthenticated) {
      onOpenLiveChat(order.id, {
        category: resolution.topic.supportCategory,
        subject: subject.trim(),
        message: message.trim(),
      });
      return;
    }
    if (!canSubmitInline) return;
    setSubmitting(true);
    setSubmitError('');
    if (files.length > 0) {
      attachmentUploadProgress.startUpload(files[0].name, {
        totalCount: files.length,
        baseLabel: files.length === 1 ? 'attachment' : 'attachments',
      });
    }
    try {
      const result = await createCustomerSupportRequest({
        category: resolution.topic.supportCategory,
        subject: subject.trim(),
        message: message.trim(),
        relatedOrderId: order.id || null,
        files,
        expectedUserId: currentUserId,
      });
      if (result.error) {
        attachmentUploadProgress.resetUpload();
        setSubmitError(result.error.message);
      } else if (result.id) {
        if (files.length > 0) {
          attachmentUploadProgress.finishUpload(
            result.attachmentError ? 'Ticket saved (attachment retry available)' : 'Attachments uploaded',
          );
        }
        setCreatedTicketId(result.id);
        setMessage('');
        setFiles([]);
        if (result.attachmentError) {
          setFileError(result.attachmentError.message);
        }
      } else {
        attachmentUploadProgress.resetUpload();
        setSubmitError('Could not confirm your support ticket. Please try again.');
      }
    } catch {
      attachmentUploadProgress.resetUpload();
      setSubmitError(
        'Support service is temporarily unavailable. Please try WhatsApp or Call below.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 10 }}
      transition={{ duration: 0.2 }}
      className="ios-glass-canvas fixed inset-0 z-[80] w-full max-w-full overflow-y-auto overflow-x-hidden font-sans text-[#1C1C1E]"
      role="dialog"
      aria-modal="true"
      aria-label="Help and support"
      aria-busy={isSkeleton}
    >
      {/* Apple iOS Classic Glass Sticky Top Bar */}
      <header
        data-testid="order-help-topbar"
        className="ios-glass-bar classic-glass sticky top-0 z-30 relative isolate overflow-hidden px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 sm:px-5 sm:pb-2.5"
      >
        <div className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between gap-2">
          {/* Left: Frosted Back Button + Order Help Identity Capsule */}
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <button
              type="button"
              onClick={onBack}
              aria-label="Go back"
              className="ios-glass-pill group flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#1C1C1E] transition-all duration-200 hover:-translate-x-0.5 hover:bg-white/95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]/35 active:scale-95 sm:h-10 sm:w-10"
            >
              <ArrowLeft className="h-4.5 w-4.5 stroke-[2.25] transition-transform duration-200 group-hover:-translate-x-0.5" />
            </button>

            <div className="ios-glass-pill flex min-w-0 flex-1 items-center gap-2 rounded-2xl py-1 pl-2 pr-2.5 sm:flex-initial sm:pr-3.5">
              <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#5856D6]">
                <Headset className="h-[18px] w-[18px] stroke-[2]" />
              </span>
              <div className="min-w-0 flex-1">
                <h1 className="truncate text-xs font-bold leading-tight text-[#1C1C1E] sm:text-[13px]">
                  Help &amp; Support
                </h1>
                {isSkeleton ? (
                  <div className="skeleton-shimmer mt-0.5 h-3 w-20 rounded-md bg-[#E5E5EA]" />
                ) : (
                  <p className="truncate font-mono text-[10px] font-bold leading-tight text-[#007AFF] tabular-nums">
                    #{safeOrder.order_number}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Right: Frosted Action Dock */}
          <div className="ios-glass-pill flex shrink-0 items-center gap-1.5 rounded-full p-1">
            {onOpenSupportRequests && (
              <button
                type="button"
                onClick={onOpenSupportRequests}
                aria-label="My support tickets"
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-2.5 text-[11px] font-semibold text-[#1C1C1E] ring-1 ring-black/[0.06] transition hover:bg-[#F2F2F7]"
              >
                <Ticket className="h-3.5 w-3.5 text-[#007AFF]" />
                <span className="hidden sm:inline">My Tickets</span>
                {orderTickets.length > 0 && (
                  <span className="grid h-4 min-w-4 place-items-center rounded-full bg-[#FF3B30] px-1 text-[9px] font-bold text-white tabular-nums">
                    {orderTickets.length}
                  </span>
                )}
              </button>
            )}
            <a
              href={phoneHref}
              aria-label="Call workshop support desk"
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#34C759]/14 px-2.5 text-[11px] font-semibold text-[#248A3D] ring-1 ring-[#34C759]/30 transition hover:bg-[#34C759]/22"
            >
              <span className="h-2 w-2 rounded-full bg-[#34C759]" />
              <span className="hidden sm:inline">Workshop Desk</span>
              <Phone className="h-3.5 w-3.5 sm:hidden" />
            </a>
          </div>
        </div>
      </header>

      <div className="relative">
        <div className="relative z-10">
      {isSkeleton ? (
        <div
          data-testid="order-help-skeleton"
          role="status"
          aria-label="Loading order help details"
          className="mx-auto w-full max-w-5xl space-y-4 px-3.5 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-4 sm:px-5 sm:pt-5"
        >
          {/* Skeleton Hero Order Snapshot Card */}
          <section className="overflow-hidden rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E5EA] pb-2.5">
              <div className="flex items-center gap-2">
                <div className="skeleton-shimmer h-3.5 w-14 rounded-md bg-[#E5E5EA]" />
                <div className="skeleton-shimmer h-5 w-28 rounded-lg bg-[#E5E5EA]" />
                <div className="skeleton-shimmer h-6 w-12 rounded-lg bg-[#F2F2F7]" />
              </div>
              <div className="flex items-center gap-2">
                <div className="skeleton-shimmer h-6 w-22 rounded-xl bg-[#E5E5EA]" />
                <div className="skeleton-shimmer h-6 w-20 rounded-xl bg-[#F2F2F7]" />
              </div>
            </div>

            <div className="mt-3 flex items-center gap-3">
              <div className="skeleton-shimmer h-13 w-13 shrink-0 rounded-xl bg-[#E5E5EA] sm:h-15 sm:w-18" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="skeleton-shimmer h-4 w-4/5 rounded-lg bg-[#E5E5EA]" />
                <div className="skeleton-shimmer h-3.5 w-3/5 rounded-md bg-[#F2F2F7]" />
              </div>
            </div>

            <div className="mt-3 rounded-xl bg-[#F2F2F7] px-3 py-3 sm:px-4">
              <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-[#E5E5EA] pb-2">
                <div className="skeleton-shimmer h-3 w-24 rounded-md bg-[#E5E5EA]" />
                <div className="skeleton-shimmer h-3 w-28 rounded-md bg-[#E5E5EA]" />
              </div>
              <div className="grid grid-cols-4 gap-0">
                {[0, 1, 2, 3].map((stepIdx) => (
                  <div key={stepIdx} className="relative flex flex-col items-center px-1">
                    <div className="relative flex w-full items-center justify-center">
                      {stepIdx < 3 && (
                        <div className="skeleton-shimmer pointer-events-none absolute left-1/2 top-1/2 z-0 h-[2.5px] w-full -translate-y-1/2 rounded-full bg-[#E5E5EA]" />
                      )}
                      <div className="skeleton-shimmer relative z-10 h-7 w-7 shrink-0 rounded-full bg-[#E5E5EA] sm:h-8 sm:w-8" />
                    </div>
                    <div className="skeleton-shimmer mt-2 h-3 w-14 rounded-md bg-[#E5E5EA]" />
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {[0, 1, 2].map((tileIdx) => (
                <div
                  key={tileIdx}
                  className="flex items-center gap-2.5 rounded-xl bg-[#F2F2F7] px-3 py-2"
                >
                  <div className="skeleton-shimmer h-8 w-8 shrink-0 rounded-[8px] bg-[#E5E5EA]" />
                  <div className="flex-1 space-y-1">
                    <div className="skeleton-shimmer h-2.5 w-14 rounded-md bg-[#E5E5EA]" />
                    <div className="skeleton-shimmer h-3 w-24 rounded-md bg-[#E5E5EA]" />
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-2.5 flex items-start gap-2.5 rounded-xl bg-[#F2F2F7] px-3 py-2.5">
              <div className="skeleton-shimmer h-8 w-8 shrink-0 rounded-[8px] bg-[#E5E5EA]" />
              <div className="flex-1 space-y-1.5">
                <div className="skeleton-shimmer h-3.5 w-44 rounded-md bg-[#E5E5EA]" />
                <div className="skeleton-shimmer h-3 w-full rounded-md bg-[#E5E5EA]" />
              </div>
            </div>
          </section>

          {/* Skeleton 12-Column Grid */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
            <div className="min-w-0 space-y-4 lg:col-span-7">
              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-3 px-1">
                  <div className="space-y-1">
                    <div className="skeleton-shimmer h-3 w-24 rounded-md bg-[#E5E5EA]" />
                    <div className="skeleton-shimmer h-4.5 w-40 rounded-lg bg-[#E5E5EA]" />
                  </div>
                  <div className="skeleton-shimmer h-5.5 w-14 rounded-xl bg-[#E5E5EA]" />
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {[0, 1, 2, 3, 4, 5].map((topicIdx) => (
                    <div
                      key={topicIdx}
                      className="flex flex-col justify-between rounded-2xl bg-white p-3 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="skeleton-shimmer h-8 w-8 rounded-[8px] bg-[#E5E5EA]" />
                        <div className="skeleton-shimmer h-4 w-10 rounded-full bg-[#F2F2F7]" />
                      </div>
                      <div className="mt-2.5 space-y-1">
                        <div className="skeleton-shimmer h-3.5 w-22 rounded-md bg-[#E5E5EA]" />
                        <div className="skeleton-shimmer h-2.5 w-full rounded-md bg-[#F2F2F7]" />
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="overflow-hidden rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-4">
                <div className="space-y-1.5 border-b border-[#E5E5EA] pb-3">
                  <div className="skeleton-shimmer h-4.5 w-44 rounded-full bg-[#E5E5EA]" />
                  <div className="skeleton-shimmer h-4.5 w-3/4 rounded-lg bg-[#E5E5EA]" />
                  <div className="skeleton-shimmer h-3 w-full rounded-md bg-[#F2F2F7]" />
                </div>
                <div className="mt-3 space-y-1.5 rounded-xl bg-[#F2F2F7] p-3">
                  <div className="skeleton-shimmer h-3 w-11/12 rounded-md bg-[#E5E5EA]" />
                  <div className="skeleton-shimmer h-3 w-4/5 rounded-md bg-[#E5E5EA]" />
                  <div className="skeleton-shimmer h-3 w-5/6 rounded-md bg-[#E5E5EA]" />
                </div>
                <div className="mt-3 space-y-2.5">
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div className="skeleton-shimmer h-10 w-full rounded-xl bg-[#F2F2F7]" />
                    <div className="skeleton-shimmer h-10 w-full rounded-xl bg-[#F2F2F7]" />
                  </div>
                  <div className="skeleton-shimmer h-20 w-full rounded-xl bg-[#F2F2F7]" />
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <div className="skeleton-shimmer h-10 flex-1 rounded-xl bg-[#E5E5EA]" />
                    <div className="skeleton-shimmer h-10 w-full rounded-xl bg-[#F2F2F7] sm:w-48" />
                  </div>
                </div>
              </section>
            </div>

            <aside className="min-w-0 space-y-3.5 lg:col-span-5">
              <section className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-4">
                <div className="space-y-1.5">
                  <div className="skeleton-shimmer h-3 w-22 rounded-md bg-[#E5E5EA]" />
                  <div className="skeleton-shimmer h-4.5 w-36 rounded-lg bg-[#E5E5EA]" />
                  <div className="skeleton-shimmer h-3 w-4/5 rounded-md bg-[#F2F2F7]" />
                </div>
                <div className="mt-3 space-y-2">
                  {[0, 1, 2].map((channelIdx) => (
                    <div
                      key={channelIdx}
                      className="flex items-center justify-between gap-2.5 rounded-xl bg-[#F2F2F7] p-3"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="skeleton-shimmer h-8 w-8 shrink-0 rounded-[8px] bg-[#E5E5EA]" />
                        <div className="space-y-1">
                          <div className="skeleton-shimmer h-3.5 w-22 rounded-md bg-[#E5E5EA]" />
                          <div className="skeleton-shimmer h-2.5 w-32 rounded-md bg-[#E5E5EA]" />
                        </div>
                      </div>
                      <div className="skeleton-shimmer h-8 w-20 shrink-0 rounded-xl bg-[#E5E5EA]" />
                    </div>
                  ))}
                </div>
              </section>

              <section className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-4">
                <div className="flex items-start gap-2.5">
                  <div className="skeleton-shimmer h-8 w-8 shrink-0 rounded-[8px] bg-[#E5E5EA]" />
                  <div className="flex-1 space-y-1">
                    <div className="skeleton-shimmer h-3.5 w-32 rounded-md bg-[#E5E5EA]" />
                    <div className="skeleton-shimmer h-3.5 w-40 rounded-md bg-[#F2F2F7]" />
                    <div className="skeleton-shimmer h-3 w-full rounded-md bg-[#F2F2F7]" />
                  </div>
                </div>
                <div className="skeleton-shimmer mt-3 h-10 w-full rounded-xl bg-[#E5E5EA]" />
              </section>
            </aside>
          </div>
        </div>
      ) : (
        <div className="mx-auto w-full max-w-5xl space-y-4 px-3.5 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-4 sm:px-5 sm:pt-5">
          {/* Top Hero: Clean iOS Order Snapshot + 4-Step Milestone Tracker */}
          <section
            aria-label="Current Order Status"
            className="overflow-hidden rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-4"
          >
            {/* Row 1: Order ID + Copy on Left, Status Pill + Item Specs Toggle on Right */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E5EA] pb-3">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E93]">
                  Order ID
                </span>
                <span className="font-mono text-xs font-bold tracking-tight text-[#1C1C1E] tabular-nums sm:text-sm">
                  #{safeOrder.order_number}
                </span>
                <button
                  type="button"
                  onClick={() => void copyOrderId()}
                  aria-label={copied ? 'Order ID copied' : 'Copy Order ID'}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#E5E5EA] bg-[#F2F2F7] px-2 text-[10px] font-semibold text-[#636366] transition-colors hover:border-[#007AFF]/35 hover:bg-[#007AFF]/10 hover:text-[#007AFF]"
                >
                  {copied ? (
                    <>
                      <Check className="h-3 w-3 text-[#34C759]" />
                      <span className="text-[#248A3D]">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={`shrink-0 rounded-xl border px-2.5 py-1 text-[11px] font-bold shadow-2xs sm:px-3 sm:py-1.5 sm:text-xs ${statusPillTone(
                    statusGuidance.tone,
                  )}`}
                >
                  {statusGuidance.badgeLabel}
                </span>
                {canViewInvoice && (
                  <button
                    type="button"
                    data-testid="order-help-view-invoice"
                    onClick={() => setIsInternalInvoiceOpen(true)}
                    className="inline-flex h-7 items-center gap-1 rounded-xl bg-[#007AFF]/10 px-2.5 text-[11px] font-semibold text-[#007AFF] transition hover:bg-[#007AFF]/15 sm:h-8"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Invoice</span>
                  </button>
                )}

                {items.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setItemsExpanded((open) => !open)}
                    className="inline-flex h-7 items-center gap-1 rounded-xl border border-[#E5E5EA] bg-[#F2F2F7] px-2.5 text-[11px] font-semibold text-[#1C1C1E] transition hover:border-[#007AFF]/35 hover:text-[#007AFF] sm:h-8"
                  >
                    <span>{itemsExpanded ? 'Hide items' : 'Item specs'}</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${
                        itemsExpanded ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                )}
              </div>
            </div>

            {/* Row 2: Thumbnail + Full-Width Order Product Summary */}
            <div className="mt-3 flex items-center gap-3">
              <div className="relative flex h-13 w-13 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#F2F2F7] p-1 ring-1 ring-black/[0.05] sm:h-15 sm:w-18">
                {firstImage ? (
                  <img
                    src={firstImage}
                    alt="Order item"
                    className="h-full w-full rounded-lg object-cover"
                  />
                ) : (
                  <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#007AFF]">
                    <Package className="h-[18px] w-[18px] stroke-[2]" />
                  </span>
                )}
                {items.length > 1 && (
                  <span className="absolute bottom-1 right-1 rounded-md bg-[#1C1C1E]/85 px-1.5 py-0.5 text-[9px] font-bold text-white tabular-nums">
                    +{items.length - 1}
                  </span>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <h2 className="line-clamp-2 text-[13.5px] font-bold leading-snug tracking-tight text-[#1C1C1E] sm:text-[15px]">
                  {items.map((item) => item.product_name).join(' · ') || 'Custom Seat Cover Order'}
                </h2>

                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] font-medium text-[#6E6E73] tabular-nums">
                  <span className="whitespace-nowrap">{formatDate(safeOrder.created_at)}</span>
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <span aria-hidden="true">·</span>
                    <span>
                      {items.length} {items.length === 1 ? 'Item' : 'Items'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-bold text-[#1C1C1E]">
                      ₹{Number(safeOrder.total || 0).toLocaleString('en-IN')}
                    </span>
                  </span>
                </div>
              </div>
            </div>

            {/* Connected Horizontal Order Progress / Timeline */}
            {(() => {
              const isCancelledOrder = progressSteps.some((step) => step.state === 'cancelled');
              const currentIdx = progressSteps.findIndex((step) => step.state === 'current');
              const activeStep = currentIdx >= 0 ? progressSteps[currentIdx] : null;
              const allDone =
                !isCancelledOrder &&
                progressSteps.length > 0 &&
                progressSteps.every((step) => step.state === 'done');
              const placedDateLabel = formatShortOrderDate(safeOrder.created_at);

              return (
                <div
                  data-testid="order-help-progress-tracker"
                  className="mt-3 rounded-xl bg-[#F2F2F7] px-3 py-3 ring-1 ring-black/[0.04] sm:px-4"
                >
                  <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-[#E5E5EA] pb-2">
                    <span className="text-[11px] font-semibold text-[#6E6E73]">
                      {isCancelledOrder ? 'Order Timeline' : 'Order Progress'}
                    </span>
                    <span
                      className={`text-[11px] font-bold tabular-nums ${
                        isCancelledOrder
                          ? 'text-[#D70015]'
                          : allDone
                            ? 'text-[#248A3D]'
                            : 'text-[#1C1C1E]'
                      }`}
                    >
                      {isCancelledOrder
                        ? 'Order closed'
                        : allDone
                          ? `${progressSteps.length} of ${progressSteps.length} · Completed`
                          : activeStep
                            ? `Step ${currentIdx + 1} of ${progressSteps.length} · ${activeStep.label}`
                            : statusGuidance.badgeLabel}
                    </span>
                  </div>

                  <ol
                    aria-label={isCancelledOrder ? 'Order timeline' : 'Order progress steps'}
                    className={`grid gap-0 ${
                      progressSteps.length <= 2 ? 'grid-cols-2' : 'grid-cols-4'
                    }`}
                  >
                    {progressSteps.map((step, index) => {
                      const isDone = step.state === 'done';
                      const isCurrent = step.state === 'current';
                      const isCancelled = step.state === 'cancelled';
                      const nextStep = progressSteps[index + 1];
                      const connectorClass = !nextStep
                        ? ''
                        : nextStep.state === 'cancelled'
                          ? 'bg-gradient-to-r from-[#34C759] to-[#FF3B30]'
                          : nextStep.state === 'done' || nextStep.state === 'current'
                            ? 'bg-[#34C759]'
                            : isCurrent
                              ? 'bg-gradient-to-r from-[#007AFF]/40 to-[#E5E5EA]'
                              : 'bg-[#E5E5EA]';

                      return (
                        <li
                          key={step.key}
                          aria-current={isCurrent || isCancelled ? 'step' : undefined}
                          className="relative flex min-w-0 flex-col items-center px-1 text-center"
                        >
                          <div className="relative flex w-full items-center justify-center">
                            {nextStep && (
                              <span
                                aria-hidden="true"
                                className={`pointer-events-none absolute left-1/2 top-1/2 z-0 h-[2.5px] w-full -translate-y-1/2 rounded-full ${connectorClass}`}
                              />
                            )}
                            <span
                              className={`relative z-10 grid h-7 w-7 shrink-0 place-items-center rounded-full border transition-colors sm:h-8 sm:w-8 ${
                                isCancelled
                                  ? 'border-[#FF3B30] bg-[#FF3B30] text-white ring-4 ring-[#FF3B30]/15 shadow-xs'
                                  : isDone
                                    ? 'border-[#34C759] bg-[#34C759] text-white shadow-xs'
                                    : isCurrent
                                      ? 'border-[#007AFF] bg-[#007AFF] text-white ring-4 ring-[#007AFF]/15 shadow-xs'
                                      : 'border-[#E5E5EA] bg-white text-[#8E8E93]'
                              }`}
                            >
                              {renderOrderStepIcon(step)}
                            </span>
                          </div>

                          <p
                            className={`mt-2 text-[10.5px] leading-tight sm:text-xs ${
                              isCancelled
                                ? 'font-bold text-[#D70015]'
                                : isCurrent
                                  ? 'font-bold text-[#1C1C1E]'
                                  : isDone
                                    ? 'font-semibold text-[#1C1C1E]'
                                    : 'font-medium text-[#8E8E93]'
                            }`}
                          >
                            {step.label}
                          </p>

                          {isCancelledOrder && (
                            <p className="mt-0.5 text-[10px] font-medium text-[#6E6E73] tabular-nums">
                              {step.key === 'placed'
                                ? placedDateLabel || 'Confirmed'
                                : statusGuidance.isPaid
                                  ? 'Refund eligible'
                                  : 'No payment due'}
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </div>
              );
            })()}

            {/* Expandable Line Item Specifications */}
            {itemsExpanded && items.length > 0 && (
              <div className="mt-3 divide-y divide-[#E5E5EA] rounded-2xl bg-[#F2F2F7] px-3.5 py-1 ring-1 ring-black/[0.04]">
                {items.map((item, idx) => (
                  <div
                    key={`${item.product_id || idx}-${idx}`}
                    className="flex items-center justify-between gap-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#1C1C1E]">
                        {item.product_name} × {item.quantity}
                      </p>
                      <p className="mt-0.5 text-[11px] font-medium text-[#6E6E73]">
                        {[
                          item.color && `Colour: ${item.color}`,
                          item.selected_thickness && `Foam: ${item.selected_thickness}`,
                          item.selected_stitch && `Stitch: ${item.selected_stitch}`,
                          item.custom_embroidery_text &&
                            `Embroidery: “${item.custom_embroidery_text}”`,
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'Standard workshop configuration'}
                      </p>
                    </div>
                    <span className="shrink-0 font-bold text-[#1C1C1E] tabular-nums">
                      ₹{(Number(item.unit_price || 0) * Number(item.quantity || 1)).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Order Meta Strip: Payment + Vehicle Fitment + Fulfillment */}
            <div className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
              <div className="flex items-center gap-2.5 rounded-xl bg-[#F2F2F7] px-3 py-2">
                <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#007AFF]">
                  <CreditCard className="h-[18px] w-[18px]" strokeWidth={2} />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#8E8E93]">
                    Payment
                  </p>
                  <p className="truncate text-[12px] font-semibold text-[#1C1C1E]">
                    {statusGuidance.paymentStatusLabel}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 rounded-xl bg-[#F2F2F7] px-3 py-2">
                <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#5856D6]">
                  <Bike className="h-[18px] w-[18px]" strokeWidth={2} />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#8E8E93]">
                    Vehicle Fitment
                  </p>
                  <p className="truncate text-[12px] font-semibold text-[#1C1C1E]">
                    {safeOrder.vehicle_model || 'Standard Universal Fit'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 rounded-xl bg-[#F2F2F7] px-3 py-2">
                <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#34C759]">
                  <Store className="h-[18px] w-[18px]" strokeWidth={2} />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#8E8E93]">
                    Fulfillment
                  </p>
                  <p className="truncate text-[12px] font-semibold text-[#1C1C1E]">
                    {safeOrder.pickup_store || 'Rofik Godi Centre'}
                  </p>
                </div>
              </div>
            </div>

            {/* Status-Aware Guidance Callout */}
            <div
              className={`mt-2.5 flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-xs ${statusBannerTone(
                statusGuidance.tone,
              )}`}
            >
              <span className="ios-icon-tile mt-0.5 h-8 w-8 rounded-[8px] bg-[#FF9500]">
                <Clock3 className="h-[18px] w-[18px]" strokeWidth={2} />
              </span>
              <div className="min-w-0">
                <p className="font-semibold text-[#1C1C1E]">{statusGuidance.headline}</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[#636366]">
                  {statusGuidance.description}
                </p>
              </div>
            </div>
          </section>

          {guaranteeTarget && (
            <GuaranteeTerms
              variant="compact"
              productId={guaranteeTarget.productId}
              productSlug={guaranteeTarget.productSlug}
              guaranteeDate={guaranteeTarget.guaranteeDate}
            />
          )}

          {/* Responsive 12-Column Support Studio Grid */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
            {/* Primary Left Column (7 cols): Interactive Topic Grid + Resolution Studio */}
            <div className="min-w-0 space-y-4 lg:col-span-7">
              {/* Step 1: Interactive 6-Topic Selector */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-3 px-1">
                  <div className="min-w-0 flex-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#007AFF]">
                      Step 1 · Choose Topic
                    </span>
                    <h2 className="mt-0.5 text-[17px] font-bold tracking-tight text-[#1C1C1E]">
                      How can we help you?
                    </h2>
                  </div>
                  <span className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-[#636366] ring-1 ring-black/[0.05]">
                    6 topics
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {ORDER_HELP_TOPICS.map((topic) => {
                    const TopicIcon = topicIcons[topic.id];
                    const isSelected = selectedTopicId === topic.id;
                    return (
                      <button
                        key={topic.id}
                        type="button"
                        aria-pressed={isSelected}
                        data-testid={`order-help-topic-${topic.id}`}
                        onClick={() => handleSelectTopic(topic.id)}
                        className={`group flex min-w-0 flex-col justify-between rounded-2xl bg-white p-3 text-left transition-all duration-150 active:scale-[0.98] ${
                          isSelected
                            ? 'ring-2 ring-[#007AFF] shadow-[0_2px_10px_rgba(0,122,255,0.12)]'
                            : 'ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:bg-[#FAFAFC]'
                        }`}
                      >
                        <span className="flex w-full items-center justify-between gap-1.5">
                          <span className={`ios-icon-tile h-8 w-8 rounded-[8px] ${topicIconTone[topic.id]}`}>
                            <TopicIcon className="h-[18px] w-[18px]" strokeWidth={2} />
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                              isSelected
                                ? 'bg-[#007AFF] text-white'
                                : 'text-[#C7C7CC] group-hover:text-[#007AFF]'
                            }`}
                          >
                            {isSelected ? (
                              <>
                                <Check className="h-2.5 w-2.5" />
                                <span>Active</span>
                              </>
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                            )}
                          </span>
                        </span>

                        <div className="mt-2.5">
                          <span className="block break-words text-[13px] font-semibold leading-tight text-[#1C1C1E]">
                            {topic.title}
                          </span>
                          <span className="mt-0.5 block break-words text-[11px] leading-snug text-[#636366]">
                            {topic.hint}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Step 2: Interactive Topic Resolution & Inline Tracked Ticket Composer */}
              <section
                ref={resolutionPanelRef}
                data-testid="order-help-resolution-panel"
                aria-label={`${resolution.topic.title} resolution and support form`}
                className="overflow-hidden rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5"
              >
                {/* Resolution Guidance Header */}
                <div className="flex flex-col gap-3 border-b border-[#E5E5EA] pb-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-[#007AFF]">
                      Step 2 · {resolution.topic.title} ({resolution.topic.supportCategory})
                    </p>
                    <h3 className="mt-1.5 text-[16px] font-bold tracking-tight text-[#1C1C1E]">
                      {resolution.heading}
                    </h3>
                    <p className="mt-1 text-[13px] leading-relaxed text-[#636366]">
                      {resolution.summary}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onOpenLiveChat(safeOrder.id, {
                        category: resolution.topic.supportCategory,
                        subject,
                        message,
                      })
                    }
                    className="inline-flex min-h-10 w-full shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#007AFF]/10 px-3.5 py-2 text-[13px] font-semibold text-[#007AFF] transition hover:bg-[#007AFF]/15 sm:w-auto"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>Full Support Studio</span>
                  </button>
                </div>

                {/* Instant Policy / Guidance Bullets */}
                <ul className="mt-3.5 space-y-2 rounded-xl bg-[#F2F2F7] p-3.5 text-[13px] text-[#1C1C1E]">
                  {resolution.bullets.map((bullet) => (
                    <li key={bullet} className="flex items-start gap-2.5">
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#34C759]" />
                      <span className="leading-snug">{bullet}</span>
                    </li>
                  ))}
                </ul>

                {/* 1-Tap Quick Prompts */}
                <div className="mt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#636366]">
                    1-Tap Quick Prompts for #{safeOrder.order_number}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {resolution.quickPrompts.map((prompt) => {
                      const isPicked = message === prompt;
                      return (
                        <button
                          key={prompt}
                          type="button"
                          onClick={() => handlePickPrompt(prompt)}
                          className={`rounded-xl px-3 py-2 text-left text-[12px] font-medium leading-snug transition active:scale-[0.99] ${
                            isPicked
                              ? 'bg-[#007AFF] text-white shadow-xs'
                              : 'bg-[#F2F2F7] text-[#1C1C1E] hover:bg-[#E5E5EA]'
                          }`}
                        >
                          {prompt}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Inline Ticket Submission or Confirmation */}
                {createdTicketId ? (
                  <div
                    role="status"
                    data-testid="order-help-ticket-created"
                    className="mt-4 rounded-2xl border border-[#34C759]/25 bg-[#34C759]/[0.08] p-4 text-xs text-[#1C1C1E]"
                  >
                    <div className="flex items-start gap-3">
                      <span className="ios-icon-tile h-9 w-9 rounded-[9px] bg-[#34C759]">
                        <CheckCircle2 className="h-[18px] w-[18px]" strokeWidth={2} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-[15px] font-semibold text-[#1C1C1E]">
                          Support request sent for Order #{safeOrder.order_number}
                        </h4>
                        <p className="mt-1 text-[12.5px] leading-relaxed text-[#636366]">
                          Our Berhampore workshop team has received your message and linked it to{' '}
                          <strong className="text-[#1C1C1E]">#{safeOrder.order_number}</strong>.
                        </p>
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          {onOpenSupportRequest && (
                            <button
                              type="button"
                              onClick={() => onOpenSupportRequest(createdTicketId)}
                              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#007AFF] px-3.5 py-2 text-[13px] font-semibold text-white shadow-xs transition hover:bg-[#0066D6]"
                            >
                              <Ticket className="h-4 w-4" />
                              <span>Open Conversation</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setCreatedTicketId(null)}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-[13px] font-semibold text-[#007AFF] ring-1 ring-black/[0.08] transition hover:bg-[#F2F2F7]"
                          >
                            <span>Send another message</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleInlineSubmit} className="mt-4 space-y-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label className="block">
                        <span className="mb-1 block text-[12px] font-semibold text-[#636366]">
                          Subject
                        </span>
                        <input
                          type="text"
                          value={subject}
                          maxLength={140}
                          onChange={(event) => setSubject(event.target.value)}
                          placeholder={`Help with order #${safeOrder.order_number}`}
                          className="min-h-11 w-full rounded-xl border border-[#E5E5EA] bg-[#F2F2F7]/70 px-3.5 py-2 text-base font-medium text-[#1C1C1E] outline-none transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/15 sm:text-[13px]"
                        />
                      </label>

                      <div>
                        <span className="mb-1 block text-[12px] font-semibold text-[#636366]">
                          Attach photo or receipt{' '}
                          <span className="font-normal text-[#8E8E93]">(optional, max 3)</span>
                        </span>
                        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-xl border border-dashed border-[#C7C7CC] bg-[#F2F2F7]/60 px-3.5 py-2 text-[13px] font-medium text-[#636366] transition hover:border-[#007AFF] hover:bg-[#007AFF]/[0.04] hover:text-[#007AFF]">
                          <span className="flex items-center gap-2 truncate">
                            <Paperclip className="h-4 w-4 shrink-0 text-[#007AFF]" />
                            <span className="truncate">
                              {files.length > 0
                                ? `${files.length} file${files.length === 1 ? '' : 's'} attached`
                                : 'Add bike/seat photo or PDF'}
                            </span>
                          </span>
                          <span className="shrink-0 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-[#007AFF] ring-1 ring-black/[0.06]">
                            Browse
                          </span>
                          <input
                            type="file"
                            multiple
                            accept="image/jpeg,image/png,image/webp,application/pdf"
                            onChange={(event) => {
                              handleFileChange(event.target.files);
                              event.target.value = '';
                            }}
                            className="sr-only"
                          />
                        </label>
                      </div>
                    </div>

                    {files.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {files.map((file, index) => (
                          <span
                            key={`${file.name}-${index}`}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E5EA] bg-[#F2F2F7] px-2.5 py-1 text-[12px] font-medium text-[#1C1C1E]"
                          >
                            <span className="max-w-[180px] truncate">{file.name}</span>
                            <button
                              type="button"
                              onClick={() => removeFile(index)}
                              aria-label={`Remove ${file.name}`}
                              className="rounded-md p-0.5 text-[#8E8E93] hover:bg-[#FF3B30]/10 hover:text-[#FF3B30]"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    <div>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <label
                          htmlFor="order-help-message-input"
                          className="text-[12px] font-semibold text-[#636366]"
                        >
                          Your message to Workshop Desk
                        </label>
                        <span className="text-[11px] font-medium text-[#8E8E93] tabular-nums">
                          {message.trim().length}/1000 (min 10 chars)
                        </span>
                      </div>
                      <textarea
                        ref={messageTextareaRef}
                        id="order-help-message-input"
                        rows={3}
                        maxLength={1000}
                        value={message}
                        onChange={(event) => setMessage(event.target.value)}
                        placeholder={`Write how we can help with Order #${safeOrder.order_number} (${resolution.topic.title})…`}
                        className="w-full resize-y rounded-2xl border border-[#E5E5EA] bg-[#F2F2F7]/70 p-3.5 text-base font-medium text-[#1C1C1E] outline-none transition placeholder:text-[#8E8E93] focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/15 sm:text-[13px]"
                      />
                    </div>

                    {(fileError || submitError) && (
                      <p
                        role="alert"
                        className="rounded-xl border border-[#FF3B30]/20 bg-[#FF3B30]/10 px-3 py-2 text-xs font-semibold text-[#FF3B30]"
                      >
                        {submitError || fileError}
                      </p>
                    )}

                    <UploadProgressBar state={attachmentUploadProgress.state} compact />

                    <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:items-center">
                      <button
                        type="submit"
                        disabled={!canSubmitInline}
                        className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-2xl bg-[#007AFF] px-4 py-2.5 text-[14px] font-semibold text-white transition-all hover:bg-[#0066D6] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        {submitting ? (
                          <>
                            <LoaderCircle className="h-4 w-4 animate-spin" />
                            <span>Sending Tracked Ticket…</span>
                          </>
                        ) : (
                          <>
                            <Send className="h-4 w-4" />
                            <span>Send Tracked Support Request</span>
                          </>
                        )}
                      </button>

                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-2xl bg-[#34C759] px-4 py-2.5 text-[14px] font-semibold text-white transition-colors hover:bg-[#2EB350] active:scale-[0.98]"
                      >
                        <MessageCircle className="h-4 w-4" />
                        <span>WhatsApp with Order Details</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </form>
                )}
              </section>
            </div>

            {/* Right Sticky Column (5 cols): Active Order Threads + Direct Workshop Concierge + Maps */}
            <aside className="min-w-0 space-y-3.5 lg:sticky lg:top-20 lg:col-span-5">
              {/* Active Support Threads for This Order */}
              {(orderTickets.length > 0 || ticketsLoading) && (
                <section
                  aria-label="Tracked support requests for this order"
                  className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#5856D6]">
                        <Ticket className="h-[18px] w-[18px]" strokeWidth={2} />
                      </span>
                      <div>
                        <h2 className="text-[12px] font-bold uppercase tracking-wider text-[#1C1C1E]">
                          Active Threads · #{safeOrder.order_number}
                        </h2>
                        <p className="text-[11px] text-[#636366]">
                          Continue an existing support conversation
                        </p>
                      </div>
                    </div>
                    {onOpenSupportRequests && (
                      <button
                        type="button"
                        onClick={onOpenSupportRequests}
                        className="text-[12px] font-semibold text-[#007AFF] hover:underline"
                      >
                        View all
                      </button>
                    )}
                  </div>

                  {ticketsLoading && orderTickets.length === 0 ? (
                    <div
                      data-testid="order-help-threads-skeleton"
                      className="mt-2.5 space-y-2"
                      aria-label="Loading active support threads"
                    >
                      {[0, 1].map((idx) => (
                        <div
                          key={idx}
                          className="flex w-full items-center justify-between gap-2.5 rounded-xl bg-[#F2F2F7] px-3 py-2.5"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center gap-1.5">
                              <div className="skeleton-shimmer h-3.5 w-14 rounded-md bg-[#E5E5EA]" />
                              <div className="skeleton-shimmer h-3 w-20 rounded-md bg-[#E5E5EA]" />
                            </div>
                            <div className="skeleton-shimmer h-3.5 w-3/4 rounded-md bg-[#E5E5EA]" />
                          </div>
                          <div className="skeleton-shimmer h-4 w-10 shrink-0 rounded-md bg-[#E5E5EA]" />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-2.5 divide-y divide-[#E5E5EA] overflow-hidden rounded-xl border border-[#E5E5EA] bg-white">
                      {orderTickets.slice(0, 3).map((ticket) => {
                        const badge = ticketStatusBadge(ticket.status);
                        return (
                          <button
                            key={ticket.id}
                            type="button"
                            onClick={() =>
                              onOpenSupportRequest
                                ? onOpenSupportRequest(ticket.id)
                                : onOpenLiveChat(safeOrder.id)
                            }
                            className="flex w-full items-center justify-between gap-2.5 px-3 py-2.5 text-left transition hover:bg-[#F2F2F7]/70"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${badge.className}`}
                                >
                                  {badge.label}
                                </span>
                                <span className="text-[11px] font-medium text-[#8E8E93]">
                                  {ticket.category}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-[13px] font-semibold text-[#1C1C1E]">
                                {ticket.subject}
                              </p>
                            </div>
                            <span className="inline-flex shrink-0 items-center gap-1 text-[12px] font-semibold text-[#007AFF]">
                              <span>Open</span>
                              <ChevronRight className="h-3.5 w-3.5 text-[#C7C7CC]" />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

              {/* Direct Workshop Channels Card */}
              <section className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <div className="border-b border-[#E5E5EA] px-4 py-3.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#007AFF]">
                    Instant Support
                  </span>
                  <h2 className="mt-0.5 text-[16px] font-bold tracking-tight text-[#1C1C1E]">
                    Contact Us Directly
                  </h2>
                  <p className="mt-0.5 text-[12px] text-[#636366]">
                    Immediate pickup, fitting, or billing assistance from our Berhampore team.
                  </p>
                </div>

                <div className="divide-y divide-[#E5E5EA]">
                  {/* 1. Live Message Studio */}
                  <div className="p-3.5">
                    <div className="flex flex-col gap-2.5 min-[420px]:flex-row min-[420px]:items-center min-[420px]:justify-between">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#5856D6]">
                          <MessageCircle className="h-[18px] w-[18px]" strokeWidth={2} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <h4 className="text-[14px] font-semibold text-[#1C1C1E]">Live Message</h4>
                          <p className="truncate text-[11.5px] text-[#636366]">
                            Tracked chat linked to #{safeOrder.order_number}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenLiveChat(safeOrder.id, {
                            category: resolution.topic.supportCategory,
                            subject,
                            message,
                          })
                        }
                        className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-xl bg-[#007AFF] px-3.5 py-1.5 text-[13px] font-semibold text-white transition hover:bg-[#0066D6] active:scale-95"
                      >
                        Start Chat
                      </button>
                    </div>
                  </div>

                  {/* 2. Call Us */}
                  <div className="p-3.5">
                    <div className="flex flex-col gap-2.5 min-[420px]:flex-row min-[420px]:items-start min-[420px]:justify-between">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#007AFF]">
                          <Phone className="h-[18px] w-[18px]" strokeWidth={2} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <h4 className="text-[14px] font-semibold text-[#1C1C1E]">Call Us</h4>
                          <p className="text-[11.5px] text-[#636366]">
                            Speak directly with our workshop counter
                          </p>
                          <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[12px] font-semibold text-[#1C1C1E] tabular-nums">
                            <a href={phoneHref} className="hover:text-[#007AFF]">
                              {WORKSHOP_INFO.phone}
                            </a>
                            <span className="text-[#C7C7CC]">·</span>
                            <a href={phoneAltHref} className="hover:text-[#007AFF]">
                              {WORKSHOP_INFO.phoneAlt}
                            </a>
                          </div>
                        </div>
                      </div>
                      <a
                        href={phoneHref}
                        className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-xl bg-[#007AFF]/10 px-3.5 py-1.5 text-[13px] font-semibold text-[#007AFF] transition-colors hover:bg-[#007AFF]/15 active:scale-95"
                      >
                        Call Now
                      </a>
                    </div>
                  </div>

                  {/* 3. WhatsApp Desk */}
                  <div className="p-3.5">
                    <div className="flex flex-col gap-2.5 min-[420px]:flex-row min-[420px]:items-center min-[420px]:justify-between">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#34C759]">
                          <MessageCircle className="h-[18px] w-[18px]" strokeWidth={2} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <h4 className="text-[14px] font-semibold text-[#1C1C1E]">WhatsApp</h4>
                          <p className="truncate text-[11.5px] text-[#636366]">
                            Share bike photos or pickup updates
                          </p>
                        </div>
                      </div>
                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-9 shrink-0 items-center justify-center gap-1 rounded-xl bg-[#34C759]/12 px-3.5 py-1.5 text-[13px] font-semibold text-[#1F7A38] transition-colors hover:bg-[#34C759]/20 active:scale-95"
                      >
                        <span>Open WhatsApp</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                </div>
              </section>

              {/* Store Working Hours & Maps Card */}
              <section className="rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <div className="flex items-start gap-3">
                  <div className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#FF9500]">
                    <Store className="h-[18px] w-[18px]" strokeWidth={2} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="text-[14px] font-semibold text-[#1C1C1E]">Store Working Hours</h4>
                    <p className="mt-0.5 text-[12px] font-semibold text-[#1C1C1E]">
                      {WORKSHOP_INFO.workingHours}
                    </p>
                    <p className="mt-0.5 text-[11.5px] leading-snug text-[#636366]">
                      {WORKSHOP_INFO.address}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  data-testid="order-help-open-store-map"
                  onClick={handleOpenStoreMap}
                  className="mt-3 flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#007AFF]/10 px-3 py-2 text-[13px] font-semibold text-[#007AFF] transition-colors hover:bg-[#007AFF]/15 active:scale-[0.99]"
                >
                  <MapPin className="h-4 w-4" />
                  <span>Open in Maps</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </section>

              {/* Helpful Tip */}
              <section className="flex items-start gap-3 rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <div className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#007AFF]">
                  <Info className="h-[18px] w-[18px]" strokeWidth={2} />
                </div>
                <div>
                  <h4 className="text-[13px] font-semibold text-[#1C1C1E]">Before contacting</h4>
                  <p className="mt-0.5 text-[11.5px] leading-snug text-[#636366]">
                    Your Order ID <strong className="text-[#1C1C1E]">#{safeOrder.order_number}</strong> is automatically attached
                    to live chats and WhatsApp messages from this page.
                  </p>
                </div>
              </section>
            </aside>
          </div>
        </div>
      )}
        </div>
      </div>
      {isInternalStoreMapOpen && (
        <StoreLocationView onClose={() => setIsInternalStoreMapOpen(false)} />
      )}
      {isInternalInvoiceOpen && order && (
        <div className="fixed inset-0 z-[95] overflow-y-auto bg-[#F2F2F7]">
          <InvoiceTemplate
            order={order}
            products={products}
            onClose={() => setIsInternalInvoiceOpen(false)}
          />
        </div>
      )}
    </motion.div>
  );
}


