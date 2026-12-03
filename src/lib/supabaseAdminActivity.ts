import { supabase } from './supabase';
import { loadAdminCustomers, type AdminCustomer } from './supabaseAdmin';
import {
  buildAdminSupportThreads,
  type AdminSupportThread,
  type RawAdminSupportRequest,
  type RawSupportMessageSnippet,
  type RawSupportProfile,
} from './adminSupportInbox';

export type ActivityEntityType = 'order' | 'review' | 'customer' | 'support_request' | 'product' | 'coupon' | 'campaign';
export type SupportRequestStatus = 'open' | 'in_progress' | 'resolved';
export type AdminActivityCursor = { createdAt: string; id: string };
export type ActivityFeedSource = 'all' | 'customer' | 'admin';

export type AdminActivityEvent = {
  id: string;
  event_type: string;
  entity_type: ActivityEntityType;
  entity_id: string;
  actor_user_id: string | null;
  subject_user_id: string | null;
  actor_is_admin: boolean;
  actor_name: string;
  actor_email: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  title: string;
  body: string;
  details: Record<string, unknown>;
  created_at: string;
  read_at: string | null;
};

const toError = (error: { message?: string } | null | undefined) =>
  error ? new Error(error.message || 'Activity request failed.') : null;

const toEvent = (value: unknown): AdminActivityEvent => {
  const row = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const details =
    row.details && typeof row.details === 'object' ? (row.details as Record<string, unknown>) : {};
  return {
    id: String(row.id || ''),
    event_type: String(row.event_type || ''),
    entity_type: String(row.entity_type || 'order') as ActivityEntityType,
    entity_id: String(row.entity_id || ''),
    actor_user_id: row.actor_user_id ? String(row.actor_user_id) : null,
    subject_user_id: row.subject_user_id ? String(row.subject_user_id) : null,
    actor_is_admin: row.actor_is_admin === true,
    actor_name: String(row.actor_name || 'System'),
    actor_email: String(row.actor_email || ''),
    customer_name: String(row.customer_name || 'Customer'),
    customer_email: String(row.customer_email || ''),
    customer_phone: String(row.customer_phone || ''),
    title: String(row.title || 'Activity'),
    body: String(row.body || ''),
    details,
    created_at: String(row.created_at || ''),
    read_at: row.read_at ? String(row.read_at) : null,
  };
};

export async function loadAdminActivityEvents(
  limit = 200,
  before?: AdminActivityCursor,
  source: ActivityFeedSource = 'all',
): Promise<{
  data: AdminActivityEvent[];
  error: Error | null;
}> {
  if (!supabase) return { data: [], error: new Error('Supabase is not configured.') };
  const { data, error } = await supabase.rpc('admin_list_activity_feed', {
    p_limit: limit,
    p_before_created_at: before?.createdAt ?? null,
    p_before_id: before?.id ?? null,
    p_source: source,
  });
  if (error) return { data: [], error: toError(error) };
  return { data: Array.isArray(data) ? data.map(toEvent) : [], error: null };
}

export async function loadAdminActivityUnreadCount(): Promise<{
  count: number;
  error: Error | null;
}> {
  if (!supabase) return { count: 0, error: new Error('Supabase is not configured.') };
  const { data, error } = await supabase.rpc('admin_unread_activity_count');
  if (error) return { count: 0, error: toError(error) };
  return { count: Number(data || 0), error: null };
}

export async function markAdminActivityRead(id: string): Promise<{ error: Error | null }> {
  if (!supabase) return { error: new Error('Supabase is not configured.') };
  const { error } = await supabase.rpc('admin_mark_activity_read', { p_event_id: id });
  return { error: toError(error) };
}

export async function markAllAdminActivityRead(source: ActivityFeedSource = 'all'): Promise<{
  count: number;
  error: Error | null;
}> {
  if (!supabase) return { count: 0, error: new Error('Supabase is not configured.') };
  const { data, error } = await supabase.rpc('admin_mark_all_activity_read', { p_source: source });
  if (error) return { count: 0, error: toError(error) };
  return { count: Number(data || 0), error: null };
}

export async function updateAdminSupportRequestStatus(
  requestId: string,
  status: SupportRequestStatus,
): Promise<{ error: Error | null }> {
  if (!supabase) return { error: new Error('Supabase is not configured.') };
  const { error } = await supabase.rpc('admin_update_customer_support_status', {
    p_request_id: requestId,
    p_status: status,
  });
  return { error: toError(error) };
}

export async function loadAdminSupportInbox(options?: {
  customersHint?: AdminCustomer[];
  orderNumbersHint?: Record<string, string>;
}): Promise<{
  data: AdminSupportThread[];
  error: Error | null;
}> {
  if (!supabase) return { data: [], error: new Error('Supabase is not configured.') };

  const [requestsResult, activityResult, customersResult] = await Promise.all([
    supabase
      .from('customer_support_requests')
      .select(
        'id,user_id,category,subject,message,status,created_at,updated_at,last_message_at,related_order_id,attachment_count',
      )
      .order('last_message_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(250),
    loadAdminActivityEvents(200, undefined, 'customer'),
    options?.customersHint?.length
      ? Promise.resolve({ data: options.customersHint, error: null })
      : loadAdminCustomers(),
  ]);

  if (requestsResult.error && activityResult.error) {
    return {
      data: [],
      error: toError(requestsResult.error) || activityResult.error,
    };
  }

  const requests = (requestsResult.data || []) as RawAdminSupportRequest[];
  const activityEvents = activityResult.error ? [] : activityResult.data;
  const customers = customersResult.error ? options?.customersHint || [] : customersResult.data;

  const userIds = [
    ...new Set([
      ...requests.map((row) => row.user_id).filter(Boolean),
      ...activityEvents
        .filter((event) => event.entity_type === 'support_request')
        .map((event) => event.subject_user_id || event.actor_user_id || '')
        .filter(Boolean),
    ]),
  ];
  const requestIds = [
    ...new Set([
      ...requests.map((row) => row.id).filter(Boolean),
      ...activityEvents
        .filter((event) => event.entity_type === 'support_request')
        .map((event) => event.entity_id)
        .filter(Boolean),
    ]),
  ];
  const orderNumbersById: Record<string, string> = { ...(options?.orderNumbersHint || {}) };
  const missingOrderIds = [
    ...new Set(
      requests
        .map((row) => row.related_order_id)
        .filter((id): id is string => Boolean(id && !orderNumbersById[id])),
    ),
  ];

  const [profilesResult, messagesResult, ordersResult] = await Promise.all([
    userIds.length
      ? supabase
          .from('profiles')
          .select('id,full_name,phone,avatar_url')
          .in('id', userIds)
      : Promise.resolve({ data: [], error: null }),
    requestIds.length
      ? supabase
          .from('customer_support_messages')
          .select('id,request_id,sender_role,message,attachments,created_at')
          .in('request_id', requestIds)
          .order('created_at', { ascending: false })
          .limit(Math.min(Math.max(requestIds.length * 4, 80), 600))
      : Promise.resolve({ data: [], error: null }),
    missingOrderIds.length
      ? supabase
          .from('orders')
          .select('id,order_number')
          .in('id', missingOrderIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (!ordersResult.error && Array.isArray(ordersResult.data)) {
    for (const order of ordersResult.data) {
      if (order?.id && order?.order_number) {
        orderNumbersById[String(order.id)] = String(order.order_number);
      }
    }
  }

  const threads = buildAdminSupportThreads({
    requests,
    profiles: (profilesResult.error ? [] : profilesResult.data || []) as RawSupportProfile[],
    customers,
    messages: (messagesResult.error ? [] : messagesResult.data || []) as RawSupportMessageSnippet[],
    activityEvents,
    orderNumbersById,
  });

  return { data: threads, error: null };
}
