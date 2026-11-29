import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, Loader2, Search, Store, X } from 'lucide-react';
import type { Product } from '../types';
import { getPathForProduct } from '../lib/appRoutes';
import { loadAdminProducts } from '../lib/supabaseProducts';

export type BannerLinkMode = 'shop' | 'product' | 'external';

const PRODUCT_PATH_PATTERN = /^\/(?:shop\/products|products|product)\/(.+)$/i;

export function detectBannerLinkMode(linkUrl: string): BannerLinkMode {
  const value = linkUrl.trim();
  if (PRODUCT_PATH_PATTERN.test(value)) return 'product';
  if (/^https?:\/\//i.test(value)) return 'external';
  return 'shop';
}

export function productKeyFromBannerLink(linkUrl: string): string | null {
  // Colour deep links look like /shop/products/<id>?color=Red — the key is the
  // path portion only.
  const match = linkUrl.trim().split('?')[0].match(PRODUCT_PATH_PATTERN);
  return match ? decodeURIComponent(match[1]) : null;
}

export function colorNameFromBannerLink(linkUrl: string): string | null {
  const search = linkUrl.trim().split('?')[1];
  return search ? new URLSearchParams(search).get('color') : null;
}

export function validateDestinationLinkUrl(linkUrl: string): string | null {
  const trimmed = linkUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return null;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.hostname) {
        return null;
      }
    } catch {
      // Fall through to error message below.
    }
    return 'Enter a complete website URL starting with https://, or pick Shop page / Product.';
  }
  return 'Use an internal path beginning with / or a complete http(s) link.';
}

const MODE_OPTIONS: Array<{ id: BannerLinkMode; label: string; icon: React.ReactNode }> = [
  { id: 'shop', label: 'Shop page', icon: <Store className="h-3.5 w-3.5" /> },
  { id: 'product', label: 'Product', icon: <Search className="h-3.5 w-3.5" /> },
  { id: 'external', label: 'External link', icon: <ExternalLink className="h-3.5 w-3.5" /> },
];

/**
 * Structured destination link editor shared by Banners and Notification Campaigns.
 * Internal product links are always built from the product's immutable id via
 * getPathForProduct — the admin picks a product, never types a path.
 */
export const BannerLinkPicker: React.FC<{
  value: string;
  onChange: (linkUrl: string) => void;
  context?: 'banner' | 'campaign';
  allowClear?: boolean;
}> = ({ value, onChange, context = 'banner', allowClear = false }) => {
  const isCampaign = context === 'campaign';
  // Mode is held in state: clearing a product link sets the value to '', which
  // detectBannerLinkMode() would classify as "shop" and snap the tab back mid-edit.
  const [mode, setMode] = useState<BannerLinkMode>(() => detectBannerLinkMode(value));
  useEffect(() => {
    const next = detectBannerLinkMode(value);
    // Only follow the value when it clearly points at another mode; an empty
    // value stays in the current mode so the product search remains visible.
    if (value.trim() && next !== mode) setMode(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const [products, setProducts] = useState<Product[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [query, setQuery] = useState('');
  // Product awaiting a colour choice: products with several colours get a
  // second step where the admin picks which colour the link opens.
  const [pendingProduct, setPendingProduct] = useState<Product | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (mode !== 'product' || products || loadFailed) return;
    let active = true;
    void loadAdminProducts()
      .then((rows) => {
        if (!active) return;
        setProducts(rows);
      })
      .catch(() => {
        if (active) setLoadFailed(true);
      });
    return () => {
      active = false;
    };
  }, [mode, products, loadFailed]);

  const selectedKey = mode === 'product' ? productKeyFromBannerLink(value) : null;
  const selectedProduct = useMemo(
    () => (products && selectedKey
      ? products.find((item) => item.id === selectedKey || item.slug === selectedKey) || null
      : null),
    [products, selectedKey],
  );

  const filteredProducts = useMemo(() => {
    if (!products) return [];
    const needle = query.trim().toLowerCase();
    if (!needle) return products;
    return products.filter(
      (item) =>
        item.title.toLowerCase().includes(needle) ||
        item.slug.toLowerCase().includes(needle) ||
        item.categoryLabel.toLowerCase().includes(needle),
    );
  }, [products, query]);

  const switchMode = (next: BannerLinkMode) => {
    if (next === mode) {
      if (next === 'shop' && !value.trim()) onChange('/shop');
      return;
    }
    setMode(next);
    setPendingProduct(null);
    if (next === 'shop') onChange('/shop');
    if (next === 'product') onChange('');
    if (next === 'external') onChange('https://');
  };

  const handleProductTap = (product: Product) => {
    if ((product.colors?.length ?? 0) > 1) {
      setPendingProduct(product);
      return;
    }
    onChange(getPathForProduct(product.id));
  };

  const handleColorTap = (product: Product, colorName: string) => {
    setPendingProduct(null);
    onChange(`${getPathForProduct(product.id)}?color=${encodeURIComponent(colorName)}`);
  };

  const selectedColorName = mode === 'product' ? colorNameFromBannerLink(value) : null;

  return (
    <div className="rounded-2xl bg-[#F2F2F7] p-3 ring-1 ring-black/[0.05]">
      {/* Mode switcher */}
      <div
        className="flex flex-wrap sm:flex-nowrap gap-1 rounded-[12px] bg-[#E5E5EA]/75 p-1"
        role="tablist"
        aria-label={isCampaign ? 'Campaign action link destination' : 'Banner link destination'}
      >
        {MODE_OPTIONS.map((option) => (
          <button
            key={option.id}
            type="button"
            role="tab"
            aria-selected={mode === option.id}
            onClick={() => switchMode(option.id)}
            className={`flex min-h-9 min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-[9px] px-2 py-1.5 text-[11px] font-semibold transition-colors ${
              mode === option.id
                ? 'bg-white text-[#007AFF] shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                : 'text-[#636366] hover:text-[#1C1C1E]'
            }`}
          >
            {option.icon}
            <span>{option.label}</span>
          </button>
        ))}
      </div>

      <div className="mt-3">
        {mode === 'shop' && (
          <p className="text-[11px] leading-relaxed text-[#636366]">
            {isCampaign
              ? 'The campaign link opens the shop tab with the full catalog.'
              : 'The banner button opens the shop tab with the full catalog.'}
          </p>
        )}

        {mode === 'external' && (
          <label className="block text-[11px] font-semibold text-[#636366]">
            Website URL
            <input
              type="url"
              value={value}
              onChange={(event) => onChange(event.target.value)}
              placeholder="https://example.com/page"
              className="mt-1 min-h-10 w-full rounded-[12px] bg-white px-3 py-2 text-base sm:text-xs font-normal text-[#1C1C1E] ring-1 ring-black/[0.06] outline-none focus:ring-2 focus:ring-[#007AFF]/35"
            />
            <span className="mt-1 block text-[10.5px] font-normal text-[#8E8E93]">
              Opens in a new tab. Must start with https://
            </span>
          </label>
        )}

        {mode === 'product' && (
          <div>
            {pendingProduct ? (
              /* Colour chooser — second step for multi-colour products */
              <div>
                <div className="flex items-center gap-2 rounded-xl bg-white p-2 ring-1 ring-black/[0.05]">
                  <button
                    type="button"
                    onClick={() => setPendingProduct(null)}
                    aria-label="Back to product list"
                    className="inline-flex min-h-9 items-center gap-0.5 rounded-lg px-2 text-[13px] font-medium text-[#007AFF] transition-colors hover:bg-[#F2F2F7]"
                  >
                    <ChevronLeft className="h-4 w-4 stroke-[2.2]" />
                    <span>Back</span>
                  </button>
                  <img
                    src={pendingProduct.image}
                    alt=""
                    className="h-9 w-9 shrink-0 rounded-lg object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] font-semibold text-[#1C1C1E]">{pendingProduct.title}</p>
                    <p className="text-[11px] font-normal text-[#6E6E73]">
                      {isCampaign ? 'Choose a colour for the campaign link' : 'Choose a colour for the banner link'}
                    </p>
                  </div>
                </div>
                <div className="mt-2 max-h-52 overflow-y-auto rounded-xl bg-white ring-1 ring-black/[0.05]">
                  {pendingProduct.colors.map((color) => (
                    <button
                      key={color.name}
                      type="button"
                      onClick={() => handleColorTap(pendingProduct, color.name)}
                      className="flex min-h-11 w-full items-center gap-2.5 border-b border-[#E5E5EA] px-3 py-2 text-left transition-colors last:border-b-0 hover:bg-[#007AFF]/5"
                    >
                      <span
                        className="h-5 w-5 shrink-0 rounded-full ring-1 ring-black/10"
                        style={{ backgroundColor: color.hex }}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-[#1C1C1E]">
                        {color.name}
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[#C7C7CC]" aria-hidden="true" />
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-[11px] font-normal text-[#8E8E93]">
                  {isCampaign
                    ? 'The campaign opens this product with the chosen colour preselected.'
                    : 'The banner opens this product with the chosen colour preselected.'}
                </p>
              </div>
            ) : selectedProduct ? (
              /* Selected product summary */
              <div className="flex flex-wrap items-center gap-2.5 rounded-xl bg-[#34C759]/10 p-2.5 ring-1 ring-[#34C759]/25">
                <img
                  src={selectedProduct.image}
                  alt=""
                  className="h-10 w-10 shrink-0 rounded-lg object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-semibold text-[#1C1C1E]">{selectedProduct.title}</p>
                  <p className="truncate font-mono text-[10.5px] text-[#6E6E73]">
                    {getPathForProduct(selectedProduct.id)}
                  </p>
                  {selectedColorName && (
                    <p className="mt-0.5 flex items-center gap-1.5 text-[11px] font-semibold text-[#1C1C1E]">
                      <span
                        className="h-2.5 w-2.5 rounded-full ring-1 ring-black/15"
                        style={{
                          backgroundColor:
                            selectedProduct.colors?.find((color) => color.name === selectedColorName)?.hex || '#C7C7CC',
                        }}
                        aria-hidden="true"
                      />
                      {selectedColorName}
                    </p>
                  )}
                </div>
                {(selectedProduct.colors?.length ?? 0) > 1 && (
                  <button
                    type="button"
                    onClick={() => setPendingProduct(selectedProduct)}
                    className="min-h-9 shrink-0 rounded-[10px] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#007AFF] ring-1 ring-black/[0.06]"
                  >
                    Change colour
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onChange('')}
                  aria-label="Clear selected product"
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-[#6E6E73] ring-1 ring-black/[0.06] transition-colors hover:text-[#1C1C1E]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8E8E93]" />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search products by name or category…"
                    className="min-h-10 w-full rounded-[12px] bg-white py-2 pl-9 pr-3 text-base sm:text-xs font-normal text-[#1C1C1E] ring-1 ring-black/[0.06] outline-none focus:ring-2 focus:ring-[#007AFF]/35"
                    aria-label="Search products"
                  />
                </div>
                <div ref={listRef} className="mt-2 max-h-52 overflow-y-auto rounded-xl bg-white ring-1 ring-black/[0.05]">
                  {loadFailed ? (
                    <p className="p-3 text-[11px] text-[#636366]">
                      Could not load products. Check your connection and try again.
                    </p>
                  ) : products === null ? (
                    <div className="flex items-center justify-center gap-2 p-4 text-[11px] font-semibold text-[#636366]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#007AFF]" />
                      Loading products…
                    </div>
                  ) : filteredProducts.length === 0 ? (
                    <p className="p-3 text-[11px] text-[#636366]">No products match “{query}”.</p>
                  ) : (
                    filteredProducts.map((product) => (
                      <button
                        key={product.id}
                        type="button"
                        onClick={() => handleProductTap(product)}
                        className="flex min-h-11 w-full items-center gap-2.5 border-b border-[#E5E5EA] p-2 text-left transition-colors last:border-b-0 hover:bg-[#007AFF]/5"
                      >
                        <img
                          src={product.image}
                          alt=""
                          className="h-9 w-9 shrink-0 rounded-lg object-cover"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12px] font-semibold text-[#1C1C1E]">
                            {product.title}
                          </span>
                          <span className="block truncate text-[11px] font-normal text-[#6E6E73]">
                            {product.categoryLabel} · ₹{product.price.toLocaleString('en-IN')}
                          </span>
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-[#C7C7CC]" aria-hidden="true" />
                      </button>
                    ))
                  )}
                </div>
                <p className="mt-1.5 text-[11px] font-normal text-[#8E8E93]">
                  Pick a product — products with several colours ask for a colour next.
                </p>
              </>
            )}
          </div>
        )}
      </div>

      {/* Resolved destination */}
      {mode !== 'product' && (
        <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 ring-1 ring-black/[0.05]">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8E8E93]">Opens</span>
            <span className="truncate font-mono text-[11.5px] text-[#1C1C1E]">
              {value.trim() || 'No link'}
            </span>
          </div>
          {allowClear && value.trim() && (
            <button
              type="button"
              onClick={() => onChange('')}
              className="shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold text-[#007AFF] transition-colors hover:bg-[#F2F2F7]"
            >
              Clear
            </button>
          )}
        </div>
      )}
    </div>
  );
};
