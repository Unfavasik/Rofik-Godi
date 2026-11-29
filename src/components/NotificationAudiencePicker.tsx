import { useMemo, useState } from 'react';
import type { AdminCustomer } from '../lib/supabaseAdmin';

export type NotificationAudience = 'NONE' | 'ALL' | 'SELECTED';

export function NotificationAudiencePicker({
  customers,
  audience,
  selectedUserIds,
  onAudienceChange,
  onSelectedUserIdsChange,
  allowNone = false,
  disabled = false,
}: {
  customers: AdminCustomer[];
  audience: NotificationAudience;
  selectedUserIds: string[];
  onAudienceChange: (audience: NotificationAudience) => void;
  onSelectedUserIdsChange: (ids: string[]) => void;
  allowNone?: boolean;
  disabled?: boolean;
}) {
  const [query, setQuery] = useState('');
  const visibleCustomers = useMemo(() => {
    const search = query.trim().toLowerCase();
    if (!search) return customers;
    return customers.filter((customer) =>
      `${customer.name} ${customer.email} ${customer.phone}`.toLowerCase().includes(search),
    );
  }, [customers, query]);

  const toggleCustomer = (id: string) => {
    onSelectedUserIdsChange(
      selectedUserIds.includes(id)
        ? selectedUserIds.filter((selectedId) => selectedId !== id)
        : [...selectedUserIds, id],
    );
  };

  const selectVisible = () => {
    const next = new Set(selectedUserIds);
    visibleCustomers.forEach((customer) => next.add(customer.id));
    onSelectedUserIdsChange([...next]);
  };

  return (
    <fieldset disabled={disabled} className="space-y-3 disabled:opacity-60">
      <legend className="text-xs font-bold text-[#1C1C1E]">Who should receive it?</legend>
      <div className={`grid grid-cols-1 gap-2 ${allowNone ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
        {allowNone && (
          <AudienceOption
            checked={audience === 'NONE'}
            label="No announcement"
            detail="Save the product only"
            onClick={() => onAudienceChange('NONE')}
          />
        )}
        <AudienceOption
          checked={audience === 'ALL'}
          label="All customers"
          detail={`${customers.length} registered accounts at send time`}
          onClick={() => onAudienceChange('ALL')}
        />
        <AudienceOption
          checked={audience === 'SELECTED'}
          label="Selected customers"
          detail="Choose one or more accounts"
          onClick={() => onAudienceChange('SELECTED')}
        />
      </div>

      {audience === 'SELECTED' && (
        <div className="min-w-0 rounded-2xl bg-[#F2F2F7] p-3 ring-1 ring-black/[0.05]">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by name, email or phone"
              aria-label="Search customers"
              className="min-h-10 min-w-0 flex-1 rounded-[10px] bg-white px-3 py-2 text-base text-[#1C1C1E] ring-1 ring-black/[0.06] outline-none placeholder:text-[#8E8E93] focus:ring-2 focus:ring-[#007AFF]/35 sm:text-xs"
            />
            <button
              type="button"
              onClick={selectVisible}
              disabled={!visibleCustomers.length}
              className="min-h-10 rounded-[10px] bg-[#007AFF]/10 px-3 py-2 text-xs font-semibold text-[#007AFF] transition hover:bg-[#007AFF]/15 disabled:opacity-40 sm:text-[11px]"
            >
              Select visible
            </button>
            <button
              type="button"
              onClick={() => onSelectedUserIdsChange([])}
              disabled={!selectedUserIds.length}
              className="min-h-10 rounded-[10px] bg-white px-3 py-2 text-xs font-semibold text-[#6E6E73] ring-1 ring-black/[0.06] transition hover:text-[#1C1C1E] disabled:opacity-40 sm:text-[11px]"
            >
              Clear
            </button>
          </div>
          <div className="mt-2.5 max-h-48 divide-y divide-[#E5E5EA] overflow-y-auto overflow-x-hidden rounded-xl bg-white ring-1 ring-black/[0.05]">
            {visibleCustomers.map((customer) => (
              <label
                key={customer.id}
                className="flex min-h-11 cursor-pointer items-center gap-2.5 px-3 py-2 transition hover:bg-[#F2F2F7]/70"
              >
                <input
                  type="checkbox"
                  checked={selectedUserIds.includes(customer.id)}
                  onChange={() => toggleCustomer(customer.id)}
                  className="h-4 w-4 accent-[#007AFF]"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-semibold text-[#1C1C1E]">
                    {customer.name || 'Customer'}
                  </span>
                  <span className="block truncate text-[11px] text-[#6E6E73]">
                    {customer.email || customer.phone || 'Contact not available'}
                  </span>
                </span>
              </label>
            ))}
            {!visibleCustomers.length && (
              <p className="px-3 py-5 text-center text-[11px] font-medium text-[#8E8E93]">
                {customers.length ? 'No customers match this search.' : 'Customer accounts are loading or unavailable.'}
              </p>
            )}
          </div>
          <p className="mt-2 text-[11px] font-semibold text-[#6E6E73]">
            {selectedUserIds.length} selected
          </p>
        </div>
      )}
    </fieldset>
  );
}

function AudienceOption({
  checked,
  label,
  detail,
  onClick,
}: {
  checked: boolean;
  label: string;
  detail: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      onClick={onClick}
      className={`rounded-2xl p-3 text-left transition ${checked ? 'bg-[#007AFF]/10 ring-2 ring-[#007AFF]' : 'bg-white ring-1 ring-black/[0.06] hover:bg-[#F2F2F7]/60'}`}
    >
      <span className="block text-[12px] font-bold text-[#1C1C1E]">{label}</span>
      <span className="mt-1 block text-[10.5px] text-[#6E6E73]">{detail}</span>
    </button>
  );
}
