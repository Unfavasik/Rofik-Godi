import React, { useState } from 'react';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  MessageCircle,
  Phone,
  Ticket,
} from 'lucide-react';
import { CustomerSupportRequestForm } from './CustomerSupportRequestForm';
import { WORKSHOP_INFO } from '../data/products';

export function ContactSupportView({
  currentUserId,
  isAuthenticated,
  initialOrderId,
  onBack,
  onOpenLogin,
  onOpenSupportRequest,
  onOpenSupportRequests,
}: {
  currentUserId: string;
  isAuthenticated: boolean;
  initialOrderId?: string | null;
  onBack: () => void;
  onOpenLogin?: () => void;
  onOpenSupportRequest?: (requestId: string) => void;
  onOpenSupportRequests?: () => void;
}) {
  const [isComposerFocused, setIsComposerFocused] = useState(false);

  return (
    <main className="min-h-dvh w-full max-w-full overflow-x-hidden bg-[#F2F2F7] font-sans text-[#1C1C1E] antialiased">
      {/* Clean Apple iOS Frosted Navigation Bar */}
      <header className="sticky top-0 z-20 border-b border-black/[0.08] bg-[#F2F2F7]/85 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur-xl">
        <div className="mx-auto grid min-h-[48px] w-full max-w-4xl grid-cols-[1fr_auto_1fr] items-center px-2.5 pb-2 sm:px-4">
          <div className="flex items-center justify-start">
            <button
              type="button"
              onClick={onBack}
              aria-label="Close"
              className="btn-squash-stretch inline-flex min-h-11 items-center gap-0.5 rounded-full px-1.5 text-[15px] font-medium tracking-normal text-[#007AFF] transition-opacity hover:opacity-75 active:opacity-50"
            >
              <ChevronLeft className="h-6 w-6 -ml-1 stroke-[2.25]" />
              <span>Back</span>
            </button>
          </div>

          <span className="truncate px-2 text-center text-[17px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
            Support
          </span>

          <div className="flex items-center justify-end">
            {onOpenSupportRequests && (
              <button
                type="button"
                onClick={onOpenSupportRequests}
                className="btn-squash-stretch inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-[15px] font-medium tracking-normal text-[#007AFF] transition-opacity hover:opacity-75 active:opacity-50 whitespace-nowrap"
              >
                <span className="hidden sm:inline">My requests</span>
                <span className="sm:hidden">Tickets</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-4xl px-4 pb-[max(2.25rem,env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:pt-5">
        {/* iOS Large Title Block */}
        <section className="mb-5">
          <h1 className="text-[28px] font-bold tracking-[-0.02em] text-[#111827] leading-[1.15] sm:text-[30px]">
            Contact Workshop Team
          </h1>
          <p className="mt-1.5 max-w-2xl text-[15px] font-normal leading-[1.45] text-[#3C3C43]">
            Questions about your order, pickup timing, seat cover fitment, or custom installation? Message our workshop team or reach us directly.
          </p>
          <p className="mt-2 inline-flex items-center gap-2 text-[13px] font-medium tracking-[0.04em] text-[#6B7280]">
            <span className="h-2 w-2 shrink-0 rounded-full bg-[#34C759]" aria-hidden="true" />
            <span>{WORKSHOP_INFO.workingHours}</span>
          </p>
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.9fr)] lg:items-start">
          {/* Primary Column: iOS Inset-Grouped Message Composer + Ticket Row */}
          <div className="min-w-0 space-y-5">
            <div>
              <h2 className="mb-2 px-4 text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                Send a message
              </h2>
              <CustomerSupportRequestForm
                isAuthenticated={isAuthenticated}
                expectedUserId={currentUserId}
                initialRelatedOrderId={initialOrderId}
                onOpenLogin={onOpenLogin}
                onOpenSupportRequest={onOpenSupportRequest}
                onComposerFocusChange={setIsComposerFocused}
                compact
              />
            </div>

            {onOpenSupportRequests && (
              <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <button
                  type="button"
                  onClick={onOpenSupportRequests}
                  className="btn-squash-stretch flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#F2F2F7]/60 active:bg-[#E5E5EA]/70"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#5856D6]">
                      <Ticket className="h-[18px] w-[18px] stroke-[2]" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
                        View my support requests
                      </span>
                      <span className="block truncate text-[14px] font-normal leading-[1.45] text-[#6B7280]">
                        Track replies and ticket updates
                      </span>
                    </span>
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-[#C7C7CC]" />
                </button>
              </div>
            )}
          </div>

          {/* Secondary Column: iOS Inset-Grouped Direct Channels & Workshop Info */}
          <aside
            className={`min-w-0 space-y-5 transition-opacity duration-200 ${
              isComposerFocused ? 'lg:opacity-80' : 'opacity-100'
            }`}
          >
            <section>
              <h3 className="mb-2 px-4 text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                Direct workshop channels
              </h3>
              <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] divide-y divide-[#E5E5EA]">
                <a
                  href={`tel:${WORKSHOP_INFO.phone.replace(/\s/g, '')}`}
                  className="group flex min-h-[58px] items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[#F2F2F7]/60 active:bg-[#E5E5EA]/70"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#007AFF]">
                      <Phone className="h-[18px] w-[18px] stroke-[2]" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] tabular-nums">
                        Call {WORKSHOP_INFO.phone}
                      </span>
                      <span className="block text-[14px] font-normal leading-[1.45] text-[#6B7280]">Primary workshop desk</span>
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-[14px] font-medium tracking-normal text-[#007AFF]">
                    <span>Call</span>
                    <ChevronRight className="h-4.5 w-4.5 text-[#C7C7CC]" />
                  </span>
                </a>

                <a
                  href={`tel:${WORKSHOP_INFO.phoneAlt.replace(/\s/g, '')}`}
                  className="group flex min-h-[58px] items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[#F2F2F7]/60 active:bg-[#E5E5EA]/70"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#007AFF]">
                      <Phone className="h-[18px] w-[18px] stroke-[2]" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] tabular-nums">
                        Call {WORKSHOP_INFO.phoneAlt}
                      </span>
                      <span className="block text-[14px] font-normal leading-[1.45] text-[#6B7280]">Alternate support line</span>
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-[14px] font-medium tracking-normal text-[#007AFF]">
                    <span>Call</span>
                    <ChevronRight className="h-4.5 w-4.5 text-[#C7C7CC]" />
                  </span>
                </a>

                <a
                  href={`https://wa.me/${WORKSHOP_INFO.whatsapp.replace(/\D/g, '')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="group flex min-h-[58px] items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[#F2F2F7]/60 active:bg-[#E5E5EA]/70"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#34C759]">
                      <MessageCircle className="h-[18px] w-[18px] stroke-[2]" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
                        WhatsApp Direct Support
                      </span>
                      <span className="block text-[14px] font-normal leading-[1.45] text-[#6B7280]">Quick photos &amp; voice notes</span>
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-[14px] font-medium tracking-normal text-[#248A3D]">
                    <span>Chat</span>
                    <ChevronRight className="h-4.5 w-4.5 text-[#C7C7CC]" />
                  </span>
                </a>
              </div>
              <p className="mt-2 px-4 text-[14px] font-normal leading-[1.45] text-[#6B7280]">
                Reach Rofik Godi Centre immediately by phone or WhatsApp during workshop hours.
              </p>
            </section>

            <section>
              <h3 className="mb-2 px-4 text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                Workshop details
              </h3>
              <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] divide-y divide-[#E5E5EA]">
                <div className="flex items-start gap-3 px-4 py-3.5">
                  <span className="ios-icon-tile mt-0.5 h-8 w-8 rounded-[8px] bg-[#FF9500]">
                    <Clock className="h-[18px] w-[18px] stroke-[2]" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">Workshop Hours</p>
                    <p className="mt-0.5 break-words text-[14px] font-normal leading-[1.45] text-[#3C3C43]">
                      {WORKSHOP_INFO.workingHours}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3 px-4 py-3.5">
                  <span className="ios-icon-tile mt-0.5 h-8 w-8 rounded-[8px] bg-[#FF3B30]">
                    <MapPin className="h-[18px] w-[18px] stroke-[2]" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">{WORKSHOP_INFO.name}</p>
                    <p className="mt-0.5 break-words text-[14px] font-normal leading-[1.45] text-[#3C3C43]">
                      {WORKSHOP_INFO.address}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            <div className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 text-[14px] font-normal leading-[1.45] text-[#3C3C43] ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#007AFF]">
                <Bell className="h-[18px] w-[18px] stroke-[2]" />
              </span>
              <span>You’ll get a notification when we reply.</span>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
