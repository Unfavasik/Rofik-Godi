import React from 'react';
import { Wrench } from 'lucide-react';
import { WORKSHOP_INFO } from '../data/products';

/**
 * Full-screen storefront closure shown to customers while the admin has
 * enabled maintenance mode. Admins bypass the gate through /admin, so a
 * discreet sign-in entry point is kept at the bottom of the screen.
 */
export const MaintenanceView: React.FC<{ onAdminLogin: () => void }> = ({ onAdminLogin }) => {
  return (
    <main
      role="status"
      aria-live="polite"
      data-testid="maintenance-view"
      className="flex min-h-dvh flex-col items-center justify-center bg-[#F2F2F7] px-6 py-10 text-[#1C1C1E]"
    >
      <section className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-[0_1px_2px_rgba(0,0,0,0.03)] ring-1 ring-black/[0.05]">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-[16px] bg-[#FF9500] text-white shadow-sm">
          <Wrench className="h-6 w-6" strokeWidth={2} aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-[19px] font-extrabold tracking-tight">We&apos;ll be back soon</h1>
        <p className="mt-1 text-[15px] font-semibold text-[#1C1C1E]">
          {'আমরা সাময়িক রক্ষণাবেক্ষণে আছি'}
        </p>
        <p className="mt-2.5 text-[13px] leading-relaxed text-[#636366]">
          The store is temporarily closed for maintenance. Orders and browsing will be
          available again shortly — please check back in a little while.
        </p>
        <a
          href={`tel:${WORKSHOP_INFO.phone.replace(/[^+\d]/g, '')}`}
          className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-2xl bg-[#007AFF] px-4 py-2 text-[13px] font-bold text-white shadow-sm transition-colors hover:bg-[#0066D6] active:scale-95"
        >
          Call the workshop
        </a>
        <p className="mt-3 text-[11px] text-[#8E8E93]">
          {WORKSHOP_INFO.phone} · {WORKSHOP_INFO.address}
        </p>
      </section>

      <button
        type="button"
        onClick={onAdminLogin}
        className="mt-6 rounded-lg px-3 py-2 text-[11px] font-medium text-[#8E8E93] transition-colors hover:text-[#007AFF] active:scale-95"
      >
        Admin login
      </button>
    </main>
  );
};
