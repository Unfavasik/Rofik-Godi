import React from 'react';
import { PHONE_COUNTRIES, type CountryCode } from '../utils/phoneValidation';

interface PhoneNumberFieldProps {
  id: string;
  label: string;
  value: string;
  country: CountryCode;
  onChange: (value: string) => void;
  onCountryChange: (country: CountryCode) => void;
  onBlur?: () => void;
  error?: string | null;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  compact?: boolean;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
}

export const PhoneNumberField: React.FC<PhoneNumberFieldProps> = ({
  id, label, value, country, onChange, onCountryChange, onBlur, error, placeholder = 'Phone number',
  className, disabled = false, compact = false, inputMode = 'tel',
}) => (
  <div className="min-w-0 max-w-full">
    <label htmlFor={id} className="mb-1.5 block text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
      {label}
    </label>
    <div className={`flex min-w-0 max-w-full overflow-hidden rounded-xl border transition-colors focus-within:border-[#007AFF] focus-within:ring-2 focus-within:ring-[#007AFF]/15 ${compact ? 'h-9.5 bg-[#F2F2F7]/80 focus-within:bg-white' : 'min-h-11 bg-[#F2F2F7]/90 focus-within:bg-white'} ${error ? 'border-[#FF3B30]' : 'border-[#E5E5EA]'} ${className || ''}`}>
      <select
        aria-label={`${label} country`}
        value={country}
        onChange={(event) => onCountryChange(event.target.value as CountryCode)}
        disabled={disabled}
        className={`max-w-[44%] shrink-0 border-r border-[#E5E5EA] bg-transparent px-2.5 font-medium text-[#1C1C1E] outline-none ${compact ? 'text-[11.5px]' : 'text-base sm:max-w-[43%] sm:text-[14px]'}`}
      >
        {PHONE_COUNTRIES.map((option) => (
          <option key={option.code} value={option.code}>
            {option.name} (+{option.callingCode})
          </option>
        ))}
      </select>
      <input
        id={id}
        type="tel"
        inputMode={inputMode}
        autoComplete="tel"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        disabled={disabled}
        className={`min-w-0 flex-1 bg-transparent px-3 font-normal leading-[1.45] text-[#1C1C1E] outline-none placeholder:text-[#6B7280] tabular-nums ${compact ? 'py-1.5 text-[12.5px] font-semibold' : 'py-2 text-base sm:text-[15px]'}`}
      />
    </div>
    {error && <p id={`${id}-error`} role="alert" className="mt-1.5 text-[12px] font-medium text-[#FF3B30]">{error}</p>}
  </div>
);

