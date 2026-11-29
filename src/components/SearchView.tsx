import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Search,
  X,
  TrendingUp,
  LayoutGrid,
  List,
  ArrowLeft,
  Clock,
  Trash2,
  SlidersHorizontal,
  ArrowUpDown,
  Droplets,
  Star,
  Flame,
  CheckCircle2,
  RotateCcw,
  Scissors,
  Bike,
  ChevronRight,
  Mic,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Product } from '../types';
import { ProductCard } from './ProductCard';
import { CatalogStatus } from './CatalogStatus';
import { FilterSortModal } from './FilterSortModal';
import { VoiceSearchBanner } from './VoiceSearchBanner';
import { VoiceSearchHint } from './VoiceSearchHint';
import { VignettePageCurtain } from './VignetteBarBackdrop';
import type { PreferredLanguage } from '../lib/customerPreferences';
import { useVoiceSearch } from '../hooks/useVoiceSearch';
import { persistRecentSearchTerms, readRecentSearchTerms } from '../lib/voiceSearch';
import { INITIAL_FILTERS, SORT_LABELS } from '../data/filterOptions';
import type { FilterState, SortOption } from '../data/filterOptions';
import {
  SEARCH_CATEGORY_FILTERS,
  countActiveSearchFilters,
  filterAndSortSearchProducts,
  getActiveFilterChips,
  getCatalogTrendingSearches,
  getContextualCategoryCounts,
  getLiveSearchSuggestions,
  getQuickVehicleBrandsWithCounts,
} from '../lib/searchProducts';
import {
  getWishlistHeartbeatEntry,
  type WishlistHeartbeatMap,
} from '../lib/wishlistHeartbeat';

interface SearchViewProps {
  products: Product[];
  isCatalogLoading: boolean;
  catalogError: Error | null;
  onRetryCatalog: () => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  onSelectProduct: (p: Product) => void;
  onQuickAddToCart: (p: Product, e: React.MouseEvent) => void;
  onNotifyMe?: (p: Product) => void | Promise<void>;
  isQuickAddInCart: (p: Product) => boolean;
  onOpenCart: () => void;
  wishlist: Product[];
  wishlistHeartbeatMap?: WishlistHeartbeatMap;
  onToggleWishlist: (p: Product, e: React.MouseEvent) => void;
  onBackToHome: () => void;
  language?: PreferredLanguage;
}

const DEFAULT_RECENT_SEARCHES = ['bike seat cover', 'waterproof cover', 'gel cushion'];

export const SearchView: React.FC<SearchViewProps> = ({
  products,
  isCatalogLoading,
  catalogError,
  onRetryCatalog,
  searchQuery,
  setSearchQuery,
  onSelectProduct,
  onQuickAddToCart,
  onNotifyMe,
  isQuickAddInCart,
  onOpenCart,
  wishlist,
  wishlistHeartbeatMap,
  onToggleWishlist,
  onBackToHome,
  language = 'en',
}) => {
  const [layoutMode, setLayoutMode] = useState<'grid' | 'list'>('grid');
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Sorting & Filtering State
  const [sortBy, setSortBy] = useState<SortOption>('manual');
  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [isSortModalOpen, setIsSortModalOpen] = useState(false);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);

  // Load and manage recent searches from localStorage (SSR-safe)
  const [recentSearches, setRecentSearches] = useState<string[]>(() =>
    readRecentSearchTerms(DEFAULT_RECENT_SEARCHES),
  );

  // Focus search input automatically on mount
  useEffect(() => {
    searchInputRef.current?.focus();
  }, []);

  // Save new search query to recent searches (deduplicated, max 8 items)
  const saveRecentSearch = (term: string) => {
    const clean = term.trim();
    if (!clean || clean.length < 2) return;

    setRecentSearches((prev) => {
      const filtered = prev.filter((item) => item.toLowerCase() !== clean.toLowerCase());
      const updated = [clean, ...filtered].slice(0, 8);
      persistRecentSearchTerms(updated);
      return updated;
    });
  };

  const voiceSearch = useVoiceSearch({
    language,
    onResult: (transcript) => {
      setSearchQuery(transcript);
      saveRecentSearch(transcript);
      searchInputRef.current?.blur();
    },
  });

  const voiceHintId = 'search-voice-search-hint';
  const showVoiceHint =
    !voiceSearch.isListening &&
    !voiceSearch.error &&
    !voiceSearch.isHintDismissed &&
    !searchQuery.trim();

  // Remove a single recent search
  const removeRecentSearch = (termToRemove: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setRecentSearches((prev) => {
      const updated = prev.filter((item) => item.toLowerCase() !== termToRemove.toLowerCase());
      persistRecentSearchTerms(updated);
      return updated;
    });
  };

  // Clear all recent searches
  const clearAllRecentSearches = () => {
    setRecentSearches([]);
    persistRecentSearchTerms([]);
  };

  // Handle clicking a recent or suggested search term
  const handleSelectSearchTerm = (term: string) => {
    setSearchQuery(term);
    saveRecentSearch(term);
  };

  // Handle search form submission (Enter key / Search button)
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      saveRecentSearch(searchQuery);
      searchInputRef.current?.blur();
    }
  };

  // Handle selecting a product from results
  const handleProductSelect = (product: Product) => {
    if (searchQuery.trim()) {
      saveRecentSearch(searchQuery);
    }
    onSelectProduct(product);
  };

  // Compute active filters count & chips
  const activeFiltersCount = useMemo(() => countActiveSearchFilters(filters), [filters]);
  const activeFilterChips = useMemo(() => getActiveFilterChips(filters), [filters]);

  const hasActiveSearchOrFilter =
    searchQuery.trim().length > 0 || activeFiltersCount > 0 || sortBy !== 'manual';

  // Live autocomplete suggestions while typing
  const liveSuggestions = useMemo(
    () => getLiveSearchSuggestions(searchQuery, recentSearches, products, 5),
    [searchQuery, recentSearches, products],
  );

  // Contextual category counts based on current query & non-category filters
  const categoryCounts = useMemo(
    () => getContextualCategoryCounts(products, searchQuery, filters),
    [products, searchQuery, filters],
  );

  // Show only categories that actually have items (or 'all', or the currently selected tab)
  const visibleCategoryFilters = useMemo(
    () =>
      SEARCH_CATEGORY_FILTERS.filter(
        (cat) => cat.id === 'all' || (categoryCounts[cat.id] ?? 0) > 0 || filters.category === cat.id,
      ),
    [categoryCounts, filters.category],
  );

  // Catalog-backed trending searches & quick vehicle brands
  const trendingSearches = useMemo(() => getCatalogTrendingSearches(products, 8), [products]);
  const quickVehicleBrands = useMemo(() => getQuickVehicleBrandsWithCounts(products), [products]);

  // Filter and sort products
  const filteredProducts = useMemo(
    () => filterAndSortSearchProducts(products, searchQuery, filters, sortBy),
    [products, searchQuery, filters, sortBy],
  );

  // Featured / popular products for Discovery view & zero-match fallback
  const popularShowcaseProducts = useMemo(() => {
    return filterAndSortSearchProducts(products, '', INITIAL_FILTERS, 'popular').slice(0, 8);
  }, [products]);

  // Quick reset all filters
  const resetAllFilters = () => {
    setFilters(INITIAL_FILTERS);
    setSortBy('manual');
  };

  const resetSearchAndFilters = () => {
    setSearchQuery('');
    setFilters(INITIAL_FILTERS);
    setSortBy('manual');
  };

  const activeSortShortLabel =
    sortBy === 'manual'
      ? 'Relevance'
      : sortBy === 'popular'
        ? 'Popular'
        : sortBy === 'price_asc'
          ? 'Price: Low'
          : sortBy === 'price_desc'
            ? 'Price: High'
            : sortBy === 'rating'
              ? 'Top Rated'
              : sortBy === 'newest'
                ? 'Newest'
                : 'Discount';

  return (
    <div className="ios-glass-canvas flex-1 flex w-full max-w-full flex-col overflow-x-hidden pb-[max(2.5rem,env(safe-area-inset-bottom))] min-h-dvh text-[#1C1C1E]">
      {/* Compact Sticky Apple iOS Classic Glass Top Search Bar */}
      <div className="ios-glass-bar sticky top-0 z-30 relative isolate w-full overflow-hidden pt-[env(safe-area-inset-top)]">
        <div className="relative z-10 mx-auto w-full max-w-5xl px-3.5 py-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={onBackToHome}
              aria-label="Go back"
              title="Go back"
              type="button"
              className="ios-glass-pill min-h-10 min-w-10 rounded-full flex items-center justify-center text-[#1C1C1E] hover:bg-white/95 transition-colors active:scale-95 shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            {/* Search Input Form */}
            <form onSubmit={handleSearchSubmit} className="relative min-w-0 flex-1 flex items-center">
              <Search className="w-4 h-4 text-[#636366] absolute left-3.5 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                aria-label="Search seat covers, vehicle models, or cushions"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    if (searchQuery) {
                      setSearchQuery('');
                    } else {
                      searchInputRef.current?.blur();
                    }
                  }
                }}
                placeholder="Search by bike model, seat cover, or cushion..."
                className={`min-h-10 w-full bg-white border border-black/[0.08] focus:border-[#007AFF]/50 focus:ring-2 focus:ring-[#007AFF]/20 rounded-full pl-9.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] ${
                  searchQuery ? 'pr-20' : 'pr-11'
                } py-1.5 text-[15px] sm:text-[14px] font-normal leading-[1.45] text-[#1C1C1E] placeholder:text-[#6B7280] focus:outline-hidden transition-all`}
                enterKeyHint="search"
              />
              <AnimatePresence>
                {searchQuery && (
                  <motion.button
                    type="button"
                    initial={{ opacity: 0, scale: 0.85 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.85 }}
                    onClick={() => {
                      setSearchQuery('');
                      searchInputRef.current?.focus();
                    }}
                    aria-label="Clear search query"
                    title="Clear search"
                    className="absolute right-9.5 flex h-8 w-8 items-center justify-center text-[#636366] hover:text-[#1C1C1E] rounded-full hover:bg-black/[0.05] transition-all cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </motion.button>
                )}
              </AnimatePresence>

              <button
                type="button"
                onClick={voiceSearch.toggleListening}
                aria-label={voiceSearch.isListening ? 'Stop voice search' : 'Start voice search'}
                aria-pressed={voiceSearch.isListening}
                aria-describedby={showVoiceHint ? voiceHintId : undefined}
                title={
                  voiceSearch.isListening
                    ? 'Stop voice search'
                    : voiceSearch.isSupported
                      ? 'Search by voice'
                      : 'Voice search unavailable in this browser'
                }
                className={`absolute right-1.5 flex h-8 w-8 items-center justify-center rounded-full transition-all cursor-pointer ${
                  voiceSearch.isListening
                    ? 'voice-mic-pulse bg-[#FF3B30] text-white shadow-xs'
                    : 'text-[#636366] hover:text-[#1C1C1E] hover:bg-black/[0.05]'
                }`}
              >
                <Mic className="w-4 h-4" />
              </button>
            </form>

            {/* Always-Accessible Filter Button in Header */}
            <button
              type="button"
              onClick={() => setIsFilterModalOpen(true)}
              aria-label="Open product filters"
              className={`min-h-10 shrink-0 flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[14px] font-semibold tracking-normal transition-all cursor-pointer ${
                activeFiltersCount > 0
                  ? 'bg-[#007AFF] text-white shadow-[0_6px_16px_-6px_rgba(0,122,255,0.5)]'
                  : 'ios-glass-pill text-[#1C1C1E] hover:bg-white/95'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline whitespace-nowrap">Filters</span>
              {activeFiltersCount > 0 && (
                <span className="min-w-4 h-4 px-1 rounded-full bg-white text-[#007AFF] text-[11px] font-bold flex items-center justify-center tabular-nums">
                  {activeFiltersCount}
                </span>
              )}
            </button>
          </div>

          <VoiceSearchHint
            id={voiceHintId}
            visible={showVoiceHint}
            onDismiss={voiceSearch.dismissHint}
            alignClassName="pr-12 sm:pr-24"
            tone="light"
          />

          <VoiceSearchBanner
            isListening={voiceSearch.isListening}
            interimTranscript={voiceSearch.interimTranscript}
            error={voiceSearch.error}
            onStop={voiceSearch.stopListening}
            onDismissError={voiceSearch.clearError}
          />
        </div>
      </div>

      {/* Scrollable Main Content Container */}
      <div className="relative -mt-px w-full flex-1">
        <VignettePageCurtain className="h-[210px] sm:h-[240px]" />
        <div className="relative z-10 mx-auto w-full max-w-5xl flex-1 px-3.5 pt-3">
        {/* Live Autocomplete Suggestions While Typing */}
        {liveSuggestions.length > 0 && (
          <div
            role="region"
            aria-label="Search suggestions"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1.5 mb-1"
          >
            <span className="text-[11px] font-semibold text-slate-400 shrink-0 mr-0.5">
              Suggestions:
            </span>
            {liveSuggestions.map((item) => (
              <button
                key={`${item.kind}-${item.term}`}
                type="button"
                onClick={() => handleSelectSearchTerm(item.term)}
                className="inline-flex min-h-7 shrink-0 items-center gap-1 rounded-lg border border-[#E5E5EA] bg-white hover:border-[#007AFF]/35 hover:bg-[#007AFF]/[0.06] px-2 py-0.5 text-[11px] font-semibold text-[#1C1C1E] hover:text-[#007AFF] transition-colors whitespace-nowrap cursor-pointer"
              >
                {item.kind === 'recent' ? (
                  <Clock className="w-3 h-3 text-[#8E8E93] shrink-0" />
                ) : item.kind === 'vehicle' ? (
                  <Bike className="w-3 h-3 text-[#007AFF] shrink-0" />
                ) : (
                  <Search className="w-3 h-3 text-[#8E8E93] shrink-0" />
                )}
                <span>{item.term}</span>
              </button>
            ))}
          </div>
        )}

        {/* Contextual Category & Attribute Controls */}
        <div className="space-y-1.5 mb-3">
          {visibleCategoryFilters.length > 1 && (
            <nav
              aria-label="Filter by product category"
              className="flex max-w-full items-center gap-1.5 overflow-x-auto no-scrollbar"
            >
              {visibleCategoryFilters.map((cat) => {
                const count = categoryCounts[cat.id] ?? 0;
                const isSelected = filters.category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() =>
                      setFilters((prev) => ({
                        ...prev,
                        category: prev.category === cat.id && cat.id !== 'all' ? 'all' : cat.id,
                      }))
                    }
                    aria-pressed={isSelected}
                    className={`min-h-8.5 shrink-0 px-3 py-1 rounded-full text-[14px] font-medium tracking-normal whitespace-nowrap transition-all cursor-pointer flex items-center gap-1 border ${
                      isSelected
                        ? 'bg-[#007AFF] border-[#007AFF] text-white font-semibold shadow-2xs'
                        : 'bg-white hover:bg-[#F2F2F7] border-[#E5E5EA] text-[#1C1C1E]'
                    }`}
                  >
                    <span>{cat.label}</span>
                    <span
                      className={`text-[12px] font-medium tabular-nums ${
                        isSelected ? 'text-white/90' : 'text-[#6B7280]'
                      }`}
                    >
                      ({count})
                    </span>
                  </button>
                );
              })}
            </nav>
          )}

          {/* Quick One-Tap Attribute Filter Bar */}
          <div
            role="group"
            aria-label="Quick attribute filters"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
          >
            {/* In Stock Toggle */}
            <button
              type="button"
              aria-pressed={filters.inStockOnly}
              onClick={() =>
                setFilters((prev) => ({
                  ...prev,
                  inStockOnly: !prev.inStockOnly,
                }))
              }
              className={`min-h-8 px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap flex items-center gap-1 transition-all cursor-pointer border shrink-0 ${
                filters.inStockOnly
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                  : 'bg-white hover:bg-slate-50 border-slate-200/80 text-slate-600'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>In Stock</span>
            </button>

            {/* Waterproof Toggle */}
            <button
              type="button"
              aria-pressed={filters.waterproofOnly}
              onClick={() =>
                setFilters((prev) => ({
                  ...prev,
                  waterproofOnly: !prev.waterproofOnly,
                }))
              }
              className={`min-h-8 px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap flex items-center gap-1 transition-all cursor-pointer border shrink-0 ${
                filters.waterproofOnly
                  ? 'bg-sky-50 border-sky-300 text-sky-800'
                  : 'bg-white hover:bg-slate-50 border-slate-200/80 text-slate-600'
              }`}
            >
              <Droplets className="w-3.5 h-3.5 text-sky-600 shrink-0" />
              <span>Waterproof</span>
            </button>

            {/* Under ₹500 Toggle */}
            <button
              type="button"
              aria-pressed={filters.maxPrice === 500}
              onClick={() =>
                setFilters((prev) => ({
                  ...prev,
                  priceRange: prev.maxPrice === 500 ? 'all' : 'custom',
                  maxPrice: prev.maxPrice === 500 ? INITIAL_FILTERS.maxPrice : 500,
                }))
              }
              className={`min-h-8 px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap flex items-center gap-1 transition-all cursor-pointer border shrink-0 tabular-nums ${
                filters.maxPrice === 500
                  ? 'bg-[#007AFF]/10 border-[#007AFF]/40 text-[#007AFF]'
                  : 'bg-white hover:bg-[#F2F2F7] border-[#E5E5EA] text-[#636366]'
              }`}
            >
              <span>Under ₹500</span>
            </button>

            {/* 4.5+ Rating Toggle */}
            <button
              type="button"
              aria-pressed={filters.minRating === 4.5}
              onClick={() =>
                setFilters((prev) => ({
                  ...prev,
                  minRating: prev.minRating === 4.5 ? 0 : 4.5,
                }))
              }
              className={`min-h-8 px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap flex items-center gap-1 transition-all cursor-pointer border shrink-0 tabular-nums ${
                filters.minRating === 4.5
                  ? 'bg-[#FF9500]/12 border-[#FF9500]/40 text-[#C93400]'
                  : 'bg-white hover:bg-[#F2F2F7] border-[#E5E5EA] text-[#636366]'
              }`}
            >
              <Star className="w-3.5 h-3.5 fill-[#FF9500] text-[#FF9500] shrink-0" />
              <span>4.5★ &amp; above</span>
            </button>

            {/* Bestseller Toggle */}
            <button
              type="button"
              aria-pressed={filters.bestsellerOnly}
              onClick={() =>
                setFilters((prev) => ({
                  ...prev,
                  bestsellerOnly: !prev.bestsellerOnly,
                }))
              }
              className={`min-h-8 px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap flex items-center gap-1 transition-all cursor-pointer border shrink-0 ${
                filters.bestsellerOnly
                  ? 'bg-[#FF9500]/12 border-[#FF9500]/40 text-[#C93400]'
                  : 'bg-white hover:bg-[#F2F2F7] border-[#E5E5EA] text-[#636366]'
              }`}
            >
              <Flame className="w-3.5 h-3.5 text-[#FF9500] shrink-0" />
              <span>Bestsellers</span>
            </button>

            {/* Custom Fit Toggle */}
            <button
              type="button"
              aria-pressed={filters.customizableOnly}
              onClick={() =>
                setFilters((prev) => ({
                  ...prev,
                  customizableOnly: !prev.customizableOnly,
                }))
              }
              className={`min-h-8 px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap flex items-center gap-1 transition-all cursor-pointer border shrink-0 ${
                filters.customizableOnly
                  ? 'bg-[#5856D6]/10 border-[#5856D6]/40 text-[#5856D6]'
                  : 'bg-white hover:bg-[#F2F2F7] border-[#E5E5EA] text-[#636366]'
              }`}
            >
              <Scissors className="w-3.5 h-3.5 text-[#5856D6] shrink-0" />
              <span>Custom Fit</span>
            </button>
          </div>
        </div>

        {/* ===================== DISCOVERY STATE (Empty Query & No Active Filters) ===================== */}
        {!hasActiveSearchOrFilter && (
          <div className="space-y-4 pb-4">
            {/* Unified Recent + Trending Search Panel */}
            <div className="rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] divide-y lg:divide-y-0 lg:divide-x divide-[#E5E5EA] grid grid-cols-1 lg:grid-cols-2">
              {recentSearches.length > 0 && (
                <section
                  aria-label="Recent searches"
                  data-purpose="recent-searches-section"
                  className="p-3.5"
                >
                  <div className="flex items-center justify-between mb-2.5">
                    <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] flex items-center gap-2.5">
                      <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#8E8E93]">
                        <Clock className="h-[18px] w-[18px] stroke-[2]" />
                      </span>
                      <span>Recent Searches</span>
                    </h2>
                    <button
                      type="button"
                      onClick={clearAllRecentSearches}
                      className="text-[14px] font-medium tracking-normal text-[#FF3B30] hover:opacity-75 transition-opacity cursor-pointer flex items-center gap-1 active:scale-95"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Clear all
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {recentSearches.map((term) => (
                      <div
                        key={term}
                        className="group bg-[#F2F2F7] hover:bg-[#007AFF]/10 border border-transparent hover:border-[#007AFF]/25 text-[#1C1C1E] text-[14px] font-medium tracking-normal pl-2.5 pr-1 py-0.5 rounded-lg flex items-center gap-0.5 transition-all"
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectSearchTerm(term)}
                          className="py-0.5 text-left group-hover:text-[#007AFF] transition-colors font-medium cursor-pointer"
                        >
                          {term}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => removeRecentSearch(term, e)}
                          aria-label={`Remove recent search ${term}`}
                          title={`Remove "${term}"`}
                          className="w-5 h-5 rounded-md flex items-center justify-center text-[#8E8E93] hover:text-[#FF3B30] hover:bg-[#FF3B30]/10 transition-all cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <section
                aria-label="Trending searches"
                data-purpose="trending-searches-section"
                className={`p-3.5 ${recentSearches.length === 0 ? 'lg:col-span-2' : ''}`}
              >
                <div className="flex items-center justify-between mb-2.5">
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] flex items-center gap-2.5">
                    <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#FF9500]">
                      <TrendingUp className="h-[18px] w-[18px] stroke-[2]" />
                    </span>
                    <span>Popular Searches</span>
                  </h2>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {trendingSearches.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => handleSelectSearchTerm(item)}
                      className="bg-[#F2F2F7] hover:bg-[#007AFF]/10 hover:text-[#007AFF] border border-transparent hover:border-[#007AFF]/25 text-[#1C1C1E] text-[14px] font-medium tracking-normal px-2.5 py-1 rounded-lg flex items-center gap-1 transition-all cursor-pointer active:scale-95"
                    >
                      <Search className="w-3.5 h-3.5 text-[#8E8E93]" />
                      <span>{item}</span>
                    </button>
                  ))}
                </div>
              </section>
            </div>

            {/* Find by Vehicle Brand (Only Catalog-Backed Brands) */}
            {quickVehicleBrands.length > 0 && (
              <section aria-label="Browse by vehicle brand">
                <div className="flex items-baseline justify-between gap-2 mb-1.5">
                  <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
                    Shop by Vehicle Brand
                  </h2>
                  <span className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                    Verified fitment models
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {quickVehicleBrands.map((brand) => (
                    <button
                      key={brand.id}
                      type="button"
                      onClick={() =>
                        setFilters((prev) => ({
                          ...prev,
                          vehicleBrand: brand.id,
                        }))
                      }
                      className="group flex items-center justify-between gap-2 rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] px-3 py-2.5 text-left transition-all hover:bg-[#F2F2F7]/50 cursor-pointer active:scale-[0.99]"
                    >
                      <div className="min-w-0">
                        <p className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] group-hover:text-[#007AFF] truncate">
                          {brand.label}
                        </p>
                        <p className="text-[12px] font-medium tracking-[0.04em] text-[#6B7280] truncate tabular-nums">
                          {brand.matchCount} {brand.matchCount === 1 ? 'cover' : 'covers'} ·{' '}
                          {brand.subtitle}
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#C7C7CC] group-hover:text-[#007AFF] shrink-0 transition-transform group-hover:translate-x-0.5" />
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Popular & Recommended Seat Covers Showcase */}
            {popularShowcaseProducts.length > 0 && (
              <section aria-label="Popular seat covers">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div>
                    <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
                      Popular Seat Covers &amp; Cushions
                    </h2>
                    <p className="text-[14px] font-normal leading-[1.45] text-[#6B7280]">
                      Workshop-fitted bestsellers ready for pickup
                    </p>
                  </div>
                  <div className="flex items-center bg-white p-0.5 rounded-lg border border-[#E5E5EA] shrink-0">
                    <button
                      type="button"
                      onClick={() => setLayoutMode('grid')}
                      aria-label="Grid view"
                      aria-pressed={layoutMode === 'grid'}
                      className={`min-h-8 min-w-8 grid place-items-center rounded-md transition-all cursor-pointer ${
                        layoutMode === 'grid'
                          ? 'bg-[#007AFF] text-white'
                          : 'text-[#636366] hover:text-[#1C1C1E]'
                      }`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setLayoutMode('list')}
                      aria-label="List view"
                      aria-pressed={layoutMode === 'list'}
                      className={`min-h-8 min-w-8 grid place-items-center rounded-md transition-all cursor-pointer ${
                        layoutMode === 'list'
                          ? 'bg-[#007AFF] text-white'
                          : 'text-[#636366] hover:text-[#1C1C1E]'
                      }`}
                    >
                      <List className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {layoutMode === 'grid' ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2 sm:gap-2.5">
                    {popularShowcaseProducts.map((prod) => (
                      <ProductCard
                        key={prod.id}
                        product={prod}
                        layoutMode="grid"
                        onSelectProduct={handleProductSelect}
                        onQuickAddToCart={onQuickAddToCart}
                        onNotifyMe={onNotifyMe}
                        isInCart={isQuickAddInCart(prod)}
                        onOpenCart={onOpenCart}
                        isWishlisted={wishlist.some((w) => w.id === prod.id)}
                        wishlistHeartbeat={
                          wishlistHeartbeatMap
                            ? getWishlistHeartbeatEntry(wishlistHeartbeatMap, prod.id)
                            : undefined
                        }
                        onToggleWishlist={onToggleWishlist}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                    {popularShowcaseProducts.map((prod) => (
                      <ProductCard
                        key={prod.id}
                        product={prod}
                        layoutMode="list"
                        onSelectProduct={handleProductSelect}
                        onQuickAddToCart={onQuickAddToCart}
                        onNotifyMe={onNotifyMe}
                        isInCart={isQuickAddInCart(prod)}
                        onOpenCart={onOpenCart}
                        isWishlisted={wishlist.some((w) => w.id === prod.id)}
                        wishlistHeartbeat={
                          wishlistHeartbeatMap
                            ? getWishlistHeartbeatEntry(wishlistHeartbeatMap, prod.id)
                            : undefined
                        }
                        onToggleWishlist={onToggleWishlist}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}

        {/* ===================== ACTIVE SEARCH OR FILTERED RESULTS STATE ===================== */}
        {hasActiveSearchOrFilter && (
          <div>
            {/* Clean Results Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2.5 border-b border-slate-200/80">
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-1.5">
                  <h1 className="text-sm font-extrabold text-slate-900 truncate">
                    {searchQuery.trim()
                      ? `Results for "${searchQuery.trim()}"`
                      : filters.vehicleBrand !== 'all'
                        ? `${filters.vehicleBrand} Compatible Covers`
                        : filters.category !== 'all'
                          ? `${SEARCH_CATEGORY_FILTERS.find((c) => c.id === filters.category)?.label || filters.category} Collection`
                          : 'Filtered Catalog'}
                  </h1>
                  <span className="text-xs font-semibold text-slate-500 tabular-nums">
                    · {filteredProducts.length} {filteredProducts.length === 1 ? 'item' : 'items'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {/* Sort Trigger */}
                <button
                  type="button"
                  onClick={() => setIsSortModalOpen(true)}
                  aria-label="Sort search results"
                  className={`min-h-9 flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer border ${
                    sortBy !== 'manual'
                      ? 'bg-[#007AFF]/10 border-[#007AFF]/35 text-[#007AFF]'
                      : 'bg-white hover:bg-[#F2F2F7] border-[#E5E5EA] text-[#1C1C1E]'
                  }`}
                >
                  <ArrowUpDown className="w-3.5 h-3.5 shrink-0" />
                  <span className="whitespace-nowrap">{activeSortShortLabel}</span>
                </button>

                {/* View Mode Switcher */}
                <div className="flex items-center bg-white p-0.5 rounded-lg border border-[#E5E5EA]">
                  <button
                    type="button"
                    onClick={() => setLayoutMode('grid')}
                    aria-label="Grid view"
                    aria-pressed={layoutMode === 'grid'}
                    className={`min-h-8 min-w-8 grid place-items-center rounded-md transition-all cursor-pointer ${
                      layoutMode === 'grid'
                        ? 'bg-[#007AFF] text-white'
                        : 'text-[#636366] hover:text-[#1C1C1E]'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setLayoutMode('list')}
                    aria-label="List view"
                    aria-pressed={layoutMode === 'list'}
                    className={`min-h-8 min-w-8 grid place-items-center rounded-md transition-all cursor-pointer ${
                      layoutMode === 'list'
                        ? 'bg-[#007AFF] text-white'
                        : 'text-[#636366] hover:text-[#1C1C1E]'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Complete Active Filter Chips Row */}
            {(activeFilterChips.length > 0 || sortBy !== 'manual') && (
              <div
                role="region"
                aria-label="Active filters"
                className="flex flex-wrap items-center gap-1.5 mb-3"
              >
                <span className="text-[11px] font-semibold text-[#8E8E93] mr-0.5">Active:</span>

                {activeFilterChips.map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setFilters((prev) => chip.clear(prev))}
                    aria-label={`Remove filter ${chip.label}`}
                    className="inline-flex min-h-8 items-center gap-1 px-2.5 py-1 rounded-xl bg-[#007AFF]/10 hover:bg-[#007AFF]/15 text-[#007AFF] text-[11px] font-semibold border border-[#007AFF]/25 transition-colors cursor-pointer"
                  >
                    <span>{chip.label}</span>
                    <X className="w-3 h-3 shrink-0" />
                  </button>
                ))}

                {sortBy !== 'manual' && (
                  <button
                    type="button"
                    onClick={() => setSortBy('manual')}
                    aria-label={`Reset sort ${SORT_LABELS[sortBy]?.label}`}
                    className="inline-flex min-h-8 items-center gap-1 px-2.5 py-1 rounded-xl bg-white hover:bg-[#F2F2F7] text-[#1C1C1E] text-[11px] font-semibold border border-[#E5E5EA] transition-colors cursor-pointer"
                  >
                    <span>Sort: {activeSortShortLabel}</span>
                    <X className="w-3 h-3 shrink-0" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="text-xs font-semibold text-[#636366] hover:text-[#007AFF] ml-1 px-2 py-1 rounded-lg hover:bg-black/[0.04] cursor-pointer flex items-center gap-1 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset all</span>
                </button>
              </div>
            )}

            {/* Catalog Loading / Error / Empty States */}
            {products.length === 0 && isCatalogLoading && <CatalogStatus state="loading" />}
            {products.length === 0 && !isCatalogLoading && catalogError && (
              <CatalogStatus state="error" onRetry={onRetryCatalog} />
            )}
            {products.length === 0 && !isCatalogLoading && !catalogError && (
              <CatalogStatus state="empty" />
            )}

            {/* Matching Products or Zero-Match Recovery */}
            {products.length > 0 &&
              (filteredProducts.length === 0 ? (
                <div className="space-y-4 mt-1.5">
                  <div className="bg-white rounded-2xl p-5 sm:p-6 text-center ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                    <div className="ios-icon-tile w-9 h-9 rounded-[9px] bg-[#007AFF] mx-auto mb-2.5">
                      <Search className="w-[18px] h-[18px] stroke-[2]" />
                    </div>
                    <h2 className="text-[#1C1C1E] font-bold text-[16px] mb-1">
                      No exact matches found
                    </h2>
                    <p className="text-[#636366] text-xs max-w-md mx-auto mb-3.5">
                      {searchQuery.trim()
                        ? `We couldn't find any seat covers matching "${searchQuery.trim()}"${
                            activeFiltersCount > 0 ? ' with your selected filters' : ''
                          }.`
                        : 'No seat covers match all of your active filter selections.'}
                    </p>

                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {activeFiltersCount > 0 && searchQuery.trim() && (
                        <button
                          type="button"
                          onClick={resetAllFilters}
                          className="min-h-10 bg-[#F2F2F7] hover:bg-[#E5E5EA] text-[#1C1C1E] text-xs font-semibold px-3.5 py-2 rounded-xl cursor-pointer transition-all"
                        >
                          Clear Filters Only ({activeFiltersCount})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={resetSearchAndFilters}
                        className="banner-cta-shine min-h-10 bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-semibold px-4 py-2 rounded-xl cursor-pointer active:scale-95 transition-all"
                      >
                        Reset Search &amp; Filters
                      </button>
                    </div>

                    {/* Try Searching For */}
                    <div className="mt-4 pt-3.5 border-t border-[#E5E5EA]">
                      <p className="text-[11px] font-semibold text-[#8E8E93] mb-2">
                        Try searching for popular models:
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-1.5">
                        {trendingSearches.slice(0, 6).map((term) => (
                          <button
                            key={term}
                            type="button"
                            onClick={() => {
                              resetAllFilters();
                              handleSelectSearchTerm(term);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#F2F2F7] hover:bg-[#007AFF]/10 hover:text-[#007AFF] text-xs font-medium text-[#1C1C1E] transition-colors cursor-pointer"
                          >
                            {term}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Fallback Popular Products */}
                  {popularShowcaseProducts.length > 0 && (
                    <section aria-label="Recommended seat covers">
                      <h3 className="text-[13px] font-extrabold text-slate-900 mb-2">
                        Popular Seat Covers You Might Like
                      </h3>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2 sm:gap-2.5">
                        {popularShowcaseProducts.slice(0, 5).map((prod) => (
                          <ProductCard
                            key={prod.id}
                            product={prod}
                            layoutMode="grid"
                            onSelectProduct={handleProductSelect}
                            onQuickAddToCart={onQuickAddToCart}
                            onNotifyMe={onNotifyMe}
                            isInCart={isQuickAddInCart(prod)}
                            onOpenCart={onOpenCart}
                            isWishlisted={wishlist.some((w) => w.id === prod.id)}
                            wishlistHeartbeat={
                              wishlistHeartbeatMap
                                ? getWishlistHeartbeatEntry(wishlistHeartbeatMap, prod.id)
                                : undefined
                            }
                            onToggleWishlist={onToggleWishlist}
                          />
                        ))}
                      </div>
                    </section>
                  )}
                </div>
              ) : layoutMode === 'grid' ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2 sm:gap-2.5">
                  {filteredProducts.map((prod) => (
                    <ProductCard
                      key={prod.id}
                      product={prod}
                      layoutMode="grid"
                      onSelectProduct={handleProductSelect}
                      onQuickAddToCart={onQuickAddToCart}
                      onNotifyMe={onNotifyMe}
                      isInCart={isQuickAddInCart(prod)}
                      onOpenCart={onOpenCart}
                      isWishlisted={wishlist.some((w) => w.id === prod.id)}
                      wishlistHeartbeat={
                        wishlistHeartbeatMap
                          ? getWishlistHeartbeatEntry(wishlistHeartbeatMap, prod.id)
                          : undefined
                      }
                      onToggleWishlist={onToggleWishlist}
                    />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                  {filteredProducts.map((prod) => (
                    <ProductCard
                      key={prod.id}
                      product={prod}
                      layoutMode="list"
                      onSelectProduct={handleProductSelect}
                      onQuickAddToCart={onQuickAddToCart}
                      onNotifyMe={onNotifyMe}
                      isInCart={isQuickAddInCart(prod)}
                      onOpenCart={onOpenCart}
                      isWishlisted={wishlist.some((w) => w.id === prod.id)}
                      wishlistHeartbeat={
                        wishlistHeartbeatMap
                          ? getWishlistHeartbeatEntry(wishlistHeartbeatMap, prod.id)
                          : undefined
                      }
                      onToggleWishlist={onToggleWishlist}
                    />
                  ))}
                </div>
              ))}
          </div>
        )}
        </div>
      </div>

      {/* Filter and Sort Modals */}
      <FilterSortModal
        isFilterOpen={isFilterModalOpen}
        onCloseFilter={() => setIsFilterModalOpen(false)}
        isSortOpen={isSortModalOpen}
        onCloseSort={() => setIsSortModalOpen(false)}
        currentSort={sortBy}
        onSelectSort={(newSort) => setSortBy(newSort)}
        filters={filters}
        onUpdateFilters={(newFilters) => setFilters(newFilters)}
        onResetFilters={resetAllFilters}
        matchingCount={filteredProducts.length}
        products={products}
        searchQuery={searchQuery}
      />
    </div>
  );
};
