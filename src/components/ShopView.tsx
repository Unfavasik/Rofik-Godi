import React, { useMemo, useState } from 'react';
import { Bike, ChevronLeft, Search, ShoppingCart, SlidersHorizontal, ArrowUpDown, LayoutGrid, List } from 'lucide-react';
import type { Product } from '../types';
import { ProductCard } from './ProductCard';
import { ProductCardErrorBoundary } from './ProductCardErrorBoundary';
import { CatalogStatus } from './CatalogStatus';
import { CartBadge } from './CartBadge';
import { OfflineCatalogBanner } from './OfflineCatalogBanner';
import { useCartLandingStage } from '../hooks/useCartLandingStage';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  getWishlistHeartbeatEntry,
  type WishlistHeartbeatMap,
} from '../lib/wishlistHeartbeat';

interface ShopViewProps {
  products: Product[];
  wishlist: Product[];
  wishlistHeartbeatMap?: WishlistHeartbeatMap;
  cartCount: number;
  isLoading: boolean;
  error: Error | null;
  onRetry: () => void;
  onBack: () => void;
  onSearch: (value: string) => void;
  onSelectProduct: (product: Product, productList?: Product[]) => void;
  onQuickAdd: (product: Product, event: React.MouseEvent) => void;
  onNotifyMe?: (product: Product) => void | Promise<void>;
  isQuickAddInCart: (product: Product) => boolean;
  onToggleWishlist: (product: Product, event: React.MouseEvent) => void;
  onOpenCart: () => void;
  sortLabel: string;
  activeFilterCount: number;
  onOpenSort: () => void;
  onOpenFilter: () => void;
  activeVehicleFilter?: string | null;
  onOpenVehicleFinder?: () => void;
  isOffline?: boolean;
}

const isRenderableProduct = (value: unknown): value is Product => {
  if (!value || typeof value !== 'object') return false;
  const product = value as Partial<Product>;
  return typeof product.id === 'string'
    && product.id.trim().length > 0
    && typeof product.title === 'string'
    && product.title.trim().length > 0;
};

const getProductCategory = (product: Product): string => {
  const label = typeof product.categoryLabel === 'string' ? product.categoryLabel.trim() : '';
  const category = typeof product.category === 'string' ? product.category.trim() : '';
  return label || category;
};

export const ShopView: React.FC<ShopViewProps> = ({
  products,
  wishlist,
  wishlistHeartbeatMap,
  cartCount,
  isLoading,
  error,
  onRetry,
  onBack,
  onSearch,
  onSelectProduct,
  onQuickAdd,
  onNotifyMe,
  isQuickAddInCart,
  onToggleWishlist,
  onOpenCart,
  sortLabel,
  activeFilterCount,
  onOpenSort,
  onOpenFilter,
  activeVehicleFilter,
  onOpenVehicleFinder,
  isOffline,
}) => {
  const [category, setCategory] = useState('All');
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const { stagePulse: cartStagePulse, isStaged: isCartStaged } = useCartLandingStage();
  const isOnline = useOnlineStatus();
  const effectiveOffline = isOffline ?? !isOnline;

  const renderableProducts = useMemo(
    () => (Array.isArray(products) ? products : []).filter(isRenderableProduct),
    [products],
  );
  const categories = useMemo(() => {
    const productCategories = renderableProducts
      .map(getProductCategory)
      .filter((label) => label.length > 0);
    return ['All', ...Array.from(new Set(productCategories))];
  }, [renderableProducts]);
  const activeCategory = categories.includes(category) ? category : 'All';
  const visibleProducts = useMemo(() => {
    const filtered = activeCategory === 'All'
      ? [...renderableProducts]
      : renderableProducts.filter((product) => getProductCategory(product) === activeCategory);
    return filtered;
  }, [activeCategory, renderableProducts]);

  return (
    <main className="ios-glass-canvas min-h-dvh w-full max-w-full overflow-x-hidden bg-[#F2F2F7] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-[#1C1C1E]">
      <header className="sticky top-0 z-30 border-b border-black/[0.08] bg-[#F2F2F7]/85 pt-[max(0.45rem,env(safe-area-inset-top))] backdrop-blur-xl">
        <div className="flex h-11 items-center justify-between gap-2 px-3 sm:px-5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            className="inline-flex min-h-10 items-center gap-0.5 rounded-full pr-2 text-[15px] font-medium tracking-normal text-[#007AFF] active:opacity-60 transition-opacity cursor-pointer"
          >
            <ChevronLeft className="h-6 w-6 -ml-1 stroke-[2.25]" />
            <span>Back</span>
          </button>
          <span className="truncate text-[17px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">Shop</span>
          <div className="flex shrink-0 items-center justify-end">
            <button
              type="button"
              aria-label="Go to Cart"
              data-cart-target="true"
              data-cart-staged={isCartStaged ? 'true' : 'false'}
              onClick={onOpenCart}
              className={`ios-glass-pill btn-squash-stretch relative grid min-h-9 min-w-9 place-items-center rounded-full text-[#1C1C1E] hover:text-[#007AFF] transition-colors cursor-pointer ${
                isCartStaged
                  ? 'ring-2 ring-[#007AFF]/70 bg-white shadow-[0_0_20px_rgba(0,122,255,0.28)]'
                  : ''
              }`}
            >
              {isCartStaged && (
                <span
                  key={`shop-cart-stage-${cartStagePulse}`}
                  aria-hidden="true"
                  className="staging-focus-spotlight pointer-events-none absolute -inset-1.5 rounded-full border-2 border-[#007AFF]/70 bg-[#007AFF]/15"
                />
              )}
              <span
                key={`shop-cart-catch-${cartStagePulse}`}
                className={cartStagePulse > 0 && isCartStaged ? 'cart-target-catch inline-flex' : 'inline-flex'}
              >
                <ShoppingCart className="h-4.5 w-4.5" />
              </span>
              <CartBadge
                count={cartCount}
                showZero
                className="absolute -right-0.5 -top-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[#FF3B30] px-1 text-[10px] font-semibold text-white ring-2 ring-white tabular-nums"
                ringColorClassName="bg-[#007AFF]/40"
              />
            </button>
          </div>
        </div>

        <div className="px-3.5 pb-2.5 pt-1 sm:px-5">
          <div className="flex min-h-10 items-center rounded-xl bg-white px-3.5 py-1 ring-1 ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.03)] focus-within:ring-2 focus-within:ring-[#007AFF]/40 transition-all">
            <Search className="h-4 w-4 shrink-0 text-[#6B7280]" />
            <input
              aria-label="Search seat covers"
              onChange={(event) => onSearch(event.target.value)}
              className="ml-2 min-h-8 w-full min-w-0 bg-transparent text-[15px] font-normal leading-[1.45] text-[#1C1C1E] outline-none placeholder:text-[#6B7280]"
              placeholder="Search seat covers, cushions..."
            />
          </div>
        </div>
      </header>

      <div className="px-4 pt-3.5 pb-0.5 sm:px-5">
        <h1 className="text-[28px] sm:text-[30px] font-bold tracking-[-0.02em] leading-[1.15] text-[#111827]">
          Shop
        </h1>
        <p className="mt-0.5 text-[14px] font-normal leading-[1.45] text-[#6B7280]">
          Seat covers &amp; workshop essentials
        </p>
      </div>

      <div className="relative flex-1">
        <div className="relative z-10 pt-3">
          <nav aria-label="Product categories" className="no-scrollbar flex max-w-full gap-1.5 overflow-x-auto px-3.5 sm:px-5">
            {categories.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setCategory(item)}
                aria-pressed={activeCategory === item}
                className={`btn-squash-stretch min-h-9 shrink-0 rounded-full px-3.5 py-1 text-[14px] font-medium tracking-normal transition-all cursor-pointer ${
                  activeCategory === item
                    ? 'bg-[#007AFF] font-semibold text-white shadow-[0_6px_16px_-6px_rgba(0,122,255,0.5)]'
                    : 'ios-glass-pill text-[#1C1C1E] hover:bg-white'
                }`}
              >
                {item}
              </button>
            ))}
          </nav>
        </div>

        <div className="relative z-10 no-scrollbar mt-2.5 flex max-w-full items-center gap-1.5 overflow-x-auto px-3.5 sm:px-5">
        <button
          type="button"
          onClick={onOpenSort}
          aria-label="Sort products"
          className="ios-glass-pill btn-squash-stretch flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1 text-[14px] font-medium tracking-normal text-[#1C1C1E] hover:text-[#007AFF] transition-colors whitespace-nowrap cursor-pointer"
        >
          <ArrowUpDown className="h-3.5 w-3.5 text-[#007AFF]" /> {sortLabel}
        </button>
        <button
          type="button"
          onClick={onOpenFilter}
          aria-label="Filter products"
          className="ios-glass-pill btn-squash-stretch flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1 text-[14px] font-medium tracking-normal text-[#1C1C1E] hover:text-[#007AFF] transition-colors whitespace-nowrap cursor-pointer"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#007AFF]" /> Filter
          {activeFilterCount > 0 && (
            <span className="grid h-4 min-w-4 place-items-center rounded-full bg-[#007AFF] px-1 text-[10px] font-semibold text-white tabular-nums">
              {activeFilterCount}
            </span>
          )}
        </button>
        {onOpenVehicleFinder && (
          <button
            type="button"
            onClick={onOpenVehicleFinder}
            aria-label="Open Vehicle Fitment Finder"
            className={`btn-squash-stretch flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1 text-[14px] font-medium tracking-normal transition-colors whitespace-nowrap cursor-pointer ${
              activeVehicleFilter
                ? 'border border-[#34C759]/40 bg-[#34C759]/12 font-semibold text-[#1E7E34]'
                : 'ios-glass-pill text-[#1C1C1E] hover:text-[#007AFF]'
            }`}
          >
            <Bike className="h-3.5 w-3.5 shrink-0 text-[#007AFF]" aria-hidden="true" />
            <span className="max-w-[120px] truncate">{activeVehicleFilter || 'Fitment'}</span>
          </button>
        )}
      </div>

      <div className="relative z-10 mt-2.5 flex items-center justify-between gap-2 px-3.5 sm:px-5">
        <p className="text-[12px] font-medium tracking-[0.04em] text-[#6B7280] tabular-nums" aria-live="polite">
          {isLoading && renderableProducts.length === 0
            ? 'Loading products…'
            : error && renderableProducts.length === 0
              ? 'Products unavailable'
              : `${visibleProducts.length} ${visibleProducts.length === 1 ? 'product' : 'products'} found`}
        </p>
        <div className="ios-glass-pill flex shrink-0 items-center rounded-full p-0.5">
          <button
            type="button"
            onClick={() => setLayout('grid')}
            aria-label="Grid view"
            aria-pressed={layout === 'grid'}
            className={`grid h-7.5 w-7.5 place-items-center rounded-full transition-all cursor-pointer ${
              layout === 'grid'
                ? 'bg-[#007AFF] text-white shadow-xs'
                : 'text-[#6B7280] hover:text-[#1C1C1E]'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setLayout('list')}
            aria-label="List view"
            aria-pressed={layout === 'list'}
            className={`grid h-7.5 w-7.5 place-items-center rounded-full transition-all cursor-pointer ${
              layout === 'list'
                ? 'bg-[#007AFF] text-white shadow-xs'
                : 'text-[#6B7280] hover:text-[#1C1C1E]'
            }`}
          >
            <List className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <OfflineCatalogBanner visible={effectiveOffline} className="mx-3.5 mt-2.5 sm:mx-5" />
      {error && renderableProducts.length === 0 && <div className="px-3.5 sm:px-5 pt-2.5"><CatalogStatus state="error" onRetry={onRetry} /></div>}
      {isLoading && renderableProducts.length === 0 && <div className="px-3.5 sm:px-5 pt-2.5"><CatalogStatus state="loading" layoutMode={layout} /></div>}
      {!isLoading && !error && visibleProducts.length === 0 && (
        <p className="mx-3.5 sm:mx-5 mt-3 rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] px-4 py-8 text-center text-[14px] font-normal leading-[1.45] text-[#6B7280]" role="status">
          No products found
        </p>
      )}
      {visibleProducts.length > 0 && (
        <section aria-label="Products Catalog" className={`relative z-10 px-3.5 sm:px-5 py-2 ${layout === 'grid' ? 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2 sm:gap-2.5' : 'grid grid-cols-1 lg:grid-cols-2 gap-2.5'}`}>
          {visibleProducts.map((product) => (
            <ProductCardErrorBoundary key={product.id} productTitle={product.title}>
              <ProductCard
                product={product}
                layoutMode={layout}
                onSelectProduct={(selected) => onSelectProduct(selected, visibleProducts)}
                onQuickAddToCart={onQuickAdd}
                onNotifyMe={onNotifyMe}
                isInCart={isQuickAddInCart(product)}
                onOpenCart={onOpenCart}
                isWishlisted={wishlist.some((item) => item.id === product.id)}
                wishlistHeartbeat={
                  wishlistHeartbeatMap
                    ? getWishlistHeartbeatEntry(wishlistHeartbeatMap, product.id)
                    : undefined
                }
                onToggleWishlist={onToggleWishlist}
              />
            </ProductCardErrorBoundary>
          ))}
        </section>
      )}
      </div>
    </main>
  );
};
