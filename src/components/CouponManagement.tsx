import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock3,
  Edit3,
  Eye,
  Filter,
  Loader2,
  Plus,
  Search,
  Tag,
  TicketPercent,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  disableAdminCoupon,
  deleteUnusedAdminCoupon,
  loadAdminCoupons,
  notifyCouponAudience,
  loadCouponProducts,
  loadCouponUsages,
  saveAdminCoupon,
  getCouponStatus,
  type CouponApplyTo,
  type CouponEligibility,
  type CouponPayload,
  type CouponProductChoice,
  type CouponRecord,
  type CouponStatus,
  type CouponAnalyticsSummary,
  type DiscountType,
  type CouponUsageRecord,
} from '../lib/supabaseCoupons';
import { loadAdminCustomers, type AdminCustomer } from '../lib/supabaseAdmin';
import { ConfirmDialog } from './ConfirmDialog';
import { invalidateSwrCache, readSwrCache, writeSwrCache } from '../lib/swrCache';
import { subscribePullToRefresh } from '../lib/pullToRefresh';

const IST = 'Asia/Kolkata';
const categories = [
  { id: 'bike', label: 'Bike Covers' },
  { id: 'scooter', label: 'Scooter Covers' },
  { id: 'toto', label: 'Toto Covers' },
  { id: 'cushion', label: 'Cushions' },
  { id: 'accessory', label: 'Accessories' },
];
const filters: Array<'All' | CouponStatus> = ['All', 'ACTIVE', 'SCHEDULED', 'EXPIRED', 'DISABLED', 'USAGE_LIMIT_REACHED'];
const statusLabels: Record<CouponStatus, string> = {
  ACTIVE: 'Active', SCHEDULED: 'Scheduled', EXPIRED: 'Expired', DISABLED: 'Disabled', USAGE_LIMIT_REACHED: 'Usage limit reached',
};
const badgeClass: Record<CouponStatus, string> = {
  ACTIVE: 'bg-[#34C759]/12 text-[#248A3D] ring-[#34C759]/25',
  SCHEDULED: 'bg-[#007AFF]/10 text-[#007AFF] ring-[#007AFF]/20',
  EXPIRED: 'bg-[#F2F2F7] text-[#6E6E73] ring-black/[0.06]',
  DISABLED: 'bg-[#FF3B30]/10 text-[#FF3B30] ring-[#FF3B30]/20',
  USAGE_LIMIT_REACHED: 'bg-[#FF9500]/12 text-[#9A5B00] ring-[#FF9500]/25',
};
const money = (amount: number) => `₹${Number(amount || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const formatIST = (value: string) => new Intl.DateTimeFormat('en-IN', {
  day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: IST,
}).format(new Date(value));
const inputIST = (value: string) => {
  if (!value) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(value)).reduce<Record<string, string>>((result, item) => ({ ...result, [item.type]: item.value }), {});
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
};
const asTimestamp = (value: string) => `${value}:00+05:30`;

interface CouponFormState {
  id?: string;
  code: string;
  discount_type: DiscountType;
  discount_value: string;
  max_discount: string;
  minimum_order_value: string;
  starts_at: string;
  expires_at: string;
  usage_limit: string;
  per_customer_limit: string;
  eligibility: CouponEligibility;
  apply_to: CouponApplyTo;
  product_ids: string[];
  category_keys: string[];
  description: string;
  is_enabled: boolean;
  notify_audience: 'ALL' | 'SELECTED' | 'NONE';
  notification_user_ids: string[];
}

const freshForm = (): CouponFormState => {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  return {
    code: '',
    discount_type: 'PERCENTAGE',
    discount_value: '10',
    max_discount: '',
    minimum_order_value: '0',
    starts_at: inputIST(now.toISOString()),
    expires_at: inputIST(expiresAt.toISOString()),
    usage_limit: '',
    per_customer_limit: '',
    eligibility: 'EVERYONE',
    apply_to: 'ALL_PRODUCTS',
    product_ids: [],
    category_keys: [],
    description: '',
    is_enabled: false,
    notify_audience: 'ALL',
    notification_user_ids: [],
  };
};

const inputClass = 'mt-1 min-h-10 w-full rounded-xl bg-[#F2F2F7] px-3.5 py-2 text-base sm:text-[13px] font-medium text-[#1C1C1E] outline-none ring-1 ring-black/[0.05] transition focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35';
const labelClass = 'block text-xs font-semibold text-[#6E6E73]';

export const CouponManagement: React.FC<{
  notify: (message: string) => void;
  focusCouponId?: string | null;
  onFocusHandled?: () => void;
}> = ({ notify, focusCouponId, onFocusHandled }) => {
  const initialCouponCache = readSwrCache<{ coupons: CouponRecord[]; products: CouponProductChoice[]; customers: AdminCustomer[] }>('admin:coupons');
  const [coupons, setCoupons] = useState<CouponRecord[]>(() => initialCouponCache?.coupons ?? []);
  const [products, setProducts] = useState<CouponProductChoice[]>(() => initialCouponCache?.products ?? []);
  const [customers, setCustomers] = useState<AdminCustomer[]>(() => initialCouponCache?.customers ?? []);
  const [loading, setLoading] = useState(() => !initialCouponCache);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'All' | CouponStatus>('All');
  const [form, setForm] = useState<CouponFormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [details, setDetails] = useState<CouponRecord | null>(null);
  const [usageRows, setUsageRows] = useState<CouponUsageRecord[]>([]);
  const [usageSummary, setUsageSummary] = useState<CouponAnalyticsSummary>({ total_uses: 0, remaining_uses: 0, total_discount_given: 0 });
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [pendingAction, setPendingAction] = useState<{ type: 'disable' | 'delete'; coupon: CouponRecord } | null>(null);

  const refresh = async (silent = false) => {
    if (!silent) setLoading(true);
    const [couponResponse, productResponse, customerResponse] = await Promise.all([loadAdminCoupons(), loadCouponProducts(), loadAdminCustomers()]);
    setLoading(false);
    if (couponResponse.error) {
      if (!silent) {
        setError(couponResponse.error);
        setCoupons([]);
      }
      return;
    }
    setError('');
    setCoupons(couponResponse.data);
    const nextProducts = productResponse.error ? products : productResponse.data;
    const nextCustomers = customerResponse.error ? customers : customerResponse.data;
    if (!productResponse.error) setProducts(productResponse.data);
    if (!customerResponse.error) setCustomers(customerResponse.data);
    writeSwrCache('admin:coupons', { coupons: couponResponse.data, products: nextProducts, customers: nextCustomers });
  };

  useEffect(() => {
    void refresh(readSwrCache('admin:coupons') !== undefined);
    return subscribePullToRefresh(() => refresh(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const counts = useMemo(() => {
    const now = Date.now();
    return coupons.reduce<Record<string, number>>((acc, coupon) => {
      const status = getCouponStatus(coupon, now);
      acc[status] = (acc[status] || 0) + 1;
      return acc;
    }, {});
  }, [coupons]);

  const visibleCoupons = useMemo(() => coupons.filter((coupon) => {
    const matchesText = `${coupon.code} ${coupon.description || ''}`.toLowerCase().includes(query.trim().toLowerCase());
    const matchesFilter = filter === 'All' || getCouponStatus(coupon) === filter;
    return matchesText && matchesFilter;
  }), [coupons, filter, query]);

  const openCreate = () => { setForm(freshForm()); setProductSearch(''); };
  const openEdit = useCallback((coupon: CouponRecord) => {
    setForm({
      id: coupon.id,
      code: coupon.code,
      discount_type: coupon.discount_type,
      discount_value: String(coupon.discount_value),
      max_discount: coupon.max_discount === null ? '' : String(coupon.max_discount),
      minimum_order_value: String(coupon.minimum_order_value),
      starts_at: inputIST(coupon.starts_at),
      expires_at: inputIST(coupon.expires_at),
      usage_limit: coupon.usage_limit === null ? '' : String(coupon.usage_limit),
      per_customer_limit: coupon.per_customer_limit === null ? '' : String(coupon.per_customer_limit),
      eligibility: coupon.eligibility,
      apply_to: coupon.apply_to,
      product_ids: (coupon.coupon_products || []).map((item) => item.product_id),
      category_keys: (coupon.coupon_categories || []).map((item) => item.category_key),
      description: coupon.description || '',
      is_enabled: coupon.is_enabled,
      notify_audience: 'NONE',
      notification_user_ids: [],
    });
    setProductSearch('');
  }, []);

  const handledFocusId = useRef<string | null>(null);
  useEffect(() => {
    if (!focusCouponId || loading || handledFocusId.current === focusCouponId) return;
    handledFocusId.current = focusCouponId;
    if (error) {
      notify(`Could not open the selected coupon: ${error}`);
      onFocusHandled?.();
      return;
    }
    const coupon = coupons.find((item) => item.id === focusCouponId);
    if (!coupon) {
      notify('This coupon was removed; its audit details remain in Activity.');
      onFocusHandled?.();
      return;
    }
    setFilter('All');
    setQuery(coupon.code);
    openEdit(coupon);
    window.setTimeout(() => document.getElementById(`admin-coupon-${focusCouponId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
    onFocusHandled?.();
  }, [coupons, error, focusCouponId, loading, notify, onFocusHandled, openEdit]);

  const showDetails = async (coupon: CouponRecord) => {
    setDetails(coupon);
    setDetailsLoading(true);
    const response = await loadCouponUsages(coupon.id);
    setUsageRows(response.data);
    setUsageSummary(response.summary);
    setDetailsLoading(false);
    if (response.error) notify(response.error);
  };

  const requestDisable = (coupon: CouponRecord) => setPendingAction({ type: 'disable', coupon });
  const requestDelete = (coupon: CouponRecord) => setPendingAction({ type: 'delete', coupon });
  const handleDisable = async (coupon: CouponRecord) => {
    const response = await disableAdminCoupon(coupon.id);
    if (response.error) { notify(response.error); return; }
    invalidateSwrCache('public:customer-coupons');
    notify(`${coupon.code} disabled`);
    await refresh(true);
  };

  const handleDelete = async (coupon: CouponRecord) => {
    const response = await deleteUnusedAdminCoupon(coupon.id);
    if (response.error) { notify(response.error); return; }
    invalidateSwrCache('public:customer-coupons');
    notify(`${coupon.code} deleted`);
    await refresh(true);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form || saving) return;
    const code = form.code.toUpperCase().replace(/\s+/g, '');
    if (!/^[A-Z0-9_-]{3,40}$/.test(code)) { notify('Use 3–40 letters, numbers, underscores or hyphens for the code.'); return; }
    const value = Number(form.discount_value);
    if (!Number.isFinite(value) || value <= 0 || (form.discount_type === 'PERCENTAGE' && value > 100)) { notify('Enter a valid discount value.'); return; }
    const maxDiscount = form.discount_type === 'PERCENTAGE' && form.max_discount.trim() ? Number(form.max_discount) : null;
    if (maxDiscount !== null && (!Number.isFinite(maxDiscount) || maxDiscount <= 0)) { notify('Max discount must be greater than 0.'); return; }
    const minOrderValue = Number(form.minimum_order_value || 0);
    if (!Number.isFinite(minOrderValue) || minOrderValue < 0) { notify('Minimum order value cannot be negative.'); return; }
    const usageLimit = form.usage_limit.trim() ? Number(form.usage_limit) : null;
    if (usageLimit !== null && (!Number.isInteger(usageLimit) || usageLimit <= 0)) { notify('Usage limit must be a positive whole number.'); return; }
    const perCustomerLimit = form.per_customer_limit.trim() ? Number(form.per_customer_limit) : null;
    if (perCustomerLimit !== null && (!Number.isInteger(perCustomerLimit) || perCustomerLimit <= 0)) { notify('Per-customer limit must be a positive whole number.'); return; }
    if (usageLimit !== null && perCustomerLimit !== null && perCustomerLimit > usageLimit) { notify('Per-customer limit cannot exceed the total usage limit.'); return; }
    if (!form.starts_at || !form.expires_at || new Date(asTimestamp(form.expires_at)) <= new Date(asTimestamp(form.starts_at))) { notify('Expiry must be after the start time.'); return; }
    if (form.apply_to === 'SELECTED_PRODUCTS' && form.product_ids.length === 0) { notify('Select at least one product.'); return; }
    if (form.apply_to === 'SELECTED_CATEGORIES' && form.category_keys.length === 0) { notify('Select at least one category.'); return; }
    const payload: CouponPayload = {
      ...(form.id ? { id: form.id } : {}),
      code,
      discount_type: form.discount_type,
      discount_value: value,
      max_discount: maxDiscount,
      minimum_order_value: minOrderValue,
      starts_at: asTimestamp(form.starts_at),
      expires_at: asTimestamp(form.expires_at),
      usage_limit: usageLimit,
      per_customer_limit: perCustomerLimit,
      eligibility: form.eligibility,
      apply_to: form.apply_to,
      product_ids: form.apply_to === 'SELECTED_PRODUCTS' ? form.product_ids : [],
      category_keys: form.apply_to === 'SELECTED_CATEGORIES' ? form.category_keys : [],
      description: form.description.trim() || null,
      is_enabled: form.is_enabled,
    };
    setSaving(true);
    try {
      const response = await saveAdminCoupon(payload);
      if (response.error) { notify(response.error); return; }
      let notificationMessage = '';
      if (!form.id && form.notify_audience !== 'NONE' && response.data?.id) {
        const recipients = form.notify_audience === 'ALL' ? null : form.notification_user_ids;
        if (recipients !== null && recipients.length === 0) {
          notificationMessage = ' No customers were selected for notification.';
        } else {
          const notificationResponse = await notifyCouponAudience(response.data.id, recipients);
          notificationMessage = notificationResponse.error
            ? ` Notification failed: ${notificationResponse.error}`
            : ` ${notificationResponse.count} customer notification${notificationResponse.count === 1 ? '' : 's'} sent.`;
        }
      }
      invalidateSwrCache('public:customer-coupons');
      notify(`Coupon ${code} ${form.id ? 'updated' : 'created'} successfully.${notificationMessage}`);
      setForm(null);
      await refresh(true);
    } finally {
      setSaving(false);
    }
  };

  const filteredProducts = products.filter((product) => product.name.toLowerCase().includes(productSearch.toLowerCase()));

  return <div className="max-w-full space-y-4 overflow-x-hidden">
    <div className="flex flex-col justify-between gap-3 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:flex-row sm:items-center sm:p-5">
      <div>
        <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#6E6E73]">
          Dashboard / Marketing
        </p>
        <h2 className="mt-0.5 text-[24px] font-bold tracking-[-0.025em] text-[#1C1C1E] sm:text-[28px]">Coupons</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-[#6E6E73]">Create and manage promotional coupons for Rofik Godi Centre customers.</p>
      </div>
      <button onClick={openCreate} disabled={Boolean(error)} className="group/cta inline-flex min-h-10 items-center justify-center gap-1.5 rounded-[14px] bg-[#007AFF] px-4 py-2 text-[14px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"><Plus className="h-4 w-4" />Create Coupon</button>
    </div>

    {error && <div className="flex items-start gap-3 rounded-2xl bg-[#FF9500]/10 p-4 text-xs text-[#9A5B00] ring-1 ring-[#FF9500]/25"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><div className="min-w-0"><p className="font-bold">Coupon management is protected</p><p className="mt-1 text-xs leading-relaxed break-words">{error}</p><button onClick={() => void refresh()} className="mt-2.5 min-h-9 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1C1C1E] ring-1 ring-black/[0.08]">Retry connection</button></div></div>}

    {!error && <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3"><Metric label="Total coupons" value={String(coupons.length)} icon={<TicketPercent className="h-[18px] w-[18px] stroke-[2]" />} tone="bg-[#AF52DE] text-white" loading={loading} /><Metric label="Currently active" value={String(counts.ACTIVE || 0)} icon={<CheckCircle2 className="h-[18px] w-[18px] stroke-[2]" />} tone="bg-[#34C759] text-white" loading={loading} /><Metric label="Total redemptions" value={coupons.reduce((sum, coupon) => sum + coupon.used_count, 0).toLocaleString('en-IN')} icon={<BarChart3 className="h-[18px] w-[18px] stroke-[2]" />} tone="bg-[#007AFF] text-white" loading={loading} /></div>
      <div className="flex flex-col gap-2.5 rounded-2xl bg-white p-3 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] md:flex-row md:items-center md:justify-between">
        <div className="relative min-w-0 w-full md:max-w-sm"><Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8E8E93]" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by coupon code" className="min-h-10 w-full rounded-xl bg-[#F2F2F7] py-1.5 pl-9 pr-3 text-base sm:text-[13px] font-medium text-[#1C1C1E] outline-none focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35" /></div>
        <div className="flex max-w-full min-w-0 items-center gap-1.5 overflow-x-auto pb-1 md:pb-0"><Filter className="h-3.5 w-3.5 shrink-0 text-[#8E8E93]" />{filters.map((value) => <button key={value} onClick={() => setFilter(value)} className={`shrink-0 min-h-8 whitespace-nowrap rounded-full px-3 py-1 text-[11px] font-semibold transition ${filter === value ? 'bg-[#007AFF] text-white shadow-xs' : 'bg-[#F2F2F7] text-[#6E6E73] hover:bg-[#E5E5EA]'}`}>{value === 'All' ? `All (${coupons.length})` : `${statusLabels[value]} (${counts[value] || 0})`}</button>)}</div>
      </div>
      <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        {loading ? <div className="divide-y divide-[#E5E5EA]"><div className="flex items-center justify-center gap-2 py-5 text-xs font-semibold text-[#8E8E93]"><Loader2 className="h-4 w-4 animate-spin text-[#007AFF]" />Loading coupons…</div>{[0, 1, 2].map((row) => <div key={row} className="grid grid-cols-1 gap-3 px-4 py-3.5 md:grid-cols-4"><div className="flex items-center gap-3"><div className="skeleton-shimmer h-9 w-9 rounded-[9px] bg-black/[0.08]" /><div className="space-y-1.5"><div className="skeleton-shimmer h-3.5 w-24 rounded-full bg-black/[0.08]" /><div className="skeleton-shimmer h-2.5 w-32 rounded-full bg-[#F2F2F7]" /></div></div><div className="space-y-1.5"><div className="skeleton-shimmer h-2.5 w-20 rounded-full bg-[#F2F2F7]" /><div className="skeleton-shimmer h-3 w-28 rounded-full bg-black/[0.08]" /></div><div className="skeleton-shimmer h-5 w-20 rounded-full bg-black/[0.08]" /><div className="skeleton-shimmer ml-auto h-7 w-20 rounded-lg bg-[#F2F2F7]" /></div>)}</div> : visibleCoupons.length === 0 ? <div className="px-6 py-12 text-center"><span className="ios-icon-tile mx-auto inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#AF52DE] text-white"><Tag className="h-[18px] w-[18px] stroke-[2]" /></span><h3 className="mt-3 text-[15px] font-bold text-[#1C1C1E]">{coupons.length ? 'No coupons match this view' : 'No coupons yet'}</h3><p className="mt-1 text-[13px] text-[#6E6E73]">Create a coupon to start a campaign; usage limits are enforced by the database.</p>{!coupons.length && <button onClick={openCreate} className="mt-3.5 inline-flex min-h-10 items-center justify-center gap-1.5 rounded-[14px] bg-[#007AFF] px-4 py-2 text-[13px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6] active:scale-[0.98]"><Plus className="h-4 w-4 text-white" />Create your first coupon</button>}</div> : <div className="divide-y divide-[#E5E5EA]">{visibleCoupons.map((coupon) => <CouponRow key={coupon.id} coupon={coupon} onEdit={() => openEdit(coupon)} onDetails={() => void showDetails(coupon)} onDisable={() => requestDisable(coupon)} onDelete={() => requestDelete(coupon)} notify={notify} />)}</div>}
      </div>
      <p className="flex items-center gap-2.5 text-[12px] text-[#8E8E93]"><ShieldGlyph /><span>Coupon checks and final order totals are calculated by secure Supabase functions, not by this page.</span></p>
    </>}

    {form && <CouponFormModal form={form} setForm={setForm} saving={saving} products={filteredProducts} customers={customers} productSearch={productSearch} setProductSearch={setProductSearch} onClose={() => setForm(null)} onSubmit={handleSubmit} />}
    <ConfirmDialog open={Boolean(pendingAction)} title={pendingAction?.type === 'disable' ? 'Disable coupon?' : 'Delete coupon?'} message={pendingAction?.type === 'disable' ? `Customers will no longer be able to use ${pendingAction?.coupon.code}.` : `Delete unused coupon ${pendingAction?.coupon.code}? This cannot be undone.`} confirmLabel={pendingAction?.type === 'disable' ? 'Disable coupon' : 'Delete coupon'} onCancel={() => setPendingAction(null)} onConfirm={() => { const action = pendingAction; setPendingAction(null); if (action?.type === 'disable') void handleDisable(action.coupon); if (action?.type === 'delete') void handleDelete(action.coupon); }} />
    {details && <CouponDetailsModal coupon={details} usageRows={usageRows} summary={usageSummary} loading={detailsLoading} onClose={() => setDetails(null)} />}
  </div>;
};

const Metric: React.FC<{ label: string; value: string; icon: React.ReactNode; tone: string; loading?: boolean }> = ({ label, value, icon, tone, loading }) => (
  <div className="rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
    <span className={`ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] ${tone}`}>{icon}</span>
    <p className="mt-2.5 text-[12px] font-medium text-[#6E6E73]">{label}</p>
    {loading ? (
      <div className="skeleton-shimmer mt-1.5 h-6 w-14 rounded-lg bg-black/[0.08]" />
    ) : (
      <p className="mt-0.5 text-[22px] font-bold tracking-[-0.02em] tabular-nums text-[#1C1C1E]">{value}</p>
    )}
  </div>
);

const CouponRow: React.FC<{ coupon: CouponRecord; onEdit: () => void; onDetails: () => void; onDisable: () => void; onDelete: () => void; notify: (message: string) => void }> = ({ coupon, onEdit, onDetails, onDisable, onDelete }) => {
  const status = getCouponStatus(coupon);
  const description = coupon.discount_type === 'PERCENTAGE' ? `${Number(coupon.discount_value)}% OFF${coupon.max_discount ? ` · max ${money(coupon.max_discount)}` : ''}` : `${money(coupon.discount_value)} OFF`;
  return <div id={`admin-coupon-${coupon.id}`} className="grid grid-cols-1 gap-3 px-4 py-3.5 transition hover:bg-[#F2F2F7]/50 md:grid-cols-[minmax(220px,1.4fr)_minmax(175px,1fr)_minmax(170px,1fr)_auto] md:items-center">
    <div className="flex min-w-0 items-center gap-3"><span className="ios-icon-tile inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#AF52DE] text-white"><Tag className="h-[18px] w-[18px] stroke-[2]" /></span><div className="min-w-0"><span className="inline-block rounded-lg border border-dashed border-[#C7C7CC] bg-[#F2F2F7] px-2 py-0.5 font-mono text-[12px] font-bold tracking-wider text-[#1C1C1E]">{coupon.code}</span><p className="mt-0.5 text-[12px] font-semibold text-[#007AFF]">{description}</p><p className="text-[11px] text-[#8E8E93]">Min order: {money(coupon.minimum_order_value)}</p></div></div>
    <div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-[0.04em] text-[#8E8E93]">Validity · IST</p><p className="mt-0.5 text-[12px] font-semibold text-[#1C1C1E]">{formatIST(coupon.starts_at)}</p><p className="text-[11px] text-[#6E6E73]">until {formatIST(coupon.expires_at)}</p></div>
    <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1.5"><div className="tabular-nums"><p className="text-[10px] font-semibold uppercase tracking-[0.04em] text-[#8E8E93]">Usage</p><p className="mt-0.5 text-xs font-semibold text-[#1C1C1E]">{coupon.used_count} / {coupon.usage_limit ?? '∞'}</p></div><div className="tabular-nums"><p className="text-[10px] font-semibold uppercase tracking-[0.04em] text-[#8E8E93]">Per customer</p><p className="mt-0.5 text-xs font-semibold text-[#1C1C1E]">{coupon.per_customer_limit ?? '∞'}</p></div><span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ring-1 ${badgeClass[status]}`}><span className="h-1.5 w-1.5 rounded-full bg-current" />{statusLabels[status]}</span></div>
    <div className="flex flex-wrap gap-1.5 md:justify-end"><button onClick={onDetails} title="View analytics" aria-label={`View analytics for ${coupon.code}`} className="grid min-h-9 min-w-9 place-items-center rounded-xl bg-[#F2F2F7] p-1.5 text-[#007AFF] transition hover:bg-[#E5E5EA]"><Eye className="h-4 w-4" /></button><button onClick={onEdit} className="inline-flex min-h-9 items-center gap-1 rounded-xl bg-[#007AFF]/10 px-3 py-1.5 text-[12px] font-semibold text-[#007AFF] transition hover:bg-[#007AFF]/15"><Edit3 className="h-3.5 w-3.5" />Edit</button>{coupon.is_enabled && <button onClick={onDisable} className="min-h-9 rounded-xl bg-[#FF3B30]/10 px-3 py-1.5 text-[12px] font-semibold text-[#FF3B30] transition hover:bg-[#FF3B30]/15">Disable</button>}{coupon.used_count === 0 && <button onClick={onDelete} title="Delete unused coupon" aria-label={`Delete ${coupon.code}`} className="grid min-h-9 min-w-9 place-items-center rounded-xl bg-[#FF3B30]/10 p-1.5 text-[#FF3B30] transition hover:bg-[#FF3B30]/15"><Trash2 className="h-4 w-4" /></button>}</div>
  </div>;
};

const CouponFormModal: React.FC<{
  form: CouponFormState;
  setForm: React.Dispatch<React.SetStateAction<CouponFormState | null>>;
  saving: boolean;
  products: CouponProductChoice[];
  customers: AdminCustomer[];
  productSearch: string;
  setProductSearch: (value: string) => void;
  onClose: () => void;
  onSubmit: (event: React.FormEvent) => void;
}> = ({ form, setForm, saving, products, customers, productSearch, setProductSearch, onClose, onSubmit }) => {
  const update = <K extends keyof CouponFormState>(key: K, value: CouponFormState[K]) => setForm((current) => current ? { ...current, [key]: value } : current);
  const toggle = (key: 'product_ids' | 'category_keys', id: string) => {
    const current = form[key] as string[];
    update(key, (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]) as CouponFormState[typeof key]);
  };
  const toggleCustomer = (id: string) => {
    const current = form.notification_user_ids;
    update('notification_user_ids', current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  };
  return <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center overflow-hidden bg-black/35 p-0 backdrop-blur-[2px] sm:p-4"><form onSubmit={onSubmit} className="flex max-h-[92dvh] sm:max-h-[90dvh] w-full max-w-full sm:max-w-2xl flex-col overflow-hidden rounded-t-[20px] sm:rounded-[20px] bg-[#F2F2F7] shadow-2xl">
    <div className="shrink-0 flex items-center justify-between gap-2 border-b border-[#E5E5EA] bg-[#F2F2F7]/90 px-4 py-3 backdrop-blur-xl sm:px-5"><div className="min-w-0"><p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6E6E73]">Marketing · Coupon setup</p><h3 className="mt-0.5 truncate text-[17px] font-bold text-[#1C1C1E]">{form.id ? 'Edit coupon' : 'Create coupon'}</h3></div><button type="button" onClick={onClose} aria-label="Close coupon form" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-[#6E6E73] ring-1 ring-black/[0.06] hover:bg-[#E5E5EA]"><X className="h-4 w-4" /></button></div>
    <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto overflow-x-hidden px-4 py-4 sm:px-5">
      <FormSection number="01" title="Basic details" subtitle="Choose a short, memorable code customers can enter at checkout."><div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><label className={labelClass}>Coupon code<input required maxLength={40} value={form.code} onChange={(event) => update('code', event.target.value.toUpperCase().replace(/\s+/g, '').replace(/[^A-Z0-9_-]/g, ''))} placeholder="WELCOME10" className={`${inputClass} font-mono uppercase tracking-wider`} /><span className="mt-1 block text-[10px] font-medium text-[#8E8E93]">3–40 characters · letters, numbers, _ and -</span></label><label className={labelClass}>Internal description <span className="font-normal text-[#8E8E93]">(optional)</span><input maxLength={500} value={form.description} onChange={(event) => update('description', event.target.value)} placeholder="October first-order campaign" className={inputClass} /></label></div></FormSection>
      <FormSection number="02" title="Discount" subtitle="The database calculates the exact discount from catalog prices."><div className="grid grid-cols-1 gap-3 sm:grid-cols-3"><label className={labelClass}>Discount type<select value={form.discount_type} onChange={(event) => update('discount_type', event.target.value as DiscountType)} className={inputClass}><option value="PERCENTAGE">Percentage (%)</option><option value="FIXED">Fixed amount (₹)</option></select></label><label className={labelClass}>{form.discount_type === 'PERCENTAGE' ? 'Discount (%)' : 'Discount (₹)'}<input required type="number" min="0.01" max={form.discount_type === 'PERCENTAGE' ? 100 : undefined} step="0.01" value={form.discount_value} onChange={(event) => update('discount_value', event.target.value)} className={inputClass} /></label><label className={labelClass}>Maximum discount (₹)<input type="number" min="0.01" step="0.01" disabled={form.discount_type === 'FIXED'} value={form.discount_type === 'FIXED' ? '' : form.max_discount} onChange={(event) => update('max_discount', event.target.value)} placeholder="Optional cap" className={`${inputClass} disabled:opacity-50`} /></label></div></FormSection>
      <FormSection number="03" title="Conditions" subtitle="Set the minimum basket value and eligible customer group."><div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><label className={labelClass}>Minimum order value (₹)<input type="number" min="0" step="1" value={form.minimum_order_value} onChange={(event) => update('minimum_order_value', event.target.value)} className={inputClass} /></label><label className={labelClass}>Customer eligibility<select value={form.eligibility} onChange={(event) => update('eligibility', event.target.value as CouponEligibility)} className={inputClass}><option value="EVERYONE">Everyone</option><option value="FIRST_ORDER">First order only</option><option value="EXISTING_CUSTOMERS">Existing customers</option></select></label></div></FormSection>
      <FormSection number="04" title="Validity" subtitle="All start and expiry times are stored and checked as Asia/Kolkata timestamps."><div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><label className={labelClass}>Start date & time <span className="font-normal text-[#8E8E93]">IST</span><input required type="datetime-local" value={form.starts_at} onChange={(event) => update('starts_at', event.target.value)} className={inputClass} /></label><label className={labelClass}>Expiry date & time <span className="font-normal text-[#8E8E93]">IST</span><input required type="datetime-local" value={form.expires_at} onChange={(event) => update('expires_at', event.target.value)} className={inputClass} /></label></div></FormSection>
      <FormSection number="05" title="Usage limits" subtitle="Leave blank for unlimited uses. Limits are checked inside the locked order transaction."><div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><label className={labelClass}>Total usage limit<input type="number" min="1" step="1" value={form.usage_limit} onChange={(event) => update('usage_limit', event.target.value)} placeholder="Unlimited" className={inputClass} /></label><label className={labelClass}>Limit per customer<input type="number" min="1" step="1" value={form.per_customer_limit} onChange={(event) => update('per_customer_limit', event.target.value)} placeholder="Unlimited" className={inputClass} /></label></div></FormSection>
      <FormSection number="06" title="Product applicability" subtitle="Choose all products, selected products or product categories."><div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><label className={labelClass}>Apply to<select value={form.apply_to} onChange={(event) => update('apply_to', event.target.value as CouponApplyTo)} className={inputClass}><option value="ALL_PRODUCTS">All products</option><option value="SELECTED_PRODUCTS">Selected products</option><option value="SELECTED_CATEGORIES">Selected categories</option></select></label><div className="flex items-end text-[11px] text-[#8E8E93]">For selective campaigns, discounts apply only to eligible item subtotals.</div></div>{form.apply_to === 'SELECTED_PRODUCTS' && <div className="mt-3 rounded-xl bg-[#F2F2F7] p-2.5"><div className="relative"><Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8E8E93]" /><input value={productSearch} onChange={(event) => setProductSearch(event.target.value)} placeholder="Search active products" className="min-h-9 w-full rounded-xl bg-white py-1.5 pl-9 pr-3 text-base sm:text-xs outline-none ring-1 ring-black/[0.06]" /></div><div className="mt-2 max-h-40 space-y-1 overflow-y-auto">{products.map((product) => <label key={product.id} className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-xs font-medium hover:bg-white"><input type="checkbox" checked={form.product_ids.includes(product.id)} onChange={() => toggle('product_ids', product.id)} className="h-4 w-4 accent-[#007AFF]" /><span className="min-w-0 flex-1 truncate text-[#1C1C1E]">{product.name}</span><span className="shrink-0 text-[10px] text-[#8E8E93]">{product.category_key || '—'}</span></label>)}{products.length === 0 && <p className="px-2 py-3 text-xs text-[#8E8E93]">No matching active products loaded.</p>}</div></div>}{form.apply_to === 'SELECTED_CATEGORIES' && <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">{categories.map((category) => <label key={category.id} className="flex min-h-9 cursor-pointer items-center gap-2 rounded-xl bg-[#F2F2F7] px-3 py-2 text-xs font-semibold text-[#1C1C1E]"><input type="checkbox" checked={form.category_keys.includes(category.id)} onChange={() => toggle('category_keys', category.id)} className="h-4 w-4 accent-[#007AFF]" />{category.label}</label>)}</div>}</FormSection>
      {!form.id && <FormSection number="07" title="Customer notification" subtitle="Tell everyone about this new coupon, or choose specific customers."><div className="grid grid-cols-1 gap-2 sm:grid-cols-3"><label className="flex min-h-9 cursor-pointer items-center gap-2 rounded-xl bg-[#F2F2F7] px-3 py-2 text-xs font-semibold text-[#1C1C1E]"><input type="radio" name="notify-audience" checked={form.notify_audience === 'ALL'} onChange={() => update('notify_audience', 'ALL')} className="h-4 w-4 accent-[#007AFF]" />All customers</label><label className="flex min-h-9 cursor-pointer items-center gap-2 rounded-xl bg-[#F2F2F7] px-3 py-2 text-xs font-semibold text-[#1C1C1E]"><input type="radio" name="notify-audience" checked={form.notify_audience === 'SELECTED'} onChange={() => update('notify_audience', 'SELECTED')} className="h-4 w-4 accent-[#007AFF]" />Selected customers</label><label className="flex min-h-9 cursor-pointer items-center gap-2 rounded-xl bg-[#F2F2F7] px-3 py-2 text-xs font-semibold text-[#1C1C1E]"><input type="radio" name="notify-audience" checked={form.notify_audience === 'NONE'} onChange={() => update('notify_audience', 'NONE')} className="h-4 w-4 accent-[#007AFF]" />Do not notify</label></div>{form.notify_audience === 'SELECTED' && <div className="mt-2.5 max-h-40 space-y-1 overflow-y-auto rounded-xl bg-[#F2F2F7] p-2">{customers.map((customer) => <label key={customer.id} className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-xs font-medium hover:bg-white"><input type="checkbox" checked={form.notification_user_ids.includes(customer.id)} onChange={() => toggleCustomer(customer.id)} className="h-4 w-4 accent-[#007AFF]" /><span className="min-w-0 flex-1 truncate text-[#1C1C1E]">{customer.name}</span><span className="shrink-0 text-[10px] text-[#8E8E93]">{customer.email || customer.phone || 'No contact'}</span></label>)}{customers.length === 0 && <p className="px-2 py-3 text-xs text-[#8E8E93]">No customers found.</p>}</div>}</FormSection>}
      <FormSection number="08" title="Status & review" subtitle="The current status is calculated from enabled state, dates and usage limits."><label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-[#F2F2F7] p-3"><span className="min-w-0"><span className="block text-xs font-semibold text-[#1C1C1E]">Enable coupon</span><span className="mt-0.5 block text-[11px] text-[#6E6E73]">Disabled coupons cannot be applied by customers.</span></span><button type="button" role="switch" aria-checked={form.is_enabled} onClick={() => update('is_enabled', !form.is_enabled)} className={`relative h-6 w-11 shrink-0 rounded-full transition ${form.is_enabled ? 'bg-[#34C759]' : 'bg-[#C7C7CC]'}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-xs transition ${form.is_enabled ? 'left-[22px]' : 'left-0.5'}`} /></button></label><div className="mt-2.5 rounded-xl bg-[#F2F2F7] p-3"><p className="text-[10px] font-semibold uppercase tracking-[0.04em] text-[#8E8E93]">Review</p><p className="mt-0.5 break-words font-mono text-xs font-bold text-[#1C1C1E]">{form.code || 'COUPON'} · {form.discount_type === 'PERCENTAGE' ? `${form.discount_value || '0'}%` : money(Number(form.discount_value || 0))} off</p><p className="mt-0.5 text-[11px] text-[#6E6E73]">Min {money(Number(form.minimum_order_value || 0))} · {form.usage_limit || 'Unlimited'} uses · {form.per_customer_limit || 'Unlimited'} per customer</p><p className="mt-0.5 break-words text-[10px] text-[#8E8E93]">{form.starts_at || 'Start date'} → {form.expires_at || 'Expiry date'} IST · {form.eligibility.replaceAll('_', ' ').toLowerCase()}</p></div></FormSection>
    </div>
    <div className="shrink-0 flex justify-end gap-2 border-t border-[#E5E5EA] bg-[#F2F2F7]/90 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-xl sm:px-5"><button type="button" onClick={onClose} className="min-h-10 rounded-[12px] bg-white px-4 py-2 text-[13px] font-semibold text-[#1C1C1E] ring-1 ring-black/[0.08] whitespace-nowrap">Cancel</button><button disabled={saving} type="submit" className="inline-flex min-h-10 items-center gap-1.5 rounded-[12px] bg-[#007AFF] px-4 py-2 text-[13px] font-semibold text-white whitespace-nowrap shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6] active:scale-[0.98] disabled:opacity-60">{saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}{saving ? 'Saving…' : form.id ? 'Save changes' : 'Create Coupon'}</button></div>
  </form></div>;
};

const FormSection: React.FC<{ number: string; title: string; subtitle: string; children: React.ReactNode }> = ({ number, title, subtitle, children }) => <section className="rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"><div className="mb-3 flex items-center gap-2.5"><span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#007AFF] text-[12px] font-bold text-white">{number}</span><div className="min-w-0"><h4 className="text-[13px] font-bold text-[#1C1C1E]">{title}</h4><p className="mt-0.5 text-[11px] text-[#8E8E93]">{subtitle}</p></div></div>{children}</section>;

const CouponDetailsModal: React.FC<{ coupon: CouponRecord; usageRows: CouponUsageRecord[]; summary: CouponAnalyticsSummary; loading: boolean; onClose: () => void }> = ({ coupon, usageRows, summary, loading, onClose }) => {
  const status = getCouponStatus(coupon);
  return <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center overflow-hidden bg-black/35 p-0 backdrop-blur-[2px] sm:p-4"><div className="max-h-[92dvh] w-full max-w-full sm:max-w-xl overflow-y-auto overflow-x-hidden rounded-t-[20px] sm:rounded-[20px] bg-[#F2F2F7] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:p-5"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6E6E73]">Coupon analytics</p><h3 className="mt-0.5 truncate font-mono text-lg font-bold text-[#1C1C1E]">{coupon.code}</h3><p className="mt-0.5 text-[12px] text-[#6E6E73]">{coupon.discount_type === 'PERCENTAGE' ? `${coupon.discount_value}% off` : `${money(coupon.discount_value)} off`} · Valid until {formatIST(coupon.expires_at)}</p></div><button onClick={onClose} aria-label="Close analytics" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-[#6E6E73] ring-1 ring-black/[0.06] hover:bg-[#E5E5EA]"><X className="h-4 w-4" /></button></div><div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3"><Metric label="Total uses" value={String(summary.total_uses)} icon={<Users className="h-[18px] w-[18px] stroke-[2]" />} tone="bg-[#007AFF] text-white" /><Metric label="Remaining uses" value={summary.remaining_uses === null ? 'Unlimited' : String(summary.remaining_uses)} icon={<Clock3 className="h-[18px] w-[18px] stroke-[2]" />} tone="bg-[#FF9500] text-white" /><Metric label="Total discount given" value={money(summary.total_discount_given)} icon={<BarChart3 className="h-[18px] w-[18px] stroke-[2]" />} tone="bg-[#34C759] text-white" /></div><div className="mt-3 flex flex-wrap items-center gap-2"><span className={`rounded-full px-2.5 py-1 text-[10.5px] font-semibold ring-1 ${badgeClass[status]}`}>{statusLabels[status]}</span><span className="text-[11px] text-[#8E8E93]">Only the latest 100 usage entries are shown; customer IDs are masked.</span></div><div className="mt-4"><h4 className="text-[13px] font-bold text-[#1C1C1E]">Recent usage</h4><div className="mt-2 max-w-full overflow-x-auto rounded-2xl bg-white ring-1 ring-black/[0.05]"><table className="w-full min-w-[440px] text-left text-xs"><thead className="bg-[#F2F2F7]/70 text-[10.5px] uppercase tracking-[0.04em] text-[#6E6E73]"><tr><th className="px-3 py-2">Customer</th><th className="px-3 py-2">Order ID</th><th className="px-3 py-2">Discount</th><th className="px-3 py-2">Date · IST</th></tr></thead><tbody className="divide-y divide-[#E5E5EA]">{usageRows.map((row) => <tr key={`${row.order_id}-${row.customer_id}`}><td className="px-3 py-2 font-mono font-semibold text-[#1C1C1E]">{row.customer_id.slice(0, 8)}…</td><td className="px-3 py-2 font-mono text-[#6E6E73]">{row.order_id.slice(0, 8)}…</td><td className="px-3 py-2 font-semibold text-[#1C1C1E]">{money(Number(row.discount_amount))}</td><td className="px-3 py-2 text-[#6E6E73]">{formatIST(row.created_at)}</td></tr>)}</tbody></table>{loading ? <div className="flex items-center justify-center gap-2 p-5 text-xs font-medium text-[#8E8E93]"><Loader2 className="h-4 w-4 animate-spin text-[#007AFF]" />Loading usage…</div> : usageRows.length === 0 && <p className="p-6 text-center text-xs text-[#8E8E93]">No successful redemptions yet.</p>}</div></div><button onClick={onClose} className="mt-4 min-h-10 w-full rounded-[14px] bg-[#007AFF] py-2.5 text-[14px] font-semibold text-white transition hover:bg-[#0066D6]">Close analytics</button></div></div>;
};

const ShieldGlyph = () => (
  <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#34C759] text-white">
    <CalendarClock className="h-[18px] w-[18px] stroke-[2]" />
  </span>
);
