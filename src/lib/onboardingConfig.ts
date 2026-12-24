/**
 * Onboarding configuration shared between the admin panel and the storefront
 * welcome flow. The config lives in app_settings (key 'onboarding_config'),
 * which is admin-only under RLS — clients read it through the public
 * get_onboarding_config() RPC, admins write it directly.
 */
import { supabase } from './supabase';
import {
  getLocalProxyAwareSupabaseUrl,
  getSupabasePublishableKey,
  toCanonicalPublicStorageUrl,
} from './storageUrl';

export type OnboardingTextOverride = {
  title?: string | null;
  text?: string | null;
  cta?: string | null;
};

export type OnboardingSlideOverride = OnboardingTextOverride & {
  image_url?: string | null;
};

/** Override shape for the Rofik welcome (sign-up) flow, whose headings split into title + accent word. */
export type WelcomeSlideOverride = OnboardingTextOverride & {
  image_url?: string | null;
  accent?: string | null;
};

export type OnboardingConfig = {
  enabled: boolean;
  /** Index-aligned with the three bundled slides; null entries keep the defaults. */
  slides: (OnboardingSlideOverride | null)[];
  /** Overrides for the Rofik welcome (sign-up) flow; absent entries keep its bundled defaults. */
  welcome?: {
    slides: (WelcomeSlideOverride | null)[];
    /** When false the storefront skips the welcome slides entirely (defaults to shown). */
    enabled?: boolean;
  };
};

const SETTINGS_KEY = 'onboarding_config';

export const DEFAULT_ONBOARDING_CONFIG: OnboardingConfig = { enabled: true, slides: [] };

function withTimeout<T>(promise: PromiseLike<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Request timed out')), ms);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); },
    );
  });
}

function parseOnboardingConfigValue(data: unknown): OnboardingConfig {
  const value = (typeof data === 'string' ? JSON.parse(data) : data) as Partial<OnboardingConfig>;
  return {
    enabled: value.enabled !== false,
    slides: Array.isArray(value.slides) ? value.slides : [],
    welcome:
      value.welcome && Array.isArray(value.welcome.slides)
        ? { slides: value.welcome.slides, enabled: value.welcome.enabled !== false }
        : undefined,
  };
}

/** Admin read that distinguishes transient failures from an empty default config. */
export async function loadOnboardingConfigResult(): Promise<{
  config: OnboardingConfig;
  error: Error | null;
}> {
  if (!supabase) return { config: DEFAULT_ONBOARDING_CONFIG, error: new Error('Supabase is not configured') };
  try {
    const { data, error } = await withTimeout(supabase.rpc('get_onboarding_config'), 4000);
    if (error) return { config: DEFAULT_ONBOARDING_CONFIG, error: new Error(error.message || 'Could not load onboarding config') };
    if (!data) return { config: DEFAULT_ONBOARDING_CONFIG, error: null };
    return { config: parseOnboardingConfigValue(data), error: null };
  } catch (error) {
    return {
      config: DEFAULT_ONBOARDING_CONFIG,
      error: error instanceof Error ? error : new Error('Could not load onboarding config'),
    };
  }
}

/** Public read. Fails open to the bundled defaults so the store never gets stuck. */
export async function loadOnboardingConfig(): Promise<OnboardingConfig> {
  if (!supabase) return DEFAULT_ONBOARDING_CONFIG;
  const { config } = await loadOnboardingConfigResult();
  return config;
}

/** Admin-only write — app_settings RLS rejects non-admin sessions. */
export async function saveOnboardingConfig(config: OnboardingConfig) {
  if (!supabase) return { error: new Error('Supabase is not configured') };
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) return { error: new Error('Administrator sign-in required') };
  const { error } = await supabase.from('app_settings').upsert({
    key: SETTINGS_KEY,
    value: config,
    updated_by: userData.user.id,
    updated_at: new Date().toISOString(),
  });
  return { error };
}

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/**
 * Uploads a replacement slide image to the public app-releases bucket
 * (admin-writable storage policies) and returns its public URL.
 * `folder` separates the guest onboarding slides from the welcome flow's.
 * `onProgress` reports 0-100 upload progress; the JS storage client cannot
 * report progress, so the upload goes through XHR when a callback is given.
 */
export async function uploadOnboardingSlideImage(
  file: File,
  slideIndex: number,
  folder = 'onboarding',
  onProgress?: (percent: number) => void,
) {
  if (!supabase) return { url: null, error: new Error('Supabase is not configured') };
  const allowedTypes: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  };
  const ext = allowedTypes[file.type.toLowerCase()];
  if (!ext) return { url: null, error: new Error('Choose a JPG, PNG, or WebP image file') };
  if (file.size > MAX_IMAGE_BYTES) return { url: null, error: new Error('Image must be 5 MB or smaller') };
  const safeFolder = folder
    .split('/')
    .map((segment) => segment.replace(/[^a-zA-Z0-9_-]/g, ''))
    .filter(Boolean)
    .join('/') || 'onboarding';
  const path = `${safeFolder}/slide-${slideIndex + 1}-${Date.now()}.${ext}`;

  if (onProgress && typeof XMLHttpRequest !== 'undefined') {
    const client = supabase;
    const baseUrl = getLocalProxyAwareSupabaseUrl();
    const publishableKey = getSupabasePublishableKey();
    const { data: sessionData } = await client.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!baseUrl || !publishableKey || !token) {
      return { url: null, error: new Error('Administrator sign-in required') };
    }
    try {
      const publicPath = await new Promise<string>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', `${baseUrl}/storage/v1/object/app-releases/${path}`);
        xhr.setRequestHeader('apikey', publishableKey);
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        xhr.setRequestHeader('Content-Type', file.type);
        xhr.setRequestHeader('cache-control', '31536000');
        xhr.setRequestHeader('x-upsert', 'false');
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve(path);
          else {
            let message = `Upload failed (${xhr.status})`;
            try {
              message = JSON.parse(xhr.responseText).message || message;
            } catch {
              // keep the status-based message
            }
            reject(new Error(message));
          }
        };
        xhr.onerror = () => reject(new Error('Upload failed — check your connection'));
        xhr.send(file);
      });
      const { data } = supabase.storage.from('app-releases').getPublicUrl(publicPath);
      return { url: toCanonicalPublicStorageUrl('app-releases', publicPath, data.publicUrl), error: null };
    } catch (error) {
      return { url: null, error: error instanceof Error ? error : new Error('Upload failed') };
    }
  }

  const { error: uploadError } = await supabase.storage
    .from('app-releases')
    .upload(path, file, { cacheControl: '31536000', contentType: file.type, upsert: false });
  if (uploadError) return { url: null, error: uploadError };
  const { data } = supabase.storage.from('app-releases').getPublicUrl(path);
  return { url: toCanonicalPublicStorageUrl('app-releases', path, data.publicUrl), error: null };
}
