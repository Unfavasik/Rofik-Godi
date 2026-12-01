import React, { useEffect, useMemo, useState } from 'react';
import { Bike, ChevronRight, Search, Truck, X } from 'lucide-react';
import { VEHICLE_BRANDS } from '../data/products';
import type { CheckoutFitmentModel, CheckoutVehicleType } from '../lib/checkoutVehicleFitment';
import type { VehicleCatalogModel } from '../lib/supabaseVehicleCatalog';
import {
  filterFitmentCompanies,
  getCompanyModelCounts,
  searchFitmentModelsAcrossCompanies,
  type FitmentCatalogRecord,
} from '../lib/vehicleFitmentPickerLogic';
import { BrandLogoBadge } from './BrandLogoBadge';
import { VehicleModelPicker } from './VehicleModelPicker';

interface ProfileVehicleFitmentCardProps {
  vehicleType: CheckoutVehicleType;
  vehicleCompany: string;
  vehicleModel: string;
  vehicleValue: string;
  companies: string[];
  models: CheckoutFitmentModel[];
  catalog: VehicleCatalogModel[];
  disabled?: boolean;
  error?: string;
  labels: {
    vehicleCompany: string;
    vehicleModel: string;
    selectedVehicle: string;
    changeModel: string;
    exampleVehicle: string;
  };
  onTypeChange: (type: CheckoutVehicleType) => void;
  onSelectCompany: (company: string) => void;
  onSelectModel: (model: string) => void;
  onSelectCompanyAndModel: (company: string, model: string) => void;
  onManualVehicleChange: (value: string) => void;
  onClear: () => void;
}

const VEHICLE_TYPE_OPTIONS: Array<{ value: CheckoutVehicleType; shortLabel: string }> = [
  { value: 'Bike', shortLabel: 'Bike' },
  { value: 'Scooter', shortLabel: 'Scooter' },
  { value: 'Toto / E-rickshaw', shortLabel: 'Toto' },
  { value: 'Car', shortLabel: 'Car' },
  { value: 'Other', shortLabel: 'Other' },
];

export const ProfileVehicleFitmentCard: React.FC<ProfileVehicleFitmentCardProps> = ({
  vehicleType,
  vehicleCompany,
  vehicleModel,
  vehicleValue,
  companies,
  models,
  catalog,
  disabled = false,
  error,
  labels,
  onTypeChange,
  onSelectCompany,
  onSelectModel,
  onSelectCompanyAndModel,
  onManualVehicleChange,
  onClear,
}) => {
  const [companyOrModelQuery, setCompanyOrModelQuery] = useState('');

  useEffect(() => {
    setCompanyOrModelQuery('');
  }, [vehicleType, vehicleCompany]);

  const catalogRecords = useMemo<FitmentCatalogRecord[]>(
    () =>
      catalog.map((item) => ({
        brand: item.brand,
        name: item.name,
        type: item.type,
        image: item.image,
      })),
    [catalog],
  );

  const companyModelCounts = useMemo(
    () => getCompanyModelCounts(vehicleType, companies, catalogRecords, VEHICLE_BRANDS.toto),
    [vehicleType, companies, catalogRecords],
  );

  const filteredCompanies = useMemo(
    () => filterFitmentCompanies(companies, companyOrModelQuery),
    [companies, companyOrModelQuery],
  );

  const crossBrandModelMatches = useMemo(() => {
    if (vehicleCompany || !companyOrModelQuery.trim()) return [];
    return searchFitmentModelsAcrossCompanies(
      vehicleType,
      companyOrModelQuery,
      catalogRecords,
      VEHICLE_BRANDS.toto,
      14,
    );
  }, [vehicleCompany, companyOrModelQuery, vehicleType, catalogRecords]);

  const shortTypeNoun =
    vehicleType === 'Toto / E-rickshaw'
      ? 'toto'
      : vehicleType === 'Scooter'
        ? 'scooter'
        : 'bike';

  const hasClearableSelection = Boolean(
    vehicleValue.trim() || vehicleCompany.trim() || vehicleModel.trim(),
  );

  return (
    <section
      className="bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3.5 rounded-2xl p-4"
      aria-label="Vehicle fitment"
      data-testid="profile-vehicle-fitment-card"
    >
      {/* Card Header */}
      <div className="flex items-start justify-between gap-2.5 border-b border-[#E5E5EA] pb-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#30B0C7] text-white shrink-0">
            <Bike className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
              Vehicle for fitment <span className="font-normal text-[#8E8E93]">(optional)</span>
            </p>
            <p className="text-[12px] leading-snug text-[#6E6E73]">
              Choose vehicle type &amp; brand for compatible covers.
            </p>
          </div>
        </div>
        {hasClearableSelection && (
          <button
            type="button"
            disabled={disabled}
            onClick={onClear}
            className="shrink-0 h-8 rounded-full bg-black/[0.06] hover:bg-black/[0.1] px-3 text-[12px] font-semibold text-[#007AFF] transition-colors active:scale-95 disabled:opacity-50"
          >
            Clear
          </button>
        )}
      </div>

      {/* Step 1: Single Clean iOS Segmented Control for Vehicle Type */}
      <div>
        <div className="mb-1.5 flex items-center justify-between px-0.5">
          <span className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
            Vehicle type
          </span>
        </div>
        <div
          className="ios-segmented-track grid grid-cols-5 gap-1"
          role="group"
          aria-label="Vehicle type"
        >
          {VEHICLE_TYPE_OPTIONS.map((option) => {
            const active = vehicleType === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                disabled={disabled}
                onClick={() => onTypeChange(option.value)}
                className={`min-h-9 rounded-[9px] px-1 text-[12px] font-semibold transition-all whitespace-nowrap disabled:opacity-60 ${
                  active
                    ? 'ios-segmented-pill-active text-[#1C1C1E]'
                    : 'text-[#636366] hover:text-[#1C1C1E]'
                }`}
              >
                {option.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2 & 3: Visual Brand Picker (with Logos) + Searchable Model Picker */}
      {companies.length > 0 ? (
        <div className="space-y-3">
          {!vehicleCompany ? (
            <div className="space-y-2.5" data-testid="profile-company-picker">
              <div className="flex items-center justify-between px-0.5">
                <span className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                  {labels.vehicleCompany} &amp; {labels.vehicleModel}
                </span>
                <span className="text-[11.5px] font-medium text-[#8E8E93] tabular-nums">
                  {companies.length} {companies.length === 1 ? 'brand' : 'brands'}
                </span>
              </div>

              {/* Unified Search: Company OR Bike/Vehicle Model */}
              <div className="relative flex min-h-10.5 items-center rounded-xl border border-black/[0.06] bg-[#F2F2F7]/90 px-3 transition-all focus-within:border-[#007AFF]/45 focus-within:bg-white focus-within:ring-2 focus-within:ring-[#007AFF]/20">
                <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-[#8E8E93]" />
                <input
                  type="text"
                  value={companyOrModelQuery}
                  onChange={(event) => setCompanyOrModelQuery(event.target.value)}
                  disabled={disabled}
                  placeholder={`Search company or ${shortTypeNoun} model…`}
                  aria-label={`Search company or ${shortTypeNoun} model`}
                  data-testid="profile-fitment-search-input"
                  className="w-full min-w-0 bg-transparent px-2 py-2 text-[15px] font-normal text-[#1C1C1E] placeholder:text-[#8E8E93] focus:outline-none disabled:opacity-60"
                />
                {companyOrModelQuery && (
                  <button
                    type="button"
                    onClick={() => setCompanyOrModelQuery('')}
                    aria-label="Clear search"
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-black/[0.08] text-[#636366] transition hover:bg-black/[0.14] hover:text-[#1C1C1E]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Companies Grid with Brand Logos */}
              {filteredCompanies.length > 0 && (
                <div
                  role="group"
                  aria-label="Select company"
                  className="no-scrollbar grid max-h-[228px] grid-cols-2 gap-2 overflow-y-auto pr-0.5 sm:grid-cols-3"
                >
                  {filteredCompanies.map((company) => {
                    const count = companyModelCounts[company] || 0;
                    return (
                      <button
                        key={company}
                        type="button"
                        disabled={disabled}
                        onClick={() => onSelectCompany(company)}
                        className="group flex min-h-[54px] min-w-0 items-center gap-2.5 rounded-xl border border-black/[0.06] bg-[#F2F2F7]/75 px-2.5 py-2 text-left transition-all hover:border-[#007AFF]/40 hover:bg-white active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] disabled:opacity-60"
                      >
                        <BrandLogoBadge brand={company} size="md" />
                        <span className="min-w-0 flex-1">
                          <span className="block line-clamp-2 text-[12.5px] font-semibold leading-[1.2] tracking-[-0.01em] text-[#1C1C1E] group-hover:text-[#007AFF]">
                            {company}
                          </span>
                          {count > 0 && (
                            <span className="mt-0.5 block text-[11px] font-normal text-[#6E6E73] tabular-nums">
                              {count} {count === 1 ? 'model' : 'models'}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Direct Model Matches when user types a bike/scooter model name */}
              {crossBrandModelMatches.length > 0 && (
                <div className="space-y-1.5 pt-1" data-testid="profile-direct-model-matches">
                  <p className="px-0.5 text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
                    Matching {shortTypeNoun} models ({crossBrandModelMatches.length})
                  </p>
                  <div className="no-scrollbar max-h-[210px] divide-y divide-[#E5E5EA] overflow-y-auto rounded-2xl border border-[#E5E5EA] bg-white">
                    {crossBrandModelMatches.map((match) => (
                      <button
                        key={`${match.brand}-${match.name}`}
                        type="button"
                        disabled={disabled}
                        onClick={() => onSelectCompanyAndModel(match.brand, match.name)}
                        className="flex min-h-[56px] w-full min-w-0 items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-[#F2F2F7]/70 active:bg-[#E5E5EA]/70 disabled:opacity-60"
                      >
                        {match.image ? (
                          <span className="h-10 w-14 shrink-0 overflow-hidden rounded-lg bg-[#F2F2F7] ring-1 ring-black/[0.05]">
                            <img
                              src={match.image}
                              alt=""
                              referrerPolicy="no-referrer"
                              loading="lazy"
                              className="h-full w-full object-contain p-0.5"
                            />
                          </span>
                        ) : (
                          <span className="grid h-10 w-14 shrink-0 place-items-center rounded-lg bg-[#F2F2F7] text-[#8E8E93]">
                            <Truck className="h-4 w-4" />
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[14px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
                            {match.name}
                          </span>
                          <span className="mt-0.5 flex items-center gap-1.5 text-[12px] text-[#6B7280]">
                            <BrandLogoBadge brand={match.brand} size="xs" />
                            <span className="truncate">{match.brand}</span>
                          </span>
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-[#C7C7CC]" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Empty state when search matches neither brand nor model */}
              {companyOrModelQuery.trim() &&
                filteredCompanies.length === 0 &&
                crossBrandModelMatches.length === 0 && (
                  <div className="rounded-2xl border border-dashed border-black/[0.12] bg-[#F2F2F7]/65 px-4 py-5 text-center">
                    <p className="text-[13px] font-medium text-[#636366]">
                      No {shortTypeNoun} company or model matches &ldquo;{companyOrModelQuery.trim()}&rdquo;
                    </p>
                    <button
                      type="button"
                      onClick={() => setCompanyOrModelQuery('')}
                      className="mt-2 inline-flex h-8 items-center rounded-full bg-[#007AFF]/10 px-3 text-[12px] font-semibold text-[#007AFF] transition hover:bg-[#007AFF]/18"
                    >
                      Clear search
                    </button>
                  </div>
                )}
            </div>
          ) : (
            <div className="space-y-3" data-testid="profile-selected-company-flow">
              {/* Selected Company Summary Row with Logo */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-black/[0.06] bg-[#F2F2F7]/75 px-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <BrandLogoBadge brand={vehicleCompany} size="md" />
                  <div className="min-w-0">
                    <span className="block text-[11px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                      {labels.vehicleCompany}
                    </span>
                    <span className="block truncate text-[14.5px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
                      {vehicleCompany}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelectCompany('')}
                  className="inline-flex h-8 shrink-0 items-center rounded-full bg-white px-3 text-[12.5px] font-semibold text-[#007AFF] ring-1 ring-black/[0.07] shadow-2xs transition hover:bg-[#007AFF]/[0.06] active:scale-95 disabled:opacity-50"
                >
                  Change
                </button>
              </div>

              {/* Searchable Model Picker */}
              <div>
                <div className="mb-1 flex items-center justify-between px-0.5">
                  <span className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                    {labels.vehicleModel} <span className="normal-case font-normal text-[#8E8E93]">(optional)</span>
                  </span>
                </div>
                <VehicleModelPicker
                  models={models}
                  selectedModel={vehicleModel}
                  onSelect={onSelectModel}
                  selectedLabel={labels.selectedVehicle}
                  changeLabel={labels.changeModel}
                  ariaLabel={labels.vehicleModel}
                  disabled={disabled}
                  compact
                  searchable
                  showBrandLogo
                  searchPlaceholder={`Search ${vehicleCompany} ${shortTypeNoun} model…`}
                />
              </div>
            </div>
          )}
        </div>
      ) : (
        <div>
          <label htmlFor="profile-vehicle" className="mb-1.5 block text-[13px] font-medium text-[#636366]">
            Vehicle Model <span className="font-normal text-[#8E8E93]">(optional)</span>
          </label>
          <input
            id="profile-vehicle"
            type="text"
            maxLength={60}
            value={vehicleValue}
            onChange={(event) => onManualVehicleChange(event.target.value)}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'profile-vehicle-error' : undefined}
            disabled={disabled}
            placeholder={labels.exampleVehicle}
            className="min-h-11 w-full rounded-xl bg-[#F2F2F7]/85 px-3.5 py-2 text-[15px] font-medium text-[#1C1C1E] outline-none transition-all focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35"
          />
        </div>
      )}

      {error && (
        <p id="profile-vehicle-error" role="alert" className="text-[12px] font-medium text-[#FF3B30]">
          {error}
        </p>
      )}
    </section>
  );
};
