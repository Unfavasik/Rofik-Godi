import React from 'react';
import { Check, Pencil, Truck } from 'lucide-react';
import type { CheckoutFitmentModel } from '../lib/checkoutVehicleFitment';

interface VehicleModelPickerProps {
  models: CheckoutFitmentModel[];
  selectedModel: string;
  onSelect: (model: string) => void;
  selectedLabel: string;
  changeLabel: string;
  ariaLabel: string;
  disabled?: boolean;
  compact?: boolean;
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
}) => {
  const selectedFitment = models.find((model) => model.name === selectedModel);

  if (selectedFitment) {
    if (compact) {
      return (
        <div className="mt-1.5 flex items-center gap-3 rounded-2xl border border-[#34C759]/30 bg-[#34C759]/[0.07] p-3">
          <span className="relative flex h-14 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#34C759]/20 bg-white">
            {selectedFitment.image ? (
              <img src={selectedFitment.image} alt={`${selectedFitment.brand} ${selectedFitment.name}`} className="h-full w-full object-contain p-1" />
            ) : (
              <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#5856D6]"><Truck className="h-[18px] w-[18px] stroke-[2]" /></span>
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="inline-flex items-center gap-1 rounded-md bg-[#34C759]/15 px-2 py-0.5 text-[11px] font-medium uppercase tracking-[0.04em] text-[#248A3D]">
              <Check className="h-3 w-3" />{selectedLabel}
            </span>
            <span className="mt-0.5 block truncate text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
              {selectedFitment.name}
            </span>
            <span className="block truncate text-[13px] font-normal leading-[1.45] text-[#6B7280]">
              {selectedFitment.brand}
            </span>
          </span>
          <button
            type="button"
            onClick={() => onSelect('')}
            disabled={disabled}
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border border-[#007AFF]/20 bg-white px-3 text-[14px] font-medium tracking-normal text-[#007AFF] shadow-2xs transition hover:bg-[#007AFF]/[0.06] active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>{changeLabel}</span>
          </button>
        </div>
      );
    }

    return (
      <div className="mt-2 flex flex-col gap-3 rounded-2xl border border-[#34C759]/30 bg-[#34C759]/[0.06] p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <span className="flex min-w-0 items-center gap-3.5">
          <span className="relative flex h-16 w-22 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#34C759]/20 bg-white">
            {selectedFitment.image ? (
              <img src={selectedFitment.image} alt={`${selectedFitment.brand} ${selectedFitment.name}`} className="h-full w-full object-contain p-1.5" />
            ) : (
              <span className="ios-icon-tile h-10 w-10 rounded-[10px] bg-[#5856D6]"><Truck className="h-5 w-5 stroke-[2]" /></span>
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#34C759]/15 px-2.5 py-0.5 text-[12px] font-medium uppercase tracking-[0.04em] text-[#248A3D]">
              <Check className="h-3.5 w-3.5" />{selectedLabel}
            </span>
            <span className="mt-1 block text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">{selectedFitment.brand}</span>
            <span className="block break-words text-[16px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">{selectedFitment.name}</span>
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
    <div
      role="group"
      aria-label={ariaLabel}
      className={`no-scrollbar mt-2 overflow-x-hidden overflow-y-auto rounded-2xl border border-[#E5E5EA] bg-white divide-y divide-[#E5E5EA] ${
        compact ? 'max-h-[min(36vh,280px)]' : 'max-h-[min(42vh,340px)]'
      }`}
    >
      {models.map((model) => (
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
              <img src={model.image} alt="" loading="lazy" className="h-full w-full object-contain p-1" />
            </span>
          ) : (
            <span className={`grid shrink-0 place-items-center rounded-xl bg-[#F2F2F7] text-[#C7C7CC] ${compact ? 'h-11 w-16' : 'h-14 w-20'}`}>
              <Truck className={compact ? 'h-5 w-5' : 'h-6 w-6'} />
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block break-words text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">{model.name}</span>
            <span className="mt-0.5 block truncate text-[13px] font-normal leading-[1.45] text-[#6B7280]">{model.brand}</span>
          </span>
          <span aria-hidden="true" className="h-5 w-5 shrink-0 rounded-full border-2 border-[#C7C7CC]" />
        </button>
      ))}
    </div>
  );
};

