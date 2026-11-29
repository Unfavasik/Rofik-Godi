import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Product } from '../types';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  X,
  Heart,
  Trash2,
  ShoppingBag,
  ShoppingCart,
  Star,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import { WishlistPageSkeleton } from './AccountPageSkeleton';
import { PRODUCT_IMAGE_ZOOM_TRANSITION, PRODUCT_IMAGE_ZOOM_VARIANTS } from './ProductCard';
import { getProductBadgeInfo, ProductCornerRibbon } from './ProductCornerRibbon';
import { CartBadge } from './CartBadge';
import { getProductAvailability, isProductSellable } from '../lib/productAvailability';

interface WishlistModalProps {
  isOpen: boolean;
  onClose: () => void;
  wishlist: Product[];
  isLoading?: boolean;
  onRemoveWishlist: (p: Product) => void;
  onSelectProduct: (p: Product) => void;
  onAddToCart: (p: Product) => void;
  onMoveToCart?: (p: Product | Product[]) => void;
  isInCart: (p: Product) => boolean;
  cartCount?: number;
  onOpenCart: () => void;
}

export const WishlistModal: React.FC<WishlistModalProps> = ({
  isOpen,
  onClose,
  wishlist,
  isLoading = false,
  onRemoveWishlist,
  onSelectProduct,
  onAddToCart,
  onMoveToCart,
  isInCart,
  cartCount = 0,
  onOpenCart,
}) => {
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [transferNotice, setTransferNotice] = useState<string | null>(null);
  const transferTimerRef = useRef<number | null>(null);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    return () => {
      if (transferTimerRef.current !== null) {
        window.clearTimeout(transferTimerRef.current);
      }
    };
  }, []);

  const showTransferNotice = (message: string) => {
    setTransferNotice(message);
    if (transferTimerRef.current !== null) {
      window.clearTimeout(transferTimerRef.current);
    }
    transferTimerRef.current = window.setTimeout(() => {
      setTransferNotice(null);
      transferTimerRef.current = null;
    }, 4200);
  };

  const categories = useMemo(() => {
    const map = new Map<string, string>();
    wishlist.forEach((item) => {
      if (item.category && item.categoryLabel) {
        map.set(item.category, item.categoryLabel);
      }
    });
    return Array.from(map.entries());
  }, [wishlist]);

  const filteredWishlist = useMemo(() => {
    if (activeFilter === 'all') return wishlist;
    if (activeFilter === 'in-stock') return wishlist.filter((item) => isProductSellable(item));
    return wishlist.filter((item) => item.category === activeFilter);
  }, [wishlist, activeFilter]);

  const movableItems = useMemo(
    () => wishlist.filter((item) => isProductSellable(item)),
    [wishlist],
  );

  const totalSavedValue = useMemo(
    () => wishlist.reduce((sum, item) => sum + (Number(item.price) || 0), 0),
    [wishlist],
  );

  if (!isOpen) return null;

  const handleMoveItemToCart = (product: Product) => {
    if (!isProductSellable(product)) return;
    if (onMoveToCart) {
      onMoveToCart(product);
    } else {
      if (!isInCart(product)) {
        onAddToCart(product);
      }
      onRemoveWishlist(product);
    }
    showTransferNotice(`Moved "${product.title}" to cart`);
  };

  const handleMoveAllToCart = () => {
    if (!movableItems.length) return;
    const count = movableItems.length;
    if (onMoveToCart) {
      onMoveToCart(movableItems);
    } else {
      movableItems.forEach((product) => {
        if (!isInCart(product)) {
          onAddToCart(product);
        }
        onRemoveWishlist(product);
      });
    }
    showTransferNotice(
      count === 1
        ? `Moved "${movableItems[0].title}" to cart`
        : `Moved ${count} items to cart`,
    );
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

        {/* Drawer */}
        <motion.div
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          className="ios-glass-canvas relative w-full max-w-full sm:max-w-[440px] h-full shadow-2xl flex flex-col z-10 overflow-hidden overflow-x-hidden text-[#1C1C1E]"
        >
          {/* Apple iOS Classic Glass Sticky Header */}
          <div className="ios-glass-bar sticky top-0 z-20 relative isolate px-3.5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
            <div className="relative z-10 flex justify-between items-center gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="ios-icon-tile h-9 w-9 rounded-[9px] bg-[#FF3B30] flex items-center justify-center text-white shrink-0">
                  <Heart className="h-[18px] w-[18px] fill-white" strokeWidth={2} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-[17px] font-semibold tracking-[-0.01em] text-[#1C1C1E] leading-tight truncate">
                    Your Wishlist
                  </h3>
                  <p className="text-[12px] text-[#6B7280] font-medium tracking-[0.04em] tabular-nums">
                    {wishlist.length} {wishlist.length === 1 ? 'item' : 'items'} saved
                    {wishlist.length > 0 && ` · ₹${totalSavedValue.toLocaleString('en-IN')}`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={onOpenCart}
                  aria-label={`Open cart, ${cartCount} items`}
                  className="ios-glass-pill relative h-9 w-9 rounded-full text-[#1C1C1E] hover:text-[#007AFF] flex items-center justify-center transition-colors cursor-pointer"
                  title="Open Cart"
                >
                  <ShoppingCart className="w-4 h-4" />
                  <CartBadge
                    count={cartCount}
                    className="absolute -top-1 -right-1 min-w-4 h-4 px-1 bg-[#FF3B30] text-white text-[9px] font-black rounded-full flex items-center justify-center ring-2 ring-white shadow-xs tabular-nums"
                  />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close wishlist"
                  className="ios-glass-pill h-9 w-9 rounded-full text-[#3C3C43] hover:text-[#1C1C1E] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {!isLoading && wishlist.length > 0 && (
              <div className="relative z-10 mt-2.5 flex max-w-full items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                <button
                  type="button"
                  onClick={() => setActiveFilter('all')}
                  className={`min-h-8.5 shrink-0 rounded-full px-3 py-1 text-[14px] font-medium tracking-normal transition-all cursor-pointer ${
                    activeFilter === 'all'
                      ? 'bg-[#007AFF] text-white font-semibold shadow-xs'
                      : 'ios-glass-pill text-[#1C1C1E] hover:bg-white'
                  }`}
                >
                  All ({wishlist.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveFilter('in-stock')}
                  className={`min-h-8.5 shrink-0 rounded-full px-3 py-1 text-[14px] font-medium tracking-normal transition-all cursor-pointer ${
                    activeFilter === 'in-stock'
                      ? 'bg-[#007AFF] text-white font-semibold shadow-xs'
                      : 'ios-glass-pill text-[#1C1C1E] hover:bg-white'
                  }`}
                >
                  In Stock ({movableItems.length})
                </button>
                {categories.map(([catKey, catLabel]) => (
                  <button
                    key={catKey}
                    type="button"
                    onClick={() => setActiveFilter(catKey)}
                    className={`min-h-8.5 shrink-0 rounded-full px-3 py-1 text-[14px] font-medium tracking-normal transition-all cursor-pointer ${
                      activeFilter === catKey
                        ? 'bg-[#007AFF] text-white font-semibold shadow-xs'
                        : 'ios-glass-pill text-[#1C1C1E] hover:bg-white'
                    }`}
                  >
                    {catLabel}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Instant Transfer Confirmation Banner */}
          <AnimatePresence initial={false}>
            {transferNotice && (
              <motion.div
                role="status"
                aria-live="polite"
                initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="ios-toast-glass mx-3.5 mt-2.5 flex items-center justify-between gap-2 rounded-[20px] ring-1 ring-[#34C759]/25 px-3 py-2 text-xs text-[#1C1C1E]"
              >
                <span className="flex min-w-0 items-center gap-2 font-semibold">
                  <span className="ios-icon-tile ios-toast-icon h-7 w-7 rounded-[8px] bg-[#34C759] text-white shrink-0">
                    <CheckCircle2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                  </span>
                  <span className="truncate">{transferNotice}</span>
                </span>
                <button
                  type="button"
                  onClick={onOpenCart}
                  className="shrink-0 rounded-full bg-[#34C759] px-3 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#2DB34E] whitespace-nowrap cursor-pointer"
                >
                  View Cart
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* List */}
          <div className="relative min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto no-scrollbar bg-[#F2F2F7]">
            <div className="relative z-10 px-3.5 py-3 space-y-2.5">
            {isLoading ? (
              <WishlistPageSkeleton />
            ) : wishlist.length === 0 ? (
              <div className="min-h-[340px] flex flex-col items-center justify-center text-center py-12 px-4 rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <div className="relative mb-3">
                  <div className="ios-icon-tile w-14 h-14 rounded-[16px] bg-[#FF2D55] flex items-center justify-center text-white shadow-[0_6px_16px_-4px_rgba(255,45,85,0.45)]">
                    <Heart className="w-7 h-7 fill-white" />
                  </div>
                </div>
                <h4 className="text-[17px] font-semibold text-[#1C1C1E] mb-1">No items saved yet</h4>
                <p className="text-[13px] text-[#6E6E73] max-w-[250px] leading-relaxed mb-5">
                  Tap the heart icon on any seat cover to save it for later and compare fitment options.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="bg-[#007AFF] hover:bg-[#0066D6] text-white text-[14px] font-semibold px-5 py-2.5 rounded-[14px] shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] active:scale-95 transition-all inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Start Browsing</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  {cartCount > 0 && (
                    <button
                      type="button"
                      onClick={onOpenCart}
                      className="rounded-[14px] bg-[#F2F2F7] px-4 py-2.5 text-[13.5px] font-semibold text-[#007AFF] hover:bg-[#E5E5EA] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ShoppingCart className="w-4 h-4" />
                      <span>Open Cart ({cartCount})</span>
                    </button>
                  )}
                </div>
              </div>
            ) : filteredWishlist.length === 0 ? (
              <div className="rounded-2xl ring-1 ring-black/[0.05] bg-white p-6 text-center space-y-2">
                <p className="text-[13px] font-semibold text-[#1C1C1E]">No saved items match this filter</p>
                <button
                  type="button"
                  onClick={() => setActiveFilter('all')}
                  className="text-[13px] font-medium text-[#007AFF] hover:underline"
                >
                  Show all saved items
                </button>
              </div>
            ) : (
              <AnimatePresence initial={false}>
                {filteredWishlist.map((p) => {
                  const availability = getProductAvailability(p);
                  const sellable = isProductSellable(p);
                  const savings =
                    p.originalPrice && p.originalPrice > p.price
                      ? Math.round(((p.originalPrice - p.price) / p.originalPrice) * 100)
                      : 0;
                  const alreadyInCart = isInCart(p);
                  const badgeInfo = getProductBadgeInfo(p);

                  return (
                    <motion.div
                      key={p.id}
                      layout={!shouldReduceMotion}
                      initial="rest"
                      animate="rest"
                      exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, x: 24, scale: 0.96 }}
                      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                      whileHover={shouldReduceMotion ? undefined : 'hover'}
                      className="group relative overflow-hidden bg-white rounded-2xl p-3 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex gap-3 transition-all duration-200"
                    >
                      {badgeInfo && (
                        <ProductCornerRibbon
                          label={badgeInfo.label}
                          gradientClass={badgeInfo.gradientClass}
                          size="sm"
                        />
                      )}
                      <div
                        onClick={() => {
                          onSelectProduct(p);
                          onClose();
                        }}
                        className="relative w-16 h-16 rounded-xl bg-[#F2F2F7] overflow-hidden flex-shrink-0 cursor-pointer"
                      >
                        <motion.img
                          src={p.image}
                          alt={p.title}
                          variants={PRODUCT_IMAGE_ZOOM_VARIANTS}
                          transition={PRODUCT_IMAGE_ZOOM_TRANSITION}
                          className="w-full h-full object-cover will-change-transform"
                        />
                        {!badgeInfo && savings > 0 && (
                          <span className="absolute bottom-1 left-1 rounded bg-[#FF3B30] px-1 py-0.5 text-[8.5px] font-bold text-white">
                            -{savings}%
                          </span>
                        )}
                      </div>

                      <div className="flex-1 min-w-0 flex flex-col justify-between">
                        <div>
                          <div className="flex justify-between items-start gap-1">
                            <h4
                              onClick={() => {
                                onSelectProduct(p);
                                onClose();
                              }}
                              className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] leading-snug line-clamp-1 cursor-pointer hover:text-[#007AFF] transition-colors"
                            >
                              {p.title}
                            </h4>
                            <button
                              type="button"
                              onClick={() => onRemoveWishlist(p)}
                              aria-label={`Remove ${p.title} from wishlist`}
                              className="grid h-8 w-8 shrink-0 place-items-center text-[#8E8E93] hover:text-[#FF3B30] hover:bg-[#FF3B30]/10 rounded-full transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center rounded-md bg-[#F2F2F7] px-2 py-0.5 text-[10.5px] font-medium text-[#636366]">
                              {p.categoryLabel}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                                availability.state === 'out-of-stock'
                                  ? 'bg-[#FF3B30]/12 text-[#D70015]'
                                  : availability.state === 'low-stock'
                                    ? 'bg-[#FF9500]/14 text-[#B25E00]'
                                    : 'bg-[#34C759]/12 text-[#1E7E34]'
                              }`}
                            >
                              {availability.label}
                            </span>
                            {alreadyInCart && sellable && (
                              <span className="text-[10.5px] font-semibold text-[#34C759]">
                                · In cart
                              </span>
                            )}
                            {p.rating > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-[#FF9500]">
                                <Star className="h-3 w-3 fill-[#FF9500] text-[#FF9500]" />
                                {p.rating.toFixed(1)}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap justify-between items-center gap-2 mt-2 pt-2 border-t border-[#E5E5EA]">
                          <div className="flex items-baseline gap-1.5 tabular-nums">
                            <span className="text-[14.5px] font-bold text-[#1C1C1E]">₹{p.price}</span>
                            {p.originalPrice > p.price && (
                              <span className="text-[11px] font-normal text-[#8E8E93] line-through">
                                ₹{p.originalPrice}
                              </span>
                            )}
                          </div>
                          {sellable ? (
                            <button
                              type="button"
                              onClick={() => handleMoveItemToCart(p)}
                              aria-label={`Move ${p.title} to cart`}
                              className="group/cta min-h-9 rounded-full bg-[#007AFF] hover:bg-[#0066D6] px-3.5 py-1.5 text-[12px] font-semibold text-white transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                            >
                              <ShoppingCart className="w-3.5 h-3.5 transition-transform duration-200 group-hover/cta:translate-x-0.5" />
                              <span>Move to Cart</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled
                              aria-label={`${p.title} is out of stock`}
                              className="min-h-9 cursor-not-allowed rounded-full bg-[#F2F2F7] px-3.5 py-1.5 text-[12px] font-semibold text-[#8E8E93] flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <span>Out of Stock</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            )}
            </div>
          </div>

          {/* Sticky Bottom Bar when wishlist has items */}
          {!isLoading && wishlist.length > 0 && (
            <div className="shrink-0 border-t border-black/[0.08] bg-white px-4 py-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5">
              <div className="min-w-0">
                <p className="text-[10.5px] font-medium uppercase tracking-[0.04em] text-[#8E8E93]">
                  Saved Collection
                </p>
                <p className="text-[14px] font-bold text-[#1C1C1E] tabular-nums truncate">
                  ₹{totalSavedValue.toLocaleString('en-IN')}{' '}
                  <span className="text-[12px] font-normal text-[#6E6E73]">
                    ({wishlist.length} {wishlist.length === 1 ? 'item' : 'items'})
                  </span>
                </p>
              </div>
              {movableItems.length > 0 ? (
                <button
                  type="button"
                  onClick={handleMoveAllToCart}
                  className="group/cta min-h-10 shrink-0 rounded-[14px] bg-[#007AFF] hover:bg-[#0066D6] px-4 py-2 text-[13px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] active:scale-95 transition-all inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <ShoppingBag className="w-3.5 h-3.5 transition-transform duration-200 group-hover/cta:translate-x-0.5" />
                  <span>Move All to Cart ({movableItems.length})</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenCart}
                  className="group/cta min-h-10 shrink-0 rounded-[14px] bg-[#34C759] hover:bg-[#2DB34E] px-4 py-2 text-[13px] font-semibold text-white active:scale-95 transition-all inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <ShoppingBag className="w-3.5 h-3.5 transition-transform duration-200 group-hover/cta:translate-x-0.5" />
                  <span>Open Cart</span>
                </button>
              )}
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
