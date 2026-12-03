import type { AdminCustomer } from './supabaseAdmin';
import type { AdminActivityEvent, SupportRequestStatus } from './supabaseAdminActivity';

export type AdminSupportFilter = 'all' | 'unread' | 'open' | 'in_progress' | 'resolved';

export type RawAdminSupportRequest = {
  id: string;
  user_id: string;
  category: string;
  subject: string;
  message: string;
  status: string;
  created_at: string;
  updated_at: string;
  last_message_at: string;
  related_order_id: string | null;
  attachment_count: number;
};

export type RawSupportProfile = {
  id: string;
  full_name: string | null;
  phone: string | null;
  avatar_url: string | null;
};

export type RawSupportMessageSnippet = {
  id: string;
  request_id: string;
  sender_role: 'customer' | 'admin';
  message: string | null;
  attachments: Array<{ name?: string; mime_type?: string }> | null;
  created_at: string;
};

export type AdminSupportThread = {
  id: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  avatarUrl: string | null;
  initials: string;
  avatarToneClass: string;
  category: string;
  subject: string;
  initialMessage: string;
  status: SupportRequestStatus;
  orderNumber: string | null;
  relatedOrderId: string | null;
  attachmentCount: number;
  lastMessageText: string;
  lastMessageSenderRole: 'customer' | 'admin';
  lastMessageHasAttachment: boolean;
  lastMessageAt: string;
  createdAt: string;
  unreadCount: number;
  unreadEventIds: string[];
};

const AVATAR_TONES = [
  'bg-[#007AFF] text-white',
  'bg-[#34C759] text-white',
  'bg-[#5856D6] text-white',
  'bg-[#FF9500] text-white',
  'bg-[#30B0C7] text-white',
  'bg-[#FF2D55] text-white',
  'bg-[#AF52DE] text-white',
  'bg-[#0A84FF] text-white',
];

export function normalizeSupportStatus(value: unknown): SupportRequestStatus {
  if (value === 'resolved') return 'resolved';
  if (value === 'in_progress') return 'in_progress';
  return 'open';
}

export function getSupportStatusLabel(status: SupportRequestStatus): string {
  if (status === 'in_progress') return 'In progress';
  if (status === 'resolved') return 'Resolved';
  return 'Open';
}

export function getCustomerInitials(name: string, email = ''): string {
  const cleanName = name.trim();
  if (cleanName && cleanName.toLowerCase() !== 'customer') {
    const parts = cleanName.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
    }
    if (parts[0]?.length >= 2) {
      return parts[0].slice(0, 2).toUpperCase();
    }
    if (parts[0]?.length === 1) {
      return parts[0].toUpperCase();
    }
  }
  const emailPrefix = email.trim().split('@')[0]?.replace(/[^a-zA-Z0-9]/g, '') || '';
  if (emailPrefix.length >= 2) return emailPrefix.slice(0, 2).toUpperCase();
  if (emailPrefix.length === 1) return emailPrefix.toUpperCase();
  return 'RG';
}

export function getAvatarToneClass(seed: string): string {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

export function formatMessagePreview(
  message: string | null | undefined,
  attachments?: Array<{ name?: string; mime_type?: string }> | null,
): { text: string; hasAttachment: boolean } {
  const trimmed = (message || '').replace(/\s+/g, ' ').trim();
  const list = Array.isArray(attachments) ? attachments : [];
  const hasAttachment = list.length > 0;
  if (trimmed) return { text: trimmed, hasAttachment };
  if (hasAttachment) {
    const firstMime = String(list[0]?.mime_type || '').toLowerCase();
    if (firstMime.startsWith('image/')) {
      return { text: list.length > 1 ? `${list.length} photos` : 'Photo', hasAttachment: true };
    }
    return {
      text: list.length > 1 ? `${list.length} attachments` : list[0]?.name || 'Document',
      hasAttachment: true,
    };
  }
  return { text: 'Support conversation', hasAttachment: false };
}

export function formatWhatsAppListTime(isoValue: string, now: Date = new Date()): string {
  const date = new Date(isoValue);
  if (Number.isNaN(date.getTime())) return '';

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfDate) / 86_400_000);

  if (diffDays === 0) {
    return new Intl.DateTimeFormat('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  }
  if (diffDays === 1) return 'Yesterday';
  if (diffDays > 1 && diffDays < 7) {
    return new Intl.DateTimeFormat('en-IN', { weekday: 'short' }).format(date);
  }
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
  }).format(date);
}

export function buildAdminSupportThreads(input: {
  requests: RawAdminSupportRequest[];
  profiles: RawSupportProfile[];
  customers: AdminCustomer[];
  messages: RawSupportMessageSnippet[];
  activityEvents: AdminActivityEvent[];
  orderNumbersById: Record<string, string>;
}): AdminSupportThread[] {
  const profileByUserId = new Map<string, RawSupportProfile>();
  for (const profile of input.profiles) {
    if (profile.id) profileByUserId.set(profile.id, profile);
  }

  const customerByUserId = new Map<string, AdminCustomer>();
  for (const customer of input.customers) {
    if (customer.id) customerByUserId.set(customer.id, customer);
  }

  const latestMessageByRequestId = new Map<string, RawSupportMessageSnippet>();
  for (const msg of input.messages) {
    const existing = latestMessageByRequestId.get(msg.request_id);
    if (
      !existing ||
      msg.created_at.localeCompare(existing.created_at) > 0 ||
      (msg.created_at === existing.created_at && msg.id.localeCompare(existing.id) > 0)
    ) {
      latestMessageByRequestId.set(msg.request_id, msg);
    }
  }

  const unreadEventsByRequestId = new Map<string, string[]>();
  const eventCustomerFallbackByRequestId = new Map<
    string,
    { name: string; email: string; phone: string }
  >();
  const syntheticRequestsFromEvents = new Map<string, RawAdminSupportRequest>();

  for (const event of input.activityEvents) {
    if (event.entity_type !== 'support_request' || !event.entity_id) continue;
    if (!event.read_at) {
      const list = unreadEventsByRequestId.get(event.entity_id) ?? [];
      list.push(event.id);
      unreadEventsByRequestId.set(event.entity_id, list);
    }
    const existingFallback = eventCustomerFallbackByRequestId.get(event.entity_id);
    const candidateName = event.customer_name && event.customer_name !== 'Customer' ? event.customer_name : '';
    const candidateEmail = event.customer_email || (!event.actor_is_admin ? event.actor_email : '');
    const candidatePhone = event.customer_phone || '';
    eventCustomerFallbackByRequestId.set(event.entity_id, {
      name: existingFallback?.name || candidateName,
      email: existingFallback?.email || candidateEmail,
      phone: existingFallback?.phone || candidatePhone,
    });

    if (!syntheticRequestsFromEvents.has(event.entity_id)) {
      const details = event.details || {};
      syntheticRequestsFromEvents.set(event.entity_id, {
        id: event.entity_id,
        user_id: event.subject_user_id || event.actor_user_id || '',
        category: String(details.category || 'Support'),
        subject: String(details.subject || event.title || 'Support request'),
        message: String(details.message || event.body || ''),
        status: normalizeSupportStatus(details.status),
        created_at: event.created_at,
        updated_at: event.created_at,
        last_message_at: event.created_at,
        related_order_id: null,
        attachment_count: Number(details.attachment_count || 0),
      });
    }
  }

  const requestById = new Map<string, RawAdminSupportRequest>();
  for (const req of input.requests) {
    if (req.id) requestById.set(req.id, req);
  }
  for (const [id, fallbackReq] of syntheticRequestsFromEvents.entries()) {
    if (!requestById.has(id)) {
      requestById.set(id, fallbackReq);
    }
  }

  const threads: AdminSupportThread[] = [];
  for (const req of requestById.values()) {
    const profile = profileByUserId.get(req.user_id);
    const customer = customerByUserId.get(req.user_id);
    const eventFallback = eventCustomerFallbackByRequestId.get(req.id);
    const latestMsg = latestMessageByRequestId.get(req.id);

    const customerName =
      profile?.full_name?.trim() ||
      (customer?.name && customer.name !== 'Customer' ? customer.name.trim() : '') ||
      eventFallback?.name?.trim() ||
      customer?.email?.split('@')[0] ||
      eventFallback?.email?.split('@')[0] ||
      'Customer';

    const customerEmail =
      customer?.email?.trim() || eventFallback?.email?.trim() || '';

    const customerPhone =
      profile?.phone?.trim() ||
      customer?.phone?.trim() ||
      eventFallback?.phone?.trim() ||
      '';

    const avatarUrl = profile?.avatar_url?.trim() || null;
    const preview = latestMsg
      ? formatMessagePreview(latestMsg.message, latestMsg.attachments)
      : formatMessagePreview(req.message, null);

    const lastMessageAt =
      latestMsg && latestMsg.created_at.localeCompare(req.last_message_at || '') > 0
        ? latestMsg.created_at
        : req.last_message_at || req.updated_at || req.created_at;

    const unreadEventIds = unreadEventsByRequestId.get(req.id) ?? [];

    threads.push({
      id: req.id,
      userId: req.user_id,
      customerName,
      customerEmail,
      customerPhone,
      avatarUrl,
      initials: getCustomerInitials(customerName, customerEmail),
      avatarToneClass: getAvatarToneClass(req.user_id || customerEmail || customerName || req.id),
      category: req.category || 'Support',
      subject: req.subject || 'Support request',
      initialMessage: req.message || '',
      status: normalizeSupportStatus(req.status),
      orderNumber: req.related_order_id ? input.orderNumbersById[req.related_order_id] || null : null,
      relatedOrderId: req.related_order_id,
      attachmentCount: Number(req.attachment_count || 0),
      lastMessageText: preview.text,
      lastMessageSenderRole: latestMsg?.sender_role ?? 'customer',
      lastMessageHasAttachment: preview.hasAttachment,
      lastMessageAt,
      createdAt: req.created_at,
      unreadCount: unreadEventIds.length,
      unreadEventIds,
    });
  }

  return threads.sort(
    (left, right) =>
      right.lastMessageAt.localeCompare(left.lastMessageAt) || right.id.localeCompare(left.id),
  );
}

export function getAdminSupportCounts(
  threads: AdminSupportThread[],
): Record<AdminSupportFilter, number> {
  const counts: Record<AdminSupportFilter, number> = {
    all: threads.length,
    unread: 0,
    open: 0,
    in_progress: 0,
    resolved: 0,
  };
  for (const thread of threads) {
    if (thread.unreadCount > 0) counts.unread += 1;
    counts[thread.status] += 1;
  }
  return counts;
}

export function filterAdminSupportThreads(
  threads: AdminSupportThread[],
  options: { filter: AdminSupportFilter; query: string },
): AdminSupportThread[] {
  const normalizedQuery = options.query.trim().toLowerCase();
  return threads.filter((thread) => {
    if (options.filter === 'unread' && thread.unreadCount === 0) return false;
    if (
      options.filter !== 'all' &&
      options.filter !== 'unread' &&
      thread.status !== options.filter
    ) {
      return false;
    }
    if (!normalizedQuery) return true;
    const haystack = [
      thread.customerName,
      thread.customerEmail,
      thread.customerPhone,
      thread.subject,
      thread.category,
      thread.lastMessageText,
      thread.orderNumber || '',
      thread.id,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  });
}
