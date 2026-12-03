import React from 'react';

/**
 * Clean Light Apple iOS Loading Skeletons across ALL pages & modes.
 * Matches the #F2F2F7 grouped background, frosted navigation bar,
 * pure white inset-grouped cards, and iOS system colour accents so
 * opening any route never produces a dark or mismatched flash.
 */

/**
 * Full-page light iOS shimmer skeleton for the Account page.
 */
export const AccountPageSkeleton: React.FC = () => {
  return (
    <div
      data-testid="account-page-skeleton"
      aria-busy="true"
      aria-label="Loading account"
      className="w-full flex-1 flex flex-col space-y-5 pb-12 text-[#1C1C1E] bg-[#F2F2F7] font-sans antialiased"
    >
      {/* iOS Large Title Header Skeleton */}
      <section className="mx-auto w-full max-w-3xl px-4 pt-5 pb-0.5 flex justify-between items-center sm:px-6">
        <div className="space-y-1.5">
          <div className="skeleton-shimmer h-8 w-36 rounded-lg bg-black/[0.09]" />
          <div className="skeleton-shimmer h-3.5 w-52 rounded-md bg-black/[0.05]" />
        </div>
        <div className="flex items-center gap-2">
          <div className="skeleton-shimmer h-10 w-10 rounded-full bg-white ring-1 ring-black/[0.05]" />
          <div className="skeleton-shimmer h-10 w-10 rounded-full bg-white ring-1 ring-black/[0.05]" />
        </div>
      </section>

      <div className="mx-auto w-full max-w-3xl px-4 space-y-5 sm:px-6">
        {/* Apple ID Profile Hero Card Skeleton */}
        <section className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="p-4 space-y-3 sm:p-5">
            <div className="flex items-center gap-3.5">
              <div className="skeleton-shimmer h-16 w-16 shrink-0 rounded-full bg-[#007AFF]/15" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="skeleton-shimmer h-5 w-40 max-w-[80%] rounded-lg bg-black/[0.09]" />
                <div className="skeleton-shimmer h-3.5 w-48 max-w-[90%] rounded-md bg-black/[0.05]" />
              </div>
              <div className="skeleton-shimmer h-9 w-16 shrink-0 rounded-full bg-[#007AFF]/15" />
            </div>

            <div className="rounded-xl bg-[#F2F2F7] px-3.5 py-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="skeleton-shimmer h-3 w-48 max-w-[75%] rounded bg-black/[0.07]" />
                <div className="skeleton-shimmer h-3 w-8 rounded bg-[#007AFF]/20" />
              </div>
              <div className="skeleton-shimmer h-1.5 w-full rounded-full bg-black/[0.08]" />
            </div>

            <div className="rounded-xl bg-[#F2F2F7] p-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="skeleton-shimmer h-11 w-11 rounded-[10px] bg-[#30B0C7]/20 shrink-0" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="skeleton-shimmer h-2.5 w-24 rounded bg-black/[0.06]" />
                  <div className="skeleton-shimmer h-4 w-40 max-w-[90%] rounded bg-black/[0.09]" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:shrink-0">
                <div className="skeleton-shimmer h-9 sm:w-24 rounded-xl bg-[#007AFF]/20" />
                <div className="skeleton-shimmer h-9 sm:w-20 rounded-xl bg-white ring-1 ring-black/[0.05]" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 divide-x divide-[#E5E5EA] border-t border-[#E5E5EA]">
            {[0, 1, 2].map((col) => (
              <div key={col} className="py-3 px-2 flex flex-col items-center justify-center space-y-1.5">
                <div className="skeleton-shimmer h-4 w-10 rounded bg-black/[0.09]" />
                <div className="skeleton-shimmer h-2.5 w-14 rounded bg-black/[0.05]" />
              </div>
            ))}
          </div>
        </section>

        {/* Inset-Grouped Sections Skeleton */}
        {[3, 5].map((rows, groupIdx) => (
          <section key={groupIdx} className="space-y-2">
            <div className="skeleton-shimmer ml-4 h-3 w-32 rounded bg-black/[0.07]" />
            <div className="bg-white rounded-2xl ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] divide-y divide-[#E5E5EA] overflow-hidden">
              {Array.from({ length: rows }).map((_, row) => (
                <div key={row} className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="skeleton-shimmer w-8 h-8 rounded-[8px] bg-[#007AFF]/15 shrink-0" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="skeleton-shimmer h-3.5 w-36 rounded bg-black/[0.08]" />
                      <div className="skeleton-shimmer h-2.5 w-48 max-w-[80%] rounded bg-black/[0.05]" />
                    </div>
                  </div>
                  <div className="skeleton-shimmer w-4 h-4 rounded bg-black/[0.06] shrink-0" />
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
};

/**
 * Full-page light iOS shimmer skeleton for the Notifications route.
 * Mirrors NotificationsView's frosted nav bar, category filter pills
 * and notification cards so the lazy chunk swap is seamless.
 */
export const NotificationsPageSkeleton: React.FC = () => {
  return (
    <div
      data-testid="notifications-page-skeleton"
      aria-busy="true"
      aria-label="Loading notifications"
      className="min-h-dvh w-full flex-1 flex flex-col bg-[#F2F2F7] pb-12"
    >
      {/* Frosted iOS Navigation Bar Skeleton */}
      <div className="sticky top-0 z-20 border-b border-black/[0.08] bg-[#F2F2F7]/85 px-3 pt-[max(0.6rem,env(safe-area-inset-top))] pb-2.5 backdrop-blur-xl sm:px-5">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <div className="skeleton-shimmer ios-glass-pill h-10 w-10 shrink-0 rounded-full" />
            <div className="min-w-0 space-y-1.5">
              <div className="skeleton-shimmer h-5 w-32 rounded-md bg-black/[0.1]" />
              <div className="skeleton-shimmer h-3 w-44 max-w-full rounded bg-black/[0.05]" />
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="skeleton-shimmer ios-glass-pill h-10 w-28 rounded-full" />
            <div className="skeleton-shimmer ios-glass-pill h-10 w-10 rounded-full" />
          </div>
        </div>
      </div>

      {/* Category filter pills skeleton */}
      <div className="mx-auto w-full max-w-2xl pt-2.5">
        <div className="no-scrollbar flex items-center gap-1.5 overflow-hidden px-3 sm:px-5">
          {[0, 1, 2, 3, 4].map((pill) => (
            <div
              key={pill}
              className={`skeleton-shimmer h-9 shrink-0 rounded-full ${pill === 0 ? 'w-16 bg-[#007AFF]/25' : 'w-20 ios-glass-pill'}`}
            />
          ))}
        </div>

        {/* Unread toggle row skeleton */}
        <div className="mt-2.5 flex items-center justify-between px-3 sm:px-5">
          <div className="skeleton-shimmer h-8 w-28 rounded-full ios-glass-pill" />
          <div className="skeleton-shimmer h-3 w-24 rounded bg-black/[0.06]" />
        </div>

        {/* Notification cards skeleton */}
        <div className="mt-3 space-y-2.5 px-3 sm:px-5">
          {[0, 1, 2, 3, 4].map((row) => (
            <div
              key={row}
              className="flex items-start gap-2.5 rounded-2xl bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)] ring-1 ring-black/[0.05]"
            >
              <div className="skeleton-shimmer h-8 w-8 shrink-0 rounded-[8px] bg-[#007AFF]/15" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="skeleton-shimmer h-3 w-24 rounded bg-black/[0.06]" />
                <div className="skeleton-shimmer h-3.5 w-3/4 rounded-md bg-black/[0.09]" />
                <div className="skeleton-shimmer h-3 w-full rounded bg-[#F2F2F7]" />
              </div>
              <div className="skeleton-shimmer h-8 w-8 shrink-0 rounded-lg bg-[#F2F2F7]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/**
 * Full-page light iOS shimmer skeleton for the Shop & Search routes.
 * Mirrors the storefront layout: frosted nav bar, search field,
 * category chips and the product grid.
 */
export const ShopPageSkeleton: React.FC = () => {
  return (
    <div
      data-testid="shop-page-skeleton"
      aria-busy="true"
      aria-label="Loading shop"
      className="min-h-dvh w-full flex-1 flex flex-col bg-[#F2F2F7] pb-12"
    >
      {/* Frosted iOS Navigation Bar Skeleton */}
      <div className="sticky top-0 z-20 border-b border-black/[0.08] bg-[#F2F2F7]/85 px-4 pt-[max(0.6rem,env(safe-area-inset-top))] pb-2.5 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2">
          <div className="skeleton-shimmer h-5 w-14 rounded-md bg-[#007AFF]/20" />
          <div className="skeleton-shimmer h-9 w-48 max-w-[50%] rounded-xl bg-white ring-1 ring-black/[0.05]" />
          <div className="skeleton-shimmer h-9 w-9 rounded-full bg-white ring-1 ring-black/[0.05]" />
        </div>
      </div>

      <div className="mx-auto w-full max-w-6xl px-4 pt-4 space-y-4">
        {/* Category chips skeleton */}
        <div className="flex gap-2 overflow-hidden">
          {[0, 1, 2, 3, 4].map((chip) => (
            <div
              key={chip}
              className={`skeleton-shimmer h-8 shrink-0 rounded-full ${chip === 0 ? 'w-20 bg-[#007AFF]/25' : 'w-24 bg-white ring-1 ring-black/[0.05]'}`}
            />
          ))}
        </div>

        <ProductGridSkeleton count={10} />
      </div>
    </div>
  );
};

/**
 * Light iOS shimmer skeleton for the Rider Profile Editor drawer.
 */
export const AccountProfileEditorSkeleton: React.FC = () => {
  return (
    <div
      data-testid="account-profile-editor-skeleton"
      aria-busy="true"
      aria-label="Loading profile details"
      className="space-y-4 bg-[#F2F2F7] p-4 rounded-2xl"
    >
      <div className="rounded-2xl bg-white ring-1 ring-black/[0.05] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
        <div className="flex items-center gap-3.5">
          <div className="skeleton-shimmer h-16 w-16 shrink-0 rounded-full bg-[#007AFF]/15" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="skeleton-shimmer h-4 w-36 rounded bg-black/[0.09]" />
            <div className="skeleton-shimmer h-3 w-48 max-w-[90%] rounded bg-black/[0.05]" />
            <div className="flex gap-2 pt-1">
              <div className="skeleton-shimmer h-8 w-24 rounded-xl bg-[#007AFF]/20" />
              <div className="skeleton-shimmer h-8 w-24 rounded-xl bg-[#F2F2F7]" />
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-white ring-1 ring-black/[0.05] divide-y divide-[#E5E5EA] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        {[0, 1, 2].map((field) => (
          <div key={field} className="p-4 space-y-2">
            <div className="skeleton-shimmer h-3 w-24 rounded bg-black/[0.07]" />
            <div className="skeleton-shimmer h-11 w-full rounded-xl bg-[#F2F2F7]" />
          </div>
        ))}
      </div>

      <div className="rounded-2xl bg-white ring-1 ring-black/[0.05] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
        <div className="skeleton-shimmer h-4 w-36 rounded bg-black/[0.09]" />
        <div className="skeleton-shimmer h-10 w-full rounded-xl bg-[#F2F2F7]" />
        <div className="skeleton-shimmer h-11 w-full rounded-xl bg-[#F2F2F7]" />
      </div>
    </div>
  );
};

/**
 * Full-page light iOS shimmer skeleton for Settings Hub & sub-pages.
 */
export const SettingsPageSkeleton: React.FC = () => {
  return (
    <div
      data-testid="settings-page-skeleton"
      aria-busy="true"
      aria-label="Loading settings"
      className="min-h-dvh w-full flex-1 flex flex-col bg-[#F2F2F7] pb-12"
    >
      {/* Frosted iOS Navigation Bar Skeleton */}
      <div className="sticky top-0 z-20 border-b border-black/[0.08] bg-[#F2F2F7]/85 px-4 pt-[max(0.6rem,env(safe-area-inset-top))] pb-2.5 backdrop-blur-xl">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2">
          <div className="skeleton-shimmer h-5 w-14 rounded-md bg-[#007AFF]/20" />
          <div className="skeleton-shimmer h-4 w-24 rounded-md bg-black/[0.1]" />
          <div className="w-14" />
        </div>
      </div>

      {/* iOS Large Title & Inset-Grouped Lists Skeleton */}
      <div className="mx-auto w-full max-w-3xl px-4 space-y-5 pt-5">
        <div className="space-y-1.5">
          <div className="skeleton-shimmer h-8 w-36 rounded-lg bg-black/[0.1]" />
          <div className="skeleton-shimmer h-3.5 w-56 rounded-md bg-black/[0.05]" />
        </div>

        {[
          { group: 'Preferences', rows: 3 },
          { group: 'Offers & activity', rows: 4 },
          { group: 'Workshop & support', rows: 2 },
          { group: 'Legal & about', rows: 4 },
        ].map((section) => (
          <div key={section.group} className="space-y-2">
            <div className="skeleton-shimmer ml-4 h-3 w-28 rounded bg-black/[0.07]" />
            <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] divide-y divide-[#E5E5EA]">
              {Array.from({ length: section.rows }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex min-h-[56px] items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="flex items-center gap-3 flex-1">
                    <div className="skeleton-shimmer h-8 w-8 rounded-[8px] bg-[#007AFF]/15 shrink-0" />
                    <div className="space-y-1.5 flex-1">
                      <div className="skeleton-shimmer h-3.5 w-36 rounded bg-black/[0.08]" />
                      <div className="skeleton-shimmer h-2.5 w-48 max-w-[85%] rounded bg-black/[0.05]" />
                    </div>
                  </div>
                  <div className="skeleton-shimmer h-4 w-4 rounded bg-black/[0.06] shrink-0" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/**
 * Light iOS shimmer skeleton for Settings -> Coupons sub-page.
 */
export const SettingsCouponsSkeleton: React.FC = () => {
  return (
    <div
      data-testid="settings-coupons-skeleton"
      aria-busy="true"
      className="space-y-3"
    >
      <p className="sr-only">Loading active offers…</p>
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          className="overflow-hidden rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <div className="skeleton-shimmer h-10 w-10 rounded-[10px] bg-[#AF52DE]/18 shrink-0" />
              <div className="space-y-2 flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <div className="skeleton-shimmer h-5 w-28 rounded-lg bg-[#007AFF]/15" />
                  <div className="skeleton-shimmer h-4 w-16 rounded-full bg-[#34C759]/18" />
                </div>
                <div className="skeleton-shimmer h-3 w-52 max-w-[90%] rounded bg-black/[0.07]" />
                <div className="skeleton-shimmer h-2.5 w-32 rounded bg-black/[0.05]" />
              </div>
            </div>
            <div className="skeleton-shimmer h-9 w-20 rounded-xl bg-[#F2F2F7] shrink-0" />
          </div>
        </div>
      ))}
    </div>
  );
};

/**
 * Light iOS shimmer skeleton for the Saved (Wishlist) drawer/page.
 */
export const WishlistPageSkeleton: React.FC = () => {
  return (
    <div
      data-testid="wishlist-page-skeleton"
      aria-busy="true"
      aria-label="Loading saved items"
      className="space-y-3 py-1"
    >
      <div className="flex gap-2 overflow-hidden pb-1">
        {[0, 1, 2].map((chip) => (
          <div key={chip} className="skeleton-shimmer h-8 w-20 rounded-full bg-white ring-1 ring-black/[0.05] shrink-0" />
        ))}
      </div>
      {[0, 1, 2, 3].map((row) => (
        <div
          key={row}
          className="flex gap-3.5 rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
        >
          <div className="skeleton-shimmer h-20 w-20 shrink-0 rounded-2xl bg-[#F2F2F7]" />
          <div className="flex flex-1 flex-col justify-between space-y-2">
            <div className="space-y-1.5">
              <div className="flex justify-between gap-2">
                <div className="skeleton-shimmer h-4 w-36 rounded bg-black/[0.09]" />
                <div className="skeleton-shimmer h-6 w-6 rounded-full bg-[#F2F2F7]" />
              </div>
              <div className="skeleton-shimmer h-3 w-24 rounded-full bg-[#007AFF]/12" />
            </div>
            <div className="flex items-center justify-between pt-1">
              <div className="skeleton-shimmer h-5 w-16 rounded bg-black/[0.09]" />
              <div className="skeleton-shimmer h-9 w-28 rounded-xl bg-[#007AFF]/20" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

/**
 * Light iOS shimmer skeleton for the Contact Workshop Team page.
 */
export const ContactSupportPageSkeleton: React.FC = () => {
  return (
    <div
      data-testid="contact-support-page-skeleton"
      aria-busy="true"
      aria-label="Loading contact support"
      className="min-h-dvh w-full flex-1 bg-[#F2F2F7] pb-12"
    >
      {/* iOS frosted translucent navigation bar skeleton */}
      <div className="sticky top-0 z-20 border-b border-black/[0.08] bg-[#F2F2F7]/85 px-4 pt-[max(0.6rem,env(safe-area-inset-top))] pb-2.5 backdrop-blur-xl">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2">
          <div className="skeleton-shimmer h-5 w-14 rounded-md bg-[#007AFF]/20" />
          <div className="skeleton-shimmer h-4 w-20 rounded-md bg-black/[0.1]" />
          <div className="skeleton-shimmer h-5 w-16 rounded-md bg-[#007AFF]/20" />
        </div>
      </div>

      {/* iOS Large Title header skeleton */}
      <div className="mx-auto max-w-4xl px-4 pt-5 pb-2 space-y-2">
        <div className="skeleton-shimmer h-8 w-64 max-w-[85%] rounded-lg bg-black/[0.1]" />
        <div className="skeleton-shimmer h-4 w-80 max-w-[95%] rounded-md bg-black/[0.06]" />
        <div className="skeleton-shimmer h-3.5 w-44 rounded-md bg-black/[0.06]" />
      </div>

      {/* Inset-grouped cards skeleton */}
      <div className="mx-auto max-w-4xl px-4 pt-4 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.9fr)] lg:items-start">
        <div className="space-y-2">
          <div className="skeleton-shimmer ml-3 h-3 w-28 rounded bg-black/[0.07]" />
          <div className="rounded-2xl bg-white ring-1 ring-black/[0.05] divide-y divide-[#E5E5EA] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="p-4 space-y-2.5">
              <div className="skeleton-shimmer h-4 w-28 rounded bg-black/[0.08]" />
              <div className="flex flex-wrap gap-2">
                {[0, 1, 2, 3, 4].map((chip) => (
                  <div key={chip} className="skeleton-shimmer h-8 w-24 rounded-full bg-[#F2F2F7]" />
                ))}
              </div>
            </div>
            <div className="p-4">
              <div className="skeleton-shimmer h-11 w-full rounded-xl bg-[#F2F2F7]" />
            </div>
            <div className="p-4 space-y-2.5">
              <div className="skeleton-shimmer h-4 w-20 rounded bg-black/[0.08]" />
              <div className="skeleton-shimmer h-28 w-full rounded-xl bg-[#F2F2F7]" />
            </div>
            <div className="p-4">
              <div className="skeleton-shimmer h-12 w-full rounded-[14px] bg-[#007AFF]/25" />
            </div>
          </div>
        </div>

        <div className="space-y-5">
          <div className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] flex items-center gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="skeleton-shimmer h-8 w-8 rounded-[9px] bg-[#5856D6]/20 shrink-0" />
            <div className="flex-1 space-y-1.5">
              <div className="skeleton-shimmer h-4 w-40 rounded bg-black/[0.08]" />
              <div className="skeleton-shimmer h-3 w-28 rounded bg-black/[0.05]" />
            </div>
          </div>
          <div className="space-y-2">
            <div className="skeleton-shimmer ml-3 h-3 w-40 rounded bg-black/[0.07]" />
            <div className="rounded-2xl bg-white ring-1 ring-black/[0.05] divide-y divide-[#E5E5EA] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              {[0, 1, 2].map((row) => (
                <div key={row} className="p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 flex-1">
                    <div className="skeleton-shimmer h-8 w-8 rounded-[9px] bg-[#007AFF]/20 shrink-0" />
                    <div className="space-y-1.5 flex-1">
                      <div className="skeleton-shimmer h-3.5 w-36 rounded bg-black/[0.08]" />
                      <div className="skeleton-shimmer h-3 w-24 rounded bg-black/[0.05]" />
                    </div>
                  </div>
                  <div className="skeleton-shimmer h-4 w-10 rounded bg-[#007AFF]/15" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Light iOS shimmer skeleton for the ticket list panel inside SupportCenter.
 */
export const SupportTicketListSkeleton: React.FC = () => {
  return (
    <div
      role="status"
      data-testid="support-ticket-list-skeleton"
      aria-busy="true"
      className="divide-y divide-[#E5E5EA]"
    >
      <span className="sr-only">Loading requests…</span>
      {[0, 1, 2, 3].map((row) => (
        <div key={row} className="p-3.5 space-y-2 bg-white">
          <div className="flex items-center justify-between gap-2">
            <div className="skeleton-shimmer h-3.5 w-36 max-w-[70%] rounded bg-black/[0.08]" />
            <div className="skeleton-shimmer h-5 w-16 rounded-full bg-[#007AFF]/15" />
          </div>
          <div className="skeleton-shimmer h-3 w-32 rounded bg-black/[0.05]" />
          <div className="flex items-center justify-between pt-0.5">
            <div className="skeleton-shimmer h-2.5 w-20 rounded bg-black/[0.04]" />
            <div className="skeleton-shimmer h-3.5 w-3.5 rounded bg-black/[0.05]" />
          </div>
        </div>
      ))}
    </div>
  );
};

/**
 * Full-page light iOS shimmer skeleton for My Support Requests route-level loading.
 */
export const SupportCenterPageSkeleton: React.FC = () => {
  return (
    <div
      data-testid="support-center-page-skeleton"
      aria-busy="true"
      aria-label="Loading support requests"
      className="min-h-dvh w-full flex-1 bg-[#F2F2F7] flex flex-col pb-10"
    >
      <div className="sticky top-0 z-20 border-b border-black/[0.08] bg-[#F2F2F7]/85 px-4 pt-[max(0.6rem,env(safe-area-inset-top))] pb-2.5 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2.5">
          <div className="skeleton-shimmer h-5 w-16 rounded-md bg-[#007AFF]/20" />
          <div className="skeleton-shimmer h-4 w-32 rounded-md bg-black/[0.1]" />
          <div className="skeleton-shimmer h-8 w-20 rounded-full bg-[#007AFF]/20" />
        </div>
      </div>

      <div className="mx-auto w-full max-w-6xl px-4 pt-5 space-y-4">
        <div className="skeleton-shimmer h-8 w-52 rounded-lg bg-black/[0.09]" />
        <div className="flex gap-2 overflow-hidden">
          {[0, 1, 2, 3].map((tab) => (
            <div key={tab} className="skeleton-shimmer h-9 w-22 rounded-full bg-white ring-1 ring-black/[0.05] shrink-0" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
          <div className="min-w-0 overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="border-b border-[#E5E5EA] p-3">
              <div className="skeleton-shimmer h-10 w-full rounded-xl bg-[#F2F2F7]" />
            </div>
            <SupportTicketListSkeleton />
          </div>
          <div className="hidden min-w-0 lg:block">
            <SupportConversationSkeleton />
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Light iOS shimmer skeleton for SupportConversation thread.
 */
export const SupportConversationSkeleton: React.FC = () => {
  return (
    <div
      role="status"
      data-testid="support-conversation-skeleton"
      aria-busy="true"
      className="flex min-h-[380px] flex-1 flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
    >
      <span className="sr-only">Loading conversation…</span>
      <div className="border-b border-[#E5E5EA] px-4 py-3.5 flex items-start justify-between gap-2.5">
        <div className="space-y-1.5 flex-1">
          <div className="skeleton-shimmer h-2.5 w-32 rounded bg-[#007AFF]/18" />
          <div className="skeleton-shimmer h-4 w-52 max-w-[85%] rounded bg-black/[0.09]" />
          <div className="skeleton-shimmer h-2.5 w-24 rounded bg-black/[0.05]" />
        </div>
        <div className="skeleton-shimmer h-6 w-20 rounded-full bg-[#F2F2F7] shrink-0" />
      </div>

      <div className="flex-1 space-y-3 bg-[#F2F2F7]/60 p-4">
        <div className="flex justify-start">
          <div className="w-3/4 max-w-sm rounded-2xl rounded-bl-md bg-white p-3 ring-1 ring-black/[0.04] space-y-1.5">
            <div className="skeleton-shimmer h-2.5 w-24 rounded bg-black/[0.06]" />
            <div className="skeleton-shimmer h-3 w-full rounded bg-black/[0.08]" />
            <div className="skeleton-shimmer h-3 w-2/3 rounded bg-black/[0.05]" />
          </div>
        </div>
        <div className="flex justify-end">
          <div className="w-2/3 max-w-xs rounded-2xl rounded-br-md bg-[#007AFF]/14 p-3 space-y-1.5">
            <div className="skeleton-shimmer h-2.5 w-22 rounded bg-[#007AFF]/20" />
            <div className="skeleton-shimmer h-3 w-full rounded bg-[#007AFF]/25" />
          </div>
        </div>
        <div className="flex justify-start">
          <div className="w-3/5 max-w-sm rounded-2xl rounded-bl-md bg-white p-3 ring-1 ring-black/[0.04] space-y-1.5">
            <div className="skeleton-shimmer h-2.5 w-28 rounded bg-black/[0.06]" />
            <div className="skeleton-shimmer h-3 w-4/5 rounded bg-black/[0.08]" />
          </div>
        </div>
      </div>

      <div className="border-t border-[#E5E5EA] bg-white p-3 flex items-end gap-2">
        <div className="skeleton-shimmer h-9 w-9 rounded-full bg-[#F2F2F7] shrink-0" />
        <div className="skeleton-shimmer h-10 flex-1 rounded-full bg-[#F2F2F7]" />
        <div className="skeleton-shimmer h-9 w-18 rounded-full bg-[#007AFF]/25 shrink-0" />
      </div>
    </div>
  );
};

/**
 * Light iOS shimmer skeleton for CheckoutModal.
 */
export const CheckoutPageSkeleton: React.FC<{ label?: string }> = ({
  label = 'Loading your secure account details…',
}) => {
  return (
    <div
      role="status"
      data-testid="checkout-page-skeleton"
      aria-busy="true"
      className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.32fr)_minmax(0,0.95fr)] lg:items-start"
    >
      <span className="sr-only">{label}</span>

      <div className="min-w-0 space-y-5">
        <div className="space-y-2">
          <div className="flex items-center justify-between px-4">
            <div className="skeleton-shimmer h-3 w-28 rounded bg-black/[0.08]" />
            <div className="skeleton-shimmer h-5 w-24 shrink-0 rounded-full bg-[#34C759]/18" />
          </div>
          <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] divide-y divide-[#E5E5EA] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            {[0, 1, 2].map((row) => (
              <div key={row} className="flex items-center gap-3 px-4 py-3">
                <div className="skeleton-shimmer h-8 w-8 shrink-0 rounded-[8px] bg-[#007AFF]/18" />
                <div className="flex-1 space-y-1.5">
                  <div className="skeleton-shimmer h-2.5 w-16 rounded bg-black/[0.06]" />
                  <div className="skeleton-shimmer h-4 w-40 max-w-full rounded bg-black/[0.09]" />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="skeleton-shimmer ml-4 h-3 w-32 rounded bg-black/[0.08]" />
          <div className="rounded-2xl bg-white ring-1 ring-black/[0.05] p-4 space-y-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="flex items-center gap-3">
              <div className="skeleton-shimmer h-8 w-8 shrink-0 rounded-[8px] bg-[#5856D6]/18" />
              <div className="space-y-1.5 flex-1">
                <div className="skeleton-shimmer h-4 w-36 rounded bg-black/[0.09]" />
                <div className="skeleton-shimmer h-3 w-48 max-w-full rounded bg-black/[0.05]" />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
              {[0, 1, 2, 3, 4].map((pill) => (
                <div key={pill} className="skeleton-shimmer h-10 rounded-xl bg-[#F2F2F7]" />
              ))}
            </div>
            <div className="skeleton-shimmer h-11 w-full rounded-xl bg-[#F2F2F7]" />
          </div>
        </div>

        <div className="space-y-2">
          <div className="skeleton-shimmer ml-4 h-3 w-32 rounded bg-black/[0.08]" />
          <div className="rounded-2xl bg-white ring-1 ring-black/[0.05] p-4 space-y-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="flex items-center gap-3">
              <div className="skeleton-shimmer h-8 w-8 shrink-0 rounded-[8px] bg-[#FF9500]/20" />
              <div className="space-y-1.5 flex-1">
                <div className="skeleton-shimmer h-4 w-36 rounded bg-black/[0.09]" />
                <div className="skeleton-shimmer h-3 w-44 max-w-full rounded bg-black/[0.05]" />
              </div>
            </div>
            <div className="flex max-w-full gap-2 overflow-hidden">
              {[0, 1, 2, 3, 4].map((day) => (
                <div key={day} className="skeleton-shimmer h-14 w-19 shrink-0 rounded-[14px] bg-[#F2F2F7]" />
              ))}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {[0, 1, 2, 3].map((slot) => (
                <div key={slot} className="skeleton-shimmer h-11 rounded-[12px] bg-[#F2F2F7]" />
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="min-w-0 space-y-2">
        <div className="flex items-center justify-between px-4">
          <div className="skeleton-shimmer h-3 w-28 rounded bg-black/[0.08]" />
          <div className="skeleton-shimmer h-3 w-14 rounded bg-black/[0.06]" />
        </div>
        <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] divide-y divide-[#E5E5EA] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="skeleton-shimmer h-8 w-8 shrink-0 rounded-[8px] bg-[#007AFF]/18" />
              <div className="space-y-1.5">
                <div className="skeleton-shimmer h-4 w-32 rounded bg-black/[0.09]" />
                <div className="skeleton-shimmer h-3 w-40 rounded bg-black/[0.05]" />
              </div>
            </div>
            <div className="skeleton-shimmer h-5 w-14 rounded-full bg-[#007AFF]/12" />
          </div>
          {[0, 1].map((item) => (
            <div key={item} className="flex items-center gap-3 px-4 py-3">
              <div className="skeleton-shimmer h-13 w-13 shrink-0 rounded-[12px] bg-[#F2F2F7]" />
              <div className="flex-1 space-y-1.5">
                <div className="skeleton-shimmer h-4 w-36 rounded bg-black/[0.09]" />
                <div className="skeleton-shimmer h-3 w-20 rounded bg-black/[0.05]" />
              </div>
              <div className="skeleton-shimmer h-4 w-14 rounded bg-black/[0.08]" />
            </div>
          ))}
          <div className="px-4 py-3.5 space-y-2.5">
            <div className="flex justify-between">
              <div className="skeleton-shimmer h-3.5 w-20 rounded bg-black/[0.05]" />
              <div className="skeleton-shimmer h-3.5 w-16 rounded bg-black/[0.07]" />
            </div>
            <div className="flex justify-between">
              <div className="skeleton-shimmer h-3.5 w-24 rounded bg-black/[0.05]" />
              <div className="skeleton-shimmer h-3.5 w-12 rounded bg-[#34C759]/20" />
            </div>
            <div className="flex justify-between pt-3 border-t border-[#E5E5EA]">
              <div className="skeleton-shimmer h-4 w-28 rounded bg-black/[0.09]" />
              <div className="skeleton-shimmer h-5 w-20 rounded bg-[#007AFF]/20" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const CustomerOrdersListSkeleton: React.FC<{ count?: number; label?: string }> = ({
  count = 3,
  label = 'Loading your orders…',
}) => (
  <div role="status" aria-live="polite" aria-label={label} className="space-y-3">
    <span className="sr-only">{label}</span>
    {Array.from({ length: count }).map((_, index) => (
      <div
        key={index}
        className="rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center gap-2">
              <div className="skeleton-shimmer h-4 w-24 rounded bg-black/[0.09]" />
              <div className="skeleton-shimmer h-5 w-20 rounded-full bg-[#FF9500]/18" />
            </div>
            <div className="skeleton-shimmer h-3 w-40 max-w-full rounded bg-black/[0.05]" />
          </div>
          <div className="skeleton-shimmer h-4 w-16 shrink-0 rounded bg-black/[0.09]" />
        </div>
        <div className="flex items-center gap-3 border-t border-[#E5E5EA] pt-2.5">
          <div className="skeleton-shimmer h-11 w-11 shrink-0 rounded-xl bg-[#F2F2F7]" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="skeleton-shimmer h-3.5 w-44 max-w-full rounded bg-black/[0.08]" />
            <div className="skeleton-shimmer h-2.5 w-28 rounded bg-black/[0.05]" />
          </div>
          <div className="skeleton-shimmer h-8 w-20 shrink-0 rounded-xl bg-[#007AFF]/15" />
        </div>
      </div>
    ))}
  </div>
);

export const CustomerOrderDetailsSkeleton: React.FC<{ label?: string }> = ({
  label = 'Loading order details…',
}) => (
  <div
    data-testid="customer-order-details-skeleton"
    role="status"
    aria-live="polite"
    aria-label={label}
    className="space-y-3"
  >
    <span className="sr-only">{label}</span>

    <div className="rounded-2xl bg-white ring-1 ring-black/[0.05] p-4 space-y-2 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div className="flex items-center justify-between gap-2">
        <div className="space-y-1.5">
          <div className="skeleton-shimmer h-4 w-28 rounded bg-black/[0.09]" />
          <div className="skeleton-shimmer h-3 w-36 rounded bg-black/[0.05]" />
        </div>
        <div className="skeleton-shimmer h-6 w-24 rounded-full bg-[#34C759]/18" />
      </div>
      <div className="skeleton-shimmer h-3 w-48 max-w-full rounded bg-black/[0.06]" />
    </div>

    <div className="rounded-2xl bg-white ring-1 ring-black/[0.05] p-4 space-y-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div className="skeleton-shimmer h-3.5 w-28 rounded bg-black/[0.08]" />
      <div className="space-y-2.5">
        {[0, 1, 2].map((step) => (
          <div key={step} className="flex items-center gap-2.5">
            <div className="skeleton-shimmer h-5 w-5 shrink-0 rounded-full bg-[#007AFF]/20" />
            <div className="flex-1 flex items-center justify-between gap-2">
              <div className="skeleton-shimmer h-3 w-32 rounded bg-black/[0.07]" />
              <div className="skeleton-shimmer h-2.5 w-20 rounded bg-black/[0.05]" />
            </div>
          </div>
        ))}
      </div>
    </div>

    <div className="rounded-2xl bg-white ring-1 ring-black/[0.05] p-4 space-y-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div className="skeleton-shimmer h-3.5 w-24 rounded bg-black/[0.08]" />
      {[0, 1].map((item) => (
        <div key={item} className="flex items-center gap-3">
          <div className="skeleton-shimmer h-12 w-12 shrink-0 rounded-xl bg-[#F2F2F7]" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="skeleton-shimmer h-3.5 w-40 max-w-full rounded bg-black/[0.08]" />
            <div className="skeleton-shimmer h-2.5 w-24 rounded bg-black/[0.05]" />
          </div>
          <div className="skeleton-shimmer h-4 w-14 shrink-0 rounded bg-black/[0.08]" />
        </div>
      ))}
    </div>

    <div className="rounded-2xl bg-white ring-1 ring-black/[0.05] p-4 space-y-2 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div className="flex justify-between">
        <div className="skeleton-shimmer h-3 w-20 rounded bg-black/[0.06]" />
        <div className="skeleton-shimmer h-3 w-14 rounded bg-black/[0.07]" />
      </div>
      <div className="flex justify-between pt-2 border-t border-[#E5E5EA]">
        <div className="skeleton-shimmer h-4 w-24 rounded bg-black/[0.09]" />
        <div className="skeleton-shimmer h-4 w-16 rounded bg-[#007AFF]/20" />
      </div>
    </div>
  </div>
);

export const ProductReviewsSkeleton: React.FC<{ count?: number; label?: string }> = ({
  count = 3,
  label = 'Loading reviews…',
}) => (
  <div role="status" aria-live="polite" aria-label={label} className="space-y-2.5 py-2">
    <span className="sr-only">{label}</span>
    {Array.from({ length: count }).map((_, index) => (
      <div
        key={index}
        className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="skeleton-shimmer h-8 w-8 shrink-0 rounded-full bg-[#F2F2F7]" />
            <div className="space-y-1.5">
              <div className="skeleton-shimmer h-3.5 w-28 rounded bg-black/[0.08]" />
              <div className="skeleton-shimmer h-2.5 w-20 rounded bg-black/[0.05]" />
            </div>
          </div>
          <div className="skeleton-shimmer h-3.5 w-16 rounded bg-[#FF9500]/20" />
        </div>
        <div className="space-y-1.5 pt-0.5">
          <div className="skeleton-shimmer h-3 w-full rounded bg-black/[0.06]" />
          <div className="skeleton-shimmer h-3 w-4/5 rounded bg-black/[0.05]" />
        </div>
      </div>
    ))}
  </div>
);

export const ProductGridSkeleton: React.FC<{
  count?: number;
  label?: string;
  layoutMode?: 'grid' | 'list';
}> = ({
  count = 4,
  label = 'Loading products…',
  layoutMode = 'grid',
}) => {
  if (layoutMode === 'list') {
    return (
      <div
        aria-hidden="true"
        data-testid="product-catalog-skeleton"
        className="grid grid-cols-1 gap-2.5 lg:grid-cols-2"
      >
        <span className="sr-only">{label}</span>
        {Array.from({ length: count }).map((_, index) => (
          <div
            key={index}
            style={{ animationDelay: `${index * 80}ms` }}
            className="skeleton-pulse flex items-center justify-between gap-3 overflow-hidden rounded-2xl bg-white p-3 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
          >
            <div className="skeleton-shimmer h-16 w-16 shrink-0 rounded-xl bg-[#F2F2F7] sm:h-[72px] sm:w-[72px]" />
            <div className="flex-1 min-w-0 space-y-1.5 pr-1">
              <div className="skeleton-shimmer h-3.5 w-3/4 rounded bg-black/[0.09]" />
              <div className="skeleton-shimmer h-2.5 w-16 rounded bg-[#34C759]/20" />
              <div className="skeleton-shimmer h-2.5 w-1/2 rounded bg-black/[0.05]" />
              <div className="skeleton-shimmer h-3.5 w-14 rounded bg-black/[0.09]" />
            </div>
            <div className="flex flex-col items-center justify-between self-stretch py-0.5">
              <div className="skeleton-shimmer h-7 w-7 rounded-full bg-[#F2F2F7]" />
              <div className="skeleton-shimmer h-9 w-9 rounded-xl bg-[#007AFF]/20" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      data-testid="product-catalog-skeleton"
      className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
    >
      <span className="sr-only">{label}</span>
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          style={{ animationDelay: `${index * 80}ms` }}
          className="skeleton-pulse flex flex-col justify-between overflow-hidden rounded-2xl bg-white p-2.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
        >
          <div>
            <div className="skeleton-shimmer aspect-square w-full rounded-xl bg-[#F2F2F7] mb-2.5" />
            <div className="space-y-1.5">
              <div className="skeleton-shimmer h-3.5 w-full rounded bg-black/[0.09]" />
              <div className="skeleton-shimmer h-3 w-2/3 rounded bg-black/[0.06]" />
              <div className="skeleton-shimmer h-2.5 w-14 rounded bg-[#34C759]/20" />
            </div>
          </div>
          <div className="mt-2.5 flex items-center justify-between border-t border-[#E5E5EA] pt-2">
            <div className="space-y-1">
              <div className="skeleton-shimmer h-4 w-12 rounded bg-black/[0.09]" />
              <div className="skeleton-shimmer h-2.5 w-16 rounded bg-black/[0.05]" />
            </div>
            <div className="skeleton-shimmer h-9 w-9 rounded-xl bg-[#007AFF]/20" />
          </div>
        </div>
      ))}
    </div>
  );
};

export const AdminBannerGridSkeleton: React.FC<{ count?: number; label?: string }> = ({
  count = 3,
  label = 'Loading banners…',
}) => (
  <div
    role="status"
    aria-live="polite"
    aria-label={label}
    className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
  >
    <span className="sr-only">{label}</span>
    {Array.from({ length: count }).map((_, index) => (
      <div
        key={index}
        className="overflow-hidden rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-2.5"
      >
        <div className="skeleton-shimmer aspect-[16/7] w-full rounded-xl bg-[#F2F2F7]" />
        <div className="flex items-center justify-between gap-2">
          <div className="skeleton-shimmer h-4 w-32 rounded bg-black/[0.09]" />
          <div className="skeleton-shimmer h-5 w-14 rounded-full bg-[#34C759]/18" />
        </div>
        <div className="flex items-center gap-2 pt-1">
          <div className="skeleton-shimmer h-8 flex-1 rounded-xl bg-[#F2F2F7]" />
          <div className="skeleton-shimmer h-8 w-16 rounded-xl bg-[#007AFF]/15" />
        </div>
      </div>
    ))}
  </div>
);

/**
 * Full-page light Apple iOS shimmer skeleton for the Admin workspace route.
 */
export const AdminWorkspaceSkeleton: React.FC = () => (
  <div
    data-testid="admin-workspace-skeleton"
    aria-busy="true"
    aria-label="Loading admin workspace"
    className="min-h-screen w-full bg-[#F2F2F7] text-[#1C1C1E] font-sans antialiased flex"
  >
    <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-black/[0.08] bg-[#F2F2F7]/90 p-4 space-y-4">
      <div className="flex items-center gap-2.5 px-1">
        <div className="skeleton-shimmer h-9 w-9 rounded-[10px] bg-[#007AFF]/20" />
        <div className="space-y-1.5 flex-1">
          <div className="skeleton-shimmer h-3.5 w-28 rounded bg-black/[0.09]" />
          <div className="skeleton-shimmer h-2.5 w-20 rounded bg-black/[0.05]" />
        </div>
      </div>
      <div className="rounded-2xl bg-white p-2 ring-1 ring-black/[0.05] space-y-2">
        {[0, 1, 2, 3, 4, 5].map((item) => (
          <div key={item} className="flex items-center gap-2.5 px-2 py-1.5">
            <div className="skeleton-shimmer h-7 w-7 rounded-[7px] bg-[#007AFF]/15" />
            <div className="skeleton-shimmer h-3.5 flex-1 rounded bg-black/[0.07]" />
          </div>
        ))}
      </div>
    </aside>

    <div className="flex-1 min-w-0">
      <div className="sticky top-0 z-10 border-b border-black/[0.08] bg-[#F2F2F7]/85 px-4 py-3 backdrop-blur-xl">
        <div className="flex items-center justify-between gap-3">
          <div className="skeleton-shimmer h-6 w-36 rounded-lg bg-black/[0.09]" />
          <div className="skeleton-shimmer h-9 w-48 max-w-[45%] rounded-xl bg-white ring-1 ring-black/[0.05]" />
        </div>
      </div>
      <div className="p-4 sm:p-6 space-y-5 max-w-6xl mx-auto">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((card) => (
            <div
              key={card}
              className="rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-2.5"
            >
              <div className="skeleton-shimmer h-8 w-8 rounded-[8px] bg-[#007AFF]/18" />
              <div className="skeleton-shimmer h-6 w-20 rounded bg-black/[0.1]" />
              <div className="skeleton-shimmer h-3 w-28 rounded bg-black/[0.05]" />
            </div>
          ))}
        </div>
        <div className="rounded-2xl bg-white ring-1 ring-black/[0.05] divide-y divide-[#E5E5EA] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-1">
                <div className="skeleton-shimmer h-9 w-9 rounded-[9px] bg-[#F2F2F7]" />
                <div className="space-y-1.5 flex-1">
                  <div className="skeleton-shimmer h-3.5 w-44 rounded bg-black/[0.08]" />
                  <div className="skeleton-shimmer h-3 w-32 rounded bg-black/[0.05]" />
                </div>
              </div>
              <div className="skeleton-shimmer h-6 w-20 rounded-full bg-[#34C759]/18" />
            </div>
          ))}
        </div>
      </div>
    </div>
  </div>
);
