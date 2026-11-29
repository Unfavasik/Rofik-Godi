import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Copy,
  FileText,
  Percent,
  ShoppingBag,
  UserRound,
} from 'lucide-react';
import type { CustomerCouponOffer } from '../lib/supabaseCoupons';

interface CouponDetailsViewProps {
  offer: CustomerCouponOffer;
  onBack: () => void;
  onShopNow: () => void;
}

const numberText = (value: number) =>
  new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 2,
  }).format(value);

const moneyText = (value: number) => `₹${numberText(value)}`;

const offerTitle = (offer: CustomerCouponOffer) => {
  const description = offer.description?.trim();
  if (description) return description.toUpperCase();
  return /WELCOME/i.test(offer.code) ? 'WELCOME OFFER' : 'SPECIAL OFFER';
};

const benefitText = (offer: CustomerCouponOffer) =>
  offer.discount_type === 'PERCENTAGE'
    ? `${numberText(offer.discount_value)}% OFF`
    : `${moneyText(offer.discount_value)} OFF`;

const eligibilityText = (eligibility: CustomerCouponOffer['eligibility']) => {
  if (eligibility === 'FIRST_ORDER') return 'New customers only';
  if (eligibility === 'EXISTING_CUSTOMERS') return 'Returning customers only';
  if (eligibility === 'EVERYONE') return 'All customers';
  return 'See offer terms at checkout';
};

const scopeText = (offer: CustomerCouponOffer) => {
  if (offer.apply_to === 'ALL_PRODUCTS') return 'Valid on all products.';
  if (offer.apply_to === 'SELECTED_PRODUCTS' && offer.product_names.length) {
    return `Valid on: ${offer.product_names.join(', ')}.`;
  }
  if (offer.apply_to === 'SELECTED_CATEGORIES' && offer.category_keys.length) {
    const categories = offer.category_keys.map((key) => key.replace(/[_-]+/g, ' '));
    return `Valid for ${categories.join(', ')} categories.`;
  }
  return 'Valid on eligible products shown at checkout.';
};

const formatExpiry = (value: string) => {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Check offer at checkout';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(date);
};

export function CouponDetailsView({ offer, onBack, onShopNow }: CouponDetailsViewProps) {
  const [viewportHeight, setViewportHeight] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);

  useEffect(() => {
    const updateVisibleHeight = () => {
      const visibleHeight = window.visualViewport?.height || window.innerHeight;
      if (visibleHeight > 0) setViewportHeight(visibleHeight);
    };
    updateVisibleHeight();
    window.addEventListener('resize', updateVisibleHeight);
    window.visualViewport?.addEventListener('resize', updateVisibleHeight);
    return () => {
      window.removeEventListener('resize', updateVisibleHeight);
      window.visualViewport?.removeEventListener('resize', updateVisibleHeight);
    };
  }, []);

  const copyCode = async () => {
    setCopyError(false);
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(offer.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopyError(true);
    }
  };

  const terms = [
    scopeText(offer),
    `Eligibility: ${eligibilityText(offer.eligibility)}.`,
    'One coupon can be applied per order.',
  ];
  if (offer.description?.trim()) terms.push(offer.description.trim());

  return (
    <main
      className="ios-glass-canvas bg-[#F2F2F7] fixed inset-x-0 top-0 z-[90] flex min-h-0 flex-col overflow-hidden font-sans text-[#1C1C1E]"
      style={{ height: viewportHeight ? `${viewportHeight}px` : '100dvh' }}
    >
      <header className="ios-glass-bar relative isolate shrink-0 overflow-hidden text-[#1C1C1E]">
        <div className="relative z-10 mx-auto flex min-h-[54px] w-full max-w-2xl items-center gap-2.5 px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 sm:px-5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="ios-glass-pill grid h-10 w-10 shrink-0 place-items-center rounded-full text-[#007AFF] transition hover:bg-white active:scale-95"
          >
            <ArrowLeft className="h-5 w-5" strokeWidth={2.3} />
          </button>
          <h1 className="truncate text-[18px] sm:text-[19px] font-extrabold tracking-tight text-[#1C1C1E]">
            Coupon Details
          </h1>
        </div>
      </header>

      <div className="relative min-h-0 w-full flex-1 overflow-x-hidden overflow-y-auto overscroll-contain">
        <div className="relative z-10 mx-auto w-full max-w-2xl space-y-3 px-3 pb-24 pt-3.5 sm:px-5 sm:pt-4">
        <section
          aria-label={`${offer.code} coupon offer`}
          className="relative overflow-hidden rounded-2xl bg-white px-4 pb-3.5 pt-4 ring-1 ring-black/[0.05] shadow-[0_4px_20px_-10px_rgba(0,0,0,0.08)] sm:px-5 sm:pb-4 sm:pt-5"
        >
          <span aria-hidden="true" className="absolute -left-3 top-[50%] h-6 w-6 -translate-y-1/2 rounded-full border-r border-[#E5E5EA] bg-[#F2F2F7] sm:-left-3.5 sm:h-7 sm:w-7" />
          <span aria-hidden="true" className="absolute -right-3 top-[50%] h-6 w-6 -translate-y-1/2 rounded-full border-l border-[#E5E5EA] bg-[#F2F2F7] sm:-right-3.5 sm:h-7 sm:w-7" />

          <div className="flex items-center justify-between gap-2.5">
            <div className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#5856D6] text-white shadow-xs sm:h-10 sm:w-10">
              <Percent className="h-[18px] w-[18px]" strokeWidth={2} />
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#34C759]/12 px-2.5 py-1 text-xs font-bold text-[#1B7A37]">
              <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
              <span>Active</span>
            </span>
          </div>

          <div className="px-2 pb-3 pt-1.5 text-center sm:pb-3.5">
            <p className="text-[11.5px] font-bold tracking-wide text-[#5856D6] sm:text-xs">{offerTitle(offer)}</p>
            <p className="mt-1 text-[clamp(1.75rem,7vw,2.35rem)] font-black leading-[1.06] tracking-tight tabular-nums text-[#007AFF]">
              {benefitText(offer)}
            </p>
            <p className="mt-1 text-[13px] font-medium text-[#636366] sm:text-sm">
              {offer.minimum_order_value > 0
                ? `on orders of ${moneyText(offer.minimum_order_value)} or more`
                : 'on your next order'}
            </p>
            {offer.discount_type === 'PERCENTAGE' && offer.max_discount !== null && (
              <p className="mt-0.5 text-[11.5px] font-semibold text-[#5856D6] tabular-nums">
                Save up to {moneyText(offer.max_discount)}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2.5 rounded-xl border-2 border-dashed border-[#007AFF]/35 bg-[#007AFF]/[0.04] p-2.5 sm:p-3">
            <div className="min-w-0 flex-1 text-center">
              <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#6E6E73]">Coupon Code</p>
              <p className="mt-0.5 break-all font-mono text-[clamp(1.05rem,4vw,1.4rem)] font-black leading-tight tracking-[0.06em] text-[#007AFF]">
                {offer.code}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void copyCode()}
              aria-label={`Copy coupon code ${offer.code}`}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#007AFF] text-white shadow-xs transition hover:bg-[#0066D6] active:scale-95"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            </button>
          </div>
          <p aria-live="polite" className="mt-1.5 min-h-4 text-center text-[11px] font-semibold text-[#007AFF]">
            {copied ? 'Coupon code copied' : copyError ? 'Copy unavailable — select the code above' : ''}
          </p>
        </section>

        <section
          aria-label="Coupon terms"
          className="space-y-2.5 rounded-2xl bg-white px-4 py-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:px-5 sm:py-4"
        >
          <DetailRow
            icon={<ShoppingBag />}
            squircleBg="bg-[#007AFF]"
            label="Minimum Order Value"
            value={offer.minimum_order_value > 0 ? moneyText(offer.minimum_order_value) : 'No minimum'}
          />
          <DetailRow
            icon={<Percent />}
            squircleBg="bg-[#5856D6]"
            label="Maximum Discount"
            value={offer.max_discount === null ? 'No discount cap' : moneyText(offer.max_discount)}
          />
          <DetailRow icon={<CalendarDays />} squircleBg="bg-[#FF9500]" label="Valid Till" value={formatExpiry(offer.expires_at)} />
          <DetailRow icon={<UserRound />} squircleBg="bg-[#34C759]" label="Applicable For" value={eligibilityText(offer.eligibility)} />
          <DetailRow icon={<FileText />} squircleBg="bg-[#8E8E93]" label="Terms & Conditions" value={terms.join(' ')} compact />
        </section>
        </div>
      </div>

      <footer className="shrink-0 border-t border-[#E5E5EA] bg-white/90 px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] backdrop-blur-xl sm:px-5">
        <button
          type="button"
          onClick={onShopNow}
          className="banner-cta-shine group/cta mx-auto flex min-h-11 w-full max-w-2xl items-center justify-center gap-2 rounded-xl bg-[#007AFF] px-5 text-[13.5px] font-bold text-white shadow-sm transition-all hover:bg-[#0066D6] active:scale-[0.98]"
        >
          <span>Shop Now</span>
          <ArrowRight className="h-4.5 w-4.5 transition-transform duration-200 group-hover/cta:translate-x-0.5" />
        </button>
      </footer>
    </main>
  );
}

function DetailRow({
  icon,
  squircleBg,
  label,
  value,
  compact = false,
}: {
  icon: React.ReactNode;
  squircleBg: string;
  label: string;
  value: string;
  compact?: boolean;
}) {
  return (
    <div className="flex items-start gap-3 border-b border-[#E5E5EA] pb-2.5 last:border-b-0 last:pb-0">
      <span className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-white shadow-xs [&>svg]:h-[18px] [&>svg]:w-[18px] [&>svg]:stroke-[2] ${squircleBg}`}>
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11.5px] font-semibold text-[#636366]">{label}</p>
        <p
          className={
            compact
              ? 'mt-0.5 text-[12.5px] font-medium leading-relaxed text-[#636366]'
              : 'mt-0.5 text-[14px] font-bold leading-snug tabular-nums text-[#1C1C1E]'
          }
        >
          {value}
        </p>
      </div>
    </div>
  );
}
