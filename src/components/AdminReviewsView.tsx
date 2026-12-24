import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BadgeCheck, Check, Eye, EyeOff, MessageSquareQuote, Star, Trash2 } from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog';
import { deleteProductReview, listAdminProductReviews, setProductReviewPublished, type ProductReviewRecord } from '../lib/supabaseReviews';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';
import { subscribePullToRefresh } from '../lib/pullToRefresh';

interface AdminReviewsViewProps {
  notify: (message: string) => void;
  query: string;
}

export const AdminReviewsView: React.FC<AdminReviewsViewProps> = ({ notify, query }) => {
  const [reviews, setReviews] = useState<ProductReviewRecord[] | null>(
    () => readSwrCache<ProductReviewRecord[]>('admin:reviews') ?? null,
  );
  const [loading, setLoading] = useState(
    () => readSwrCache('admin:reviews') === undefined,
  );
  const [productFilter, setProductFilter] = useState('all');
  const [ratingFilter, setRatingFilter] = useState('all');
  const [publicationFilter, setPublicationFilter] = useState<'all' | 'published' | 'hidden'>('all');
  const [verificationFilter, setVerificationFilter] = useState<'all' | 'verified' | 'unverified'>('all');
  const [pendingDelete, setPendingDelete] = useState<ProductReviewRecord | null>(null);

  const refresh = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    const loaded = await listAdminProductReviews();
    if (loaded) {
      writeSwrCache('admin:reviews', loaded);
      setReviews(loaded);
    } else if (!silent) {
      setReviews(null);
    }
    setLoading(false);
  }, []);
  useEffect(() => {
    const hasCache = readSwrCache('admin:reviews') !== undefined;
    void refresh(hasCache);
    return subscribePullToRefresh(() => refresh(true));
  }, [refresh]);
  useEffect(() => {
    if (!query) return;
    setProductFilter('all');
    setRatingFilter('all');
    setPublicationFilter('all');
    setVerificationFilter('all');
  }, [query]);

  const products = useMemo(() => Array.from(new Map((reviews || []).map((review) => [review.product_id, review.product_name || review.product_id])).entries()), [reviews]);
  const filtered = useMemo(() => (reviews || []).filter((review) => {
    const search = `${review.id} ${review.author_name} ${review.product_name || ''} ${review.customer_id || ''} ${review.order_id || ''} ${review.review_text || ''}`.toLowerCase();
    return (!query || search.includes(query.toLowerCase()))
      && (productFilter === 'all' || review.product_id === productFilter)
      && (ratingFilter === 'all' || review.rating === Number(ratingFilter))
      && (publicationFilter === 'all' || (publicationFilter === 'published' ? review.is_published : !review.is_published))
      && (verificationFilter === 'all' || (verificationFilter === 'verified' ? review.is_verified_purchase : !review.is_verified_purchase));
  }), [reviews, query, productFilter, ratingFilter, publicationFilter, verificationFilter]);

  const published = (reviews || []).filter((review) => review.is_published);
  const average = published.length ? published.reduce((sum, review) => sum + review.rating, 0) / published.length : 0;

  const togglePublished = async (review: ProductReviewRecord) => {
    const { error } = await setProductReviewPublished(review.id, !review.is_published);
    if (error) notify(error.message || 'Review moderation failed');
    else { notify(review.is_published ? 'Review hidden from the storefront' : 'Review published'); await refresh(true); }
  };
  const requestRemoveReview = (review: ProductReviewRecord) => setPendingDelete(review);
  const removeReview = async (review: ProductReviewRecord) => {
    const { error } = await deleteProductReview(review.id);
    if (error) notify(error.message || 'Review deletion failed');
    else { notify('Review deleted'); await refresh(true); }
  };

  return <section className="max-w-full overflow-x-hidden">
    <div className="mb-4 flex flex-col justify-between gap-3 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:flex-row sm:items-center sm:p-5">
      <div className="min-w-0">
        <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#6E6E73]">
          Community
        </p>
        <h2 className="mt-0.5 text-[24px] font-bold tracking-[-0.025em] text-[#1C1C1E] sm:text-[28px]">Product reviews</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-[#6E6E73]">Reviews are purchase-verified by the database. Moderation never changes the purchase badge.</p>
      </div>
    </div>
    <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3"><Metric icon={<Check className="h-[18px] w-[18px] stroke-[2]" />} iconBg="bg-[#34C759]" label="Published reviews" value={published.length} loading={loading} /><Metric icon={<EyeOff className="h-[18px] w-[18px] stroke-[2]" />} iconBg="bg-[#FF9500]" label="Hidden / awaiting review" value={(reviews || []).filter((review) => !review.is_published).length} loading={loading} /><Metric icon={<Star className="h-[18px] w-[18px] stroke-[2]" />} iconBg="bg-[#5856D6]" label="Published average" value={`${average.toFixed(1)} / 5`} loading={loading} /></div>
    <div className="mb-3.5 flex flex-wrap gap-2 rounded-2xl bg-white p-3 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <select aria-label="Filter by product" value={productFilter} onChange={(event) => setProductFilter(event.target.value)} className="min-h-10 max-w-full flex-1 rounded-xl bg-[#F2F2F7] px-3 py-1.5 text-base font-medium text-[#1C1C1E] ring-1 ring-black/[0.05] outline-none focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:flex-none sm:text-[13px]"><option value="all">All products</option>{products.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>
      <select aria-label="Filter by rating" value={ratingFilter} onChange={(event) => setRatingFilter(event.target.value)} className="min-h-10 max-w-full rounded-xl bg-[#F2F2F7] px-3 py-1.5 text-base font-medium text-[#1C1C1E] ring-1 ring-black/[0.05] outline-none focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-[13px]"><option value="all">All ratings</option>{[5,4,3,2,1].map((rating) => <option key={rating} value={rating}>{rating} stars</option>)}</select>
      <select aria-label="Filter by publication" value={publicationFilter} onChange={(event) => setPublicationFilter(event.target.value as typeof publicationFilter)} className="min-h-10 max-w-full rounded-xl bg-[#F2F2F7] px-3 py-1.5 text-base font-medium text-[#1C1C1E] ring-1 ring-black/[0.05] outline-none focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-[13px]"><option value="all">Published and hidden</option><option value="published">Published</option><option value="hidden">Hidden</option></select>
      <select aria-label="Filter by verification" value={verificationFilter} onChange={(event) => setVerificationFilter(event.target.value as typeof verificationFilter)} className="min-h-10 max-w-full rounded-xl bg-[#F2F2F7] px-3 py-1.5 text-base font-medium text-[#1C1C1E] ring-1 ring-black/[0.05] outline-none focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-[13px]"><option value="all">All purchases</option><option value="verified">Verified purchase</option><option value="unverified">Not verified</option></select>
    </div>
    {loading ? <div className="space-y-2.5"><p className="sr-only">Loading reviews…</p>{[0, 1, 2].map((row) => <div key={row} className="rounded-2xl bg-white p-4 ring-1 ring-black/[0.05]"><div className="flex items-center justify-between"><div className="skeleton-shimmer h-4 w-36 rounded-full bg-black/[0.08]" /><div className="skeleton-shimmer h-4 w-24 rounded-full bg-[#F2F2F7]" /></div><div className="skeleton-shimmer mt-2.5 h-3 w-48 rounded-full bg-[#F2F2F7]" /><div className="skeleton-shimmer mt-3 h-10 w-full rounded-xl bg-[#F2F2F7]" /></div>)}</div> : reviews === null ? <p role="alert" className="rounded-2xl bg-[#FF9500]/10 p-4 text-xs text-[#9A5B00] ring-1 ring-[#FF9500]/25">Could not load admin reviews. Sign in with a user that has a matching <code>admin_users</code> record.</p> : filtered.length === 0 ? <div className="rounded-2xl bg-white py-10 text-center ring-1 ring-black/[0.05]"><span className="ios-icon-tile mx-auto inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#8E8E93] text-white"><MessageSquareQuote className="h-[18px] w-[18px] stroke-[2]" /></span><p className="mt-2.5 text-[13px] font-medium text-[#6E6E73]">No reviews match these filters.</p></div> : <div className="space-y-3">{filtered.map((review) => <article key={review.id} className="rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div className="flex flex-col justify-between gap-2.5 sm:flex-row"><div className="min-w-0"><div className="flex flex-wrap items-center gap-1.5"><span className="text-[14px] font-semibold text-[#1C1C1E]">{review.author_name || 'Customer'}</span>{review.is_verified_purchase && <span className="inline-flex items-center gap-1 rounded-full bg-[#34C759]/12 px-2 py-0.5 text-[10.5px] font-semibold text-[#248A3D]"><BadgeCheck className="h-3 w-3" />Verified purchase</span>}<span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${review.is_published ? 'bg-[#34C759]/12 text-[#248A3D]' : 'bg-[#FF9500]/12 text-[#9A5B00]'}`}><span className="h-1.5 w-1.5 rounded-full bg-current" />{review.is_published ? 'Published' : 'Hidden'}</span></div><p className="mt-1 text-[12px] font-semibold text-[#007AFF]">{review.product_name || 'Product'}</p><p className="mt-0.5 break-all font-mono text-[10px] text-[#8E8E93]">Customer ID: {review.customer_id || 'Legacy review'} · Order ID: {review.order_id || 'Legacy review'}</p></div><div className="flex shrink-0 items-center gap-1 text-[#FF9500]">{[1,2,3,4,5].map((value) => <Star key={value} className={`h-3.5 w-3.5 ${value <= review.rating ? 'fill-current' : 'text-[#E5E5EA]'}`} />)}<span className="ml-1.5 text-[11px] font-medium text-[#8E8E93]">{new Date(review.created_at).toLocaleDateString('en-IN')}</span></div></div>
      {review.review_text && <p className="mt-3 break-words rounded-xl bg-[#F2F2F7] p-3 whitespace-pre-wrap text-[13px] leading-relaxed text-[#1C1C1E]">“{review.review_text}”</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E5E5EA] pt-2.5"><button type="button" onClick={() => void togglePublished(review)} className="inline-flex min-h-9 items-center gap-1.5 rounded-[12px] bg-[#007AFF] px-3.5 py-1.5 text-[12px] font-semibold text-white transition hover:bg-[#0066D6]">{review.is_published ? <><EyeOff className="h-3.5 w-3.5" />Hide</> : <><Eye className="h-3.5 w-3.5" />Publish</>}</button><button type="button" onClick={() => requestRemoveReview(review)} className="inline-flex min-h-9 items-center gap-1.5 rounded-[12px] bg-[#FF3B30]/10 px-3.5 py-1.5 text-[12px] font-semibold text-[#FF3B30] transition hover:bg-[#FF3B30]/15"><Trash2 className="h-3.5 w-3.5" />Delete</button><span className="ml-auto inline-flex items-center gap-1 text-[11px] text-[#8E8E93]"><Check className="h-3 w-3 text-[#34C759]" />Verified flag is database-controlled</span></div>
    </article>)}</div>}
    <ConfirmDialog open={Boolean(pendingDelete)} title="Delete review?" message="This permanently removes the review from the database." confirmLabel="Delete review" onCancel={() => setPendingDelete(null)} onConfirm={() => { const review = pendingDelete; setPendingDelete(null); if (review) void removeReview(review); }} />
  </section>;
};

const Metric: React.FC<{ label: string; value: number | string; loading?: boolean; icon: React.ReactNode; iconBg: string }> = ({ label, value, loading, icon, iconBg }) => (
  <div className="flex items-center gap-3 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
    <span className={`ios-icon-tile inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] text-white ${iconBg}`}>{icon}</span>
    <div className="min-w-0">
      <p className="text-[12px] font-medium text-[#6E6E73]">{label}</p>
      {loading ? (
        <div className="skeleton-shimmer mt-1.5 h-6 w-14 rounded-lg bg-black/[0.08]" />
      ) : (
        <p className="mt-0.5 text-[22px] font-bold tracking-[-0.02em] tabular-nums text-[#1C1C1E]">{value}</p>
      )}
    </div>
  </div>
);

