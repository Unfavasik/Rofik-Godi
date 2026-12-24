import { supabase } from './supabase';
import { toCanonicalPublicStorageUrl } from './storageUrl';
import { convertImageToWebP } from './imagePipeline';
import { buildAvatarStoragePath } from './profileValidation';
import { isValidUuid, sanitizeUrl } from './security';

export async function getMyProfile(expectedUserId?: string) {
  if (!supabase) return null;
  const { data: authData, error: authError } = await supabase.auth.getSession();
  if (authError) throw authError;
  const user = authData.session?.user;
  if (!user || (expectedUserId && expectedUserId !== user.id)) return null;
  const { data, error } = await supabase.from('profiles').select('id,full_name,phone,avatar_url,vehicle_model,marketing_opt_in').eq('id', user.id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function getMyAuthEmail() {
  if (!supabase) return '';
  const { data } = await supabase.auth.getSession();
  return data.session?.user?.email || '';
}

export async function saveMyProfile(profile: { full_name: string; phone: string; avatar_url: string | null; vehicle_model: string }) {
  if (!supabase) return { data: null, error: new Error('Profile service is unavailable.'), metadataError: null };
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return { data: null, error: new Error('Sign in required.'), metadataError: null };
  const payload = {
    full_name: profile.full_name,
    phone: profile.phone,
    avatar_url: profile.avatar_url ? sanitizeUrl(profile.avatar_url, { allowRelative: false }) : null,
    vehicle_model: profile.vehicle_model,
  };
  const { data, error } = await supabase.from('profiles').upsert({ id: userData.user.id, ...payload }).select().single();
  if (error) return { data: null, error, metadataError: null };
  const { error: metadataError } = await supabase.auth.updateUser({ data: { full_name: payload.full_name, phone: payload.phone } });
  return { data, error: null, metadataError };
}

export async function uploadMyAvatar(file: File): Promise<{ data: { path: string; url: string } | null; error: Error | null }> {
  if (!supabase) return { data: null, error: new Error('Avatar storage is unavailable.') };
  if (!file.type.startsWith('image/')) return { data: null, error: new Error('Choose an image file.') };
  if (file.size === 0 || file.size > 5 * 1024 * 1024) return { data: null, error: new Error('The original image must be larger than 0 bytes and no more than 5 MB.') };
  const { data: authData } = await supabase.auth.getUser();
  const user = authData.user;
  if (!user) return { data: null, error: new Error('Sign in required.') };
  try {
    const webpFile = await convertImageToWebP(file, { squareSize: 512 });
    if (webpFile.size > 2 * 1024 * 1024) return { data: null, error: new Error('The converted avatar must be 2 MB or smaller.') };
    const path = buildAvatarStoragePath(user.id, Date.now());
    const { error } = await supabase.storage.from('avatars').upload(path, webpFile, {
      cacheControl: '3600',
      contentType: 'image/webp',
      upsert: false,
    });
    if (error) return { data: null, error };
    const { data } = supabase.storage.from('avatars').getPublicUrl(path);
    return { data: { path, url: toCanonicalPublicStorageUrl('avatars', path, data.publicUrl) }, error: null };
  } catch (error) {
    return { data: null, error: error instanceof Error ? error : new Error('Could not process this avatar image.') };
  }
}

export async function deleteMyAvatar(avatarUrl: string | null | undefined): Promise<{ error: Error | null }> {
  if (!avatarUrl) return { error: null };
  if (!supabase) return { error: new Error('Avatar storage is unavailable.') };
  const { data: authData } = await supabase.auth.getUser();
  const user = authData.user;
  if (!user) return { error: new Error('Sign in required.') };
  const marker = '/storage/v1/object/public/avatars/';
  const markerIndex = avatarUrl.indexOf(marker);
  if (markerIndex < 0) return { error: new Error('The previous avatar file could not be located.') };
  let path: string;
  try {
    path = decodeURIComponent(avatarUrl.slice(markerIndex + marker.length));
  } catch {
    return { error: new Error('The previous avatar path is invalid.') };
  }
  if (!path.startsWith(`${user.id}/`)) return { error: new Error('You can only remove your own avatar.') };
  const { error } = await supabase.storage.from('avatars').remove([path]);
  return { error };
}

export async function listMyAddresses() {
  if (!supabase) return [];
  const { data } = await supabase.from('customer_addresses').select('*').order('is_default', { ascending: false }).order('created_at', { ascending: false });
  return data || [];
}

export async function saveAddress(address: Record<string, unknown>) {
  if (!supabase) return { data: null, error: new Error('Address storage is unavailable.') };
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return { data: null, error: new Error('Sign in required') };
  const payload: Record<string, unknown> = {
    user_id: userData.user.id,
    label: typeof address.label === 'string' && address.label.trim() ? address.label.trim().slice(0, 60) : 'Home',
    recipient_name: typeof address.recipient_name === 'string' ? address.recipient_name.trim().slice(0, 120) : '',
    phone: typeof address.phone === 'string' ? address.phone.trim().slice(0, 30) : '',
    address_line: typeof address.address_line === 'string' ? address.address_line.trim().slice(0, 300) : '',
    city: typeof address.city === 'string' ? address.city.trim().slice(0, 100) : '',
    pincode: typeof address.pincode === 'string' ? address.pincode.trim().slice(0, 20) : '',
    is_default: Boolean(address.is_default),
  };
  if (typeof address.id === 'string' && isValidUuid(address.id)) {
    payload.id = address.id;
  }
  return supabase.from('customer_addresses').upsert(payload).select().single();
}

export async function listMyWishlist() {
  if (!supabase) return [];
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!userData.user) return [];
  const { data, error } = await supabase
    .from('wishlists')
    .select('product_id,created_at')
    .eq('user_id', userData.user.id)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function toggleWishlist(productId: string, saved: boolean) {
  if (!supabase) return { error: null };
  if (!isValidUuid(productId)) return { error: new Error('Invalid product reference.') };
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return { error: new Error('Sign in required') };
  if (saved) return supabase.from('wishlists').delete().eq('user_id', userData.user.id).eq('product_id', productId);
  return supabase.from('wishlists').insert({ user_id: userData.user.id, product_id: productId });
}

export async function listMyNotifications(expectedUserId?: string) {
  if (!supabase) return [];
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!userData.user || (expectedUserId && expectedUserId !== userData.user.id)) return [];
  // Server-side RLS (notifications_own_read_active) already filters expired rows
  // using database now(), avoiding false filtering when a device clock is skewed.
  const { data, error } = await supabase
    .from('notifications')
    .select('id,kind,title,body,action_url,image_url,read_at,created_at,expires_at')
    .eq('user_id', userData.user.id)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return data || [];
}

export async function markNotificationRead(id: string, expectedUserId?: string) {
  if (!supabase) return { error: new Error('Service configuration unavailable. Please try again.') };
  if (!isValidUuid(id)) return { error: new Error('Invalid notification reference.') };
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user || (expectedUserId && expectedUserId !== userData.user.id)) return { error: new Error('Sign in required') };
  return supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id).eq('user_id', userData.user.id);
}

export async function markNotificationsRead(ids: string[], expectedUserId?: string) {
  if (!supabase) return { error: new Error('Service configuration unavailable. Please try again.') };
  const validIds = [...new Set(ids.filter((id) => isValidUuid(id)))];
  if (!validIds.length) return { error: new Error('Invalid notification reference.') };
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user || (expectedUserId && expectedUserId !== userData.user.id)) return { error: new Error('Sign in required') };
  return supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .in('id', validIds)
    .eq('user_id', userData.user.id)
    .is('read_at', null);
}

export async function markAllNotificationsRead(expectedUserId?: string) {
  if (!supabase) return { error: new Error('Service configuration unavailable. Please try again.') };
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user || (expectedUserId && expectedUserId !== userData.user.id)) return { error: new Error('Sign in required') };
  return supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', userData.user.id)
    .is('read_at', null);
}

export async function deleteMyNotification(id: string, expectedUserId?: string) {
  if (!supabase) return { error: new Error('Service configuration unavailable. Please try again.') };
  if (!isValidUuid(id)) return { error: new Error('Invalid notification reference.') };
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user || (expectedUserId && expectedUserId !== userData.user.id)) return { error: new Error('Sign in required') };
  return supabase.from('notifications').delete().eq('id', id).eq('user_id', userData.user.id);
}

export async function deleteMyNotifications(ids: string[], expectedUserId?: string) {
  if (!supabase) return { error: new Error('Service configuration unavailable. Please try again.') };
  const validIds = [...new Set(ids.filter((id) => isValidUuid(id)))];
  if (!validIds.length) return { error: new Error('Invalid notification reference.') };
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user || (expectedUserId && expectedUserId !== userData.user.id)) return { error: new Error('Sign in required') };
  return supabase.from('notifications').delete().in('id', validIds).eq('user_id', userData.user.id);
}

export async function listMyOrders() {
  if (!supabase) return [];
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!userData.user) return [];
  const { data, error } = await supabase.from('orders').select('id,order_number,status,total,created_at,order_items(product_name,quantity,unit_price)').eq('user_id', userData.user.id).order('created_at', { ascending: false }).limit(50);
  if (error) throw error;
  return data || [];
}

export async function findActiveCoupon(code: string) {
  // Coupon rules are enforced server-side via validate_coupon and order creation RPCs.
  void code;
  return null;
}


export type SupportRequestCategory =
  | 'Order issue'
  | 'Product question'
  | 'Payment'
  | 'Pickup / installation'
  | 'Other';

export async function createCustomerSupportRequest(input: {
  category: SupportRequestCategory;
  subject: string;
  message: string;
}): Promise<{ id: string | null; error: Error | null }> {
  if (!supabase) return { id: null, error: new Error('Support service is unavailable.') };
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError) return { id: null, error: authError };
  if (!userData.user) return { id: null, error: new Error('Sign in to submit a support request.') };
  const { data, error } = await supabase.rpc('create_customer_support_request', {
    p_category: input.category,
    p_subject: input.subject.trim(),
    p_message: input.message.trim(),
  });
  if (error) return { id: null, error };
  return { id: data ? String(data) : null, error: null };
}
