import { useEffect, useState } from 'react';

const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const YEAR_CHOICES = 7;

interface GuaranteeYearMonthPickerProps {
  /** Currently set guarantee expiry as an ISO date (YYYY-MM-DD), or null. */
  value: string | null;
  onChange: (isoDate: string | null) => void;
}

// Guarantee "valid until <month>" reads as valid through the whole month,
// so picking a cell stores the last day of that month.
const lastDayOfMonthIso = (year: number, monthIndex: number): string => {
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const month = String(monthIndex + 1).padStart(2, '0');
  return `${year}-${month}-${String(lastDay).padStart(2, '0')}`;
};

export function GuaranteeYearMonthPicker({ value, onChange }: GuaranteeYearMonthPickerProps) {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const years = Array.from({ length: YEAR_CHOICES }, (_, offset) => currentYear + offset);

  const parsed = value ? /^(\d{4})-(\d{2})/.exec(value) : null;
  const selectedYear = parsed ? Number(parsed[1]) : null;
  const selectedMonth = parsed ? Number(parsed[2]) - 1 : null;

  const [browsingYear, setBrowsingYear] = useState<number>(selectedYear ?? currentYear);

  // Keep the month grid on the year of an externally set date (e.g. the +1Y preset).
  useEffect(() => {
    if (selectedYear) setBrowsingYear(selectedYear);
  }, [selectedYear]);

  return (
    <div className="space-y-2" data-testid="guarantee-year-month-picker">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Guarantee expiry year">
        {years.map((year) => {
          const isActive = browsingYear === year;
          return (
            <button
              key={year}
              type="button"
              aria-pressed={isActive}
              onClick={() => setBrowsingYear(year)}
              className={`min-h-8 rounded-xl px-3 text-[11px] font-semibold transition ring-1 ${
                isActive
                  ? 'bg-[#007AFF] text-white ring-[#007AFF]'
                  : 'bg-[#F2F2F7] text-[#1C1C1E] ring-black/[0.06] hover:bg-white hover:ring-[#007AFF]/40'
              }`}
            >
              {year}
            </button>
          );
        })}
      </div>
      <div
        className="grid grid-cols-4 gap-1.5"
        role="group"
        aria-label={`Guarantee expiry month in ${browsingYear}`}
      >
        {MONTH_LABELS.map((label, monthIndex) => {
          const isPast =
            browsingYear === currentYear && monthIndex < currentMonth;
          const isSelected = selectedYear === browsingYear && selectedMonth === monthIndex;
          return (
            <button
              key={label}
              type="button"
              aria-pressed={isSelected}
              disabled={isPast}
              title={isPast ? 'Already past' : undefined}
              onClick={() => onChange(lastDayOfMonthIso(browsingYear, monthIndex))}
              className={`min-h-9 rounded-xl text-[11px] font-semibold transition ring-1 ${
                isSelected
                  ? 'bg-[#007AFF] text-white ring-[#007AFF]'
                  : isPast
                    ? 'cursor-not-allowed bg-[#F2F2F7]/60 text-[#8E8E93] ring-black/[0.04]'
                    : 'bg-[#F2F2F7] text-[#1C1C1E] ring-black/[0.06] hover:bg-white hover:ring-[#007AFF]/40'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
