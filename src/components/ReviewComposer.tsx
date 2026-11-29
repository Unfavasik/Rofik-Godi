import React, { useState } from 'react';
import { BadgeCheck, LoaderCircle, Star, X } from 'lucide-react';
import { createProductReview, updateProductReview, type ProductReviewRecord } from '../lib/supabaseReviews';

interface ReviewComposerProps {
  productId: string;
  orderId: string;
  productTitle: string;
  orderNumber?: string;
  review?: ProductReviewRecord;
  onClose: () => void;
  onSaved: () => void;
}

export const ReviewComposer: React.FC<ReviewComposerProps> = ({ productId, orderId, productTitle, orderNumber, review, onClose, onSaved }) => {
  const [rating, setRating] = useState(review?.rating || 5);
  const [reviewText, setReviewText] = useState(review?.review_text || '');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    const result = review
      ? await updateProductReview({ reviewId: review.id, rating, reviewText })
      : await createProductReview({ productId, orderId, rating, reviewText });
    setBusy(false);
    if (result.error) {
      setError(result.error.message || 'Could not save the review. Please try again.');
      return;
    }
    setSaved(true);
    window.setTimeout(onSaved, 900);
  };

  return <div className="fixed inset-0 z-[90] flex items-end justify-center overflow-x-hidden bg-black/45 p-0 backdrop-blur-xs sm:items-center sm:p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saved) onClose(); }}>
    <form onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="review-composer-title" className="flex max-h-[92dvh] w-full max-w-full flex-col overflow-hidden overflow-x-hidden rounded-t-[28px] bg-[#F2F2F7] shadow-2xl ring-1 ring-black/[0.08] sm:max-w-[420px] sm:rounded-[28px] text-[#1C1C1E]">
      <div className="ios-glass-bar relative isolate shrink-0 overflow-hidden border-b border-black/[0.08] px-4 py-3.5 text-[#1C1C1E]">
        <div className="relative z-10 flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <span className="ios-icon-tile mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#FF9500] text-white shadow-xs">
              <Star className="h-[18px] w-[18px] fill-white" strokeWidth={2} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#007AFF]">Verified purchase review</p>
              <h2 id="review-composer-title" className="mt-0.5 text-[16px] font-bold text-[#1C1C1E]">{review ? 'Edit your review' : 'Rate this product'}</h2>
              <p className="mt-0.5 break-words text-[12px] text-[#6E6E73]">{productTitle}{orderNumber ? ` · Order #${orderNumber}` : ''}</p>
            </div>
          </div>
          <button type="button" aria-label="Close review form" onClick={onClose} disabled={busy || saved} className="ios-glass-pill grid h-9 w-9 shrink-0 place-items-center rounded-full text-[#1C1C1E] transition-colors hover:bg-white active:scale-95 disabled:opacity-50"><X className="h-4.5 w-4.5" /></button>
        </div>
      </div>
      <div className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden bg-[#F2F2F7] p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="relative z-10 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      {saved ? <div role="status" className="rounded-xl bg-[#34C759]/12 p-4 text-center"><BadgeCheck className="mx-auto h-8 w-8 text-[#34C759]" /><p className="mt-1.5 text-sm font-bold text-[#1B7A37]">Thanks for your review!</p><p className="mt-0.5 text-xs text-[#1B7A37]">Your verified-purchase feedback is saved.</p></div> : <>
        <fieldset>
          <legend className="text-[12.5px] font-semibold text-[#1C1C1E]">Your rating</legend>
          <div className="mt-1.5 flex flex-wrap gap-1" role="radiogroup" aria-label="Rating from 1 to 5 stars">
            {[1, 2, 3, 4, 5].map((value) => <button key={value} type="button" role="radio" aria-checked={rating === value} aria-label={`${value} star${value === 1 ? '' : 's'}`} onClick={() => setRating(value)} className="grid min-h-10 min-w-10 place-items-center rounded-xl p-1 focus:outline-none focus:ring-2 focus:ring-[#FF9500]"><Star className={`h-7 w-7 ${value <= rating ? 'fill-[#FF9500] text-[#FF9500]' : 'text-[#E5E5EA]'}`} /></button>)}
          </div>
        </fieldset>
        <label className="mt-3 block text-[12.5px] font-semibold text-[#1C1C1E]">Your review <span className="font-normal text-[#8E8E93]">(optional, max 2,000 characters)</span>
          <textarea value={reviewText} maxLength={2000} onChange={(event) => setReviewText(event.target.value)} rows={4} placeholder="Share your experience with the product…" className="mt-1.5 w-full resize-y rounded-xl border border-[#E5E5EA] bg-[#F2F2F7]/75 p-2.5 text-base sm:text-[13px] text-[#1C1C1E] placeholder:text-[#8E8E93] outline-none focus:bg-white focus:border-[#007AFF] focus:ring-2 focus:ring-[#007AFF]/20" />
        </label>
        <div className="mt-1 text-right text-[10.5px] text-[#8E8E93] tabular-nums">{reviewText.length}/2,000</div>
        {error && <p role="alert" className="mt-2.5 rounded-xl bg-[#FF3B30]/12 p-2.5 text-xs font-medium text-[#FF3B30]">{error}</p>}
        <div className="mt-3 flex flex-wrap justify-end gap-2"><button type="button" onClick={onClose} className="min-h-10 rounded-xl border border-[#E5E5EA] bg-white px-3.5 py-2 text-xs font-semibold text-[#6E6E73] hover:bg-[#F2F2F7]">Cancel</button><button type="submit" disabled={busy} className="banner-cta-shine group/cta inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-[#007AFF] px-4 py-2 text-xs font-semibold text-white shadow-[0_6px_16px_-6px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6] active:scale-[0.98] disabled:opacity-60">{busy && <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}{busy ? 'Saving…' : review ? 'Save changes' : 'Submit review'}</button></div>
      </>}
        </div>
      </div>
    </form>
  </div>;
};
