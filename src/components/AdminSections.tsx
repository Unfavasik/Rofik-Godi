import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Eye,
  EyeOff,
  Image,
  LoaderCircle,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Tag,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import type { Product, VehicleCategory } from '../types';
import type { AdminNotification } from '../lib/supabaseAdmin';
import { loadAdminJsonSetting, saveAdminJsonSetting } from '../lib/supabaseAdmin';
import {
  resolveOrderItemProductImage,
  type AdminOrderRecord,
} from '../lib/supabaseAdminOrders';
import {
  BANNER_FONT_OPTIONS,
  deleteProductImageIfUnreferenced,
  formatBannerScheduleWindow,
  getBannerFontClass,
  getBannerScheduleState,
  getBannerTitleSizeClass,
  normalizeBannerFontStyle,
  parseBannerScheduleDate,
  STOREFRONT_BANNERS_CHANGED_EVENT,
  uploadStorefrontBannerImage,
  type BannerFontStyle,
  type BannerScheduleState,
} from '../lib/supabaseBanners';
import { AdminNotificationComposer } from './AdminNotificationComposer';
import { BannerLinkPicker } from './BannerLinkPicker';
import { subscribePullToRefresh } from '../lib/pullToRefresh';
import { ConfirmDialog } from './ConfirmDialog';
import { AdminBannerGridSkeleton } from './AccountPageSkeleton';
import { UploadProgressBar } from './UploadProgressBar';
import { useUploadProgress } from '../lib/useUploadProgress';
import {
  deleteAdminNotificationCampaign,
  loadAdminNotificationCampaigns,
  type AdminCustomer,
  type AdminNotificationCampaign,
} from '../lib/supabaseAdmin';
import {
  matchesNotificationCategoryToggle,
  type NotificationCategoryToggleFilter,
} from '../lib/notificationCategory';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';

const money = (value: number) => `₹${value.toLocaleString('en-IN')}`;
const dateLabel = (value: string) =>
  new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

const categories: Array<{ id: VehicleCategory; name: string; description: string }> = [
  { id: 'bike', name: 'Bike Covers', description: 'Protective covers and bike-fit accessories.' },
  { id: 'scooter', name: 'Scooter Covers', description: 'Weather-ready covers for scooters.' },
  { id: 'toto', name: 'Toto Covers', description: 'Covers for toto and e-rickshaw vehicles.' },
  { id: 'cushion', name: 'Cushions', description: 'Seat cushions and comfort products.' },
  { id: 'accessory', name: 'Accessories', description: 'Additional products and add-ons.' },
];

export function CategoriesView({
  products,
  onManageProducts,
}: {
  products: Product[];
  onManageProducts: () => void;
}) {
  return (
    <section>
      <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#6E6E73]">
            Catalog structure
          </p>
          <h2 className="mt-0.5 text-[24px] font-bold tracking-[-0.025em] text-[#1C1C1E] sm:text-[28px]">Categories</h2>
          <p className="mt-1 text-[13px] text-[#6E6E73]">
            Product categories currently supported by the storefront catalog.
          </p>
        </div>
        <button
          onClick={onManageProducts}
          className="min-h-10 rounded-[14px] bg-[#007AFF] px-4 py-2 text-[14px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6] active:scale-[0.98]"
        >
          Manage products
        </button>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {categories.map((category) => {
          const rows = products.filter((product) => product.category === category.id);
          return (
            <article
              key={category.id}
              className="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
            >
              <div className="flex items-start justify-between">
                <span className="ios-icon-tile grid h-8 w-8 place-items-center bg-[#FF9500] text-white">
                  <Tag className="h-4 w-4" />
                </span>
                <span className="rounded-full bg-[#F2F2F7] px-2.5 py-0.5 text-[11px] font-semibold text-[#6E6E73]">
                  {rows.length} {rows.length === 1 ? 'product' : 'products'}
                </span>
              </div>
              <h3 className="mt-3 text-[15px] font-bold text-[#1C1C1E]">{category.name}</h3>
              <p className="mt-1 min-h-7 text-[12px] leading-relaxed text-[#6E6E73]">
                {category.description}
              </p>
              <div className="mt-3 flex items-center justify-between border-t border-[#E5E5EA] pt-2.5 text-[11px]">
                <span className="text-[#8E8E93]">In stock</span>
                <b className="text-[#1C1C1E]">{rows.filter((product) => product.inStock).length}</b>
              </div>
            </article>
          );
        })}
      </div>
      <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50 p-3 text-[11px] leading-relaxed text-blue-800">
        <b>Category structure:</b> this repo uses a fixed, typed set of catalog categories shared
        with product filters and Supabase constraints. Add, rename or remove category keys only
        alongside a schema and storefront migration; existing product assignment is managed from
        Products.
      </div>
    </section>
  );
}

type StoreBanner = {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  linkUrl: string;
  buttonLabel: string;
  active: boolean;
  startsAt?: string;
  endsAt?: string;
  fontStyle?: BannerFontStyle;
};

function toDatetimeLocalValue(value?: string | null): string {
  const date = parseBannerScheduleDate(value);
  if (!date) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const emptyBanner = (): StoreBanner => ({
  id: crypto.randomUUID(),
  title: '',
  subtitle: '',
  imageUrl: '',
  linkUrl: '/home',
  buttonLabel: 'Shop now',
  active: true,
  startsAt: '',
  endsAt: '',
  fontStyle: 'outfit',
});

const SCHEDULE_BADGE_META: Record<
  BannerScheduleState,
  { label: string; badgeClass: string; dotClass: string }
> = {
  live: {
    label: 'Live',
    badgeClass: 'bg-emerald-500/90 text-white shadow-2xs',
    dotClass: 'bg-white',
  },
  scheduled: {
    label: 'Scheduled',
    badgeClass: 'bg-sky-600/90 text-white shadow-2xs',
    dotClass: 'bg-sky-200',
  },
  expired: {
    label: 'Ended',
    badgeClass: 'bg-rose-600/90 text-white shadow-2xs',
    dotClass: 'bg-rose-200',
  },
  paused: {
    label: 'Paused',
    badgeClass: 'bg-white/90 text-slate-600',
    dotClass: 'bg-slate-400',
  },
};

export function BannersView({ notify }: { notify: (message: string) => void }) {
  const [banners, setBanners] = useState<StoreBanner[]>(
    () => readSwrCache<StoreBanner[]>('admin:banners') ?? [],
  );
  const [draft, setDraft] = useState<StoreBanner | null>(null);
  const [loading, setLoading] = useState(
    () => readSwrCache('admin:banners') === undefined,
  );
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<StoreBanner | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [scheduleError, setScheduleError] = useState('');
  const [previewRatio, setPreviewRatio] = useState<'mobile' | 'desktop'>('mobile');
  const [now, setNow] = useState(() => new Date());
  const imageInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    const cached = readSwrCache<StoreBanner[]>('admin:banners');
    if (cached !== undefined) {
      setBanners(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    const fetchBanners = () =>
      loadAdminJsonSetting<StoreBanner[]>('store_banners', []).then((result) => {
        if (!active) return;
        if (result.error) {
          if (cached === undefined) notify('Could not load banner settings. Verify your admin access and database migration.');
        } else {
          const nextBanners = Array.isArray(result.data) ? result.data : [];
          setBanners(nextBanners);
          writeSwrCache('admin:banners', nextBanners);
        }
        setLoading(false);
      });
    void fetchBanners();
    const unsubscribePtr = subscribePullToRefresh(fetchBanners);
    return () => {
      active = false;
      unsubscribePtr();
    };
  }, [notify]);

  const persist = async (next: StoreBanner[]) => {
    setSaving(true);
    const result = await saveAdminJsonSetting('store_banners', next);
    setSaving(false);
    if (result.error) {
      notify(`Banner settings were not saved: ${result.error.message}`);
      return false;
    }
    setBanners(next);
    writeSwrCache('admin:banners', next);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(STOREFRONT_BANNERS_CHANGED_EVENT));
    }
    notify('Banner settings saved');
    return true;
  };

  const setField = <K extends keyof StoreBanner>(key: K, value: StoreBanner[K]) => {
    if (key === 'startsAt' || key === 'endsAt') setScheduleError('');
    setDraft((current) => (current ? { ...current, [key]: value } : current));
  };

  const applySchedulePreset = (preset: 'always' | '24h' | '7d' | '30d' | 'weekend') => {
    setScheduleError('');
    const current = new Date();
    current.setSeconds(0, 0);
    if (preset === 'always') {
      setDraft((d) => (d ? { ...d, startsAt: '', endsAt: '' } : d));
      return;
    }
    if (preset === 'weekend') {
      const day = current.getDay();
      const daysUntilSaturday = (6 - day + 7) % 7 || 7;
      const start = new Date(current);
      start.setDate(current.getDate() + daysUntilSaturday);
      start.setHours(0, 0, 0, 0);
      const end = new Date(start);
      end.setDate(start.getDate() + 1);
      end.setHours(23, 59, 0, 0);
      setDraft((d) =>
        d
          ? {
              ...d,
              active: true,
              startsAt: toDatetimeLocalValue(start.toISOString()),
              endsAt: toDatetimeLocalValue(end.toISOString()),
            }
          : d,
      );
      return;
    }
    const hours = preset === '24h' ? 24 : preset === '7d' ? 24 * 7 : 24 * 30;
    const end = new Date(current.getTime() + hours * 3600_000);
    setDraft((d) =>
      d
        ? {
            ...d,
            active: true,
            startsAt: toDatetimeLocalValue(current.toISOString()),
            endsAt: toDatetimeLocalValue(end.toISOString()),
          }
        : d,
    );
  };

  const bannerUploadProgress = useUploadProgress('banner image');

  const uploadImage = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify('Please choose an image file (JPG, PNG, WEBP or GIF).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      notify('Please choose an image smaller than 10MB.');
      return;
    }
    setUploadingImage(true);
    bannerUploadProgress.startUpload(file.name, { baseLabel: 'banner image' });
    try {
      const result = await uploadStorefrontBannerImage(file);
      bannerUploadProgress.finishUpload('Banner image uploaded');
      setField('imageUrl', result.url);
      notify('Banner image uploaded');
    } catch (error) {
      bannerUploadProgress.resetUpload();
      notify(`Banner image upload failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setUploadingImage(false);
    }
  };

  const saveDraft = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft) return;
    if (!draft.title.trim() && !draft.imageUrl.trim()) {
      notify('Enter a banner title or upload a banner image');
      return;
    }
    const link = draft.linkUrl.trim();
    if (link && !/^(\/|https?:\/\/)/i.test(link)) {
      notify('The link must start with "/" for an internal page or "https://" for a website.');
      return;
    }

    const parsedStart = parseBannerScheduleDate(draft.startsAt);
    const parsedEnd = parseBannerScheduleDate(draft.endsAt);
    if (draft.startsAt?.trim() && !parsedStart) {
      setScheduleError('Enter a valid start date and time.');
      notify('Enter a valid start date and time.');
      return;
    }
    if (draft.endsAt?.trim() && !parsedEnd) {
      setScheduleError('Enter a valid end date and time.');
      notify('Enter a valid end date and time.');
      return;
    }
    if (parsedStart && parsedEnd && parsedEnd.getTime() <= parsedStart.getTime()) {
      const msg = 'End date/time must be after the start date/time.';
      setScheduleError(msg);
      notify(msg);
      return;
    }

    const normalized: StoreBanner = {
      ...draft,
      title: draft.title.trim(),
      subtitle: draft.subtitle.trim(),
      linkUrl: link,
      buttonLabel: draft.buttonLabel.trim() || 'Shop now',
      startsAt: parsedStart ? parsedStart.toISOString() : '',
      endsAt: parsedEnd ? parsedEnd.toISOString() : '',
      fontStyle: normalizeBannerFontStyle(draft.fontStyle),
    };
    const previous = banners.find((banner) => banner.id === normalized.id);
    const next = banners.some((banner) => banner.id === normalized.id)
      ? banners.map((banner) => (banner.id === normalized.id ? normalized : banner))
      : [normalized, ...banners];
    if (await persist(next)) {
      if (previous?.imageUrl && previous.imageUrl !== normalized.imageUrl) {
        const storageResult = await deleteProductImageIfUnreferenced(previous.imageUrl);
        if (storageResult.error) {
          notify(
            `Banner saved, but the old Storage image could not be removed: ${storageResult.error.message}`,
          );
        } else {
          notify('Banner saved and its old unused Storage image deleted');
        }
      }
      setScheduleError('');
      setDraft(null);
    }
  };

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= banners.length) return;
    const next = [...banners];
    [next[index], next[target]] = [next[target], next[index]];
    void persist(next);
  };
  const toggleActive = (banner: StoreBanner) =>
    void persist(
      banners.map((item) => (item.id === banner.id ? { ...item, active: !item.active } : item)),
    );
  const remove = (banner: StoreBanner) => setPendingDelete(banner);
  const confirmRemove = async () => {
    if (!pendingDelete || deleting) return;
    setDeleting(true);
    const deleted = pendingDelete;
    const saved = await persist(banners.filter((item) => item.id !== deleted.id));
    if (saved && deleted.imageUrl) {
      const storageResult = await deleteProductImageIfUnreferenced(deleted.imageUrl);
      if (storageResult.error) {
        notify(`Banner deleted, but its Storage image could not be removed: ${storageResult.error.message}`);
      } else {
        notify('Banner and its Supabase Storage image deleted');
      }
    }
    if (saved) setPendingDelete(null);
    setDeleting(false);
  };

  const counts = banners.reduce(
    (acc, banner) => {
      const state = getBannerScheduleState(banner, now);
      acc[state] += 1;
      return acc;
    },
    { live: 0, scheduled: 0, expired: 0, paused: 0 } as Record<BannerScheduleState, number>,
  );

  const describeDestination = (linkUrl: string) => {
    const clean = linkUrl.trim();
    if (/^\/(?:shop\/products|products|product)\//i.test(clean)) return 'Product link';
    if (/^https?:\/\//i.test(clean)) return 'External website';
    return 'Storefront shop';
  };

  const draftScheduleState = draft ? getBannerScheduleState(draft, now) : 'live';
  const draftBadgeMeta = SCHEDULE_BADGE_META[draftScheduleState];

  return (
    <section className="max-w-full space-y-4 overflow-x-hidden">
      {/* Header & Live Promotional Calendar Summary */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:flex-row sm:items-center sm:p-5">
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#6E6E73]">
            Storefront content &amp; promotional calendar
          </p>
          <h2 className="mt-0.5 text-[24px] font-bold tracking-[-0.025em] text-[#1C1C1E] sm:text-[28px]">
            Banners
          </h2>
          <p className="mt-1 text-[13px] text-[#6E6E73]">
            Design, order, and schedule promotional hero slides to auto-activate and deactivate on the home storefront.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1.5 rounded-full bg-[#F2F2F7] px-3 py-1.5 text-[11px] font-semibold text-[#6E6E73]">
            <span className="inline-flex items-center gap-1 text-[#248A3D]">
              <span className="h-2 w-2 rounded-full bg-[#34C759]" aria-hidden="true" />
              <span>{counts.live} live</span>
            </span>
            <span className="text-[#C7C7CC]">·</span>
            <span className="inline-flex items-center gap-1 text-[#007AFF]">
              <Clock className="h-3 w-3" aria-hidden="true" />
              <span>{counts.scheduled} scheduled</span>
            </span>
            {counts.expired > 0 && (
              <>
                <span className="text-[#C7C7CC]">·</span>
                <span className="text-[#FF3B30]">{counts.expired} ended</span>
              </>
            )}
            <span className="text-[#C7C7CC]">·</span>
            <span className="text-[#8E8E93]">{counts.paused} paused</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setScheduleError('');
              setDraft(emptyBanner());
            }}
            className="group/cta inline-flex min-h-10 items-center gap-1.5 rounded-[14px] bg-[#007AFF] px-4 py-2 text-[14px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6] active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" />
            <span>Add banner</span>
          </button>
        </div>
      </div>

      {/* Concise Workshop Banner & Scheduling Guidelines */}
      <div className="rounded-2xl bg-white p-3.5 text-[12px] leading-relaxed text-[#6E6E73] ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>
            <b className="text-[#1C1C1E]">Auto-scheduling:</b> Set optional start and end dates/times so seasonal or festival banners go live and expire automatically. When no custom banner is currently live, the default Rofik Godi Centre showcase banner appears.
          </span>
          <span>
            <b className="text-[#1C1C1E]">Recommended artwork:</b> <b className="text-[#1C1C1E]">1200 × 800 px (3:2 ratio)</b> — auto-converted to crisp WebP on upload.
          </span>
        </div>
      </div>

      {loading ? (
        <AdminBannerGridSkeleton count={3} />
      ) : banners.length ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {banners.map((banner, index) => {
            const scheduleState = getBannerScheduleState(banner, now);
            const badgeMeta = SCHEDULE_BADGE_META[scheduleState];
            const hasSchedule = Boolean(banner.startsAt?.trim() || banner.endsAt?.trim());

            return (
              <article
                key={banner.id}
                className={`group min-w-0 overflow-hidden rounded-2xl border bg-white shadow-xs transition-all hover:shadow-md ${
                  scheduleState === 'live'
                    ? 'border-slate-200/90'
                    : scheduleState === 'scheduled'
                      ? 'border-sky-200/90'
                      : 'border-slate-200/60 opacity-85'
                }`}
              >
                {/* Storefront-Accurate Visual Card Preview: Unobstructed Poster + Dedicated Studio Caption Bar */}
                <div
                  onClick={() => {
                    setScheduleError('');
                    setDraft({
                      ...banner,
                      startsAt: toDatetimeLocalValue(banner.startsAt),
                      endsAt: toDatetimeLocalValue(banner.endsAt),
                    });
                  }}
                  role="presentation"
                  className="w-full cursor-pointer overflow-hidden bg-gradient-to-br from-white via-rose-50/40 to-slate-100/80"
                >
                  {/* Top Stage: Smart Uncropped Image Showcase with Classic Glass Ambient Backdrop */}
                  <div className="relative aspect-[16/9] w-full overflow-hidden bg-gradient-to-b from-white via-[#FAFBFD] to-rose-50/35">
                    {banner.imageUrl ? (
                      <>
                        <img
                          src={banner.imageUrl}
                          alt=""
                          aria-hidden="true"
                          referrerPolicy="no-referrer"
                          className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-25 blur-2xl saturate-150"
                        />
                        <img
                          src={banner.imageUrl}
                          alt={banner.title || 'Promotional banner'}
                          referrerPolicy="no-referrer"
                          className="relative z-10 h-full w-full object-contain p-1.5 drop-shadow-[0_8px_18px_rgba(15,23,42,0.12)] transition-transform duration-500 group-hover:scale-[1.03]"
                        />
                      </>
                    ) : (
                      <div className="absolute inset-0 grid place-items-center bg-gradient-to-br from-rose-100/75 via-white to-amber-50/60 text-slate-400">
                        <Image className="h-10 w-10 opacity-50" />
                      </div>
                    )}

                    {/* Top Badges: Slide Order + Destination + Schedule/Active Status */}
                    <div className="absolute inset-x-3 top-3 z-20 flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1.5 rounded-full bg-white/92 px-2.5 py-1 text-[10px] font-semibold text-[#1C1C1E] ring-1 ring-black/[0.08] shadow-xs">
                        <span className="text-[#007AFF]">#{index + 1}</span>
                        <span className="text-[#C7C7CC]">·</span>
                        <span>
                          {describeDestination(banner.linkUrl)}
                        </span>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold ${badgeMeta.badgeClass}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${badgeMeta.dotClass}`} />
                        {badgeMeta.label}
                      </span>
                    </div>

                    {/* Poster-Only Mode CTA Pill (when no title/subtitle is entered) */}
                    {!banner.title.trim() && !banner.subtitle.trim() && (
                      <div className="absolute inset-x-3 bottom-2.5 z-20 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#007AFF] pl-2.5 pr-1 py-0.5 text-[10px] font-semibold text-white shadow-sm">
                          <span>{banner.buttonLabel || 'Shop now'}</span>
                          <span className="grid h-4 w-4 place-items-center rounded-full bg-white/20 text-white">
                            <ArrowRight className="h-2.5 w-2.5" />
                          </span>
                        </span>
                        <span className="rounded-full bg-white/92 px-2 py-0.5 text-[10px] font-semibold text-[#1C1C1E] ring-1 ring-black/[0.08]">
                          Poster only
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Bottom Stage: Clean White iOS Editorial Bar */}
                  {(banner.title.trim() || banner.subtitle.trim()) && (
                    <div className="relative flex flex-col gap-2 border-t border-[#E5E5EA] bg-white px-3.5 py-3">
                      <div className="min-w-0 w-full">
                        {banner.title.trim() && (
                          <h3
                            className={`${getBannerFontClass(banner.fontStyle)} ${getBannerTitleSizeClass(banner.title, 'card')} break-words text-balance text-[#1C1C1E]`}
                          >
                            {banner.title}
                          </h3>
                        )}
                        {banner.subtitle.trim() && (
                          <p className="font-banner-subtitle mt-0.5 break-words text-[12px] font-normal leading-[1.38] text-[#6E6E73]">
                            {banner.subtitle}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center justify-end">
                        <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-[#007AFF] pl-3 pr-1 py-1 text-[10.5px] font-semibold text-white shadow-[0_4px_12px_-3px_rgba(0,122,255,0.45)]">
                          <span>{banner.buttonLabel || 'Shop now'}</span>
                          <span className="grid h-4 w-4 place-items-center rounded-full bg-white/20 text-white">
                            <ArrowRight className="h-2.5 w-2.5" />
                          </span>
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Promotional Schedule Strip */}
                <div
                  className={`flex items-center justify-between gap-2 border-b px-3.5 py-2 text-[10.5px] font-semibold ${
                    hasSchedule
                      ? scheduleState === 'scheduled'
                        ? 'border-sky-100 bg-sky-50/70 text-sky-900'
                        : scheduleState === 'expired'
                          ? 'border-rose-100 bg-rose-50/60 text-rose-700'
                          : 'border-emerald-100 bg-emerald-50/50 text-emerald-800'
                      : 'border-slate-100 bg-slate-50/70 text-slate-500'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Calendar className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
                    <span className="truncate">
                      {formatBannerScheduleWindow(banner.startsAt, banner.endsAt)}
                    </span>
                  </div>
                  {hasSchedule && (
                    <span className="shrink-0 font-extrabold uppercase tracking-wider text-[9px]">
                      {scheduleState === 'scheduled'
                        ? 'Upcoming'
                        : scheduleState === 'expired'
                          ? 'Expired'
                          : scheduleState === 'live'
                            ? 'In window'
                            : 'Paused'}
                    </span>
                  )}
                </div>

                {/* Card Action Footer */}
                <div className="flex flex-wrap items-center justify-between gap-1.5 bg-white px-3 py-2.5">
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => move(index, -1)}
                      disabled={index === 0 || saving}
                      aria-label={`Move ${banner.title} up`}
                      className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-30"
                    >
                      <ChevronUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => move(index, 1)}
                      disabled={index === banners.length - 1 || saving}
                      aria-label={`Move ${banner.title} down`}
                      className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-30"
                    >
                      <ChevronDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setScheduleError('');
                        setDraft({
                          ...banner,
                          startsAt: toDatetimeLocalValue(banner.startsAt),
                          endsAt: toDatetimeLocalValue(banner.endsAt),
                        });
                      }}
                      className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1 text-[10.5px] font-bold text-slate-700 transition-colors"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>Edit</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => toggleActive(banner)}
                      className={`inline-flex min-h-8 items-center gap-1 rounded-lg px-2.5 py-1 text-[10.5px] font-bold transition-colors ${
                        banner.active
                          ? 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                          : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                      }`}
                    >
                      {banner.active ? (
                        <>
                          <EyeOff className="h-3 w-3" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Eye className="h-3 w-3" />
                          <span>Activate</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(banner)}
                      className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-[#FF3B30]/10 hover:bg-[#FF3B30]/15 px-2.5 py-1 text-[11px] font-semibold text-[#FF3B30] transition-colors"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl bg-white p-9 text-center ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="ios-icon-tile mx-auto grid h-11 w-11 place-items-center bg-[#007AFF] text-white">
            <Image className="h-5 w-5" />
          </div>
          <p className="mt-3 text-[15px] font-bold text-[#1C1C1E]">No custom banners yet</p>
          <p className="mx-auto mt-1 max-w-md text-[13px] text-[#6E6E73]">
            The home storefront is currently showing the default Rofik Godi Centre showcase banner. Create a banner to launch your own promotion.
          </p>
          <button
            type="button"
            onClick={() => {
              setScheduleError('');
              setDraft(emptyBanner());
            }}
            className="group/cta mt-4 inline-flex items-center gap-1.5 rounded-[14px] bg-[#007AFF] px-4 py-2.5 text-[14px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6] active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" />
            <span>Create first banner</span>
          </button>
        </div>
      )}

      {/* Banner Studio Modal with Live Interactive Storefront Preview & Schedule Picker */}
      {draft && (
        <div className="fixed inset-0 z-50 flex items-end justify-center overflow-hidden bg-black/35 p-0 backdrop-blur-[2px] sm:items-center sm:p-4">
          <form
            onSubmit={(event) => void saveDraft(event)}
            className="flex max-h-[92dvh] w-full max-w-full flex-col overflow-hidden rounded-t-[20px] bg-white ring-1 ring-black/[0.08] shadow-2xl sm:max-h-[90dvh] sm:max-w-lg sm:rounded-[20px]"
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E5E5EA] bg-[#F2F2F7]/90 px-4 py-3 backdrop-blur-xl sm:px-5">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6E6E73]">
                  Banner Studio &amp; Schedule
                </p>
                <h3 className="truncate text-[17px] font-bold text-[#1C1C1E]">
                  {banners.some((banner) => banner.id === draft.id) ? 'Edit banner' : 'New banner'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setScheduleError('');
                  setDraft(null);
                }}
                className="min-h-9 shrink-0 rounded-full bg-white px-3.5 py-1.5 text-[13px] font-semibold text-[#007AFF] ring-1 ring-black/[0.06] transition hover:bg-[#F2F2F7]"
              >
                Close
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 py-3.5 sm:px-5 sm:py-4">
            {/* Live Storefront WYSIWYG Preview — mirrors the upgraded HeroBanner */}
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <p className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-500">
                    Live Storefront Preview
                  </p>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-extrabold ${draftBadgeMeta.badgeClass}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${draftBadgeMeta.dotClass}`} />
                    <span>{draftBadgeMeta.label}</span>
                  </span>
                </div>

                {/* Mobile 16:9 vs Widescreen 2:1 Viewport Switcher */}
                <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/75 p-0.5">
                  <button
                    type="button"
                    onClick={() => setPreviewRatio('mobile')}
                    className={`rounded-md px-2.5 py-1 text-[10px] font-bold transition-colors ${
                      previewRatio === 'mobile'
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Mobile 16:9
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewRatio('desktop')}
                    className={`rounded-md px-2.5 py-1 text-[10px] font-bold transition-colors ${
                      previewRatio === 'desktop'
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Widescreen 2:1
                  </button>
                </div>
              </div>

              <div className="classic-glass relative overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.06] shadow-[0_2px_10px_rgba(0,0,0,0.04)]">
                {/* Top Stage: Smart Uncropped Image Showcase */}
                <div
                  className={`relative w-full overflow-hidden bg-[#F2F2F7] transition-all duration-300 ${
                    previewRatio === 'mobile' ? 'aspect-[16/9]' : 'aspect-[2/1]'
                  }`}
                >
                  {draft.imageUrl ? (
                    <img
                      src={draft.imageUrl}
                      alt="Banner preview"
                      referrerPolicy="no-referrer"
                      className="relative z-10 h-full w-full object-contain p-1.5 sm:p-2"
                    />
                  ) : (
                    <div className="absolute inset-0 bg-[#F2F2F7]" />
                  )}

                  {/* Bottom-Right Carousel Dot Indicators & Poster-Only CTA */}
                  <div className="absolute inset-x-3.5 bottom-3 z-20 flex items-center justify-between gap-3 sm:inset-x-4">
                    {!(draft.title.trim() || draft.subtitle.trim() || !draft.imageUrl) ? (
                      <div className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-[#007AFF] pl-3 pr-1.5 py-1 text-[10.5px] font-semibold text-white shadow-sm">
                        <span>{draft.buttonLabel.trim() || 'Shop now'}</span>
                        <span className="grid h-5 w-5 place-items-center rounded-full bg-white/20 text-white">
                          <ArrowRight className="h-3 w-3" />
                        </span>
                      </div>
                    ) : (
                      <span />
                    )}

                    <div className="ml-auto flex items-center gap-1.5 rounded-full bg-white/92 px-2.5 py-1.5 ring-1 ring-black/[0.08] shadow-xs">
                      <span className="relative h-1.5 w-6 overflow-hidden rounded-full bg-[#E5E5EA]">
                        <span className="absolute inset-y-0 left-0 w-2/3 rounded-full bg-[#007AFF]" />
                      </span>
                      <span className="h-1.5 w-1.5 rounded-full bg-[#C7C7CC]" />
                    </div>
                  </div>
                </div>

                {/* Bottom Stage: Clean Editorial Panel */}
                {(draft.title.trim() || draft.subtitle.trim() || !draft.imageUrl) && (
                  <div className="relative z-20 flex flex-col gap-2.5 border-t border-[#E5E5EA] bg-white px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative min-w-0 flex-1">
                      {(draft.title.trim() || !draft.imageUrl) && (
                        <p
                          className={`${getBannerFontClass(draft.fontStyle)} ${getBannerTitleSizeClass(
                            draft.title.trim() || 'Your headline appears here',
                            'preview',
                          )} break-words text-balance text-[#1C1C1E]`}
                        >
                          {draft.title.trim() || 'Your headline appears here'}
                        </p>
                      )}
                      {(draft.subtitle.trim() || (!draft.title.trim() && !draft.imageUrl)) && (
                        <p className="font-banner-subtitle mt-1 break-words text-[12px] font-normal leading-[1.4] text-[#6E6E73]">
                          {draft.subtitle.trim() || 'Add a subtitle to highlight offers, fitment or fabric quality.'}
                        </p>
                      )}
                    </div>

                    <div className="relative flex items-center justify-end sm:shrink-0">
                      <div className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-[#007AFF] pl-3.5 pr-1.5 py-1 text-[11px] font-semibold text-white shadow-sm">
                        <span>{draft.buttonLabel.trim() || 'Shop now'}</span>
                        <span className="grid h-5 w-5 place-items-center rounded-full bg-white/20 text-white">
                          <ArrowRight className="h-3 w-3" />
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-4 grid gap-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-extrabold text-slate-800">
                  Banner Studio Caption{' '}
                  <span className="font-normal text-slate-400">
                    (displayed cleanly below the poster — never covers your image)
                  </span>
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    {
                      label: 'Monsoon Fit',
                      title: 'Waterproof Monsoon Seat Covers',
                      subtitle: 'Double-stitched weather protection for bikes & scooters.',
                    },
                    {
                      label: 'Cushion Upgrade',
                      title: 'All-Day Riding Comfort Cushions',
                      subtitle: 'High-density foam & custom piping fitted to your model.',
                    },
                    {
                      label: 'Toto Set',
                      title: 'Heavy-Duty Toto & E-Rickshaw Covers',
                      subtitle: 'Full passenger & driver seat sets built for daily durability.',
                    },
                  ].map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => {
                        setField('title', tpl.title);
                        setField('subtitle', tpl.subtitle);
                      }}
                      className="rounded-lg bg-white px-2.5 py-1 text-[10px] font-semibold text-[#6E6E73] ring-1 ring-black/[0.08] transition-colors hover:text-[#007AFF] hover:ring-[#007AFF]/40"
                    >
                      + {tpl.label}
                    </button>
                  ))}
                  {(draft.title || draft.subtitle) && (
                    <button
                      type="button"
                      onClick={() => {
                        setField('title', '');
                        setField('subtitle', '');
                      }}
                      className="rounded-lg bg-[#FF3B30]/10 px-2.5 py-1 text-[10px] font-semibold text-[#FF3B30] transition-colors hover:bg-[#FF3B30]/15"
                    >
                      Clear text (Image-only)
                    </button>
                  )}
                </div>
              </div>

              <label className="text-[12px] font-semibold text-[#1C1C1E]">
                <span className="flex items-center justify-between">
                  <span>Title</span>
                  <span className="text-[10px] font-normal text-[#8E8E93]">
                    Compact bottom-left headline ({draft.title.length}/90)
                  </span>
                </span>
                <input
                  required={!draft.imageUrl.trim()}
                  maxLength={90}
                  placeholder="e.g. Custom Monsoon Seat Covers (or leave blank for image-only banner)"
                  value={draft.title}
                  onChange={(event) => setField('title', event.target.value)}
                  className="mt-1 min-h-10 w-full rounded-xl bg-[#F2F2F7] px-3.5 py-2 text-base font-medium text-[#1C1C1E] ring-1 ring-black/[0.05] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 focus:outline-none sm:text-[13px]"
                />
              </label>

              <label className="text-[12px] font-semibold text-[#1C1C1E]">
                <span className="flex items-center justify-between">
                  <span>Subtitle</span>
                  <span className="text-[10px] font-normal text-[#8E8E93]">
                    Single-line caption ({draft.subtitle.length}/180)
                  </span>
                </span>
                <input
                  maxLength={180}
                  placeholder="e.g. Waterproof double-stitched covers custom-fitted for every ride"
                  value={draft.subtitle}
                  onChange={(event) => setField('subtitle', event.target.value)}
                  className="mt-1 min-h-10 w-full rounded-xl bg-[#F2F2F7] px-3.5 py-2 text-base font-normal text-[#1C1C1E] ring-1 ring-black/[0.05] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 focus:outline-none sm:text-[13px]"
                />
              </label>

              {/* Google Font Typography Selector */}
              <div className="rounded-2xl bg-[#F2F2F7] p-3.5">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="ios-icon-tile grid h-7 w-7 place-items-center bg-[#5856D6] text-white">
                      <Type className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-[12px] font-bold text-[#1C1C1E]">
                        Google Font Headline Style
                      </p>
                      <p className="text-[10px] text-[#6E6E73]">
                        Curated Google Fonts with automatic optical sizing for titles &amp; subtitles
                      </p>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {BANNER_FONT_OPTIONS.map((option) => {
                    const selected = normalizeBannerFontStyle(draft.fontStyle) === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setField('fontStyle', option.id)}
                        className={`flex flex-col items-start rounded-xl p-2 text-left transition-all ${
                          selected
                            ? 'bg-white ring-2 ring-[#007AFF] shadow-2xs'
                            : 'bg-white/85 ring-1 ring-black/[0.06] hover:bg-white'
                        }`}
                      >
                        <span
                          className={`${option.className} text-xs leading-tight text-[#1C1C1E]`}
                        >
                          {option.label}
                        </span>
                        <span className="mt-0.5 text-[9px] font-medium text-[#8E8E93]">
                          {option.familyName}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="text-[11px] font-bold text-slate-700">
                Banner image
                <div
                  className="mt-1"
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    void uploadImage(event.dataTransfer.files?.[0]);
                  }}
                >
                  {draft.imageUrl ? (
                    <div className="relative overflow-hidden rounded-2xl border border-slate-200">
                      <div className="aspect-[3/2] w-full bg-slate-100">
                        <img
                          src={draft.imageUrl}
                          alt="Banner image preview"
                          className="h-full w-full object-cover"
                        />
                      </div>
                      {uploadingImage && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-white/85 text-[12px] font-semibold text-[#1C1C1E]">
                          <LoaderCircle className="h-5 w-5 animate-spin text-[#007AFF]" />
                          <span>Uploading…</span>
                        </div>
                      )}
                      <div className="absolute right-2.5 top-2.5 flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => imageInputRef.current?.click()}
                          disabled={uploadingImage}
                          className="rounded-full bg-white/95 px-3 py-1.5 text-[11px] font-semibold text-[#007AFF] shadow disabled:opacity-50"
                        >
                          Replace
                        </button>
                        <button
                          type="button"
                          onClick={() => setField('imageUrl', '')}
                          disabled={uploadingImage}
                          className="rounded-full bg-white/95 px-3 py-1.5 text-[11px] font-semibold text-[#FF3B30] shadow disabled:opacity-50"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => imageInputRef.current?.click()}
                      disabled={uploadingImage}
                      className="grid aspect-[3/2] w-full place-items-center rounded-2xl border-2 border-dashed border-[#007AFF]/35 bg-[#007AFF]/[0.04] text-center transition-colors hover:border-[#007AFF] hover:bg-[#007AFF]/[0.08] disabled:opacity-50"
                    >
                      <span className="pointer-events-none px-4">
                        {uploadingImage ? (
                          <LoaderCircle className="mx-auto h-6 w-6 animate-spin text-[#007AFF]" />
                        ) : (
                          <Upload className="mx-auto h-6 w-6 text-[#007AFF]" />
                        )}
                        <span className="mt-2 block text-[12px] font-semibold text-[#1C1C1E]">
                          {uploadingImage ? 'Uploading…' : 'Click or drop an image to upload'}
                        </span>
                        <span className="mt-1 block text-[11px] font-normal text-[#8E8E93]">
                          JPG, PNG, WEBP or GIF · up to 10MB
                        </span>
                      </span>
                    </button>
                  )}
                  <UploadProgressBar state={bannerUploadProgress.state} compact className="mt-2" />
                </div>
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={(event) => {
                    void uploadImage(event.target.files?.[0]);
                    event.currentTarget.value = '';
                  }}
                />
                <input
                  type="url"
                  value={draft.imageUrl}
                  onChange={(event) => setField('imageUrl', event.target.value)}
                  placeholder="…or paste an image URL (https://…)"
                  className="mt-2 min-h-10 w-full rounded-xl bg-[#F2F2F7] px-3.5 py-2 text-base font-normal text-[#1C1C1E] ring-1 ring-black/[0.05] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 focus:outline-none sm:text-[12px]"
                />
                <span className="mt-1 block text-[11px] font-normal text-[#8E8E93]">
                  Recommended: 1200 × 800 px (3:2 landscape). Automatically converted to WebP.
                </span>
              </label>

              <label className="text-[12px] font-semibold text-[#1C1C1E]">
                Button destination
                <span className="mt-1 block font-normal">
                  <BannerLinkPicker
                    value={draft.linkUrl}
                    onChange={(linkUrl) => setField('linkUrl', linkUrl)}
                  />
                </span>
              </label>

              {/* Promotional Schedule Section */}
              <div className="rounded-2xl bg-[#F2F2F7] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="ios-icon-tile grid h-7 w-7 place-items-center bg-[#FF9500] text-white">
                      <Calendar className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-[13px] font-bold text-[#1C1C1E]">
                        Promotional Schedule <span className="font-normal text-[#8E8E93]">(optional)</span>
                      </p>
                      <p className="text-[11px] text-[#6E6E73]">
                        Automatically activate and deactivate this banner by date &amp; time
                      </p>
                    </div>
                  </div>
                  {(draft.startsAt || draft.endsAt) && (
                    <button
                      type="button"
                      onClick={() => applySchedulePreset('always')}
                      className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#007AFF] ring-1 ring-black/[0.06] hover:bg-[#F2F2F7] transition-colors"
                    >
                      Clear schedule
                    </button>
                  )}
                </div>

                {/* Quick Schedule Presets */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-[#8E8E93] mr-1">Quick set:</span>
                  {[
                    { id: 'always' as const, label: 'Always on' },
                    { id: '24h' as const, label: 'Next 24h' },
                    { id: '7d' as const, label: '7 days' },
                    { id: '30d' as const, label: '30 days' },
                    { id: 'weekend' as const, label: 'This weekend' },
                  ].map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applySchedulePreset(preset.id)}
                      className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1C1C1E] ring-1 ring-black/[0.06] hover:text-[#007AFF] hover:ring-[#007AFF]/40 transition-colors"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                {/* Start & End Date/Time Inputs */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="min-w-0">
                    <div className="flex items-center justify-between">
                      <label htmlFor="banner-starts-at" className="text-[11px] font-semibold text-[#1C1C1E]">
                        Start date &amp; time
                      </label>
                      {draft.startsAt && (
                        <button
                          type="button"
                          onClick={() => setField('startsAt', '')}
                          className="text-[11px] font-semibold text-[#007AFF]"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <input
                      id="banner-starts-at"
                      type="datetime-local"
                      value={draft.startsAt || ''}
                      onChange={(event) => setField('startsAt', event.target.value)}
                      className="mt-1 min-h-10 w-full rounded-xl bg-white px-3 py-1.5 text-base font-medium text-[#1C1C1E] ring-1 ring-black/[0.06] focus:ring-2 focus:ring-[#007AFF]/35 focus:outline-none sm:text-xs"
                    />
                    <span className="mt-1 block text-[10px] text-[#8E8E93]">
                      Leave blank to start immediately
                    </span>
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center justify-between">
                      <label htmlFor="banner-ends-at" className="text-[11px] font-semibold text-[#1C1C1E]">
                        End date &amp; time
                      </label>
                      {draft.endsAt && (
                        <button
                          type="button"
                          onClick={() => setField('endsAt', '')}
                          className="text-[11px] font-semibold text-[#007AFF]"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <input
                      id="banner-ends-at"
                      type="datetime-local"
                      value={draft.endsAt || ''}
                      min={draft.startsAt || undefined}
                      onChange={(event) => setField('endsAt', event.target.value)}
                      className="mt-1 min-h-10 w-full rounded-xl bg-white px-3 py-1.5 text-base font-medium text-[#1C1C1E] ring-1 ring-black/[0.06] focus:ring-2 focus:ring-[#007AFF]/35 focus:outline-none sm:text-xs"
                    />
                    <span className="mt-1 block text-[10px] text-[#8E8E93]">
                      Leave blank to run indefinitely
                    </span>
                  </div>
                </div>

                {scheduleError && (
                  <p role="alert" className="rounded-xl bg-[#FF3B30]/10 px-3 py-2 text-[12px] font-semibold text-[#D70015]">
                    {scheduleError}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-[11px] ring-1 ring-black/[0.05]">
                  <span className="min-w-0 truncate font-medium text-[#6E6E73]">
                    {formatBannerScheduleWindow(draft.startsAt, draft.endsAt)}
                  </span>
                  <span className="shrink-0 font-semibold text-[#1C1C1E]">
                    Status: {draftBadgeMeta.label}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <label className="block text-[12px] font-semibold text-[#1C1C1E]">
                    Button label
                    <input
                      value={draft.buttonLabel}
                      onChange={(event) => setField('buttonLabel', event.target.value)}
                      className="mt-1 min-h-10 w-full rounded-xl bg-[#F2F2F7] px-3.5 py-2 text-base font-medium text-[#1C1C1E] ring-1 ring-black/[0.05] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 focus:outline-none sm:text-[13px]"
                    />
                  </label>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {['Shop now', 'Explore Catalog', 'View Offer', 'Custom Fitment'].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setField('buttonLabel', preset)}
                        className={`min-h-7 rounded-lg px-2.5 py-1 text-[10.5px] font-semibold transition-colors ${
                          draft.buttonLabel === preset
                            ? 'bg-[#007AFF] text-white'
                            : 'bg-[#F2F2F7] text-[#6E6E73] hover:bg-[#E5E5EA]'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex min-h-10 cursor-pointer items-center gap-2.5 self-start rounded-xl bg-[#F2F2F7] px-3.5 py-2.5 text-xs font-semibold text-[#1C1C1E] sm:mt-5">
                  <input
                    type="checkbox"
                    checked={draft.active}
                    onChange={(event) => setField('active', event.target.checked)}
                    className="h-4 w-4 accent-[#007AFF]"
                  />
                  <div>
                    <span className="block text-[13px] font-semibold text-[#1C1C1E]">Enabled</span>
                    <span className="block text-[11px] font-normal text-[#6E6E73]">
                      Uncheck to pause regardless of schedule
                    </span>
                  </div>
                </label>
              </div>
            </div>
            </div>

            <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[#E5E5EA] bg-[#F2F2F7]/90 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-xl sm:px-5">
              <button
                type="button"
                onClick={() => {
                  setScheduleError('');
                  setDraft(null);
                }}
                className="min-h-10 rounded-[12px] bg-white px-4 py-2 text-[13px] font-semibold text-[#1C1C1E] ring-1 ring-black/[0.08] hover:bg-[#F2F2F7]"
              >
                Cancel
              </button>
              <button
                disabled={saving}
                className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-[12px] bg-[#007AFF] px-4 py-2 text-[13px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6] active:scale-[0.98] disabled:opacity-50"
              >
                {saving && <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                {saving ? 'Saving…' : 'Save banner'}
              </button>
            </div>
          </form>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete this banner?"
        message={`This will remove “${pendingDelete?.title || 'this banner'}” and its uploaded image from Supabase Storage when it is not used elsewhere.`}
        confirmLabel={deleting ? 'Deleting…' : 'Delete banner'}
        confirmDisabled={deleting}
        confirmLoading={deleting}
        cancelDisabled={deleting}
        onConfirm={() => void confirmRemove()}
        onCancel={() => { if (!deleting) setPendingDelete(null); }}
      />
    </section>
  );
}

export function NotificationsView({
  notifications,
  customers,
  onRead,
  onReadAll,
  onCampaignDeleted,
  notify,
  focusCampaignId,
  onFocusHandled,
}: {
  notifications: AdminNotification[];
  customers: AdminCustomer[];
  onRead: (id: string) => void;
  onReadAll: () => void;
  onCampaignDeleted: (campaignId: string) => void;
  notify: (message: string) => void;
  focusCampaignId?: string | null;
  onFocusHandled?: () => void;
}) {
  const [campaigns, setCampaigns] = useState<AdminNotificationCampaign[]>(
    () => readSwrCache<AdminNotificationCampaign[]>('admin:campaigns') ?? [],
  );
  const [campaignsLoading, setCampaignsLoading] = useState(
    () => readSwrCache('admin:campaigns') === undefined,
  );
  const [campaignsError, setCampaignsError] = useState('');
  const [pendingCampaign, setPendingCampaign] = useState<AdminNotificationCampaign | null>(null);
  const [deletingCampaign, setDeletingCampaign] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<NotificationCategoryToggleFilter>('All');

  const categoryOptions: NotificationCategoryToggleFilter[] = ['All', 'Orders', 'Promotions', 'Support', 'System'];
  const filteredCampaigns = campaigns.filter((campaign) =>
    matchesNotificationCategoryToggle(campaign, categoryFilter),
  );
  const filteredInboxNotifications = notifications.filter((item) =>
    matchesNotificationCategoryToggle(item, categoryFilter),
  );
  const categoryCountFor = (category: NotificationCategoryToggleFilter) =>
    campaigns.filter((campaign) => matchesNotificationCategoryToggle(campaign, category)).length +
    notifications.filter((item) => matchesNotificationCategoryToggle(item, category)).length;

  const refreshCampaigns = useCallback(async (silent = false) => {
    if (!silent) setCampaignsLoading(true);
    try {
      const response = await loadAdminNotificationCampaigns();
      setCampaigns(response.data);
      if (!response.error) writeSwrCache('admin:campaigns', response.data);
      setCampaignsError(response.error?.message || '');
    } catch (error) {
      if (!silent) setCampaignsError(error instanceof Error ? error.message : 'Could not load sent notifications.');
    } finally {
      setCampaignsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshCampaigns(readSwrCache('admin:campaigns') !== undefined);
    return subscribePullToRefresh(() => refreshCampaigns(true));
  }, [refreshCampaigns]);

  const handledFocusId = useRef<string | null>(null);
  useEffect(() => {
    if (!focusCampaignId || campaignsLoading || handledFocusId.current === focusCampaignId) return;
    handledFocusId.current = focusCampaignId;
    const campaignRow = document.getElementById(`admin-campaign-${focusCampaignId}`);
    if (campaignRow) campaignRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
    else notify('This campaign is no longer in the recipient history; its activity record is still available.');
    onFocusHandled?.();
  }, [campaigns, campaignsLoading, focusCampaignId, notify, onFocusHandled]);

  const confirmDeleteCampaign = async () => {
    if (!pendingCampaign || deletingCampaign) return;
    setDeletingCampaign(true);
    setCampaignsError('');
    try {
      const result = await deleteAdminNotificationCampaign(
        pendingCampaign.campaign_id,
        pendingCampaign.image_url,
      );
      if (result.error) {
        setCampaignsError(result.error.message);
        return;
      }
      setCampaigns((current) => {
        const next = current.filter((item) => item.campaign_id !== pendingCampaign.campaign_id);
        writeSwrCache('admin:campaigns', next);
        return next;
      });
      onCampaignDeleted(pendingCampaign.campaign_id);
      notify(`Notification removed from ${result.count} recipient inbox${result.count === 1 ? '' : 'es'}.`);
      if (result.storageError) {
        notify(`Notification removed, but its Storage image could not be deleted: ${result.storageError.message}`);
      } else if (pendingCampaign.image_url) {
        notify('Notification and its Supabase Storage image deleted');
      }
      setPendingCampaign(null);
    } catch (error) {
      setCampaignsError(error instanceof Error ? error.message : 'Could not delete this notification.');
    } finally {
      setDeletingCampaign(false);
    }
  };

  return (
    <section>
      <div className="mb-4 overflow-hidden rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#6E6E73]">
              Activity center
            </p>
            <h2 className="mt-0.5 text-[24px] font-bold tracking-[-0.025em] text-[#1C1C1E] sm:text-[28px]">
              Notifications
            </h2>
            <p className="mt-1 text-[13px] text-[#6E6E73]">
              Compose an in-app campaign, then review notifications addressed to this administrator account.
            </p>
          </div>
          <button
            onClick={onReadAll}
            className="min-h-9 rounded-full bg-[#007AFF]/10 px-4 py-1.5 text-[13px] font-semibold text-[#007AFF] transition hover:bg-[#007AFF]/15"
          >
            Mark all as read
          </button>
        </div>

        <div className="mt-3.5 border-t border-[#E5E5EA] pt-3">
          <div
            role="tablist"
            aria-label="Filter notifications by category"
            className="no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-xl bg-[#F2F2F7] p-1"
          >
            {categoryOptions.map((category) => {
              const active = categoryFilter === category;
              const count = categoryCountFor(category);
              return (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategoryFilter(category)}
                  className={`inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 py-1 text-[12px] font-semibold transition-all whitespace-nowrap ${
                    active
                      ? 'bg-white text-[#007AFF] shadow-xs'
                      : 'text-[#6E6E73] hover:text-[#1C1C1E]'
                  }`}
                >
                  <span>{category}</span>
                  <span className={`text-[10.5px] tabular-nums ${active ? 'text-[#007AFF]/80' : 'text-[#8E8E93]'}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <AdminNotificationComposer
        customers={customers}
        notify={notify}
        onSent={(count) => {
          notify(`Notification sent to ${count} customer${count === 1 ? '' : 's'}.`);
          void refreshCampaigns();
        }}
      />
      <section className="mb-6">
        <div className="mb-2.5 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6E6E73]">Sent campaigns</p>
            <h3 className="mt-0.5 text-[16px] font-bold text-[#1C1C1E]">Notifications sent to customers</h3>
            <p className="mt-0.5 text-[12px] text-[#6E6E73]">Delete a campaign to remove it from every recipient’s inbox.</p>
          </div>
          <button type="button" onClick={() => void refreshCampaigns()} disabled={campaignsLoading} className="inline-flex min-h-9 items-center gap-1.5 self-start rounded-full bg-white px-3.5 py-1.5 text-[12px] font-semibold text-[#007AFF] ring-1 ring-black/[0.06] transition hover:bg-[#F2F2F7] disabled:opacity-50 sm:self-auto">
            <RefreshCw className={`h-3.5 w-3.5 ${campaignsLoading ? 'animate-spin text-[#007AFF]' : ''}`} aria-hidden="true" />
            {campaignsLoading ? 'Refreshing…' : 'Refresh history'}
          </button>
        </div>
        {campaignsError && <p role="alert" className="mb-3 rounded-2xl bg-[#FF9500]/10 px-3.5 py-2.5 text-[12px] font-medium text-[#9A5B00] ring-1 ring-[#FF9500]/25">{campaignsError}</p>}
        <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          {campaignsLoading ? (
            <div className="divide-y divide-[#E5E5EA] p-3.5 space-y-2.5">
              <p className="sr-only">Loading sent notifications…</p>
              {Array.from({ length: 2 }).map((_, idx) => (
                <div key={idx} className="flex items-center gap-3 py-1.5">
                  <div className="h-12 w-14 shrink-0 rounded-xl bg-[#E5E5EA] animate-shimmer" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="h-3.5 w-44 max-w-full rounded-lg bg-[#E5E5EA] animate-shimmer" />
                    <div className="h-3 w-64 max-w-full rounded-lg bg-[#F2F2F7] animate-shimmer" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredCampaigns.length ? (
            <div className="divide-y divide-[#E5E5EA]">
              {filteredCampaigns.map((campaign) => (
                <article id={`admin-campaign-${campaign.campaign_id}`} key={campaign.campaign_id} className="flex min-w-0 flex-col gap-3 p-4 transition-colors hover:bg-[#F2F2F7]/50 sm:flex-row sm:items-center">
                  {campaign.image_url ? (
                    <img src={campaign.image_url} alt="" className="h-12 w-16 shrink-0 rounded-xl object-cover shadow-2xs" />
                  ) : (
                    <span className="ios-icon-tile grid h-10 w-10 shrink-0 place-items-center bg-[#FF3B30] text-white"><Bell className="h-4 w-4" /></span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="max-w-full break-words text-[14px] font-semibold text-[#1C1C1E] sm:truncate">{campaign.title}</h4>
                      <span className="rounded-full bg-[#F2F2F7] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#6E6E73]">{campaign.kind}</span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 break-words text-[12px] leading-relaxed text-[#6E6E73]">{campaign.body}</p>
                    <p className="mt-1.5 text-[11px] font-medium text-[#8E8E93] tabular-nums">{campaign.recipient_count} recipient{campaign.recipient_count === 1 ? '' : 's'} · {dateLabel(campaign.created_at)}</p>
                  </div>
                  <button type="button" onClick={() => setPendingCampaign(campaign)} className="inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#FF3B30]/10 px-3 py-1.5 text-[12px] font-semibold text-[#FF3B30] transition hover:bg-[#FF3B30]/15">
                    <Trash2 className="h-3.5 w-3.5" />Delete for everyone
                  </button>
                </article>
              ))}
            </div>
          ) : (
            <div className="p-9 text-center">
              <span className="ios-icon-tile mx-auto grid h-10 w-10 place-items-center bg-[#8E8E93] text-white"><Bell className="h-4 w-4" /></span>
              <p className="mt-2.5 text-[14px] font-semibold text-[#1C1C1E]">
                {campaigns.length > 0 && categoryFilter !== 'All'
                  ? `No ${categoryFilter.toLowerCase()} campaigns found`
                  : 'No active sent notifications'}
              </p>
              <p className="mt-1 text-[12px] text-[#8E8E93]">
                {campaigns.length > 0 && categoryFilter !== 'All'
                  ? 'Switch category filters to view all sent campaigns.'
                  : 'Notifications you send will appear here for up to 7 days.'}
              </p>
              {campaigns.length > 0 && categoryFilter !== 'All' && (
                <button
                  type="button"
                  onClick={() => setCategoryFilter('All')}
                  className="mt-3 min-h-9 rounded-full bg-[#007AFF]/10 px-4 py-1.5 text-[12px] font-semibold text-[#007AFF] hover:bg-[#007AFF]/15"
                >
                  Show all categories
                </button>
              )}
            </div>
          )}
        </div>
      </section>
      <div className="mb-2.5 mt-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6E6E73]">Admin inbox</p>
        <h3 className="mt-0.5 text-[16px] font-bold text-[#1C1C1E]">Notifications for this administrator</h3>
      </div>
      <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        {filteredInboxNotifications.length ? (
          filteredInboxNotifications.map((item) => (
            <article
              key={item.id}
              className={`flex flex-wrap items-start gap-3 border-b border-[#E5E5EA] p-4 last:border-0 sm:flex-nowrap sm:gap-3 ${item.read_at ? 'bg-white' : 'bg-[#007AFF]/[0.04]'}`}
            >
              <span className="ios-icon-tile grid h-8 w-8 shrink-0 place-items-center bg-[#007AFF] text-white">
                <Bell className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="break-words text-[13px] font-semibold text-[#1C1C1E]">{item.title}</p>
                <p className="mt-0.5 break-words text-[12px] leading-relaxed text-[#6E6E73]">{item.body}</p>
                {item.image_url && <img src={item.image_url} alt="" className="mt-2.5 max-h-28 max-w-full w-auto rounded-xl object-cover shadow-2xs" />}
                <p className="mt-1.5 text-[11px] text-[#8E8E93]">{dateLabel(item.created_at)}</p>
              </div>
              {!item.read_at && (
                <button
                  onClick={() => onRead(item.id)}
                  className="min-h-8 shrink-0 self-center rounded-full bg-[#007AFF]/10 px-3 py-1 text-[12px] font-semibold text-[#007AFF] transition hover:bg-[#007AFF]/15"
                >
                  Mark read
                </button>
              )}
            </article>
          ))
        ) : (
          <div className="p-10 text-center text-xs font-semibold text-slate-400">
            {notifications.length > 0 && categoryFilter !== 'All' ? (
              <div className="space-y-2.5">
                <p>No {categoryFilter.toLowerCase()} notifications in your admin inbox.</p>
                <button
                  type="button"
                  onClick={() => setCategoryFilter('All')}
                  className="min-h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  Show all categories
                </button>
              </div>
            ) : (
              'No notifications for this admin account.'
            )}
          </div>
        )}
      </div>
      <ConfirmDialog
        open={Boolean(pendingCampaign)}
        title="Delete this notification?"
        message={`This will remove “${pendingCampaign?.title || 'this notification'}” from ${pendingCampaign?.recipient_count || 0} recipient inboxes. This cannot be undone.`}
        confirmLabel={deletingCampaign ? 'Deleting…' : 'Delete for everyone'}
        onConfirm={() => void confirmDeleteCampaign()}
        onCancel={() => { if (!deletingCampaign) setPendingCampaign(null); }}
      />
    </section>
  );
}

function TopProductThumbnail({ src, alt }: { src: string | null; alt: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src && failedSrc !== src);
  return (
    <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50 shadow-2xs">
      {showImage ? (
        <img
          src={src!}
          alt={alt}
          loading="lazy"
          onError={() => setFailedSrc(src)}
          className="h-full w-full object-cover"
        />
      ) : (
        <Package className="h-4 w-4 text-slate-300" />
      )}
    </div>
  );
}

export function ReportsView({
  metrics,
  orders,
  products = [],
  onExport,
  onNavigate,
}: {
  metrics: Record<string, number> | null;
  orders: AdminOrderRecord[];
  products?: Product[];
  onExport: () => void;
  onNavigate: (section: 'orders' | 'products' | 'customers') => void;
}) {
  const productsById = new Map(products.map((product) => [product.id, product]));
  const productsByName = new Map(
    products.map((product) => [product.title.trim().toLowerCase(), product]),
  );

  const paidOrders = orders.filter(
    (order) => order.paymentStatus === 'PAID' || order.status === 'COMPLETED',
  );
  const items = new Map<
    string,
    {
      key: string;
      name: string;
      categoryLabel: string | null;
      quantity: number;
      revenue: number;
      image: string | null;
    }
  >();
  paidOrders.forEach((order) =>
    order.items.forEach((item) => {
      const rawName = (item.product_name || 'Product').trim() || 'Product';
      const normalizedName = rawName.toLowerCase();
      const matchedProduct =
        (item.product_id ? productsById.get(item.product_id) : undefined) ||
        productsByName.get(normalizedName);
      const key = matchedProduct?.id || normalizedName;
      const quantity = Number(item.quantity || 1);
      const revenue = Number(item.unit_price || 0) * quantity;
      const resolvedImage = resolveOrderItemProductImage(item, productsById, productsByName);
      const existing = items.get(key);
      if (existing) {
        existing.quantity += quantity;
        existing.revenue += revenue;
        if (!existing.image && resolvedImage) existing.image = resolvedImage;
        if (!existing.categoryLabel && matchedProduct?.categoryLabel) {
          existing.categoryLabel = matchedProduct.categoryLabel;
        }
      } else {
        items.set(key, {
          key,
          name: matchedProduct?.title || rawName,
          categoryLabel: matchedProduct?.categoryLabel || null,
          quantity,
          revenue,
          image: resolvedImage,
        });
      }
    }),
  );
  const leaders = [...items.values()].sort((a, b) => b.quantity - a.quantity).slice(0, 5);
  const maxLeaderQty = Math.max(1, ...leaders.map((leader) => leader.quantity));
  return (
    <section>
      <div className="mb-4 overflow-hidden rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#6E6E73]">
              Business intelligence
            </p>
            <h2 className="mt-0.5 text-[24px] font-bold tracking-[-0.025em] text-[#1C1C1E] sm:text-[28px]">
              Reports
            </h2>
            <p className="mt-1 text-[13px] text-[#6E6E73]">
              Aggregate figures from the admin metrics RPC and the latest 100 orders.
            </p>
          </div>
          <button
            onClick={onExport}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-[14px] bg-[#007AFF] px-4 py-2 text-[14px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6] active:scale-[0.98]"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Summary label="Total orders" value={metrics?.total_orders ?? 0} />
        <Summary label="Revenue" value={money(metrics?.total_revenue ?? 0)} />
        <Summary label="Verified payments" value={metrics?.verified_payments ?? 0} />
        <Summary label="Customers" value={metrics?.total_customers ?? 0} />
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-[16px] font-bold text-[#1C1C1E]">Order status summary</h3>
            <span className="rounded-full bg-[#F2F2F7] px-2.5 py-0.5 text-[11px] font-semibold text-[#6E6E73] tabular-nums">
              {orders.length} analyzed
            </span>
          </div>
          <div className="mt-3 space-y-2.5">
            {[
              'NEW',
              'CONFIRMED',
              'PREPARING',
              'READY_FOR_PICKUP',
              'PICKED_UP',
              'COMPLETED',
              'CANCELLED',
            ].map((status) => {
              const count = orders.filter((order) => order.status === status).length;
              const pct = orders.length ? Math.round((count / orders.length) * 100) : 0;
              return (
                <div key={status}>
                  <div className="mb-1 flex justify-between text-[12px]">
                    <span className="font-semibold text-[#1C1C1E]">{status.replaceAll('_', ' ')}</span>
                    <span className="font-medium text-[#6E6E73] tabular-nums">
                      {count} · {pct}%
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-[#F2F2F7]">
                    <div
                      className="h-full rounded-full bg-[#007AFF] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <button
            onClick={() => onNavigate('orders')}
            className="mt-4 inline-flex items-center gap-1 rounded-full bg-[#007AFF]/10 px-3.5 py-1.5 text-[12px] font-semibold text-[#007AFF] transition hover:bg-[#007AFF]/15"
          >
            Open orders →
          </button>
        </div>
        <div className="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
          <h3 className="text-[16px] font-bold text-[#1C1C1E]">Top selling products</h3>
          <div className="mt-2.5 divide-y divide-[#E5E5EA]">
            {leaders.map((leader, idx) => {
              const sharePct = Math.max(12, Math.round((leader.quantity / maxLeaderQty) * 100));
              return (
                <div key={leader.key} className="py-2.5">
                  <div className="flex items-center gap-2.5">
                    <div className="relative shrink-0">
                      <TopProductThumbnail src={leader.image} alt={leader.name} />
                      <span className="absolute -left-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-md bg-[#007AFF] font-mono text-[9.5px] font-bold text-white shadow-xs ring-2 ring-white">
                        0{idx + 1}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="min-w-0 truncate text-[13px] font-semibold text-[#1C1C1E]">
                          {leader.name}
                        </span>
                        <b className="shrink-0 rounded-full bg-[#34C759]/12 px-2 py-0.5 text-[10.5px] font-semibold text-[#248A3D] tabular-nums">
                          {leader.quantity} sold
                        </b>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-[#8E8E93]">
                        <span className="truncate">{leader.categoryLabel || 'Seat cover & accessory'}</span>
                        {leader.revenue > 0 && (
                          <span className="shrink-0 font-semibold text-[#1C1C1E] tabular-nums">
                            {money(leader.revenue)}
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#F2F2F7]">
                        <div
                          className="h-full rounded-full bg-[#007AFF]"
                          style={{ width: `${sharePct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
            {!leaders.length && (
              <p className="py-8 text-center text-[13px] text-[#8E8E93]">
                No completed or paid item data in the latest 100 orders.
              </p>
            )}
          </div>
          <button
            onClick={() => onNavigate('products')}
            className="mt-4 inline-flex items-center gap-1 rounded-full bg-[#007AFF]/10 px-3.5 py-1.5 text-[12px] font-semibold text-[#007AFF] transition hover:bg-[#007AFF]/15"
          >
            Open products →
          </button>
        </div>
      </div>
      <div className="mt-4 rounded-2xl bg-[#007AFF]/[0.06] p-3.5 text-[12px] leading-relaxed text-[#0051A8] ring-1 ring-[#007AFF]/15">
        <b>Data note:</b> KPI totals come from the secured database function. Product/status
        breakdowns are calculated from the most recent 100 order rows currently loaded.
      </div>
    </section>
  );
}

function Summary({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <p className="text-[12px] font-medium text-[#6E6E73]">{label}</p>
      <p className="mt-1 text-[24px] font-bold tracking-[-0.02em] text-[#1C1C1E] tabular-nums">{value}</p>
    </div>
  );
}
