import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CartItem } from '../types';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { loadCustomerCouponOffers, validateCustomerCoupon, type CustomerCouponOffer } from '../lib/supabaseCoupons';
import {
  getCouponOfferStatus,
  getUnappliedCouponOffers,
  sortCouponOffersByEligibility,
} from '../lib/couponDisplay';
import { MAX_ORDER_ITEM_QUANTITY } from '../lib/cart';
import { getMaxSellableQuantity, isColorSellable } from '../lib/productAvailability';
import { useI18n } from '../lib/i18n';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';
import { EmptyCartState } from './EmptyCartState';
import { getSquashStretchMotionProps } from '../lib/motionChoreography';
import { subscribePullToRefresh } from '../lib/pullToRefresh';
import {
  X,
  ShoppingBag,
  Trash2,
  TicketPercent,
  ArrowRight,
  Store,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Lock,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  Loader2,
} from 'lucide-react';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  userId: string;
  onUpdateQuantity: (cartItemId: string, newQty: number) => void;
  onRemoveItem: (cartItemId: string) => void;
  onProceedToCheckout: (appliedDiscount: number, couponCode: string, quote?: { subtotal: number; total: number }) => void;
  onShopNow?: () => void;
  reorderNotice?: string | null;
  onDismissReorderNotice?: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  items,
  userId,
  onUpdateQuantity,
  onRemoveItem,
  onProceedToCheckout,
  onShopNow,
  reorderNotice,
  onDismissReorderNotice,
}) => {
  const { t, formatMoney, language } = useI18n();
  const prefersReducedMotion = useReducedMotion();
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number; subtotal: number; total: number } | null>(null);
  const [couponError, setCouponError] = useState('');
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);
  const [applyingOfferCode, setApplyingOfferCode] = useState<string | null>(null);
  const [showAllOffers, setShowAllOffers] = useState(false);
  const [couponOffers, setCouponOffers] = useState<CustomerCouponOffer[]>(
    () => readSwrCache<CustomerCouponOffer[]>('public:customer-coupons') ?? [],
  );
  const [couponOffersLoading, setCouponOffersLoading] = useState(
    () => readSwrCache('public:customer-coupons') === undefined,
  );
  const [couponOffersError, setCouponOffersError] = useState('');
  const itemsSignature = useMemo(
    () => items.map((item) => `${item.cartItemId}:${item.quantity}:${item.unitPrice}`).join('|'),
    [items],
  );
  const itemsSignatureRef = useRef(itemsSignature);
  itemsSignatureRef.current = itemsSignature;
  const couponRequestIdRef = useRef(0);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || items.length === 0) return;
    let cancelled = false;
    const cached = readSwrCache<CustomerCouponOffer[]>('public:customer-coupons');
    if (cached !== undefined) {
      setCouponOffers(cached);
      setCouponOffersLoading(false);
    } else {
      setCouponOffersLoading(true);
    }
    setCouponOffersError('');
    const fetchCartOffers = () =>
      loadCustomerCouponOffers().then((response) => {
        if (cancelled) return;
        setCouponOffers(response.data);
        setCouponOffersError(response.error);
        if (!response.error) writeSwrCache('public:customer-coupons', response.data);
        setCouponOffersLoading(false);
      });
    void fetchCartOffers();
    const unsubscribePtr = subscribePullToRefresh(fetchCartOffers);
    return () => {
      cancelled = true;
      unsubscribePtr();
    };
  }, [isOpen, items.length, userId]);

  useEffect(() => {
    setAppliedCoupon(null);
    setCouponError('');
  }, [itemsSignature]);

  if (!isOpen) return null;

  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const hasUnavailableItems = items.some((item) => !isColorSellable(item.product, item.selectedColor));
  const displayedSubtotal = appliedCoupon?.subtotal ?? subtotal;
  const discount = appliedCoupon ? appliedCoupon.discount : 0;
  const grandTotal = appliedCoupon?.total ?? Math.max(0, subtotal - discount);
  const eligibleCouponOffers = sortCouponOffersByEligibility(
    getUnappliedCouponOffers(couponOffers, appliedCoupon?.code),
    subtotal,
  );
  const visibleCouponOffers = showAllOffers ? eligibleCouponOffers : eligibleCouponOffers.slice(0, 2);
  const couponErrorId = 'cart-coupon-error';

  const handleApplyCoupon = async (selectedCode?: string) => {
    const isFromOfferCard = typeof selectedCode === 'string';
    const rawCode = isFromOfferCard ? selectedCode : couponCode;
    const code = rawCode.trim().toUpperCase().replace(/\s+/g, '');
    if (!code) {
      setCouponError(t('cart.emptyCouponCode'));
      return;
    }
    const requestId = ++couponRequestIdRef.current;
    const requestSignature = itemsSignature;
    setCouponError('');
    setIsApplyingCoupon(true);
    setApplyingOfferCode(isFromOfferCard ? code : null);
    try {
      const quote = await validateCustomerCoupon(code, items, userId);
      if (requestId !== couponRequestIdRef.current || requestSignature !== itemsSignatureRef.current) {
        return;
      }
      if (!quote.valid) {
        setAppliedCoupon(null);
        setCouponError(quote.message || t('cart.invalidCoupon'));
        return;
      }
      const quotedDiscount = Number(quote.discount_amount ?? quote.discount ?? 0);
      const quotedSubtotal = Number(quote.subtotal ?? subtotal);
      setAppliedCoupon({ code: quote.code || code, discount: quotedDiscount, subtotal: quotedSubtotal, total: Number(quote.final_total ?? Math.max(0, quotedSubtotal - quotedDiscount)) });
      setCouponCode('');
    } catch {
      if (requestId !== couponRequestIdRef.current || requestSignature !== itemsSignatureRef.current) {
        return;
      }
      setCouponError(t('cart.couponUnavailable'));
    } finally {
      if (requestId === couponRequestIdRef.current) {
        setIsApplyingCoupon(false);
        setApplyingOfferCode(null);
      }
    }
  };

  const handleRemoveCoupon = () => {
    couponRequestIdRef.current += 1;
    setAppliedCoupon(null);
    setCouponError('');
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex justify-end">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/35 backdrop-blur-[2px]"
        />

        {/* Drawer Panel */}
        <motion.div
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="cart-dialog-title"
          tabIndex={-1}
          className="ios-glass-canvas relative w-full max-w-full sm:max-w-[420px] h-full shadow-2xl flex flex-col z-10 overflow-hidden overflow-x-hidden"
        >
          {/* Apple iOS Classic Glass Header */}
          <div className="ios-glass-bar relative isolate flex shrink-0 justify-between items-center px-3.5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 sm:px-4">
            <div className="relative z-10 flex items-center gap-2.5">
              <div className="ios-icon-tile h-9 w-9 rounded-[9px] bg-[#007AFF] flex items-center justify-center text-white shrink-0">
                <ShoppingBag className="h-[18px] w-[18px]" strokeWidth={2} />
              </div>
              <div>
                <h3 id="cart-dialog-title" className="text-[17px] font-semibold tracking-[-0.01em] text-[#1C1C1E] leading-tight">{t('cart.title')}</h3>
                <p className="text-[12px] text-[#6B7280] font-medium tracking-[0.04em]">
                  {t('cart.selectedItems', { count: items.length })}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.close')}
              className="ios-glass-pill btn-squash-stretch relative z-10 h-9 w-9 rounded-full text-[#3C3C43] hover:text-[#1C1C1E] flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Scrollable iOS Canvas */}
          <div className="relative bg-[#F2F2F7] min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto no-scrollbar">
            <div className="relative z-10 px-3.5 pt-3 pb-4 space-y-2.5 sm:px-4">
              {/* Store Pickup iOS Card */}
              <div className="bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] rounded-2xl px-3.5 py-2.5 flex items-center gap-3">
                <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#007AFF] text-white shrink-0">
                  <Store className="h-[18px] w-[18px]" strokeWidth={2} />
                </span>
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] leading-tight">{t('cart.pickupTitle')}</p>
                  <p className="mt-0.5 text-[14px] font-normal leading-[1.45] text-[#6B7280]">{t('cart.pickupHint')}</p>
                </div>
              </div>

              {reorderNotice && <div role="status" aria-live="polite" className="flex items-start gap-2 rounded-2xl bg-[#FF9500]/12 ring-1 ring-[#FF9500]/25 px-3 py-2 text-xs font-medium leading-relaxed text-[#1C1C1E]">
                <p className="min-w-0 flex-1">{reorderNotice}</p>
                {onDismissReorderNotice && <button type="button" onClick={onDismissReorderNotice} aria-label={t('cart.dismissReorder')} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[#B25E00] hover:bg-[#FF9500]/15"><X className="h-3.5 w-3.5" aria-hidden="true" /></button>}
              </div>}

              {items.length === 0 ? (
              <EmptyCartState
                title={t('cart.emptyTitle')}
                body={t('cart.emptyBody')}
                ctaLabel={t('cart.shopNow')}
                onShopNow={onShopNow ?? onClose}
              />
            ) : (
              items.map((item) => (
                <div
                  key={item.cartItemId}
                  className="bg-white rounded-2xl p-3 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex gap-3 relative"
                >
                  {/* Thumbnail */}
                  <div className="w-15 h-15 rounded-xl bg-[#F2F2F7] overflow-hidden flex-shrink-0 border border-black/[0.05]">
                    <img
                      src={item.selectedColor?.images?.[0] ?? item.product.image}
                      alt={item.product.title}
                      className="w-full h-full object-cover"
                    />
                  </div>

                  {/* Item Details */}
                  <div className="flex-1 flex flex-col justify-between min-w-0">
                    <div>
                      <div className="flex justify-between items-start gap-1">
                        <h4 className="min-w-0 pr-1 text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] leading-tight break-words">
                          {item.product.title}
                        </h4>
                        <button
                          onClick={() => onRemoveItem(item.cartItemId)}
                          className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[#8E8E93] hover:bg-[#FF3B30]/10 hover:text-[#FF3B30] transition-colors"
                          aria-label={t('cart.removeItem')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Custom Tags (Color, stitch, embroidery) */}
                      <div className="flex flex-wrap gap-1 mt-1">
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium bg-[#F2F2F7] text-[#636366] px-1.5 py-0.5 rounded-md">
                          <span
                            className="w-2 h-2 rounded-full border border-black/15"
                            style={{ backgroundColor: item.selectedColor.hex }}
                          />
                          {item.selectedColor.name}
                        </span>

                        {item.selectedStitch && (
                          <span className="text-[10px] font-medium bg-[#F2F2F7] text-[#636366] px-1.5 py-0.5 rounded-md">
                            {item.selectedStitch}
                          </span>
                        )}

                        {item.selectedThickness && item.selectedThickness.extraPrice > 0 && (
                          <span className="text-[10px] font-semibold bg-[#FF9500]/12 text-[#B25E00] px-1.5 py-0.5 rounded-md">
                            {item.selectedThickness.label}
                          </span>
                        )}

                        {item.customEmbroideryText && (
                          <span className="text-[10px] font-semibold bg-[#1C1C1E] text-[#FFD60A] px-1.5 py-0.5 rounded-md uppercase flex items-center gap-0.5">
                            <Sparkles className="w-2.5 h-2.5" />
                            "{item.customEmbroideryText}"
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Price & Quantity Stepper */}
                    <div className="flex flex-wrap justify-between items-center gap-2 mt-2 pt-2 border-t border-[#E5E5EA]">
                      <div className="text-[14px] font-bold text-[#1C1C1E] tabular-nums shrink-0">
                        {formatMoney(item.unitPrice * item.quantity)}
                      </div>

                      <div className="flex items-center border border-black/[0.06] rounded-[10px] bg-[#F2F2F7] p-0.5">
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(item.cartItemId, item.quantity - 1)}
                          aria-label={t('cart.decreaseQuantity', { title: item.product.title })}
                          className="h-8 w-8 rounded-lg bg-white shadow-2xs text-[#1C1C1E] text-xs font-bold flex items-center justify-center hover:bg-white/80"
                        >
                          -
                        </button>
                        <span className="w-7 text-center text-[12px] font-semibold text-[#1C1C1E] tabular-nums">
                          {item.quantity}
                        </span>
                        {(() => {
                          const maxQty = getMaxSellableQuantity(item.product, item.selectedColor, MAX_ORDER_ITEM_QUANTITY);
                          const atMax = maxQty <= 0 || item.quantity >= maxQty;
                          return (
                            <button
                              type="button"
                              onClick={() => onUpdateQuantity(item.cartItemId, item.quantity + 1)}
                              disabled={atMax}
                              aria-label={atMax ? t('cart.maxQuantity', { title: item.product.title }) : t('cart.increaseQuantity', { title: item.product.title })}
                              className="h-8 w-8 rounded-lg bg-white shadow-2xs text-[#1C1C1E] text-xs font-bold flex items-center justify-center hover:bg-white/80 disabled:opacity-45"
                            >
                              +
                            </button>
                          );
                        })()}
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}

            {/* Coupons Section */}
            {items.length > 0 && (
              <section
                aria-labelledby="cart-coupon-heading"
                data-testid="cart-coupon-section"
                className="mt-2 rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-3"
              >
                {/* Compact Single-Row Header */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="ios-icon-tile grid h-8 w-8 shrink-0 place-items-center rounded-[8px] bg-[#AF52DE] text-white">
                      <TicketPercent className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
                    </div>
                    <h4
                      id="cart-coupon-heading"
                      className="truncate text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]"
                    >
                      {t('cart.haveCoupon')}
                    </h4>
                  </div>
                  {appliedCoupon ? (
                    <button
                      type="button"
                      onClick={handleRemoveCoupon}
                      className="inline-flex h-7 shrink-0 items-center gap-0.5 rounded-full px-2 text-[11.5px] font-semibold text-[#FF3B30] transition-colors hover:bg-[#FF3B30]/10 active:scale-[0.97]"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                      <span>{t('cart.remove')}</span>
                    </button>
                  ) : eligibleCouponOffers.length > 0 ? (
                    <span className="shrink-0 text-[11px] font-semibold text-[#34C759] tabular-nums">
                      {t('cart.available', { count: eligibleCouponOffers.length })}
                    </span>
                  ) : null}
                </div>

                {/* Applied Ticket OR Compact Input Form */}
                <div className="mt-2.5">
                  <AnimatePresence mode="wait" initial={false}>
                    {appliedCoupon ? (
                      <motion.div
                        key="applied-coupon"
                        role="status"
                        aria-live="polite"
                        data-testid="cart-coupon-applied"
                        initial={prefersReducedMotion ? false : { opacity: 0, y: 3 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={prefersReducedMotion ? undefined : { opacity: 0, y: -3 }}
                        transition={{ duration: 0.15, ease: 'easeOut' }}
                        className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-[#34C759]/25 bg-[#34C759]/10 px-2.5 py-2"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="ios-icon-tile grid h-8 w-8 shrink-0 place-items-center rounded-[8px] bg-[#34C759] text-white">
                            <CheckCircle2 className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-[12px] font-semibold leading-tight text-[#1C1C1E]">
                              {t('cart.applied', { code: appliedCoupon.code })}
                            </p>
                            <p className="truncate text-[10.5px] font-medium text-[#1E7E34] tabular-nums">
                              {t('cart.savedOnOrder', { amount: formatMoney(appliedCoupon.discount) })}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 whitespace-nowrap text-[13px] font-bold text-[#1E7E34] tabular-nums">
                          −{formatMoney(appliedCoupon.discount)}
                        </span>
                      </motion.div>
                    ) : (
                      <motion.form
                        key="coupon-form"
                        initial={prefersReducedMotion ? false : { opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={prefersReducedMotion ? undefined : { opacity: 0 }}
                        transition={{ duration: 0.14 }}
                        onSubmit={(event) => {
                          event.preventDefault();
                          void handleApplyCoupon();
                        }}
                        noValidate
                        className={`flex min-w-0 items-center gap-1 rounded-xl border p-0.5 transition-all ${
                          couponError
                            ? 'border-[#FF3B30]/50 bg-[#FF3B30]/5 focus-within:border-[#FF3B30] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#FF3B30]/15'
                            : 'border-black/[0.08] bg-[#F2F2F7] focus-within:border-[#007AFF] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#007AFF]/20'
                        }`}
                      >
                        <input
                          type="text"
                          value={couponCode}
                          onChange={(e) => {
                            setCouponCode(e.target.value.toUpperCase());
                            if (couponError) setCouponError('');
                          }}
                          placeholder={t('cart.enterCoupon')}
                          aria-label={t('cart.enterCoupon')}
                          aria-invalid={Boolean(couponError)}
                          aria-describedby={couponError ? couponErrorId : undefined}
                          disabled={isApplyingCoupon}
                          autoCapitalize="characters"
                          autoComplete="off"
                          spellCheck={false}
                          className="h-8 min-w-0 flex-1 bg-transparent px-2 text-base font-semibold uppercase tracking-[0.04em] text-[#1C1C1E] placeholder:text-xs placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-[#8E8E93] focus:outline-none disabled:opacity-60 sm:text-[12px] sm:placeholder:text-[11.5px]"
                        />
                        {couponCode.length > 0 && !isApplyingCoupon && (
                          <button
                            type="button"
                            onClick={() => {
                              setCouponCode('');
                              if (couponError) setCouponError('');
                            }}
                            aria-label={t('cart.clearCoupon')}
                            className="grid h-6.5 w-6.5 shrink-0 place-items-center rounded-md text-[#8E8E93] transition-colors hover:bg-black/[0.06] hover:text-[#1C1C1E]"
                          >
                            <X className="h-3 w-3" aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="submit"
                          disabled={isApplyingCoupon}
                          className="btn-squash-stretch inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-[9px] bg-[#007AFF] hover:bg-[#0066D6] px-3 text-[12px] font-semibold text-white transition-all disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap"
                        >
                          {isApplyingCoupon && !applyingOfferCode ? (
                            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                          ) : (
                            t('cart.apply')
                          )}
                        </button>
                      </motion.form>
                    )}
                  </AnimatePresence>

                  {couponError && (
                    <div
                      id={couponErrorId}
                      role="alert"
                      aria-live="polite"
                      data-testid="cart-coupon-error"
                      className="mt-1.5 flex items-start gap-1.5 rounded-xl bg-[#FF3B30]/10 px-2.5 py-1.5 text-[11px] font-medium text-[#D70015]"
                    >
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FF3B30]" aria-hidden="true" />
                      <span className="min-w-0 break-words">{couponError}</span>
                    </div>
                  )}
                </div>

                {/* Compact Offers List */}
                {!(appliedCoupon && !couponOffersLoading && !couponOffersError && eligibleCouponOffers.length === 0) && (
                  <div className="mt-2.5 border-t border-[#E5E5EA] pt-2.5">
                    {couponOffersLoading ? (
                      <div aria-busy="true">
                        <span className="sr-only">{t('cart.loadingCoupons')}</span>
                        <div className="h-11 rounded-xl bg-black/[0.06] animate-pulse" />
                      </div>
                    ) : couponOffersError ? (
                      <div className="flex items-center gap-1.5 rounded-xl bg-[#FF9500]/12 px-2.5 py-1.5 text-[11px] font-medium text-[#B25E00]">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#FF9500]" aria-hidden="true" />
                        <span>{couponOffersError}</span>
                      </div>
                    ) : eligibleCouponOffers.length === 0 ? (
                      <p className="py-1 text-center text-[11px] font-normal text-[#8E8E93]">
                        {t('cart.noEligibleCoupons')}
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {visibleCouponOffers.map((offer) => {
                          const status = getCouponOfferStatus(offer, subtotal);
                          const isThisOfferApplying = isApplyingCoupon && applyingOfferCode === offer.code.trim().toUpperCase();
                          const formattedExpiry = new Intl.DateTimeFormat(
                            language === 'bn' ? 'bn-IN' : 'en-IN',
                            { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' },
                          ).format(new Date(offer.expires_at));
                          const discountHeadline =
                            offer.discount_type === 'PERCENTAGE'
                              ? `${offer.discount_value}% ${t('cart.off')}`
                              : `${formatMoney(offer.discount_value)} ${t('cart.off')}`;

                          return (
                            <div
                              key={offer.code}
                              data-testid={`cart-coupon-offer-${offer.code}`}
                              className={`rounded-xl border border-l-[3px] px-2.5 py-2 transition-all ${
                                status.isUnlocked
                                  ? 'border-black/[0.06] border-l-[#007AFF] bg-white hover:border-[#007AFF]/40'
                                  : 'border-black/[0.05] border-l-[#C7C7CC] bg-[#F2F2F7]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                    <span
                                      className={`text-[12px] font-bold tracking-tight tabular-nums ${
                                        status.isUnlocked ? 'text-[#1C1C1E]' : 'text-[#6E6E73]'
                                      }`}
                                    >
                                      {discountHeadline}
                                    </span>
                                    <span
                                      className={`rounded border border-dashed px-1.5 py-px font-mono text-[10px] font-semibold tracking-wide ${
                                        status.isUnlocked
                                          ? 'border-[#007AFF]/35 bg-[#007AFF]/8 text-[#007AFF]'
                                          : 'border-[#C7C7CC] bg-white text-[#6E6E73]'
                                      }`}
                                    >
                                      {offer.code}
                                    </span>
                                    {status.isUnlocked && status.estimatedSavings !== null && status.estimatedSavings > 0 ? (
                                      <span className="text-[10.5px] font-semibold text-[#34C759] tabular-nums">
                                        {t('cart.estimatedSavings', { amount: formatMoney(status.estimatedSavings) })}
                                      </span>
                                    ) : offer.discount_type === 'PERCENTAGE' && offer.max_discount !== null && offer.max_discount > 0 ? (
                                      <span className="text-[10px] font-medium text-[#6E6E73] tabular-nums">
                                        {t('cart.upTo', { amount: formatMoney(offer.max_discount) })}
                                      </span>
                                    ) : null}
                                  </div>

                                  {status.isUnlocked ? (
                                    <p className="mt-0.5 truncate text-[10px] font-normal text-[#6E6E73] tabular-nums">
                                      {status.minimumOrder > 0
                                        ? t('cart.minimumOrder', { amount: formatMoney(status.minimumOrder) })
                                        : t('cart.noMinimum')}
                                      {offer.discount_type === 'PERCENTAGE' && offer.max_discount !== null && offer.max_discount > 0
                                        ? ` · ${t('cart.upTo', { amount: formatMoney(offer.max_discount) })}`
                                        : ''}
                                      {' · '}
                                      {t('cart.validUntil', { date: formattedExpiry })}
                                    </p>
                                  ) : (
                                    <div className="mt-0.5">
                                      <p className="text-[10px] font-semibold text-[#B25E00] tabular-nums">
                                        {t('cart.addMoreToUnlock', { amount: formatMoney(status.remainingAmount) })}
                                      </p>
                                      <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[#E5E5EA]">
                                        <div
                                          className="h-full rounded-full bg-[#007AFF] transition-all duration-200"
                                          style={{ width: `${status.progressPercent}%` }}
                                        />
                                      </div>
                                    </div>
                                  )}
                                </div>

                                {status.isUnlocked ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleApplyCoupon(offer.code)}
                                    disabled={isApplyingCoupon}
                                    aria-label={`${t('cart.apply')} ${offer.code}`}
                                    className="btn-squash-stretch inline-flex h-7 shrink-0 items-center justify-center rounded-full bg-[#007AFF]/12 px-3 text-[11px] font-semibold text-[#007AFF] transition-all hover:bg-[#007AFF] hover:text-white disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap"
                                  >
                                    {isThisOfferApplying ? (
                                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                                    ) : (
                                      t('cart.apply')
                                    )}
                                  </button>
                                ) : (
                                  <span
                                    className="grid h-6.5 w-6.5 shrink-0 place-items-center rounded-md bg-[#E5E5EA] text-[#8E8E93]"
                                    aria-hidden="true"
                                  >
                                    <Lock className="h-3 w-3" />
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}

                        {eligibleCouponOffers.length > 2 && (
                          <button
                            type="button"
                            onClick={() => setShowAllOffers((prev) => !prev)}
                            className="flex h-8 w-full items-center justify-center gap-1 rounded-xl bg-[#F2F2F7] text-[11.5px] font-semibold text-[#007AFF] transition-colors hover:bg-[#E5E5EA]"
                          >
                            <span>
                              {showAllOffers
                                ? t('cart.showFewerOffers')
                                : t('cart.showAllOffers', { count: eligibleCouponOffers.length })}
                            </span>
                            {showAllOffers ? (
                              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}
            </div>
          </div>

          {/* Bottom Billing Breakdown & Checkout CTA */}
          {items.length > 0 && (
            <div className="shrink-0 p-3.5 pb-[max(0.85rem,env(safe-area-inset-bottom))] bg-white border-t border-[#E5E5EA] shadow-[0_-4px_20px_rgba(0,0,0,0.05)] space-y-2.5">
              <div className="space-y-1 text-[12px]">
                <div className="flex justify-between text-[#6E6E73]">
                  <span>{t('cart.subtotal')}</span>
                  <span className="font-medium text-[#1C1C1E] tabular-nums">{formatMoney(displayedSubtotal)}</span>
                </div>
                {appliedCoupon && (
                  <div className="flex justify-between text-[#34C759] font-semibold tabular-nums">
                    <span>{t('cart.coupon', { code: appliedCoupon.code })}</span>
                    <span>-{formatMoney(discount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#34C759]">
                  <span>{t('cart.storePickup')}</span>
                  <strong>{t('cart.free')}</strong>
                </div>
                <div className="flex justify-between text-[15px] font-bold text-[#1C1C1E] pt-1.5 border-t border-[#E5E5EA] tabular-nums">
                  <span>{t('cart.grandTotal')}</span>
                  <span className="text-[#007AFF]">{formatMoney(grandTotal)}</span>
                </div>
              </div>

              <motion.button
                {...getSquashStretchMotionProps(prefersReducedMotion, {
                  disabled: hasUnavailableItems,
                  intensity: 'standard',
                })}
                onClick={() => onProceedToCheckout(discount, appliedCoupon?.code || '', appliedCoupon ? { subtotal: appliedCoupon.subtotal, total: appliedCoupon.total } : undefined)} disabled={hasUnavailableItems}
                className="btn-squash-stretch group/cta w-full min-h-12 py-2.5 bg-[#007AFF] hover:bg-[#0066D6] text-white rounded-[14px] text-[15px] font-semibold shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:shadow-none"
              >
                <span>{hasUnavailableItems ? t('cart.removeUnavailable') : t('cart.proceedCheckout')}</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover/cta:translate-x-0.5" />
              </motion.button>

              <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#8E8E93]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#34C759]" />
                <span>{t('cart.secureOrder')}</span>
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
