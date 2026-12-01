import React, { useEffect, useMemo, useState } from 'react';
import { Check, Pencil, Search, Truck, X } from 'lucide-react';
import type { CheckoutFitmentModel } from '../lib/checkoutVehicleFitment';
import { filterFitmentModels } from '../lib/vehicleFitmentPickerLogic';
import { BrandLogoBadge } from './BrandLogoBadge';

interface VehicleModelPickerProps {
  models: CheckoutFitmentModel[];
  selectedModel: string;
  onSelect: (model: string) => void;
  selectedLabel: string;
  changeLabel: string;
  ariaLabel: string;
  disabled?: boolean;
  compact?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  showBrandLogo?: boolean;
}

export const VehicleModelPicker: React.FC<VehicleModelPickerProps> = ({
  models,
  selectedModel,
  onSelect,
  selectedLabel,
  changeLabel,
  ariaLabel,
  disabled = false,
  compact = false,
  searchable = false,
  searchPlaceholder = 'Search model…',
  showBrandLogo = false,
}) => {
  const [query, setQuery] = useState('');
  const selectedFitment = models.find((model) => model.name === selectedModel);

  useEffect(() => {
    setQuery('');
  }, [models]);

  const filteredModels = useMemo(
    () => (searchable ? filterFitmentModels(models, query) : models),
    [models, query, searchable],
  );

  if (selectedFitment) {
    if (compact) {
      return (
        <div className="mt-1.5 rounded-2xl border border-[#34C759]/30 bg-[#34C759]/[0.07] p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#34C759]/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#248A3D] whitespace-nowrap">
              <Check className="h-3 w-3 shrink-0" />
              <span>{selectedLabel}</span>
            </span>
            <button
              type="button"
              onClick={() => onSelect('')}
              disabled={disabled}
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-[#007AFF]/20 bg-white px-3 text-[12.5px] font-semibold tracking-normal text-[#007AFF] shadow-2xs transition hover:bg-[#007AFF]/[0.06] active:scale-95 whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Pencil className="h-3 w-3 shrink-0" />
              <span>{changeLabel}</span>
            </button>
          </div>
          <div className="flex items-center gap-3">
            <span className="relative flex h-14 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#34C759]/20 bg-white">
              {selectedFitment.image ? (
                <img
                  src={selectedFitment.image}
                  alt={`${selectedFitment.brand} ${selectedFitment.name}`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain p-1"
                />
              ) : (
                <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#5856D6]">
                  <Truck className="h-[18px] w-[18px] stroke-[2]" />
                </span>
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block line-clamp-2 text-[15px] font-semibold leading-snug tracking-[-0.01em] text-[#1C1C1E]">
                {selectedFitment.name}
              </span>
              <span className="mt-1 flex items-center gap-1.5 text-[12.5px] font-medium text-[#6B7280]">
                {showBrandLogo && <BrandLogoBadge brand={selectedFitment.brand} size="xs" />}
                <span className="truncate">{selectedFitment.brand}</span>
              </span>
            </span>
          </div>
        </div>
      );
    }

    return (
      <div className="mt-2 flex flex-col gap-3 rounded-2xl border border-[#34C759]/30 bg-[#34C759]/[0.06] p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <span className="flex min-w-0 items-center gap-3.5">
          <span className="relative flex h-16 w-22 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#34C759]/20 bg-white">
            {selectedFitment.image ? (
              <img
                src={selectedFitment.image}
                alt={`${selectedFitment.brand} ${selectedFitment.name}`}
                referrerPolicy="no-referrer"
                className="h-full w-full object-contain p-1.5"
              />
            ) : (
              <span className="ios-icon-tile h-10 w-10 rounded-[10px] bg-[#5856D6]">
                <Truck className="h-5 w-5 stroke-[2]" />
              </span>
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#34C759]/15 px-2.5 py-0.5 text-[12px] font-medium uppercase tracking-[0.04em] text-[#248A3D]">
              <Check className="h-3.5 w-3.5" />
              {selectedLabel}
            </span>
            <span className="mt-1 flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
              {showBrandLogo && <BrandLogoBadge brand={selectedFitment.brand} size="xs" />}
              <span className="truncate">{selectedFitment.brand}</span>
            </span>
            <span className="block break-words text-[16px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
              {selectedFitment.name}
            </span>
          </span>
        </span>
        <button
          type="button"
          onClick={() => onSelect('')}
          disabled={disabled}
          className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#007AFF]/20 bg-white px-3.5 text-[14px] font-medium tracking-normal text-[#007AFF] shadow-2xs transition hover:bg-[#007AFF]/[0.06] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Pencil className="h-4 w-4" />
          <span>{changeLabel}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="mt-1.5 space-y-2">
      {searchable && models.length > 0 && (
        <div className="space-y-1.5">
          <div className="relative flex min-h-10 items-center rounded-xl border border-black/[0.06] bg-[#F2F2F7]/90 px-3 transition-all focus-within:border-[#007AFF]/45 focus-within:bg-white focus-within:ring-2 focus-within:ring-[#007AFF]/20">
            <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-[#8E8E93]" />
            <input
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              disabled={disabled}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              data-testid="vehicle-model-search-input"
              className="w-full min-w-0 bg-transparent px-2 py-2 text-[15px] font-normal text-[#1C1C1E] placeholder:text-[#8E8E93] focus:outline-none disabled:opacity-60"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear model search"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-black/[0.08] text-[#636366] transition hover:bg-black/[0.14] hover:text-[#1C1C1E]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div className="flex items-center justify-between px-1 text-[11.5px] font-medium text-[#8E8E93]">
            <span>
              {query.trim()
                ? `${filteredModels.length} matching ${filteredModels.length === 1 ? 'model' : 'models'}`
                : `${models.length} ${models.length === 1 ? 'model' : 'models'} available`}
            </span>
          </div>
        </div>
      )}

      {filteredModels.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-black/[0.12] bg-[#F2F2F7]/65 px-4 py-5 text-center">
          <p className="text-[13px] font-medium text-[#636366]">
            No models match &ldquo;{query.trim()}&rdquo;
          </p>
          {query.trim() && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="mt-2 inline-flex h-8 items-center rounded-full bg-[#007AFF]/10 px-3 text-[12px] font-semibold text-[#007AFF] transition hover:bg-[#007AFF]/18"
            >
              Show all {models.length} models
            </button>
          )}
        </div>
      ) : (
        <div
          role="group"
          aria-label={ariaLabel}
          className={`no-scrollbar overflow-x-hidden overflow-y-auto rounded-2xl border border-[#E5E5EA] bg-white divide-y divide-[#E5E5EA] ${
            compact ? 'max-h-[min(36vh,280px)]' : 'max-h-[min(42vh,340px)]'
          }`}
        >
          {filteredModels.map((model) => (
            <button
              key={`${model.brand}-${model.name}`}
              type="button"
              aria-pressed={false}
              disabled={disabled}
              onClick={() => onSelect(model.name)}
              className={`flex w-full min-w-0 items-center bg-white text-left transition-colors hover:bg-[#F2F2F7]/70 active:bg-[#E5E5EA]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] disabled:cursor-not-allowed disabled:opacity-60 ${
                compact ? 'min-h-[60px] gap-3 px-3 py-2' : 'min-h-[76px] gap-3.5 px-3.5 py-2.5'
              }`}
            >
              {model.image ? (
                <span className={`shrink-0 overflow-hidden rounded-xl bg-[#F2F2F7] ring-1 ring-black/[0.05] ${compact ? 'h-11 w-16' : 'h-14 w-20'}`}>
                  <img
                    src={model.image}
                    alt=""
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="h-full w-full object-contain p-1"
                  />
                </span>
              ) : (
                <span className={`grid shrink-0 place-items-center rounded-xl bg-[#F2F2F7] text-[#C7C7CC] ${compact ? 'h-11 w-16' : 'h-14 w-20'}`}>
                  <Truck className={compact ? 'h-5 w-5' : 'h-6 w-6'} />
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block break-words text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
                  {model.name}
                </span>
                <span className="mt-0.5 flex items-center gap-1.5 truncate text-[13px] font-normal leading-[1.45] text-[#6B7280]">
                  {showBrandLogo && <BrandLogoBadge brand={model.brand} size="xs" />}
                  <span className="truncate">{model.brand}</span>
                </span>
              </span>
              <span aria-hidden="true" className="h-5 w-5 shrink-0 rounded-full border-2 border-[#C7C7CC]" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
