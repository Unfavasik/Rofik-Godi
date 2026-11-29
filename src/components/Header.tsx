import React, { useEffect, useState } from 'react';
import { ShoppingBag, Search, X, Bell, Mic, MapPin } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { UserProfile } from '../types';
import { Avatar } from './ui/components-primitives-avatar';
import type { PreferredLanguage } from '../lib/customerPreferences';
import { useVoiceSearch } from '../hooks/useVoiceSearch';
import { saveRecentSearchTerm } from '../lib/voiceSearch';
import { VoiceSearchBanner } from './VoiceSearchBanner';
import { VoiceSearchHint } from './VoiceSearchHint';
import { CartBadge } from './CartBadge';
import { useCartLandingStage } from '../hooks/useCartLandingStage';

interface HeaderProps {
  cartCount: number;
  notificationCount?: number;
  wishlistCount?: number;
  onOpenCart: () => void;
  onOpenWishlist?: () => void;
  onOpenStoreInfo?: () => void;
  onOpenAccount?: () => void;
  onOpenSearch?: () => void;
  onOpenNotifications?: () => void;
  currentUser?: UserProfile;
  searchQuery?: string;
  setSearchQuery?: (q: string) => void;
  searchPromptTerms?: string[];
  language?: PreferredLanguage;
  isMobileFrameMode?: boolean;
  setIsMobileFrameMode?: (val: boolean) => void;
  hideSearchInput?: boolean;
}

const DEFAULT_PROMPT_TERMS = [
  'Bike Seat Cover',
  'Scooty Seat Cover',
  'Toto Seat Cover',
  'Gel Seat Cushion',
];

export const Header: React.FC<HeaderProps> = ({
  cartCount,
  notificationCount = 0,
  onOpenCart,
  onOpenStoreInfo,
  onOpenAccount,
  onOpenSearch,
  onOpenNotifications,
  currentUser,
  searchQuery = '',
  setSearchQuery,
  searchPromptTerms = DEFAULT_PROMPT_TERMS,
  language = 'en',
  hideSearchInput = false,
}) => {
  const promptTerms = searchPromptTerms.length > 0 ? searchPromptTerms : DEFAULT_PROMPT_TERMS;
  const [promptIndex, setPromptIndex] = useState(0);
  const [isReducedMotion, setIsReducedMotion] = useState(false);
  const { stagePulse: cartStagePulse, isStaged: isCartStaged } = useCartLandingStage();

  const voiceSearch = useVoiceSearch({
    language,
    onResult: (transcript) => {
      saveRecentSearchTerm(transcript);
      setSearchQuery?.(transcript);
      onOpenSearch?.();
    },
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setIsReducedMotion(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  useEffect(() => {
    if (promptTerms.length <= 1 || searchQuery.trim() || isReducedMotion) return;
    const timer = window.setInterval(() => {
      setPromptIndex((prev) => (prev + 1) % promptTerms.length);
    }, 2600);
    return () => window.clearInterval(timer);
  }, [promptTerms.length, searchQuery, isReducedMotion]);

  const activePrompt = promptTerms[promptIndex % promptTerms.length] ?? DEFAULT_PROMPT_TERMS[0]!;
  const hasSearchQuery = searchQuery.trim().length > 0;
  const voiceHintId = 'home-voice-search-hint';
  const showVoiceHint = !voiceSearch.isListening && !voiceSearch.error && !voiceSearch.isHintDismissed;

  return (
    <header className="ios-glass-bar sticky top-0 z-40 isolate w-full pt-[env(safe-area-inset-top)] transition-all">
      <div className="px-3.5 sm:px-5 pt-2.5 pb-2 flex items-center justify-between gap-2">
        {/* Left: User Avatar & Brand / Greeting */}
        <button
          type="button"
          onClick={onOpenAccount}
          aria-label={`Open account profile for ${currentUser?.name || 'Rider'}`}
          className="flex min-h-10 min-w-0 max-w-[calc(100%-8.5rem)] items-center gap-2.5 cursor-pointer group select-none text-left"
        >
          <div className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white bg-white/95 text-[#1C1C1E] ring-1 ring-black/[0.06] shadow-[0_2px_8px_rgba(15,23,42,0.08)] transition-all group-hover:ring-[#007AFF]/45">
            {currentUser?.avatar ? (
              <img
                src={currentUser.avatar}
                alt={`${currentUser.name || 'Rider'} profile photo`}
                className="h-full w-full object-cover"
              />
            ) : (
              <Avatar
                blinking
                size="sm"
                shape="circle"
                seed={currentUser?.id || currentUser?.email || currentUser?.name || 'guest-header'}
                className="!size-full"
              />
            )}
          </div>
          <div className="min-w-0 flex flex-col">
            <span className="text-[12px] font-medium uppercase tracking-[0.04em] leading-none text-[#6B7280]">
              Rofik Godi Centre
            </span>
            <h1 className="mt-0.5 truncate text-[16px] sm:text-[17px] font-semibold tracking-[-0.01em] leading-tight text-[#1C1C1E] transition-colors group-hover:text-[#007AFF]">
              {currentUser?.isGuest ? 'Guest Rider' : currentUser?.name?.trim() || 'Rider'}
            </h1>
          </div>
        </button>

        {/* Right: Store Location, Notifications & Cart */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {onOpenStoreInfo && (
            <button
              type="button"
              onClick={onOpenStoreInfo}
              aria-label="Store Location"
              title="Store Location"
              className="ios-glass-pill btn-squash-stretch relative flex h-10 w-10 sm:w-auto sm:px-3 items-center justify-center gap-1.5 rounded-full text-[#1C1C1E] transition-colors hover:text-[#007AFF] cursor-pointer"
            >
              <MapPin className="h-[17px] w-[17px] text-[#FF3B30]" strokeWidth={2} aria-hidden="true" />
              <span className="hidden sm:inline text-[14px] font-medium tracking-normal">Store Map</span>
            </button>
          )}

          <div className="relative">
            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label="Notifications"
              className="ios-glass-pill btn-squash-stretch relative flex h-10 w-10 items-center justify-center rounded-full text-[#1C1C1E] transition-colors hover:text-[#007AFF] cursor-pointer"
              title="Notifications"
            >
              <Bell className="h-[18px] w-[18px]" strokeWidth={2} />
              {notificationCount > 0 && (
                <span
                  aria-label={`${notificationCount} unread notifications`}
                  className="absolute -top-0.5 -right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[#FF3B30] px-1 text-[10px] font-semibold text-white ring-2 ring-white tabular-nums shadow-xs"
                >
                  {notificationCount > 9 ? '9+' : notificationCount}
                </span>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenCart}
            aria-label="Cart"
            data-cart-target="true"
            data-cart-staged={isCartStaged ? 'true' : 'false'}
            className={`ios-glass-pill btn-squash-stretch relative flex h-10 w-10 items-center justify-center rounded-full text-[#1C1C1E] transition-colors hover:text-[#007AFF] cursor-pointer ${
              isCartStaged
                ? 'ring-2 ring-[#007AFF]/70 bg-white shadow-[0_0_24px_rgba(0,122,255,0.28)]'
                : ''
            }`}
            title="Shopping Cart"
          >
            {isCartStaged && !isReducedMotion && (
              <span
                key={`header-cart-stage-${cartStagePulse}`}
                aria-hidden="true"
                className="staging-focus-spotlight pointer-events-none absolute -inset-1.5 rounded-full border-2 border-[#007AFF]/70 bg-[#007AFF]/15"
              />
            )}
            <span
              key={`header-cart-catch-${cartStagePulse}`}
              className={cartStagePulse > 0 && isCartStaged ? 'cart-target-catch inline-flex' : 'inline-flex'}
            >
              <ShoppingBag className="h-[18px] w-[18px]" strokeWidth={2} />
            </span>
            <CartBadge
              count={cartCount}
              className="absolute -top-0.5 -right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[#FF3B30] px-1 text-[10px] font-semibold text-white ring-2 ring-white tabular-nums shadow-xs"
            />
          </button>
        </div>
      </div>

      {/* Integrated Sticky Search Bar */}
      {setSearchQuery && !hideSearchInput && (
        <div className="px-3.5 sm:px-5 pb-2.5">
          <div className="relative flex min-w-0 items-center">
            <button
              type="button"
              onClick={() => onOpenSearch?.()}
              aria-label={
                hasSearchQuery
                  ? `Search products, current query ${searchQuery}`
                  : `Search products, try ${activePrompt}`
              }
              className={`min-h-10 w-full bg-white hover:bg-[#FAFAFC] ring-1 ring-black/[0.06] focus-visible:ring-2 focus-visible:ring-[#007AFF]/45 rounded-xl pl-3.5 ${
                hasSearchQuery ? 'pr-20' : 'pr-11'
              } py-2 flex items-center gap-2.5 text-left transition-all shadow-[0_1px_2px_rgba(0,0,0,0.03)] cursor-pointer focus-visible:outline-hidden`}
            >
              <Search className="w-4 h-4 text-[#6B7280] shrink-0" />
              {hasSearchQuery ? (
                <span className="min-w-0 flex-1 truncate text-[14px] sm:text-[15px] font-medium leading-[1.45] text-[#1C1C1E]">
                  {searchQuery}
                </span>
              ) : (
                <div className="min-w-0 flex-1 flex items-center gap-1.5 text-[14px] sm:text-[15px] leading-[1.45]">
                  <span className="text-[#6B7280] font-normal shrink-0">Search</span>
                  <div
                    aria-live="off"
                    className="relative h-5 min-w-0 flex-1 overflow-hidden"
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={activePrompt}
                        initial={isReducedMotion ? { opacity: 1 } : { y: 12, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={isReducedMotion ? { opacity: 0 } : { y: -12, opacity: 0 }}
                        transition={{ duration: isReducedMotion ? 0.01 : 0.24, ease: [0.16, 1, 0.3, 1] }}
                        className="block truncate font-medium text-[#1C1C1E]"
                      >
                        &ldquo;{activePrompt}&rdquo;
                      </motion.span>
                    </AnimatePresence>
                  </div>
                </div>
              )}
            </button>

            {hasSearchQuery && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSearchQuery('');
                }}
                aria-label="Clear search"
                title="Clear search"
                className="absolute right-10 flex h-8 w-8 items-center justify-center text-[#8E8E93] hover:text-[#1C1C1E] rounded-full hover:bg-black/[0.05] transition-all cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                voiceSearch.toggleListening();
              }}
              aria-label={voiceSearch.isListening ? 'Stop voice search' : 'Start voice search'}
              aria-pressed={voiceSearch.isListening}
              aria-describedby={showVoiceHint ? voiceHintId : undefined}
              title={
                voiceSearch.isListening
                  ? 'Stop voice search'
                  : voiceSearch.isSupported
                    ? 'Search by voice'
                    : 'Voice search unavailable in this browser'
              }
              className={`absolute right-1.5 flex h-8 w-8 items-center justify-center rounded-full transition-all cursor-pointer ${
                voiceSearch.isListening
                  ? 'voice-mic-pulse bg-[#FF3B30] text-white shadow-xs'
                  : 'text-[#636366] hover:text-[#007AFF] hover:bg-[#007AFF]/10'
              }`}
            >
              <Mic className="w-4 h-4" />
            </button>
          </div>

          <VoiceSearchHint
            id={voiceHintId}
            visible={showVoiceHint}
            onDismiss={voiceSearch.dismissHint}
            tone="light"
          />

          <VoiceSearchBanner
            isListening={voiceSearch.isListening}
            interimTranscript={voiceSearch.interimTranscript}
            error={voiceSearch.error}
            onStop={voiceSearch.stopListening}
            onDismissError={voiceSearch.clearError}
          />
        </div>
      )}
    </header>
  );
};
