import { supabase } from './supabase';
import { deleteProductImageIfUnreferenced } from './supabaseBanners';

export type AdminCustomer = {
  id: string;
  name: string;
  email: string;
  phone: string;
  orderCount: number;
  totalSpent: number;
  lastOrder: string | null;
  createdAt: string;
  status: string;
  avatarUrl: string | null;
};

export type AdminNotification = {
  id: string;
  campaign_id: string | null;
  kind: string;
  title: string;
  body: string;
  action_url: string | null;
  image_url: string | null;
  read_at: string | null;
  created_at: string;
};

export type AdminNotificationPayload = {
  title: string;
  body: string;
  kind: string;
  actionUrl: string | null;
  imageUrl: string | null;
  userIds: string[] | null;
};

export type AdminNotificationCampaign = {
  campaign_id: string;
  kind: string;
  title: string;
  body: string;
  action_url: string | null;
  image_url: string | null;
  created_at: string;
  recipient_count: number;
};

export async function sendAdminNotification(payload: AdminNotificationPayload) {
  if (!supabase) return { count: 0, error: new Error('Supabase is not configured') };
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user)
    return { count: 0, error: userError || new Error('Administrator sign-in required') };
  const { data, error } = await supabase.rpc('admin_send_notification', {
    p_title: payload.title,
    p_body: payload.body,
    p_kind: payload.kind,
    p_action_url: payload.actionUrl,
    p_image_url: payload.imageUrl,
    p_user_ids: payload.userIds,
  });
  return { count: Number(data || 0), error };
}

export async function loadAdminNotificationCampaigns(): Promise<{
  data: AdminNotificationCampaign[];
  error: Error | null;
}> {
  if (!supabase) return { data: [], error: new Error('Supabase is not configured') };
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user)
    return { data: [], error: userError || new Error('Administrator sign-in required') };
  const { data, error } = await supabase.rpc('admin_list_notification_campaigns');
  return {
    data: (data || []).map((row: Record<string, unknown>) => ({
      campaign_id: String(row.campaign_id),
      kind: String(row.kind || 'announcement'),
      title: String(row.title || ''),
      body: String(row.body || ''),
      action_url: row.action_url ? String(row.action_url) : null,
      image_url: row.image_url ? String(row.image_url) : null,
      created_at: String(row.created_at),
      recipient_count: Number(row.recipient_count || 0),
    })),
    error,
  };
}

export async function deleteAdminNotificationCampaign(campaignId: string, imageUrl?: string | null) {
  if (!supabase) return { count: 0, error: new Error('Supabase is not configured') };
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user)
    return { count: 0, error: userError || new Error('Administrator sign-in required') };
  const { data, error } = await supabase.rpc('admin_delete_notification_campaign', {
    p_campaign_id: campaignId,
  });
  if (error) return { count: Number(data || 0), error };
  if (!imageUrl) return { count: Number(data || 0), error: null };
  const storageResult = imageUrl
    ? await deleteProductImageIfUnreferenced(imageUrl)
    : { error: null };
  return { count: Number(data || 0), error: null, storageError: storageResult.error };
}

export async function loadAdminCustomers(): Promise<{
  data: AdminCustomer[];
  error: Error | null;
}> {
  if (!supabase) return { data: [], error: new Error('Supabase is not configured') };
  const { data, error } = await supabase.rpc('admin_customer_summary');
  if (error) return { data: [], error };
  const rows: AdminCustomer[] = (data || []).map((row: Record<string, unknown>) => ({
    id: String(row.id),
    name: String(row.name || 'Customer'),
    email: String(row.email || ''),
    phone: String(row.phone || ''),
    orderCount: Number(row.order_count || 0),
    totalSpent: Number(row.total_spent || 0),
    lastOrder: row.last_order ? String(row.last_order) : null,
    createdAt: String(row.created_at),
    status: String(row.status || 'New'),
    avatarUrl: null,
  }));
  const ids = rows.map((row) => row.id);
  if (ids.length) {
    const { data: profiles } = await supabase
      .from('profiles')
      .select('id,avatar_url')
      .in('id', ids);
    const avatarById = new Map<string, string>(
      (profiles || []).map((profile: Record<string, unknown>) => [
        String(profile.id),
        typeof profile.avatar_url === 'string' ? profile.avatar_url.trim() : '',
      ]),
    );
    for (const row of rows) row.avatarUrl = avatarById.get(row.id) || null;
  }
  return { data: rows, error: null };
}

export async function loadAdminCustomerAvatar(customerId: string): Promise<{
  data: string | null;
  error: Error | null;
}> {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured') };
  const { data, error } = await supabase
    .from('profiles')
    .select('avatar_url')
    .eq('id', customerId)
    .maybeSingle();
  if (error) return { data: null, error };
  const avatarUrl = typeof data?.avatar_url === 'string' ? data.avatar_url.trim() : '';
  return { data: avatarUrl || null, error: null };
}

export async function loadAdminNotifications(): Promise<{
  data: AdminNotification[];
  error: Error | null;
}> {
  if (!supabase) return { data: [], error: new Error('Supabase is not configured') };
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user)
    return { data: [], error: userError || new Error('Administrator sign-in required') };
  const { data, error } = await supabase
    .from('notifications')
    .select('id,campaign_id,kind,title,body,action_url,image_url,read_at,created_at')
    .eq('user_id', userData.user.id)
    .order('created_at', { ascending: false })
    .limit(50);
  return { data: (data || []) as AdminNotification[], error };
}

export async function markAdminNotificationRead(id: string) {
  if (!supabase) return { error: new Error('Supabase is not configured') };
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return { error: new Error('Administrator sign-in required') };
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', userData.user.id);
  return { error };
}

export async function markAllAdminNotificationsRead() {
  if (!supabase) return { error: new Error('Supabase is not configured') };
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return { error: new Error('Administrator sign-in required') };
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', userData.user.id)
    .is('read_at', null);
  return { error };
}

export async function loadAdminSettings() {
  if (!supabase) return { data: {}, error: new Error('Supabase is not configured') };
  const { data, error } = await supabase
    .from('app_settings')
    .select('value')
    .eq('key', 'admin_settings')
    .maybeSingle();
  return { data: (data?.value || {}) as Record<string, boolean>, error };
}

export async function saveAdminSettings(value: Record<string, boolean>) {
  if (!supabase) return { error: new Error('Supabase is not configured') };
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return { error: new Error('Administrator sign-in required') };
  const { error } = await supabase.from('app_settings').upsert({
    key: 'admin_settings',
    value,
    updated_by: userData.user.id,
    updated_at: new Date().toISOString(),
  });
  return { error };
}

export async function loadDashboardMetrics() {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured') };
  const { data, error } = await supabase.rpc('admin_dashboard_metrics');
  return {
    data: data as {
      total_orders: number;
      pending_orders: number;
      completed_orders: number;
      cancelled_orders: number;
      total_revenue: number;
      verified_payments: number;
      total_customers: number;
      total_products: number;
    } | null,
    error,
  };
}

export async function loadAdminJsonSetting<T>(key: string, fallback: T) {
  if (!supabase) return { data: fallback, error: new Error('Supabase is not configured') };
  const { data, error } = await supabase
    .from('app_settings')
    .select('value')
    .eq('key', key)
    .maybeSingle();
  if (error) return { data: fallback, error };
  return { data: (data?.value as T | undefined) ?? fallback, error: null };
}

export async function saveAdminJsonSetting<T>(key: string, value: T) {
  if (!supabase) return { error: new Error('Supabase is not configured') };
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user)
    return { error: userError || new Error('Administrator sign-in required') };
  const { error } = await supabase.from('app_settings').upsert({
    key,
    value: value as never,
    updated_by: userData.user.id,
    updated_at: new Date().toISOString(),
  });
  return { error };
}

export async function addAdminCustomerNoteAndNotify(input: {
  customerId: string;
  noteId: string;
  category: string;
  content: string;
}) {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured') };
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    return {
      data: null,
      error: userError || new Error('Administrator sign-in required'),
    };
  }
  const { data, error } = await supabase.rpc('admin_add_customer_note_and_notify', {
    p_customer_id: input.customerId,
    p_note_id: input.noteId,
    p_category: input.category,
    p_content: input.content,
  });
  return { data, error };
}
