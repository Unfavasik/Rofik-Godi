import React, { useEffect, useId, useMemo, useState } from 'react';
import { BadgeCheck, ChevronDown, ChevronRight, Star } from 'lucide-react';
import {
  filterAndSortReviews,
  isVerifiedProductReview,
  listPublishedReviews,
  REVIEW_FILTER_OPTIONS,
  REVIEW_RATING_FILTER_OPTIONS,
  type ProductReviewRecord,
  type ReviewFilterMode,
  type ReviewRatingFilter,
} from '../lib/supabaseReviews';
import { subscribePullToRefresh } from '../lib/pullToRefresh';

interface CustomerReviewsProps {
  onOpenOrderHistory?: () => void;
  initialReviews?: ProductReviewRecord[];
  initialFilter?: ReviewFilterMode;
  initialRatingFilter?: ReviewRatingFilter;
}

export const CustomerReviews: React.FC<CustomerReviewsProps> = ({
  onOpenOrderHistory,
  initialReviews,
  initialFilter = 'most-recent',
  initialRatingFilter = 'all',
}) => {
  const ratingSelectId = useId();
  const [reviews, setReviews] = useState<ProductReviewRecord[]>(initialReviews ?? []);
  const [activeFilter, setActiveFilter] = useState<ReviewFilterMode>(initialFilter);
  const [ratingFilter, setRatingFilter] = useState<ReviewRatingFilter>(initialRatingFilter);

  useEffect(() => {
    if (initialReviews !== undefined) return;
    let active = true;
    const refreshReviews = () =>
      listPublishedReviews(undefined, 24).then((rows) => {
        if (active) setReviews(rows);
      });
    void refreshReviews();
    const unsubscribePtr = subscribePullToRefresh(refreshReviews);
    return () => {
      active = false;
      unsubscribePtr();
    };
  }, [initialReviews]);

  const displayedReviews = useMemo(
    () => filterAndSortReviews(reviews, activeFilter, undefined, undefined, ratingFilter).slice(0, 6),
    [reviews, activeFilter, ratingFilter],
  );

  if (!reviews.length) return null;

  return (
    <section className="mb-6 px-3.5 sm:px-5" data-purpose="customer-reviews-section">
      <div className="mb-3 flex flex-col gap-2.5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-[16px] sm:text-[17px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">Recent Rider Reviews</h2>
          <p className="mt-0.5 text-[14px] font-normal leading-[1.45] text-[#6B7280]">Reviews shared by our customers</p>
        </div>

        {/* Review Filter & Sort Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Filter and sort customer reviews"
            className="flex min-w-0 items-center gap-1.5 overflow-x-auto no-scrollbar"
          >
            {REVIEW_FILTER_OPTIONS.map((option) => {
              const isSelected = activeFilter === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setActiveFilter(option.id)}
                  className={`btn-squash-stretch inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[14px] font-medium tracking-normal transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] cursor-pointer ${
                    isSelected
                      ? 'bg-[#007AFF] font-semibold text-white shadow-[0_4px_12px_-4px_rgba(0,122,255,0.45)]'
                      : 'ios-glass-pill text-[#1C1C1E] hover:bg-white'
                  }`}
                >
                  {option.id === 'verified-only' && (
                    <BadgeCheck className={`h-3.5 w-3.5 shrink-0 ${isSelected ? 'text-white' : 'text-[#34C759]'}`} />
                  )}
                  {option.id === 'highest-rating' && (
                    <Star className={`h-3 w-3 shrink-0 ${isSelected ? 'fill-white text-white' : 'fill-[#FF9500] text-[#FF9500]'}`} />
                  )}
                  <span>{option.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <label
              htmlFor={ratingSelectId}
              className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280] whitespace-nowrap"
            >
              Filter by Rating
            </label>
            <div className="relative">
              <Star
                aria-hidden="true"
                className={`pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ${
                  ratingFilter === 'all'
                    ? 'text-[#6B7280]'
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
                className={`min-h-8 appearance-none rounded-xl border pl-7 pr-7 text-[14px] font-medium tracking-normal outline-none transition focus-visible:ring-2 focus-visible:ring-[#007AFF] ${
                  ratingFilter === 'all'
                    ? 'border-[#E5E5EA] bg-white text-[#1C1C1E] hover:bg-[#F2F2F7]'
                    : 'border-[#007AFF]/40 bg-[#007AFF]/10 text-[#007AFF] shadow-2xs'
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
                className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]"
              />
            </div>
          </div>
        </div>
      </div>

      {displayedReviews.length ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {displayedReviews.map((review) => {
            const isVerified = isVerifiedProductReview(review, review.product_id);
            return (
              <article
                key={review.id}
                className="flex flex-col justify-between space-y-2 rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-3.5"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
                        {review.author_name || 'Customer'}
                      </span>
                      {isVerified && (
                        <a
                          href="/my-orders"
                          onClick={(event) => {
                            if (onOpenOrderHistory) {
                              event.preventDefault();
                              onOpenOrderHistory();
                            }
                          }}
                          aria-label="Verified Customer — View your order history"
                          className="inline-flex items-center gap-1 rounded-full bg-[#34C759]/12 px-2 py-0.5 text-[12px] font-medium text-[#1B7A37] transition hover:bg-[#34C759]/20"
                        >
                          <BadgeCheck className="h-3 w-3 shrink-0 text-[#34C759]" />
                          <span>Verified Customer</span>
                          <ChevronRight className="h-3 w-3 shrink-0 opacity-75" />
                        </a>
                      )}
                    </div>
                    <p className="mt-0.5 text-[12px] font-medium tracking-[0.04em] text-[#6B7280]">
                      {review.product_name || 'Rofik Godi Centre product'}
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
                  <p className="whitespace-pre-wrap text-[14px] font-normal leading-[1.45] text-[#3C3C43]">
                    “{review.review_text}”
                  </p>
                )}
                <div className="border-t border-[#E5E5EA] pt-1.5 text-[12px] font-medium tracking-[0.04em] text-[#6B7280]">
                  {new Date(review.created_at).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-[#C7C7CC] bg-white px-4 py-5 text-center">
          <p className="text-[14px] font-normal leading-[1.45] text-[#6B7280]">
            {ratingFilter === 'all'
              ? 'No reviews match the selected filter yet.'
              : `No ${ratingFilter}-star reviews match the selected filter yet.`}
          </p>
          {ratingFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setRatingFilter('all')}
              className="mt-2 inline-flex min-h-8 items-center rounded-xl bg-[#007AFF]/12 px-3 text-[14px] font-medium tracking-normal text-[#007AFF] transition hover:bg-[#007AFF]/20"
            >
              Show all ratings
            </button>
          )}
        </div>
      )}
    </section>
  );
};
