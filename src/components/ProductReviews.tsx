import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { BadgeCheck, ChevronDown, ChevronRight, Star } from 'lucide-react';
import {
  filterAndSortReviews,
  getMyReviewContext,
  getProductRatingSummary,
  isVerifiedProductReview,
  listPublishedReviews,
  REVIEW_FILTER_OPTIONS,
  REVIEW_RATING_FILTER_OPTIONS,
  type ProductRatingSummary,
  type ProductReviewRecord,
  type ReviewEligibleOrder,
  type ReviewFilterMode,
  type ReviewRatingFilter,
} from '../lib/supabaseReviews';
import { getPathForCustomerOrder } from '../lib/appRoutes';
import { ReviewComposer } from './ReviewComposer';
import { ProductReviewsSkeleton } from './AccountPageSkeleton';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';
import { subscribePullToRefresh } from '../lib/pullToRefresh';

interface ProductReviewsProps {
  productId: string;
  productTitle: string;
  isAuthenticated: boolean;
  customerId?: string;
  onRequestLogin: () => void;
  onOpenOrderHistory?: (orderNumber?: string) => void;
  initialReviews?: ProductReviewRecord[];
  initialOrders?: ReviewEligibleOrder[];
  initialSummary?: ProductRatingSummary | null;
  initialFilter?: ReviewFilterMode;
  initialRatingFilter?: ReviewRatingFilter;
}

const summaryCounts = (summary: ProductRatingSummary) => [
  summary.five_star_count,
  summary.four_star_count,
  summary.three_star_count,
  summary.two_star_count,
  summary.one_star_count,
];

export const ProductReviews: React.FC<ProductReviewsProps> = ({
  productId,
  productTitle,
  isAuthenticated,
  customerId,
  onRequestLogin,
  onOpenOrderHistory,
  initialReviews,
  initialOrders,
  initialSummary = null,
  initialFilter = 'most-recent',
  initialRatingFilter = 'all',
}) => {
  const ratingSelectId = useId();
  const hasInitialData = initialReviews !== undefined || initialOrders !== undefined;
  const publicCacheKey = `public:product-reviews:${productId}`;
  const userCacheKey = isAuthenticated && customerId ? `user:${customerId}:review-ctx:${productId}` : '';
  const initialCachedPublic = !hasInitialData
    ? readSwrCache<{ summary: ProductRatingSummary | null; reviews: ProductReviewRecord[] }>(publicCacheKey)
    : undefined;
  const initialCachedUser = !hasInitialData && userCacheKey
    ? readSwrCache<{ orders: ReviewEligibleOrder[]; reviews: ProductReviewRecord[] }>(userCacheKey)
    : undefined;
  const [summary, setSummary] = useState<ProductRatingSummary | null>(() => initialSummary ?? initialCachedPublic?.summary ?? null);
  const [reviews, setReviews] = useState<ProductReviewRecord[]>(() => initialReviews ?? initialCachedPublic?.reviews ?? []);
  const [orders, setOrders] = useState<ReviewEligibleOrder[]>(() => initialOrders ?? initialCachedUser?.orders ?? []);
  const [myReviews, setMyReviews] = useState<ProductReviewRecord[]>(() => initialCachedUser?.reviews ?? []);
  const [loading, setLoading] = useState(() => !hasInitialData && !initialCachedPublic);
  const [composer, setComposer] = useState<{ order: ReviewEligibleOrder; review?: ProductReviewRecord } | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [activeFilter, setActiveFilter] = useState<ReviewFilterMode>(initialFilter);
  const [ratingFilter, setRatingFilter] = useState<ReviewRatingFilter>(initialRatingFilter);

  const refresh = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    const [nextSummary, nextReviews, context] = await Promise.all([
      getProductRatingSummary(productId),
      listPublishedReviews(productId, showAll ? 100 : 25),
      isAuthenticated ? getMyReviewContext(productId, customerId) : Promise.resolve({ orders: [], reviews: [] }),
    ]);
    const existingPublic = readSwrCache<{ summary: ProductRatingSummary | null; reviews: ProductReviewRecord[] }>(publicCacheKey);
    const shouldKeepCachedPublic =
      offline &&
      existingPublic &&
      nextReviews.length === 0 &&
      nextSummary.review_count === 0 &&
      (existingPublic.reviews.length > 0 || (existingPublic.summary?.review_count ?? 0) > 0);
    if (!shouldKeepCachedPublic) {
      setSummary(nextSummary);
      setReviews(nextReviews);
      writeSwrCache(publicCacheKey, { summary: nextSummary, reviews: nextReviews });
    }
    if (!offline || context.orders.length > 0 || context.reviews.length > 0) {
      setOrders(context.orders);
      setMyReviews(context.reviews);
      if (userCacheKey) {
        writeSwrCache(userCacheKey, context);
      }
    }
    setLoading(false);
  }, [productId, isAuthenticated, customerId, showAll, publicCacheKey, userCacheKey]);

  useEffect(() => {
    if (hasInitialData) return;
    const cachedPublic = readSwrCache<{ summary: ProductRatingSummary | null; reviews: ProductReviewRecord[] }>(publicCacheKey);
    const cachedUser = userCacheKey
      ? readSwrCache<{ orders: ReviewEligibleOrder[]; reviews: ProductReviewRecord[] }>(userCacheKey)
      : undefined;
    if (cachedPublic) {
      setSummary(cachedPublic.summary);
      setReviews(cachedPublic.reviews);
      setLoading(false);
    }
    if (cachedUser) {
      setOrders(cachedUser.orders);
      setMyReviews(cachedUser.reviews);
    }
    void refresh(Boolean(cachedPublic));
    return subscribePullToRefresh(() => refresh(true));
  }, [hasInitialData, publicCacheKey, refresh, userCacheKey]);

  const counts = summary ? summaryCounts(summary) : [0, 0, 0, 0, 0];
  const countByOrder = new Map(myReviews.map((review) => [review.order_id, review]));
  const verifiedOwnOrderIds = useMemo(
    () =>
      new Set(
        orders
          .filter((order) => order.order_items?.some((item) => item.product_id === productId))
          .map((order) => order.id),
      ),
    [orders, productId],
  );

  const filteredReviews = useMemo(
    () => filterAndSortReviews(reviews, activeFilter, productId, verifiedOwnOrderIds, ratingFilter),
    [reviews, activeFilter, productId, verifiedOwnOrderIds, ratingFilter],
  );

  const navigateToOrderHistory = (
    event: React.MouseEvent<HTMLAnchorElement>,
    orderNumber?: string,
  ) => {
    if (onOpenOrderHistory) {
      event.preventDefault();
      onOpenOrderHistory(orderNumber);
    }
  };

  return (
    <section className="px-4 py-5 sm:px-5" aria-labelledby="product-reviews-title">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h2 id="product-reviews-title" className="text-[18px] font-bold tracking-[-0.02em] text-[#1C1C1E]">
            Customer Reviews
          </h2>
          <p className="text-[12px] text-[#6E6E73]">Feedback from completed purchases</p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#FF9500]/12 px-2.5 py-1 text-[12px] font-semibold text-[#1C1C1E] tabular-nums">
          <Star className="h-3.5 w-3.5 fill-[#FF9500] text-[#FF9500]" />
          {summary?.average_rating.toFixed(1) || '0.0'} / 5
        </span>
      </div>

      <div className="grid grid-cols-[92px_1fr] gap-3 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="text-center">
          <div className="text-[36px] font-bold leading-none tracking-[-0.03em] text-[#1C1C1E] tabular-nums">
            {summary?.average_rating.toFixed(1) || '0.0'}
          </div>
          <div className="mt-1.5 flex justify-center">
            {[1, 2, 3, 4, 5].map((value) => (
              <Star
                key={value}
                className={`h-3.5 w-3.5 ${value <= Math.round(summary?.average_rating || 0) ? 'fill-[#FF9500] text-[#FF9500]' : 'text-[#E5E5EA]'}`}
              />
            ))}
          </div>
          <div className="mt-1 text-[11px] font-medium text-[#6E6E73]">{summary?.review_count || 0} reviews</div>
        </div>
        <div className="space-y-1">
          {([5, 4, 3, 2, 1] as const).map((value, index) => {
            const count = counts[index] || 0;
            const percent = summary?.review_count ? Math.round((count * 100) / summary.review_count) : 0;
            const isActiveStar = ratingFilter === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={isActiveStar}
                onClick={() => setRatingFilter((current) => (current === value ? 'all' : value))}
                className={`flex w-full items-center gap-1.5 rounded-lg px-1.5 py-0.5 text-[11px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]/40 ${
                  isActiveStar
                    ? 'bg-[#007AFF]/12 font-semibold text-[#007AFF]'
                    : 'text-[#6E6E73] hover:bg-[#F2F2F7] hover:text-[#1C1C1E]'
                }`}
              >
                <span className="w-7 text-left">{value} ★</span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#E5E5EA]">
                  <span
                    className={`block h-full rounded-full ${isActiveStar ? 'bg-[#007AFF]' : 'bg-[#FF9500]'}`}
                    style={{ width: `${percent}%` }}
                  />
                </span>
                <span className="w-8 text-right tabular-nums">{percent}%</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Review Filter & Sort Bar */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Filter and sort customer reviews"
          className="flex min-w-0 items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
        >
          {REVIEW_FILTER_OPTIONS.map((option) => {
            const isSelected = activeFilter === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setActiveFilter(option.id)}
                className={`inline-flex min-h-9 shrink-0 items-center gap-1 rounded-xl px-3 text-[12px] font-semibold transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]/40 ${
                  isSelected
                    ? 'bg-[#007AFF] text-white shadow-[0_4px_12px_-4px_rgba(0,122,255,0.45)]'
                    : 'bg-[#F2F2F7]/90 text-[#1C1C1E] hover:bg-[#E5E5EA]/85'
                }`}
              >
                {option.id === 'verified-only' && <BadgeCheck className="h-3.5 w-3.5 shrink-0" />}
                {option.id === 'highest-rating' && (
                  <Star className="h-3 w-3 shrink-0 fill-current" />
                )}
                <span>{option.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <label
            htmlFor={ratingSelectId}
            className="text-[12px] font-medium text-[#6E6E73] whitespace-nowrap"
          >
            Filter by Rating
          </label>
          <div className="relative">
            <Star
              aria-hidden="true"
              className={`pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ${
                ratingFilter === 'all'
                  ? 'text-[#8E8E93]'
                  : 'fill-[#FF9500] text-[#FF9500]'
              }`}
            />
            <select
              id={ratingSelectId}
              aria-label="Filter by Rating"
              value={String(ratingFilter)}
              onChange={(event) => {
                const raw = event.target.value;
                setRatingFilter(raw === 'all' ? 'all' : (Number(raw) as ReviewRatingFilter));
              }}
              className={`min-h-9 appearance-none rounded-xl pl-7 pr-7 text-base sm:text-[12px] font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-[#007AFF]/40 ${
                ratingFilter === 'all'
                  ? 'bg-[#F2F2F7]/90 text-[#1C1C1E] hover:bg-[#E5E5EA]/85'
                  : 'bg-[#007AFF]/12 text-[#007AFF]'
              }`}
            >
              {REVIEW_RATING_FILTER_OPTIONS.map((option) => (
                <option key={String(option.value)} value={String(option.value)}>
                  {option.label}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8E8E93]"
            />
          </div>
        </div>
      </div>

      <div className="mt-3 space-y-2.5">
        {loading ? (
          <ProductReviewsSkeleton count={3} />
        ) : filteredReviews.length ? (
          filteredReviews.map((review) => {
            const isVerifiedCustomer = isVerifiedProductReview(
              review,
              productId,
              verifiedOwnOrderIds,
            );
            const matchingOwnOrder =
              isAuthenticated &&
              (!customerId || !review.customer_id || review.customer_id === customerId)
                ? orders.find((order) => order.id === review.order_id)
                : undefined;
            const orderHistoryHref = matchingOwnOrder
              ? getPathForCustomerOrder(matchingOwnOrder.order_number.toLowerCase())
              : '/my-orders';

            return (
              <article
                key={review.id}
                className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <b className="text-[13.5px] font-semibold text-[#1C1C1E]">{review.author_name || 'Customer'}</b>
                      {isVerifiedCustomer && (
                        <a
                          href={orderHistoryHref}
                          onClick={(event) =>
                            navigateToOrderHistory(event, matchingOwnOrder?.order_number)
                          }
                          aria-label={
                            matchingOwnOrder
                              ? `Verified Customer — View order #${matchingOwnOrder.order_number} in your order history`
                              : 'Verified Customer — View your order history'
                          }
                          title={
                            matchingOwnOrder
                              ? `View Order #${matchingOwnOrder.order_number} in order history`
                              : 'View your order history'
                          }
                          className="inline-flex items-center gap-1 rounded-full bg-[#34C759]/12 px-2 py-0.5 text-[10.5px] font-semibold text-[#1B7A37] transition hover:bg-[#34C759]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34C759]"
                        >
                          <BadgeCheck className="h-3 w-3 shrink-0" />
                          <span>Verified Customer</span>
                          <ChevronRight className="h-2.5 w-2.5 shrink-0 opacity-75" />
                        </a>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#8E8E93]">
                      {new Date(review.created_at).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </p>
                  </div>
                  <div className="flex shrink-0">
                    {[1, 2, 3, 4, 5].map((value) => (
                      <Star
                        key={value}
                        className={`h-3.5 w-3.5 ${value <= review.rating ? 'fill-[#FF9500] text-[#FF9500]' : 'text-[#E5E5EA]'}`}
                      />
                    ))}
                  </div>
                </div>
                {review.review_text && (
                  <p className="mt-2.5 whitespace-pre-wrap text-[13px] leading-relaxed text-[#636366]">
                    {review.review_text}
                  </p>
                )}
              </article>
            );
          })
        ) : reviews.length > 0 ? (
          <div className="rounded-2xl border border-dashed border-[#E5E5EA] bg-white px-3 py-5 text-center">
            <p className="text-[13px] text-[#6E6E73]">
              {ratingFilter === 'all'
                ? 'No reviews match the selected filter yet.'
                : `No ${ratingFilter}-star reviews match the selected filter yet.`}
            </p>
            {ratingFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setRatingFilter('all')}
                className="mt-2 inline-flex min-h-8 items-center rounded-xl bg-[#007AFF]/12 px-3 text-[12px] font-semibold text-[#007AFF] transition hover:bg-[#007AFF]/18"
              >
                Show all ratings
              </button>
            )}
          </div>
        ) : (
          <p className="rounded-2xl border border-dashed border-[#E5E5EA] bg-white px-3 py-5 text-center text-[13px] text-[#6E6E73]">
            No published reviews yet. Be the first verified customer to share your experience.
          </p>
        )}
        {!loading && summary && summary.review_count > 5 && (
          <button
            type="button"
            onClick={() => setShowAll((value) => !value)}
            className="w-full rounded-xl py-2 text-[13px] font-semibold text-[#007AFF] hover:bg-[#007AFF]/8"
          >
            {showAll ? 'Show latest reviews' : 'See all reviews'}
          </button>
        )}
      </div>

      <div className="mt-4 border-t border-[#E5E5EA] pt-4">
        {!isAuthenticated ? (
          <button
            type="button"
            onClick={onRequestLogin}
            className="w-full rounded-2xl bg-[#007AFF]/10 px-4 py-3 text-[13.5px] font-semibold text-[#007AFF] transition hover:bg-[#007AFF]/16"
          >
            Sign in to check review eligibility
          </button>
        ) : orders.length ? (
          <div className="space-y-2">
            <p className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#6E6E73]">
              Your completed purchases
            </p>
            {orders.slice(0, 3).map((order) => {
              const review = countByOrder.get(order.id);
              return (
                <div
                  key={order.id}
                  className="flex items-center justify-between gap-2 rounded-2xl bg-white p-3 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
                >
                  <div>
                    <a
                      href={getPathForCustomerOrder(order.order_number.toLowerCase())}
                      onClick={(event) => navigateToOrderHistory(event, order.order_number)}
                      className="text-[13px] font-semibold text-[#1C1C1E] hover:text-[#007AFF] hover:underline"
                    >
                      Order #{order.order_number}
                    </a>
                    <p className="text-[11px] font-medium text-[#1B7A37]">Verified purchase eligible</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setComposer({ order, review })}
                    className="shrink-0 rounded-xl bg-[#007AFF] px-3 py-2 text-[12px] font-semibold text-white transition hover:bg-[#0066D6]"
                  >
                    {review ? 'Edit review' : 'Rate & Review'}
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="rounded-2xl bg-[#F2F2F7]/85 px-3 py-3 text-center text-[12.5px] text-[#6E6E73]">
            Purchase and complete this product’s order to share a review.
          </p>
        )}
      </div>

      {composer && (
        <ReviewComposer
          productId={productId}
          orderId={composer.order.id}
          orderNumber={composer.order.order_number}
          productTitle={productTitle}
          review={composer.review}
          onClose={() => setComposer(null)}
          onSaved={() => {
            setComposer(null);
            void refresh(true);
          }}
        />
      )}
    </section>
  );
};
