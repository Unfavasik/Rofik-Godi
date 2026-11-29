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
      className="min-w-0 max-w-full overflow-hidden rounded-2xl border border-[#E5E5EA] bg-[#F2F2F7]/70 p-3.5"
      data-testid="checkout-coupon-validator"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2.5 text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
          <span className="ios-icon-tile h-8 w-8 shrink-0 rounded-[8px] bg-[#AF52DE] text-white">
            <Tag className="h-[18px] w-[18px] stroke-[2]" />
          </span>
          <span className="truncate">{t('cart.haveCoupon')}</span>
        </span>
        {appliedCoupon && (
          <button
            type="button"
            onClick={onRemove}
            className="inline-flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl px-2.5 text-[14px] font-medium tracking-normal text-[#FF3B30] transition-colors hover:bg-[#FF3B30]/10"
          >
            <X className="h-4 w-4" />
            <span>{t('cart.remove')}</span>
          </button>
        )}
      </div>

      {appliedCoupon ? (
        <div
          role="status"
          aria-live="polite"
          data-testid="checkout-coupon-success"
          className="flex min-w-0 items-center justify-between gap-2.5 rounded-xl border border-[#34C759]/30 bg-[#34C759]/10 px-3.5 py-2.5 text-[#1B7A37]"
        >
          <span className="flex min-w-0 items-center gap-2.5 text-[14px] font-semibold tracking-[-0.01em]">
            <span className="ios-icon-tile h-7 w-7 shrink-0 rounded-[7px] bg-[#34C759] text-white">
              <CheckCircle2 className="h-4 w-4 stroke-[2]" />
            </span>
            <span className="truncate">{t('cart.applied', { code: appliedCoupon.code })}</span>
          </span>
          <span className="shrink-0 whitespace-nowrap text-[15px] font-semibold tracking-[-0.01em] text-[#1B7A37] tabular-nums">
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
            className={`min-h-11 min-w-0 flex-1 rounded-xl border px-3.5 text-base font-semibold uppercase tracking-[0.04em] text-[#1C1C1E] outline-none transition placeholder:text-[14px] placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-[#6B7280] disabled:opacity-60 sm:text-[14px] ${
              errorMessage
                ? 'border-[#FF3B30] bg-[#FF3B30]/[0.05] focus:border-[#FF3B30] focus:ring-4 focus:ring-[#FF3B30]/12'
                : 'border-[#E5E5EA] bg-white focus:border-[#007AFF] focus:ring-4 focus:ring-[#007AFF]/12'
            }`}
          />
          <button
            type="submit"
            disabled={isValidating}
            className="banner-cta-shine group/cta inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#007AFF] px-4 text-[14px] font-semibold tracking-normal text-white shadow-2xs transition-all hover:bg-[#0066D6] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isValidating ? (
              <>
                <LoaderCircle className="h-4 w-4 animate-spin" />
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
          className="mt-2.5 flex items-start gap-2 rounded-xl border border-[#FF3B30]/25 bg-[#FF3B30]/[0.06] px-3 py-2.5 text-[13px] font-medium leading-[1.45] text-[#FF3B30]"
        >
          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] bg-[#FF3B30] text-white">
            <AlertCircle className="h-3.5 w-3.5" strokeWidth={2.2} />
          </span>
          <span className="min-w-0 break-words">{errorMessage}</span>
        </div>
      )}

      {!appliedCoupon && unappliedOffers.length > 0 && (
        <div className="mt-3 border-t border-[#E5E5EA] pt-2.5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">{t('cart.eligibleOffers')}</p>
            <span className="text-[12px] font-medium tracking-[0.04em] text-[#1B7A37]">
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
                className="flex min-h-11 w-full min-w-0 items-center justify-between gap-2.5 rounded-xl border border-[#E5E5EA] bg-white px-3 py-2 text-left transition hover:border-[#007AFF]/40 hover:bg-[#007AFF]/[0.03] disabled:opacity-60"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[13px] font-semibold tracking-[0.04em] text-[#007AFF]">
                      {offer.code}
                    </span>
                    <span className="rounded-md bg-[#34C759]/12 px-1.5 py-0.5 text-[12px] font-medium text-[#248A3D]">
                      {offer.discount_type === 'PERCENTAGE'
                        ? `${offer.discount_value}% ${t('cart.off')}`
                        : `${formatInr(offer.discount_value)} ${t('cart.off')}`}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[12px] font-normal leading-[1.45] text-[#6B7280]">
                    {offer.minimum_order_value > 0
                      ? t('cart.minimumOrder', { amount: formatInr(offer.minimum_order_value) })
                      : t('cart.noMinimum')}
                  </p>
                </div>
                <span className="shrink-0 whitespace-nowrap text-[14px] font-medium tracking-normal text-[#007AFF]">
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
