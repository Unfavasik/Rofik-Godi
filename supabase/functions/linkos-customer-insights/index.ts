import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const DEFAULT_ALLOWED_ORIGINS = [
  'https://rofikgodicenter.pages.dev',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
];

function cors(origin: string | null) {
  const configured = (Deno.env.get('ALLOWED_WEB_ORIGINS') || '')
    .split(',').map((item) => item.trim()).filter(Boolean);
  const allowed = new Set([...DEFAULT_ALLOWED_ORIGINS, ...configured]);
  return {
    ...(origin && allowed.has(origin) ? { 'Access-Control-Allow-Origin': origin } : {}),
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
    Vary: 'Origin',
  };
}

function response(body: Record<string, unknown>, status: number, origin: string | null) {
  return new Response(JSON.stringify(body), { status, headers: cors(origin) });
}

function cleanEmail(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase().slice(0, 320) : '';
}

Deno.serve(async (request) => {
  const origin = request.headers.get('origin');
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors(origin) });
  if (request.method !== 'POST') return response({ error: 'Method not allowed' }, 405, origin);

  const localUrl = Deno.env.get('SUPABASE_URL');
  const localAnonKey = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY');
  const linkosUrl = Deno.env.get('LINKOS_SUPABASE_URL');
  const linkosServiceKey = Deno.env.get('LINKOS_SUPABASE_SERVICE_ROLE_KEY');
  const authorization = request.headers.get('authorization');
  if (!localUrl || !localAnonKey || !linkosUrl || !linkosServiceKey) {
    return response({ error: 'LinkOS customer insights are not configured.' }, 503, origin);
  }
  if (!authorization?.toLowerCase().startsWith('bearer ')) {
    return response({ error: 'Administrator sign-in required.' }, 401, origin);
  }

  const userClient = createClient(localUrl, localAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authorization } },
  });
  const { data: authData, error: authError } = await userClient.auth.getUser();
  if (authError || !authData.user) return response({ error: 'Please sign in again.' }, 401, origin);

  const { data: isAdmin, error: adminError } = await userClient.rpc('is_admin');
  if (adminError || isAdmin !== true) return response({ error: 'Admin access is required.' }, 403, origin);

  let payload: Record<string, unknown>;
  try {
    payload = await request.json();
  } catch {
    return response({ error: 'Invalid request body.' }, 400, origin);
  }
  const email = cleanEmail(payload.email);
  if (!email) return response({ error: 'A customer email is required.' }, 400, origin);

  const linkos = createClient(linkosUrl, linkosServiceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: account, error: accountError } = await linkos
    .from('user_profiles')
    .select('user_id, username, email, display_name, avatar_url, phone, role, created_at, updated_at')
    .ilike('email', email)
    .limit(1)
    .maybeSingle();
  if (accountError) return response({ error: 'Could not load LinkOS account.' }, 502, origin);
  if (!account) return response({ data: null }, 200, origin);

  const [{ data: websites, error: websitesError }, { data: profile, error: profileError }] = await Promise.all([
    linkos.from('websites')
      .select('id, name, slug, status, template_id, created_at, updated_at')
      .eq('owner_id', account.user_id)
      .order('updated_at', { ascending: false })
      .limit(100),
    linkos.from('profiles')
      .select('business_name, username, phone, email, theme_mode, plan, is_published, updated_at')
      .eq('user_id', account.user_id)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (websitesError || profileError) return response({ error: 'Could not load LinkOS website details.' }, 502, origin);

  const websiteIds = (websites || []).map((site) => String(site.id));
  let analytics: Array<{ profile_id: string; event_type: string; created_at: string }> = [];
  if (websiteIds.length) {
    const { data, error } = await linkos
      .from('analytics_events')
      .select('profile_id, event_type, created_at')
      .in('profile_id', websiteIds)
      .limit(10000);
    if (error) return response({ error: 'Could not load LinkOS analytics.' }, 502, origin);
    analytics = (data || []) as typeof analytics;
  }

  const viewEvents = analytics.filter((event) => event.event_type === 'page_view');
  const websiteRows = (websites || []).map((site) => ({
    id: String(site.id),
    name: String(site.name || 'My Website'),
    slug: String(site.slug || ''),
    status: site.status === 'live' ? 'live' : 'draft',
    templateId: String(site.template_id || ''),
    views: viewEvents.filter((event) => event.profile_id === String(site.id)).length,
    createdAt: String(site.created_at || ''),
    updatedAt: String(site.updated_at || ''),
  }));

  return response({
    data: {
      account: {
        userId: String(account.user_id),
        username: account.username || profile?.username || null,
        email: account.email || email,
        displayName: account.display_name || null,
        avatarUrl: account.avatar_url || null,
        phone: account.phone || profile?.phone || null,
        role: account.role || 'user',
        createdAt: account.created_at || null,
        updatedAt: account.updated_at || null,
      },
      profile: profile ? {
        businessName: profile.business_name || null,
        username: profile.username || null,
        themeMode: profile.theme_mode === 'dark' ? 'dark' : 'light',
        plan: profile.plan || 'free',
        isPublished: Boolean(profile.is_published),
        updatedAt: profile.updated_at || null,
      } : null,
      websites: websiteRows,
      websiteCount: websiteRows.length,
      liveWebsiteCount: websiteRows.filter((site) => site.status === 'live').length,
      draftWebsiteCount: websiteRows.filter((site) => site.status === 'draft').length,
      totalViews: viewEvents.length,
      totalAnalyticsEvents: analytics.length,
      lastActivityAt: [...analytics].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0]?.created_at || null,
    },
  }, 200, origin);
});
