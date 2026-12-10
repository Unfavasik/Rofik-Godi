import { supabase } from './supabase';

export type LinkOsWebsiteInsight = {
  id: string;
  name: string;
  slug: string;
  status: 'live' | 'draft';
  templateId: string;
  views: number;
  createdAt: string;
  updatedAt: string;
};

export type LinkOsCustomerInsights = {
  account: {
    userId: string;
    username: string | null;
    email: string;
    displayName: string | null;
    avatarUrl: string | null;
    phone: string | null;
    role: string;
    createdAt: string | null;
    updatedAt: string | null;
  };
  profile: {
    businessName: string | null;
    username: string | null;
    themeMode: 'light' | 'dark';
    plan: string;
    isPublished: boolean;
    updatedAt: string | null;
  } | null;
  websites: LinkOsWebsiteInsight[];
  websiteCount: number;
  liveWebsiteCount: number;
  draftWebsiteCount: number;
  totalViews: number;
  totalAnalyticsEvents: number;
  lastActivityAt: string | null;
};

export async function loadLinkOsCustomerInsights(email: string): Promise<{
  data: LinkOsCustomerInsights | null;
  error: Error | null;
}> {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured') };
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return { data: null, error: null };
  const { data, error } = await supabase.functions.invoke('linkos-customer-insights', {
    body: { email: cleanEmail },
  });
  if (error) return { data: null, error };
  if (data?.error) return { data: null, error: new Error(String(data.error)) };
  return { data: (data?.data as LinkOsCustomerInsights | null) ?? null, error: null };
}
