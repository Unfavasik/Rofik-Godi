import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Product } from '../types';
import { Heart, Plus, Star, ShoppingCart, ImageOff } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import {
  getColorAvailability,
  getProductAvailability,
  isColorSellable,
  isProductSellable,
} from '../lib/productAvailability';
import { getColorVariant } from '../lib/productColorVariants';
import { formatInr, useI18n } from '../lib/i18n';
import { getProductBadgeInfo, ProductCornerRibbon } from './ProductCornerRibbon';
import {
  resolveProductCardHeartbeatState,
  type WishlistHeartbeatEntry,
} from '../lib/wishlistHeartbeat';
import { getSquashStretchMotionProps } from '../lib/motionChoreography';

export const PRODUCT_IMAGE_ZOOM_VARIANTS = {
  rest: { scale: 1 },
  hover: { scale: 1.07 },
} as const;

export const PRODUCT_IMAGE_ZOOM_TRANSITION = {
  type: 'spring' as const,
  stiffness: 280,
  damping: 26,
  mass: 0.75,
};

const loadedImageSrcs = new Set<string>();
const formatPrice = formatInr;

const discountPercent = (product: Product) => product.originalPrice > product.price
  ? Math.round((1 - product.price / product.originalPrice) * 100)
  : 0;

interface ProductCardProps {
  product: Product;
  onSelectProduct: (p: Product) => void;
  onQuickAddToCart: (p: Product, e: React.MouseEvent) => void;
  isWishlisted: boolean;
  wishlistHeartbeat?: WishlistHeartbeatEntry;
  onToggleWishlist: (p: Product, e: React.MouseEvent) => void;
  onNotifyMe?: (p: Product) => void | Promise<void>;
  isInCart?: boolean;
  onOpenCart: () => void;
  layoutMode?: 'shelf' | 'grid' | 'list';
}

const ProductImage: React.FC<{ src: string | null | undefined; alt: string; variant: 'grid' | 'list' }> = ({ src, alt, variant }) => {
  const imageSrc = typeof src === 'string' ? src.trim() : '';
  const [isLoaded, setIsLoaded] = useState(() => loadedImageSrcs.has(imageSrc));
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const hasFailed = failedSrc === imageSrc;
  const imgRef = useRef<HTMLImageElement>(null);

  useLayoutEffect(() => {
    setIsLoaded(loadedImageSrcs.has(imageSrc));
    const image = imgRef.current;
    if (image?.complete && image.naturalWidth > 0) {
      loadedImageSrcs.add(imageSrc);
      setIsLoaded(true);
    }
  }, [imageSrc]);

  if (!imageSrc || hasFailed) {
    return (
      <div
        className="absolute inset-0 z-0 flex flex-col items-center justify-center gap-1 bg-[#F2F2F7] text-[#8E8E93]"
        role="img"
        aria-label={`Image unavailable for ${alt}`}
      >
        <ImageOff className={variant === 'list' ? 'h-4 w-4' : 'h-6 w-6'} aria-hidden="true" />
        <span className={variant === 'list' ? 'text-[8px]' : 'text-[9px]'}>Image unavailable</span>
      </div>
    );
  }

  return (
    <>
      {!isLoaded && (
        <div
          data-testid="product-image-skeleton"
          className="skeleton-shimmer skeleton-pulse absolute inset-0 z-0 h-full w-full bg-black/[0.08]"
        />
      )}
      <motion.img
        ref={imgRef}
        src={imageSrc}
        alt={alt}
        data-testid="product-card-image"
        variants={PRODUCT_IMAGE_ZOOM_VARIANTS}
        transition={PRODUCT_IMAGE_ZOOM_TRANSITION}
        onLoad={() => {
          loadedImageSrcs.add(imageSrc);
          setIsLoaded(true);
        }}
        onError={() => setFailedSrc(imageSrc)}
        className={`w-full h-full object-cover will-change-transform transition-opacity duration-300 ${isLoaded ? 'opacity-100' : 'opacity-0'}`}
        loading="lazy"
        decoding="async"
      />
    </>
  );
};

const ProductCardOpenButton: React.FC<{ product: Product; onSelectProduct: (p: Product) => void }> = ({ product, onSelectProduct }) => {
  const { t } = useI18n();
  return <button
    type="button"
    onClick={() => onSelectProduct(product)}
    aria-label={t('product.view', { title: product.title })}
    className="absolute inset-0 z-0 m-0 appearance-none rounded-xl border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#007AFF]"
  />;
};

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onSelectProduct,
  onQuickAddToCart,
  isWishlisted,
  wishlistHeartbeat,
  onToggleWishlist,
  isInCart = false,
  onOpenCart,
  onNotifyMe,
  layoutMode = 'grid',
}) => {
  const { t } = useI18n();
  const variantColor = getColorVariant(product);
  const availability = variantColor
    ? getColorAvailability(product, variantColor)
    : getProductAvailability(product);
  const cardSubtitle = product.subtitle || product.colors[0]?.subtitle;
  const sellable = variantColor ? isColorSellable(product, variantColor) : isProductSellable(product);
  const trackedSoldOut = product.inStock && product.stockQuantity != null && product.stockQuantity <= 0;
  const availabilityLabel =
    availability.state === 'out-of-stock'
      ? trackedSoldOut ? t('product.soldOut') : t('product.outOfStock')
      : availability.state === 'low-stock'
        ? availability.label
        : t('product.inStock');
  const availabilityClass = availability.state === 'in-stock' ? 'text-[#1B7A37]' : 'text-[#FF9500]';
  const [notifySubmitting, setNotifySubmitting] = useState(false);
  const [heartPulseKey, setHeartPulseKey] = useState(0);
  const [isStagingCartFocus, setIsStagingCartFocus] = useState(false);
  const stagingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notifyRequestLock = useRef(false);
  useEffect(
    () => () => {
      if (stagingTimerRef.current) clearTimeout(stagingTimerRef.current);
    },
    [],
  );
  const { heartKey, shouldAnimate: shouldAnimateHeartbeat } = resolveProductCardHeartbeatState({
    isWishlisted,
    localPulseKey: heartPulseKey,
    controlledHeartbeat: wishlistHeartbeat,
  });
  const handleWishlistClick = (event: React.MouseEvent) => {
    if (wishlistHeartbeat === undefined && !isWishlisted) {
      setHeartPulseKey((key) => key + 1);
    }
    onToggleWishlist(product, event);
  };
  const handleQuickAddAction = (event: React.MouseEvent) => {
    event.stopPropagation();
    if (isInCart) {
      onOpenCart();
      return;
    }
    if (sellable) {
      setIsStagingCartFocus(true);
      if (stagingTimerRef.current) clearTimeout(stagingTimerRef.current);
      stagingTimerRef.current = setTimeout(() => {
        setIsStagingCartFocus(false);
        stagingTimerRef.current = null;
      }, 640);
      onQuickAddToCart(product, event);
      return;
    }
    void handleNotifyMe(event);
  };
  const handleNotifyMe = async (event: React.MouseEvent) => {
    event.stopPropagation();
    if (notifyRequestLock.current || !onNotifyMe) return;
    notifyRequestLock.current = true;
    setNotifySubmitting(true);
    try {
      await onNotifyMe(product);
    } catch (error) {
      console.error('Could not set up the stock alert.', error);
    } finally {
      notifyRequestLock.current = false;
      setNotifySubmitting(false);
    }
  };
  // Determine diagonal corner ribbon badge label and color
  const badgeInfo = getProductBadgeInfo(product, t);
  const shouldReduceMotion = useReducedMotion();
  const quickAddSquashProps = getSquashStretchMotionProps(shouldReduceMotion, {
    disabled: !sellable && !isInCart && (!onNotifyMe || notifySubmitting),
    intensity: 'playful',
  });

  // ----------------------------------------------------------------------
  // LIST VIEW (Screen 3 in mockup - horizontal rows)
  // ----------------------------------------------------------------------
  if (layoutMode === 'list') {
    return (
      <motion.article
        initial="rest"
        animate="rest"
        whileHover={shouldReduceMotion ? undefined : 'hover'}
        data-staging-focus={isStagingCartFocus ? 'true' : 'false'}
        className={`w-full rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-2.5 md:hover:-translate-y-0.5 md:hover:shadow-[0_10px_24px_-12px_rgba(0,0,0,0.14)] flex items-center justify-between gap-2.5 relative overflow-hidden group cursor-pointer transition-all duration-200 ease-out will-change-transform select-none ${
          isStagingCartFocus ? 'staging-focus-card ring-2 ring-[#007AFF]/45' : ''
        }`}
      >
        <ProductCardOpenButton product={product} onSelectProduct={onSelectProduct} />
        {badgeInfo && (
          <ProductCornerRibbon
            label={badgeInfo.label}
            gradientClass={badgeInfo.gradientClass}
            size="sm"
          />
        )}
        {/* Left: Thumbnail */}
        <div className="relative z-10 pointer-events-none w-16 h-16 sm:w-[72px] sm:h-[72px] bg-[#F2F2F7] rounded-xl overflow-hidden flex-shrink-0 flex items-center justify-center ring-1 ring-black/[0.04]">
          <ProductImage src={product.image} alt={product.title} variant="list" />
        </div>

        {/* Middle: Title, Subtitle, Rating, Price */}
        <div className="relative z-10 pointer-events-none flex-1 min-w-0 pr-1">
          <h4 className="line-clamp-2 text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] group-hover:text-[#007AFF] transition-colors leading-snug break-words">
            {product.title}
          </h4>
          <div className="mt-0.5 flex items-center gap-1.5">
            <p className={`text-[12px] font-medium tracking-[0.04em] ${availabilityClass}`}>{availabilityLabel}</p>
            {variantColor && (
              <span className="inline-flex min-w-0 items-center gap-1 rounded-full bg-[#F2F2F7] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#3C3C43]">
                <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full ring-1 ring-black/10" style={{ backgroundColor: variantColor.hex }} />
                <span className="max-w-24 truncate">{variantColor.name}</span>
              </span>
            )}
          </div>

          {cardSubtitle && (
            <p className="line-clamp-1 text-[14px] text-[#6B7280] font-normal leading-[1.45] mt-0.5 break-words">
              {cardSubtitle}
            </p>
          )}

          {/* Rating */}
          {product.reviewCount > 0 && <div className="flex items-center gap-1 mt-0.5">
            <div className="flex items-center text-[#FF9500] text-[12px] font-semibold tabular-nums">
              <Star className="w-3 h-3 fill-[#FF9500] text-[#FF9500] mr-0.5" />
              <span>{product.rating.toFixed(1)}</span>
            </div>
            <span className="text-[12px] text-[#6B7280] font-medium tabular-nums">
              ({t('product.reviews', { count: product.reviewCount })})
            </span>
          </div>}

          {/* Price */}
          <div className="flex items-baseline gap-1.5 mt-1 tabular-nums">
            <span className="font-accent text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] leading-none">
              {formatPrice(product.price)}
            </span>
            {product.originalPrice > product.price && (
              <span className="text-[12px] text-[#6B7280] line-through leading-none">
                {formatPrice(product.originalPrice)}
              </span>
            )}
          </div>
        </div>

        {/* Right: Wishlist Heart & Add Button */}
        <div className="relative z-10 pointer-events-none flex flex-col items-center justify-between self-stretch py-0.5 flex-shrink-0">
          <button
            type="button"
            onClick={handleWishlistClick}
            aria-label={isWishlisted ? t('product.removeFromWishlist') : t('product.addToWishlist')}
            aria-pressed={isWishlisted}
            className="btn-squash-stretch pointer-events-auto grid min-h-9 min-w-9 place-items-center rounded-full text-[#6B7280] hover:text-[#FF3B30] transition-colors"
          >
            <Heart
              key={heartKey}
              className={`w-3.5 h-3.5 transition-colors ${
                shouldAnimateHeartbeat ? 'wishlist-heartbeat ' : ''
              }${
                isWishlisted
                  ? 'text-[#FF3B30] fill-[#FF3B30]'
                  : 'text-[#6B7280]'
              }`}
            />
          </button>

          <motion.button
            {...quickAddSquashProps}
            type="button"
            onClick={handleQuickAddAction}
            disabled={!sellable && !isInCart && (!onNotifyMe || notifySubmitting)}
            aria-label={isInCart ? t('product.goToCart') : sellable ? t('product.addToCart') : t('product.notifyMe')}
            title={isInCart ? t('product.goToCart') : sellable ? t('product.addToCart') : t('product.notifyMe')}
            className={`banner-cta-shine btn-squash-stretch pointer-events-auto ${!sellable && !isInCart ? 'min-h-9 min-w-[72px] px-2 text-[12px] font-semibold tracking-normal' : 'h-9 w-9'} rounded-xl flex items-center justify-center transition-colors shadow-xs cursor-pointer ${
              isInCart
                ? 'bg-[#34C759] text-white hover:bg-[#2DB34E]'
                : 'bg-[#007AFF] text-white hover:bg-[#0066D6]'
            }`}
          >
            {isInCart ? (
              <ShoppingCart className="w-3.5 h-3.5" />
            ) : sellable ? (
              <Plus className="w-3.5 h-3.5 stroke-[2.75]" />
            ) : t('product.notifyShort')}
          </motion.button>
        </div>
      </motion.article>
    );
  }

  // ----------------------------------------------------------------------
  // GRID & SHELF VIEW (Screen 2 in mockup - 2-column cards)
  // ----------------------------------------------------------------------
  return (
    <motion.article
      initial="rest"
      animate="rest"
      whileHover={shouldReduceMotion ? undefined : 'hover'}
      data-staging-focus={isStagingCartFocus ? 'true' : 'false'}
      className={`${
        layoutMode === 'shelf' ? 'flex-shrink-0 w-[156px] sm:w-[176px]' : 'w-full'
      } rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-2.5 md:hover:-translate-y-0.5 md:hover:shadow-[0_10px_24px_-12px_rgba(0,0,0,0.14)] flex flex-col justify-between relative overflow-hidden group cursor-pointer transition-all duration-200 ease-out will-change-transform select-none ${
        isStagingCartFocus ? 'staging-focus-card ring-2 ring-[#007AFF]/45' : ''
      }`}
    >
      <ProductCardOpenButton product={product} onSelectProduct={onSelectProduct} />
      {/* Dynamic Diagonal Corner Ribbon (Bestseller, New, Anti-Slip, Gel, Waterproof, etc.) */}
      {badgeInfo && (
        <ProductCornerRibbon
          label={badgeInfo.label}
          gradientClass={badgeInfo.gradientClass}
          size={layoutMode === 'shelf' ? 'sm' : 'md'}
        />
      )}
      {/* Card Image & Badges Container (1:1 800x800 ratio) */}
      <div className="relative z-10 pointer-events-none w-full aspect-square bg-[#F2F2F7] rounded-xl overflow-hidden flex items-center justify-center mb-2 ring-1 ring-black/[0.04]">
        <ProductImage src={product.image} alt={product.title} variant="grid" />

        {/* Wishlist Heart */}
        <button
          type="button"
          onClick={handleWishlistClick}
          aria-label={isWishlisted ? t('product.removeFromWishlist') : t('product.addToWishlist')}
          aria-pressed={isWishlisted}
          className="ios-glass-pill btn-squash-stretch pointer-events-auto absolute top-1.5 right-1.5 z-10 grid h-8 w-8 place-items-center rounded-full text-[#6B7280] hover:text-[#FF3B30] transition-colors"
        >
          <Heart
            key={heartKey}
            className={`w-3.5 h-3.5 transition-colors ${
              shouldAnimateHeartbeat ? 'wishlist-heartbeat ' : ''
            }${
              isWishlisted
                ? 'text-[#FF3B30] fill-[#FF3B30]'
                : 'text-[#6B7280]'
            }`}
          />
        </button>

        {/* Rating overlay badge */}
        {product.reviewCount > 0 && <div className="absolute bottom-1.5 left-1.5 bg-white/92 text-[#1C1C1E] ring-1 ring-black/[0.06] text-[12px] font-medium px-1.5 py-0.5 rounded-md flex items-center gap-0.5 tabular-nums">
          <Star className="w-2.5 h-2.5 fill-[#FF9500] text-[#FF9500]" />
          <span>{product.rating.toFixed(1)}</span>
        </div>}
      </div>

      {/* Product Title */}
      <h4 className="relative z-10 pointer-events-none line-clamp-2 min-h-[38px] text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] leading-[1.3] mb-0.5 break-words group-hover:text-[#007AFF] transition-colors">
        {product.title}
      </h4>
      <div className="relative z-10 pointer-events-none flex items-center gap-1.5">
        <p className={`text-[12px] font-medium tracking-[0.04em] ${availabilityClass}`}>{availabilityLabel}</p>
        {variantColor && (
          <span className="inline-flex min-w-0 items-center gap-1 rounded-full bg-[#F2F2F7] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#3C3C43]">
            <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full ring-1 ring-black/10" style={{ backgroundColor: variantColor.hex }} />
            <span className="max-w-20 truncate">{variantColor.name}</span>
          </span>
        )}
      </div>

      {/* Subtitle / Short Description */}
      {cardSubtitle && (
        <p className="relative z-10 pointer-events-none line-clamp-1 text-[13px] sm:text-[14px] text-[#6B7280] font-normal leading-[1.45] mb-1.5 break-words">
          {cardSubtitle}
        </p>
      )}

      {/* Price & Action Button */}
      <div className="relative z-10 pointer-events-none flex items-center justify-between mt-auto pt-1.5 border-t border-[#E5E5EA]">
        <div className="pointer-events-none flex flex-col tabular-nums">
          <span className="font-accent text-[15px] sm:text-[16px] font-semibold tracking-[-0.01em] text-[#1C1C1E] leading-none">
            {formatPrice(product.price)}
          </span>
          {(product.originalPrice > product.price || discountPercent(product) > 0) && (
            <span className="mt-1 flex items-center gap-1">
              {product.originalPrice > product.price && (
                <span className="text-[12px] text-[#6B7280] line-through leading-none">{formatPrice(product.originalPrice)}</span>
              )}
              {discountPercent(product) > 0 && <span className="text-[12px] font-medium leading-none text-[#1B7A37]">{t('product.savePercent', { percent: discountPercent(product) })}</span>}
            </span>
          )}
        </div>

        {/* Crisp Quick Add Button */}
        <motion.button
          {...quickAddSquashProps}
          type="button"
          onClick={handleQuickAddAction}
          disabled={!sellable && !isInCart && (!onNotifyMe || notifySubmitting)}
          aria-label={isInCart ? t('product.goToCart') : sellable ? t('product.addToCart') : t('product.notifyMe')}
          title={isInCart ? t('product.goToCart') : sellable ? t('product.addToCart') : t('product.notifyMe')}
          className={`banner-cta-shine btn-squash-stretch pointer-events-auto ${!sellable && !isInCart ? 'min-h-9 min-w-[74px] px-2 text-[12px] font-semibold tracking-normal' : 'h-9 w-9'} rounded-xl flex items-center justify-center transition-colors shadow-xs cursor-pointer ${
            isInCart
              ? 'bg-[#34C759] text-white hover:bg-[#2DB34E]'
              : 'bg-[#007AFF] text-white hover:bg-[#0066D6]'
          }`}
        >
          {isInCart ? (
            <ShoppingCart className="w-3.5 h-3.5" />
          ) : sellable ? (
            <Plus className="w-3.5 h-3.5 stroke-[2.75]" />
          ) : t('product.notifyShort')}
        </motion.button>
      </div>
    </motion.article>
  );
};
