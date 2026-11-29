import React from 'react';
import { AlertCircle, CheckCircle2, LoaderCircle, Tag, X } from 'lucide-react';
import { getUnappliedCouponOffers } from '../lib/couponDisplay';
import type { CheckoutCouponState } from '../lib/checkoutCoupon';
import type { CustomerCouponOffer } from '../lib/supabaseCoupons';
import { formatInr, useI18n } from '../lib/i18n';

interface CheckoutCouponValidatorProps {
  couponInput: string;
  onCouponInputChange: (value: string) => void;
  appliedCoupon: CheckoutCouponState | null;
  errorMessage: string;
  isValidating: boolean;
  eligibleOffers?: CustomerCouponOffer[];
  onApply: (overrideCode?: string) => void;
  onRemove: () => void;
}

export const CheckoutCouponValidator: React.FC<CheckoutCouponValidatorProps> = ({
  couponInput,
  onCouponInputChange,
  appliedCoupon,
  errorMessage,
  isValidating,
  eligibleOffers = [],
  onApply,
  onRemove,
}) => {
  const { t } = useI18n();
  const errorId = 'checkout-coupon-error';
  const unappliedOffers = getUnappliedCouponOffers(eligibleOffers, appliedCoupon?.code).slice(0, 3);

  return (
    <div
      className="mt-4 min-w-0 max-w-full overflow-hidden rounded-2xl border border-[#E5E5EA] bg-[#F2F2F7]/75 p-3"
      data-testid="checkout-coupon-validator"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2 text-xs font-bold text-[#1C1C1E]">
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-[#AF52DE] text-white shadow-xs">
            <Tag className="h-3.5 w-3.5" strokeWidth={2} />
          </span>
          <span className="truncate">{t('cart.haveCoupon')}</span>
        </span>
        {appliedCoupon && (
          <button
            type="button"
            onClick={onRemove}
            className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[#FF3B30] transition-colors hover:bg-[#FF3B30]/10 hover:underline whitespace-nowrap shrink-0"
          >
            <X className="h-3.5 w-3.5" />
            <span>{t('cart.remove')}</span>
          </button>
        )}
      </div>

      {appliedCoupon ? (
        <div
          role="status"
          aria-live="polite"
          data-testid="checkout-coupon-success"
          className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-[#34C759]/30 bg-[#34C759]/10 px-3 py-2.5 text-[#1B7A37] shadow-2xs"
        >
          <span className="flex min-w-0 items-center gap-2 text-xs font-bold">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] bg-[#34C759] text-white">
              <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} />
            </span>
            <span className="truncate">{t('cart.applied', { code: appliedCoupon.code })}</span>
          </span>
          <span className="shrink-0 whitespace-nowrap text-xs font-black text-[#1B7A37] tabular-nums">
            −{formatInr(appliedCoupon.discount)}
          </span>
        </div>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onApply();
          }}
          className="flex min-w-0 items-stretch gap-2"
          noValidate
        >
          <input
            type="text"
            value={couponInput}
            onChange={(event) => onCouponInputChange(event.target.value.toUpperCase())}
            placeholder={t('cart.enterCoupon')}
            aria-label={t('cart.enterCoupon')}
            aria-invalid={Boolean(errorMessage)}
            aria-describedby={errorMessage ? errorId : undefined}
            disabled={isValidating}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            className={`min-h-11 min-w-0 flex-1 rounded-xl border px-3 text-base font-bold uppercase tracking-wide text-[#1C1C1E] outline-none transition placeholder:text-sm placeholder:font-medium placeholder:normal-case placeholder:tracking-normal placeholder:text-[#8E8E93] disabled:opacity-60 sm:text-xs sm:placeholder:text-xs ${
              errorMessage
                ? 'border-[#FF3B30] bg-[#FF3B30]/[0.05] focus:border-[#FF3B30] focus:ring-4 focus:ring-[#FF3B30]/12'
                : 'border-[#E5E5EA] bg-white focus:border-[#007AFF] focus:ring-4 focus:ring-[#007AFF]/12'
            }`}
          />
          <button
            type="submit"
            disabled={isValidating}
            className="banner-cta-shine group/cta inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#007AFF] px-4 text-xs font-bold text-white shadow-2xs transition-all hover:bg-[#0066D6] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap"
          >
            {isValidating ? (
              <>
                <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                <span>{t('cart.apply')}</span>
              </>
            ) : (
              <span>{t('cart.apply')}</span>
            )}
          </button>
        </form>
      )}

      {errorMessage && (
        <div
          id={errorId}
          role="alert"
          aria-live="polite"
          data-testid="checkout-coupon-error"
          className="mt-2 flex items-start gap-2 rounded-xl border border-[#FF3B30]/25 bg-[#FF3B30]/[0.06] px-2.5 py-2 text-[11px] font-semibold text-[#FF3B30]"
        >
          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] bg-[#FF3B30] text-white">
            <AlertCircle className="h-3 w-3" strokeWidth={2.2} />
          </span>
          <span className="min-w-0 break-words pt-0.5">{errorMessage}</span>
        </div>
      )}

      {!appliedCoupon && unappliedOffers.length > 0 && (
        <div className="mt-3 border-t border-[#E5E5EA] pt-2.5">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10.5px] font-bold text-[#636366]">{t('cart.eligibleOffers')}</p>
            <span className="text-[10.5px] font-semibold text-[#1B7A37]">
              {t('cart.available', { count: unappliedOffers.length })}
            </span>
          </div>
          <div className="space-y-1.5">
            {unappliedOffers.map((offer) => (
              <button
                key={offer.code}
                type="button"
                disabled={isValidating}
                onClick={() => onApply(offer.code)}
                className="flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-[#007AFF]/20 bg-white px-2.5 py-2 text-left transition hover:border-[#007AFF]/45 hover:bg-[#007AFF]/[0.04] disabled:opacity-60"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11px] font-black tracking-wide text-[#007AFF]">
                      {offer.code}
                    </span>
                    <span className="text-[10.5px] font-bold text-[#1C1C1E]">
                      {offer.discount_type === 'PERCENTAGE'
                        ? `${offer.discount_value}% ${t('cart.off')}`
                        : `${formatInr(offer.discount_value)} ${t('cart.off')}`}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[10px] font-medium text-[#636366]">
                    {offer.minimum_order_value > 0
                      ? t('cart.minimumOrder', { amount: formatInr(offer.minimum_order_value) })
                      : t('cart.noMinimum')}
                  </p>
                </div>
                <span className="shrink-0 whitespace-nowrap text-[10.5px] font-bold text-[#007AFF]">
                  {t('cart.tapToApply')}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
