import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Check,
  SlidersHorizontal,
  ArrowUpDown,
  RotateCcw,
  Droplets,
  Star,
  Award,
  CheckCircle2,
  Scissors,
} from 'lucide-react';
import { INITIAL_FILTERS, SORT_LABELS } from '../data/filterOptions';
import type { FilterState, SortOption } from '../data/filterOptions';
import type { Product } from '../types';
import { filterAndSortSearchProducts } from '../lib/searchProducts';
import { VignettePageCurtain } from './VignetteBarBackdrop';
export { INITIAL_FILTERS, SORT_LABELS } from '../data/filterOptions';
export type { FilterState, SortOption } from '../data/filterOptions';

interface FilterSortModalProps {
  isFilterOpen: boolean;
  onCloseFilter: () => void;
  isSortOpen: boolean;
  onCloseSort: () => void;
  currentSort: SortOption;
  onSelectSort: (sort: SortOption) => void;
  filters: FilterState;
  onUpdateFilters: (filters: FilterState) => void;
  onResetFilters: () => void;
  matchingCount: number;
  products?: Product[];
  searchQuery?: string;
}

export const FilterSortModal: React.FC<FilterSortModalProps> = ({
  isFilterOpen,
  onCloseFilter,
  isSortOpen,
  onCloseSort,
  currentSort,
  onSelectSort,
  filters,
  onUpdateFilters,
  onResetFilters,
  matchingCount,
  products,
  searchQuery = '',
}) => {
  // Temporary state for the filter modal before applying
  const [draftFilters, setDraftFilters] = React.useState<FilterState>(filters);

  // Sync draft filters when modal opens
  React.useEffect(() => {
    if (isFilterOpen) {
      setDraftFilters(filters);
    }
  }, [isFilterOpen, filters]);

  const draftMatchingCount = React.useMemo(() => {
    if (!products) return matchingCount;
    return filterAndSortSearchProducts(products, searchQuery, draftFilters, currentSort).length;
  }, [products, searchQuery, draftFilters, currentSort, matchingCount]);

  const handleApply = () => {
    onUpdateFilters(draftFilters);
    onCloseFilter();
  };

  const handleReset = () => {
    setDraftFilters(INITIAL_FILTERS);
    onResetFilters();
  };

  const VEHICLE_BRANDS_LIST = [
    { id: 'all', label: 'All Brands' },
    { id: 'Hero', label: 'Hero (Splendor, HF...)' },
    { id: 'Bajaj', label: 'Bajaj (Pulsar, Platina...)' },
    { id: 'Honda', label: 'Honda (Activa, Shine...)' },
    { id: 'Royal Enfield', label: 'Royal Enfield (Classic 350)' },
    { id: 'Toto', label: 'Toto / E-Rickshaw' },
    { id: 'TVS', label: 'TVS (Apache, Jupiter)' },
    { id: 'Yamaha', label: 'Yamaha (FZ, MT-15)' },
  ];

  return (
    <>
      {/* ===================== SORT BOTTOM SHEET / MODAL ===================== */}
      <AnimatePresence>
        {isSortOpen && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onCloseSort}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            />

            {/* Content Sheet */}
            <motion.div
              initial={{ y: '100%', opacity: 0.5 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0 }}
              transition={{ type: 'spring', stiffness: 350, damping: 30 }}
              className="ios-glass-sheet relative w-full max-w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] flex flex-col z-10 overflow-hidden overflow-x-hidden text-[#1C1C1E] max-h-[85dvh]"
            >
              {/* Header */}
              <div className="ios-glass-bar relative isolate shrink-0 overflow-hidden px-4 pt-2.5 pb-3 text-[#1C1C1E]">
                <div className="relative z-10 sm:hidden w-10 h-1 bg-[#C7C7CC] rounded-full mx-auto mb-2 shrink-0" />
                <div className="relative z-10 flex justify-between items-center gap-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#007AFF]">
                      <ArrowUpDown className="h-[18px] w-[18px] stroke-[2]" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-[17px] font-semibold tracking-[-0.01em] text-[#1C1C1E] leading-tight truncate">
                        Sort Products
                      </h3>
                      <p className="text-[14px] text-[#6B7280] font-normal leading-[1.45] truncate">
                        Select how you want to order results
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={onCloseSort}
                    aria-label="Close sort options"
                    className="ios-glass-pill h-9 w-9 shrink-0 rounded-full text-[#1C1C1E] hover:bg-white/95 flex items-center justify-center transition-colors cursor-pointer active:scale-95"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Options List */}
              <div className="relative -mt-px min-h-0 min-w-0 p-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] overflow-x-hidden overflow-y-auto">
                <VignettePageCurtain className="h-[140px]" />
                <div className="relative z-10 overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] divide-y divide-[#E5E5EA]">
                {(Object.keys(SORT_LABELS) as SortOption[]).map((opt) => {
                  const isSelected = currentSort === opt;
                  const item = SORT_LABELS[opt];

                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        onSelectSort(opt);
                        onCloseSort();
                      }}
                      className={`w-full text-left px-4 py-3 transition-colors flex items-center justify-between cursor-pointer ${
                        isSelected
                          ? 'bg-[#007AFF]/[0.06] text-[#007AFF]'
                          : 'bg-white hover:bg-[#F2F2F7]/60 text-[#1C1C1E]'
                      }`}
                    >
                      <div className="pr-3">
                        <div className="text-[15px] font-semibold tracking-[-0.01em] leading-snug flex items-center gap-1.5">
                          <span>{item.label}</span>
                          {opt === 'popular' && (
                            <span className="text-[11px] font-semibold tracking-[0.04em] bg-[#FF9500]/15 text-[#C93400] px-1.5 py-0.5 rounded-md uppercase">
                              HOT
                            </span>
                          )}
                        </div>
                        <div className="text-[14px] font-normal leading-[1.45] text-[#6B7280] mt-0.5">{item.desc}</div>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-full flex items-center justify-center border transition-all flex-shrink-0 ${
                          isSelected
                            ? 'bg-[#007AFF] border-[#007AFF] text-white'
                            : 'border-[#C7C7CC] bg-white'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                      </div>
                    </button>
                  );
                })}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ===================== FILTER BOTTOM SHEET / MODAL ===================== */}
      <AnimatePresence>
        {isFilterOpen && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onCloseFilter}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            />

            {/* Filter Drawer / Modal */}
            <motion.div
              initial={{ y: '100%', opacity: 0.5 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0 }}
              transition={{ type: 'spring', stiffness: 350, damping: 30 }}
              className="ios-glass-sheet relative w-full max-w-full sm:max-w-lg rounded-t-[28px] sm:rounded-[28px] flex flex-col z-10 overflow-hidden overflow-x-hidden text-[#1C1C1E] max-h-[90dvh]"
            >
              {/* Modal Header */}
              <div className="ios-glass-bar relative isolate shrink-0 overflow-hidden px-4 pt-2.5 pb-3 text-[#1C1C1E] sticky top-0 z-10">
                <div className="relative z-10 sm:hidden w-10 h-1 bg-[#C7C7CC] rounded-full mx-auto mb-2 shrink-0" />
                <div className="relative z-10 flex justify-between items-center gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#007AFF]">
                      <SlidersHorizontal className="h-[18px] w-[18px] stroke-[2]" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-[17px] font-semibold tracking-[-0.01em] text-[#1C1C1E] leading-tight truncate">
                        Filter Products
                      </h3>
                      <p className="text-[14px] text-[#6B7280] font-normal leading-[1.45] truncate">
                        Refine by vehicle, price, features & rating
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleReset}
                      className="ios-glass-pill min-h-8.5 text-[11px] font-bold text-[#007AFF] hover:bg-white/95 transition-colors flex items-center gap-1 px-2.5 py-1 rounded-full cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reset
                    </button>
                    <button
                      onClick={onCloseFilter}
                      aria-label="Close filter options"
                      className="ios-glass-pill h-9 w-9 rounded-full text-[#1C1C1E] hover:bg-white/95 flex items-center justify-center transition-colors cursor-pointer active:scale-95"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Filter Body with Scrollable Categories */}
              <div className="relative -mt-px min-h-0 min-w-0 flex-1 p-3.5 sm:p-4 overflow-x-hidden overflow-y-auto text-[12.5px]">
                <VignettePageCurtain className="h-[150px]" />
                <div className="relative z-10 space-y-3.5">
                {/* 1. Category Selection */}
                <div className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                  <label className="block text-[12px] font-medium text-[#6B7280] uppercase tracking-[0.04em] mb-2">
                    Vehicle Category
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {[
                      { id: 'all', label: 'All Items' },
                      { id: 'bike', label: 'Bike Covers' },
                      { id: 'toto', label: 'Toto Covers' },
                      { id: 'cushion', label: 'Gel Cushions' },
                      { id: 'scooter', label: 'Scooter Covers' },
                      { id: 'accessory', label: 'Accessories' },
                    ].map((cat) => {
                      const isSel = draftFilters.category === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() =>
                            setDraftFilters((prev) => ({
                              ...prev,
                              category: cat.id as FilterState['category'],
                            }))
                          }
                          className={`py-2 px-2.5 text-center text-[12px] font-semibold rounded-xl border transition-all cursor-pointer ${
                            isSel
                              ? 'bg-[#007AFF] border-[#007AFF] text-white shadow-xs'
                              : 'bg-[#F2F2F7] hover:bg-[#E5E5EA]/70 border-transparent text-[#1C1C1E]'
                          }`}
                        >
                          {cat.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Quick Price Ranges */}
                <div className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                  <div className="flex justify-between items-center mb-2.5">
                    <label className="text-[12px] font-medium text-[#6B7280] uppercase tracking-[0.04em]">
                      Price Range
                    </label>
                    <span className="text-[12px] font-semibold text-[#007AFF]">
                      {draftFilters.priceRange === 'all' || draftFilters.priceRange === 'custom'
                        ? `Up to ₹${draftFilters.maxPrice}`
                        : draftFilters.priceRange === 'under_300'
                        ? 'Under ₹300'
                        : draftFilters.priceRange === '300_600'
                        ? '₹300 - ₹600'
                        : draftFilters.priceRange === '600_1000'
                        ? '₹600 - ₹1,000'
                        : 'Above ₹1,000'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
                    {[
                      { id: 'all', label: 'All Prices' },
                      { id: 'under_300', label: 'Under ₹300' },
                      { id: '300_600', label: '₹300 - ₹600' },
                      { id: '600_1000', label: '₹600 - ₹1,000' },
                      { id: 'above_1000', label: 'Above ₹1,000' },
                    ].map((p) => {
                      const isSel = draftFilters.priceRange === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() =>
                            setDraftFilters((prev) => ({
                              ...prev,
                              priceRange: p.id as FilterState['priceRange'],
                              maxPrice: p.id === 'under_300' ? 300 : p.id === '300_600' ? 600 : p.id === '600_1000' ? 1000 : 2500,
                            }))
                          }
                          className={`py-2 px-2.5 text-center text-[12px] font-semibold rounded-xl border transition-all cursor-pointer ${
                            isSel
                              ? 'bg-[#007AFF]/10 border-[#007AFF]/40 text-[#007AFF]'
                              : 'bg-[#F2F2F7] hover:bg-[#E5E5EA]/70 border-transparent text-[#1C1C1E]'
                          }`}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Slider for Maximum Price */}
                  <div className="bg-[#F2F2F7] p-3 rounded-xl">
                    <div className="flex justify-between text-[11.5px] font-medium text-[#636366] mb-1">
                      <span>Max Price: ₹{draftFilters.maxPrice}</span>
                      <span>₹2,500 Max</span>
                    </div>
                    <input
                      type="range"
                      min={200}
                      max={2500}
                      step={50}
                      value={draftFilters.maxPrice}
                      onChange={(e) =>
                        setDraftFilters((prev) => ({
                          ...prev,
                          maxPrice: Number(e.target.value),
                          priceRange: 'all',
                        }))
                      }
                      className="w-full accent-[#007AFF] cursor-pointer"
                    />
                  </div>
                </div>

                {/* 3. Special Feature Highlights */}
                <div>
                  <label className="block px-4 text-[12px] font-medium text-[#6B7280] uppercase tracking-[0.04em] mb-2">
                    Features & Assurance
                  </label>
                  <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] divide-y divide-[#E5E5EA]">
                    {/* Waterproof */}
                    <button
                      type="button"
                      onClick={() =>
                        setDraftFilters((prev) => ({
                          ...prev,
                          waterproofOnly: !prev.waterproofOnly,
                        }))
                      }
                      className={`w-full px-4 py-3 flex items-center justify-between transition-colors cursor-pointer ${
                        draftFilters.waterproofOnly ? 'bg-[#007AFF]/[0.05]' : 'bg-white hover:bg-[#F2F2F7]/60'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#30B0C7]">
                          <Droplets className="h-[18px] w-[18px] stroke-[2]" />
                        </span>
                        <span className="text-[14px] font-medium text-[#1C1C1E]">100% Waterproof</span>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
                          draftFilters.waterproofOnly
                            ? 'bg-[#007AFF] border-[#007AFF] text-white'
                            : 'border-[#C7C7CC] bg-white'
                        }`}
                      >
                        {draftFilters.waterproofOnly && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </button>

                    {/* Bestseller */}
                    <button
                      type="button"
                      onClick={() =>
                        setDraftFilters((prev) => ({
                          ...prev,
                          bestsellerOnly: !prev.bestsellerOnly,
                        }))
                      }
                      className={`w-full px-4 py-3 flex items-center justify-between transition-colors cursor-pointer ${
                        draftFilters.bestsellerOnly ? 'bg-[#007AFF]/[0.05]' : 'bg-white hover:bg-[#F2F2F7]/60'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#FF9500]">
                          <Award className="h-[18px] w-[18px] stroke-[2]" />
                        </span>
                        <span className="text-[14px] font-medium text-[#1C1C1E]">Bestsellers</span>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
                          draftFilters.bestsellerOnly
                            ? 'bg-[#007AFF] border-[#007AFF] text-white'
                            : 'border-[#C7C7CC] bg-white'
                        }`}
                      >
                        {draftFilters.bestsellerOnly && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </button>

                    {/* In Stock */}
                    <button
                      type="button"
                      onClick={() =>
                        setDraftFilters((prev) => ({
                          ...prev,
                          inStockOnly: !prev.inStockOnly,
                        }))
                      }
                      className={`w-full px-4 py-3 flex items-center justify-between transition-colors cursor-pointer ${
                        draftFilters.inStockOnly ? 'bg-[#007AFF]/[0.05]' : 'bg-white hover:bg-[#F2F2F7]/60'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#34C759]">
                          <CheckCircle2 className="h-[18px] w-[18px] stroke-[2]" />
                        </span>
                        <span className="text-[14px] font-medium text-[#1C1C1E]">In Stock Only</span>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
                          draftFilters.inStockOnly
                            ? 'bg-[#007AFF] border-[#007AFF] text-white'
                            : 'border-[#C7C7CC] bg-white'
                        }`}
                      >
                        {draftFilters.inStockOnly && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </button>

                    {/* Customizable */}
                    <button
                      type="button"
                      onClick={() =>
                        setDraftFilters((prev) => ({
                          ...prev,
                          customizableOnly: !prev.customizableOnly,
                        }))
                      }
                      className={`w-full px-4 py-3 flex items-center justify-between transition-colors cursor-pointer ${
                        draftFilters.customizableOnly ? 'bg-[#007AFF]/[0.05]' : 'bg-white hover:bg-[#F2F2F7]/60'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#5856D6]">
                          <Scissors className="h-[18px] w-[18px] stroke-[2]" />
                        </span>
                        <span className="text-[14px] font-medium text-[#1C1C1E]">Custom Fit Ready</span>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
                          draftFilters.customizableOnly
                            ? 'bg-[#007AFF] border-[#007AFF] text-white'
                            : 'border-[#C7C7CC] bg-white'
                        }`}
                      >
                        {draftFilters.customizableOnly && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </button>
                  </div>
                </div>

                {/* 4. Minimum Rating */}
                <div className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                  <label className="block text-[12px] font-semibold text-[#6E6E73] uppercase tracking-[0.04em] mb-2.5">
                    Minimum Customer Rating
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {[
                      { val: 0, label: 'Any Rating' },
                      { val: 4.0, label: '4.0★ & above' },
                      { val: 4.5, label: '4.5★ & above' },
                    ].map((r) => {
                      const isSel = draftFilters.minRating === r.val;
                      return (
                        <button
                          key={r.val}
                          type="button"
                          onClick={() =>
                            setDraftFilters((prev) => ({
                              ...prev,
                              minRating: r.val,
                            }))
                          }
                          className={`min-h-10 py-1.5 px-2.5 text-center text-[12px] font-semibold rounded-xl border transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                            isSel
                              ? 'bg-[#007AFF]/10 border-[#007AFF]/40 text-[#007AFF]'
                              : 'bg-[#F2F2F7] hover:bg-[#E5E5EA]/70 border-transparent text-[#1C1C1E]'
                          }`}
                        >
                          <Star
                            className={`w-3.5 h-3.5 ${
                              isSel ? 'fill-[#FF9500] text-[#FF9500]' : 'text-[#8E8E93]'
                            }`}
                          />
                          <span>{r.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 5. Vehicle Brand / Compatibility */}
                <div className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                  <label className="block text-[12px] font-semibold text-[#6E6E73] uppercase tracking-[0.04em] mb-2">
                    Vehicle Brand / Model Compatibility
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {VEHICLE_BRANDS_LIST.map((brand) => {
                      const isSel = draftFilters.vehicleBrand === brand.id;
                      return (
                        <button
                          key={brand.id}
                          type="button"
                          onClick={() =>
                            setDraftFilters((prev) => ({
                              ...prev,
                              vehicleBrand: brand.id,
                            }))
                          }
                          className={`min-h-10 min-w-0 px-3 py-2 text-left text-[12px] font-semibold rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                            isSel
                              ? 'bg-[#007AFF]/10 border-[#007AFF]/40 text-[#007AFF]'
                              : 'bg-[#F2F2F7] hover:bg-[#E5E5EA]/70 border-transparent text-[#1C1C1E]'
                          }`}
                        >
                          <span className="truncate pr-1">{brand.label}</span>
                          {isSel && <Check className="w-3.5 h-3.5 text-[#007AFF] flex-shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
                </div>
              </div>

              {/* Modal Footer CTA */}
              <div className="shrink-0 p-3.5 pb-[max(0.85rem,env(safe-area-inset-bottom))] border-t border-[#E5E5EA] bg-[#F2F2F7]/90 backdrop-blur-md flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleReset}
                  className="min-h-11 flex-1 py-2 px-3 rounded-xl bg-white hover:bg-[#F2F2F7] border border-black/[0.08] text-[#1C1C1E] font-semibold text-[14px] tracking-normal transition-all cursor-pointer text-center whitespace-nowrap"
                >
                  Reset All
                </button>
                <button
                  type="button"
                  onClick={handleApply}
                  className="min-h-11 flex-[2] py-2 px-4 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white font-semibold text-[14px] tracking-normal transition-colors active:scale-98 cursor-pointer text-center flex items-center justify-center gap-1.5 whitespace-nowrap tabular-nums shadow-xs"
                >
                  <span>
                    Show {draftMatchingCount} {draftMatchingCount === 1 ? 'Result' : 'Results'}
                  </span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
