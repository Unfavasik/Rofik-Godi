import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  getBannerFontClass,
  getBannerTitleSizeClass,
  isBannerCurrentlyActive,
  loadActiveStorefrontBanners,
  STOREFRONT_BANNERS_CHANGED_EVENT,
  type StorefrontBanner,
} from '../lib/supabaseBanners';
import { isSupabaseConfigured } from '../lib/supabase';
import { VIGNETTE_FADE_STAGE_CLASS } from './VignetteBarBackdrop';
import { subscribePullToRefresh } from '../lib/pullToRefresh';

interface HeroBannerProps {
  onExploreClick: () => void;
  onBannerClick: (url: string) => void;
  initialBanners?: StorefrontBanner[];
  onVisibilityChange?: (visible: boolean) => void;
}

const SLIDE_DURATION_MS = 6000;
let cachedStorefrontBanners: StorefrontBanner[] | null = null;

function formatPromoEndLabel(endsAt?: string): string | null {
  if (!endsAt) return null;
  const parsed = new Date(endsAt);
  if (Number.isNaN(parsed.getTime())) return null;
  const diffMs = parsed.getTime() - Date.now();
  if (diffMs <= 0) return null;
  const diffHours = Math.floor(diffMs / 3_600_000);
  if (diffHours < 24) {
    return diffHours <= 1 ? 'Ends in 1h' : `Ends in ${diffHours}h`;
  }
  const diffDays = Math.ceil(diffHours / 24);
  if (diffDays <= 7) {
    return `Ends in ${diffDays}d`;
  }
  return `Until ${parsed.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({
  onExploreClick,
  onBannerClick,
  initialBanners,
  onVisibilityChange,
}) => {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [slides, setSlides] = useState<StorefrontBanner[]>(
    () => initialBanners ?? cachedStorefrontBanners ?? [],
  );
  const [bannersLoaded, setBannersLoaded] = useState(
    () => initialBanners !== undefined || cachedStorefrontBanners !== null || !isSupabaseConfigured,
  );
  const [imageFailed, setImageFailed] = useState(false);
  const [loadedImageUrls, setLoadedImageUrls] = useState<Record<string, boolean>>({});
  const [imageAspectRatios, setImageAspectRatios] = useState<Record<string, number>>({});
  const [isPaused, setIsPaused] = useState(false);
  const [scheduleNow, setScheduleNow] = useState(() => new Date());
  const touchStartX = useRef<number | null>(null);
  const touchDeltaX = useRef<number>(0);

  const markImageLoaded = useCallback((url?: string, naturalWidth?: number, naturalHeight?: number) => {
    if (!url) return;
    setLoadedImageUrls((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
    if (naturalWidth && naturalHeight && naturalHeight > 0) {
      const ratio = naturalWidth / naturalHeight;
      setImageAspectRatios((prev) => (prev[url] === ratio ? prev : { ...prev, [url]: ratio }));
    }
  }, []);

  useEffect(() => {
    if (initialBanners !== undefined) return;
    let active = true;
    const refreshBanners = (forceClear = false) => {
      if (forceClear) {
        cachedStorefrontBanners = null;
        setScheduleNow(new Date());
      }
      return loadActiveStorefrontBanners().then(({ data }) => {
        if (active) {
          cachedStorefrontBanners = data;
          setSlides(data);
          setBannersLoaded(true);
        }
      });
    };
    void refreshBanners();
    const onBannersChanged = () => {
      void refreshBanners(true);
    };
    if (typeof window !== 'undefined') {
      window.addEventListener(STOREFRONT_BANNERS_CHANGED_EVENT, onBannersChanged);
    }
    const unsubscribePtr = subscribePullToRefresh(() => refreshBanners(true));
    const poll = setInterval(() => {
      setScheduleNow(new Date());
      void refreshBanners();
    }, 60_000);
    return () => {
      active = false;
      clearInterval(poll);
      unsubscribePtr();
      if (typeof window !== 'undefined') {
        window.removeEventListener(STOREFRONT_BANNERS_CHANGED_EVENT, onBannersChanged);
      }
    };
  }, [initialBanners]);

  const activeSlides = useMemo(
    () => slides.filter((item) => isBannerCurrentlyActive(item, scheduleNow)),
    [slides, scheduleNow],
  );
  const currentIndex = activeSlides.length > 0 ? currentSlide % activeSlides.length : 0;
  const slide = activeSlides[currentIndex];

  const goToNext = useCallback(() => {
    if (activeSlides.length === 0) return;
    setCurrentSlide((prev) => (prev + 1) % activeSlides.length);
  }, [activeSlides.length]);

  const goToPrev = useCallback(() => {
    if (activeSlides.length === 0) return;
    setCurrentSlide((prev) => (prev - 1 + activeSlides.length) % activeSlides.length);
  }, [activeSlides.length]);

  // Auto-advance with pause-on-hover/touch support.
  useEffect(() => {
    if (activeSlides.length <= 1 || isPaused) return;
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % activeSlides.length);
    }, SLIDE_DURATION_MS);
    return () => clearInterval(timer);
  }, [activeSlides.length, currentIndex, isPaused]);

  // Preload neighbouring slides so transitions never pop in blank.
  useEffect(() => {
    if (activeSlides.length <= 1) return;
    for (const offset of [1, activeSlides.length - 1]) {
      const neighbour = activeSlides[(currentIndex + offset) % activeSlides.length];
      if (neighbour?.imageUrl) {
        const img = new Image();
        const url = neighbour.imageUrl;
        img.onload = () => markImageLoaded(url, img.naturalWidth, img.naturalHeight);
        img.src = url;
      }
    }
  }, [currentIndex, activeSlides, markImageLoaded]);

  // Reset broken image state when the active slide image changes.
  useEffect(() => {
    setImageFailed(false);
  }, [slide?.imageUrl]);

  const handleTouchStart = (event: React.TouchEvent) => {
    touchStartX.current = event.touches[0]?.clientX ?? null;
    touchDeltaX.current = 0;
    setIsPaused(true);
  };

  const handleTouchEnd = (event: React.TouchEvent) => {
    const start = touchStartX.current;
    touchStartX.current = null;
    setIsPaused(false);
    if (start === null || activeSlides.length <= 1) return;
    const delta = (event.changedTouches[0]?.clientX ?? start) - start;
    touchDeltaX.current = delta;
    if (Math.abs(delta) < 42) return;
    if (delta < 0) goToNext();
    else goToPrev();
  };

  const handleActivateSlideLink = () => {
    if (!slide) return;
    if (Math.abs(touchDeltaX.current) >= 42) {
      touchDeltaX.current = 0;
      return;
    }
    if (slide.linkUrl.trim()) {
      onBannerClick(slide.linkUrl.trim());
    } else {
      onExploreClick();
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (activeSlides.length <= 1) return;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      goToNext();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goToPrev();
    }
  };

  const isVisible = bannersLoaded && Boolean(slide);

  useEffect(() => {
    onVisibilityChange?.(isVisible);
  }, [isVisible, onVisibilityChange]);

  // Do not show a placeholder or fallback banner until/unless admin has configured an active banner.
  if (!isVisible || !slide) {
    return null;
  }

  const hasImage = !imageFailed && Boolean(slide.imageUrl);
  const isImageLoading = hasImage && !loadedImageUrls[slide.imageUrl];
  const imageAspect = slide.imageUrl ? imageAspectRatios[slide.imageUrl] : undefined;
  // Wide landscape banners (>= 1.68) fill edge-to-edge; portrait/square/product photos (< 1.68) use object-contain so 100% of the product is visible without cropping.
  const isWideBannerImage = imageAspect !== undefined && imageAspect >= 1.68;
  const hasTitle = Boolean(slide.title.trim());
  const hasSubtitle = Boolean(slide.subtitle.trim());
  const hasCopy = hasTitle || hasSubtitle;
  const promoEndLabel = formatPromoEndLabel(slide.endsAt);
  const titleFontClass = getBannerFontClass(slide.fontStyle);
  const titleSizeClass = getBannerTitleSizeClass(slide.title, 'hero');

  return (
    <section
      className={`relative -mt-px mb-2 px-3.5 pt-3.5 pb-6 sm:px-5 sm:pt-4 sm:pb-7 ${VIGNETTE_FADE_STAGE_CLASS}`}
      data-purpose="promotional-banner"
      aria-roledescription="carousel"
      aria-label="Featured promotions"
    >
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onKeyDown={handleKeyDown}
        tabIndex={0}
        role="group"
        aria-roledescription="slide"
        aria-busy={isImageLoading}
        aria-label={`Slide ${currentIndex + 1} of ${activeSlides.length}${hasTitle ? `: ${slide.title}` : ''}`}
        className="group relative focus:outline-none"
      >
        {/* Clean Apple iOS Hero Card */}
        <div className="classic-glass relative overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.06] shadow-[0_2px_10px_rgba(0,0,0,0.04)] transition-shadow duration-300 hover:shadow-[0_6px_18px_rgba(0,0,0,0.07)]">
          {/* Top Stage: Crisp Uncropped Image Showcase */}
          <div className="relative aspect-[16/8] max-h-[240px] w-full overflow-hidden bg-[#F2F2F7] sm:aspect-[16/5.5]">
            {/* Shimmer Skeleton Backdrop while the active banner image is downloading */}
            {isImageLoading && (
              <div
                aria-hidden="true"
                data-testid="hero-banner-image-shimmer"
                className="skeleton-shimmer pointer-events-none absolute inset-0 z-10 bg-[#E5E5EA]"
              />
            )}

            {/* Poster / Product Artwork or Clean Light Fallback */}
            {!hasImage ? (
              <div
                onClick={handleActivateSlideLink}
                role="presentation"
                className="absolute inset-0 flex cursor-pointer flex-col justify-end bg-[#F2F2F7] p-4 sm:p-6"
              />
            ) : (
              <AnimatePresence mode="wait">
                <motion.div
                  key={slide.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                  onClick={handleActivateSlideLink}
                  className="absolute inset-0 cursor-pointer overflow-hidden"
                >
                  {/* Soft Frosted Glass Color-Matched Ambient Backdrop when displaying portrait/square product images */}
                  {!isWideBannerImage && (
                    <img
                      src={slide.imageUrl}
                      alt=""
                      aria-hidden="true"
                      referrerPolicy="no-referrer"
                      className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-25 blur-2xl saturate-150"
                    />
                  )}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-white/35 via-transparent to-white/20"
                  />

                  {/* Main Crisp Uncropped Banner / Product Image */}
                  <motion.img
                    ref={(node) => {
                      if (node?.complete && node.naturalWidth > 0) {
                        markImageLoaded(slide.imageUrl, node.naturalWidth, node.naturalHeight);
                      }
                    }}
                    src={slide.imageUrl}
                    alt={slide.title || 'Promotional banner'}
                    referrerPolicy="no-referrer"
                    fetchPriority={currentIndex === 0 ? 'high' : 'auto'}
                    loading={currentIndex === 0 ? 'eager' : 'lazy'}
                    initial={{ scale: 1.04 }}
                    animate={{ scale: 1 }}
                    transition={{ duration: 5.4, ease: 'easeOut' }}
                    onLoad={(e) => {
                      const img = e.currentTarget;
                      markImageLoaded(slide.imageUrl, img.naturalWidth, img.naturalHeight);
                    }}
                    onError={() => setImageFailed(true)}
                    className={`relative z-10 h-full w-full transition-transform duration-700 group-hover:scale-[1.02] ${
                      isWideBannerImage
                        ? 'object-cover object-center'
                        : 'object-contain object-center p-1.5 sm:p-2.5 drop-shadow-[0_10px_24px_rgba(15,23,42,0.12)]'
                    } ${isImageLoading ? 'opacity-0' : 'opacity-100'}`}
                  />
                </motion.div>
              </AnimatePresence>
            )}

            {/* Desktop/Tablet Previous & Next Frosted Glass Arrows */}
            {activeSlides.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    goToPrev();
                  }}
                  aria-label="Previous banner slide"
                  className="hidden sm:flex absolute left-3.5 top-1/2 -translate-y-1/2 z-20 h-9 w-9 items-center justify-center rounded-full bg-slate-900/40 hover:bg-slate-900/65 text-white ring-1 ring-white/50 backdrop-blur-md opacity-0 group-hover:opacity-100 focus:opacity-100 transition-all active:scale-95"
                >
                  <ChevronLeft className="h-4.5 w-4.5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    goToNext();
                  }}
                  aria-label="Next banner slide"
                  className="hidden sm:flex absolute right-3.5 top-1/2 -translate-y-1/2 z-20 h-9 w-9 items-center justify-center rounded-full bg-slate-900/40 hover:bg-slate-900/65 text-white ring-1 ring-white/50 backdrop-blur-md opacity-0 group-hover:opacity-100 focus:opacity-100 transition-all active:scale-95"
                >
                  <ChevronRight className="h-4.5 w-4.5" />
                </button>
              </>
            )}

            {/* Poster Corner Controls: Frosted Semi-Transparent Carousel Dot Indicators (+ CTA if Poster-Only) */}
            <div className="pointer-events-none absolute inset-x-3 bottom-2.5 z-20 flex items-center justify-between gap-2 sm:inset-x-4 sm:bottom-3">
              {!hasCopy ? (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleActivateSlideLink();
                  }}
                  className="banner-cta-shine pointer-events-auto group/cta font-accent shrink-0 inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-[#007AFF] hover:bg-[#0066D6] pl-4 pr-1.5 py-1.5 text-[11.5px] font-semibold tracking-[-0.01em] text-white shadow-[0_6px_16px_-4px_rgba(0,122,255,0.5)] transition-all active:scale-95 sm:pl-4.5 sm:text-[12.5px]"
                >
                  <span>{slide.buttonLabel || 'Shop now'}</span>
                  <span className="grid h-5 w-5 place-items-center rounded-full bg-white/20 text-white transition-transform duration-200 group-hover/cta:translate-x-0.5">
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </span>
                </motion.button>
              ) : (
                <span />
              )}

              {activeSlides.length > 1 && (
                <div
                  role="tablist"
                  aria-label="Choose banner slide"
                  onClick={(e) => e.stopPropagation()}
                  className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-slate-900/45 px-2.5 py-1.5 shadow-[0_4px_14px_rgba(15,23,42,0.2)] ring-1 ring-white/55 backdrop-blur-md"
                >
                  {activeSlides.map((s, idx) => {
                    const isActive = currentIndex === idx;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        role="tab"
                        onClick={(e) => {
                          e.stopPropagation();
                          setCurrentSlide(idx);
                        }}
                        aria-label={`Slide ${idx + 1}`}
                        aria-selected={isActive}
                        aria-current={isActive}
                        className={`relative h-1.5 overflow-hidden rounded-full transition-all duration-300 ${
                          isActive
                            ? 'w-7 bg-white/35'
                            : 'w-1.5 bg-white/65 hover:bg-white/95'
                        }`}
                      >
                        {isActive && (
                          <motion.span
                            key={`${s.id}-${isPaused ? 'paused' : 'playing'}`}
                            initial={{ width: '0%' }}
                            animate={{ width: isPaused ? '45%' : '100%' }}
                            transition={{
                              duration: isPaused ? 0.2 : SLIDE_DURATION_MS / 1000,
                              ease: 'linear',
                            }}
                            className="absolute inset-y-0 left-0 rounded-full bg-[#FF4D58]"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Bottom Stage: Crisp Pure White Apple iOS Panel */}
          {hasCopy && (
            <div
              onClick={handleActivateSlideLink}
              role="presentation"
              className="relative z-20 flex cursor-pointer flex-col gap-2 border-t border-[#E5E5EA] bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3.5"
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={slide.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                  className="relative min-w-0 flex-1"
                >
                  {promoEndLabel && (
                    <motion.p
                      initial={{ opacity: 0, x: -4 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.24, delay: 0.04 }}
                      className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-[#FF3B30]/10 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#FF3B30]"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-[#FF3B30] animate-pulse" />
                      <span>Limited Offer</span>
                      <span aria-hidden="true" className="opacity-60">
                        ·
                      </span>
                      <span>{promoEndLabel}</span>
                    </motion.p>
                  )}
                  {hasTitle && (
                    <motion.h2
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.28, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
                      className={`break-words text-balance text-[#1C1C1E] ${titleFontClass} ${titleSizeClass}`}
                    >
                      {slide.title}
                    </motion.h2>
                  )}
                  {hasSubtitle && (
                    <motion.p
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
                      className="font-banner-subtitle mt-0.5 break-words text-[12px] font-normal leading-[1.38] text-[#6E6E73] sm:text-[13px]"
                    >
                      {slide.subtitle}
                    </motion.p>
                  )}
                </motion.div>
              </AnimatePresence>

              <div className="relative flex items-center justify-end sm:shrink-0">
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleActivateSlideLink();
                  }}
                  className="banner-cta-shine group/cta relative font-accent shrink-0 inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-[#007AFF] hover:bg-[#0066D6] pl-4 pr-1.5 py-1.5 text-[12px] font-semibold tracking-[-0.01em] text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition-all active:scale-95 sm:pl-4.5 sm:text-[13px]"
                >
                  <span>{slide.buttonLabel || 'Shop now'}</span>
                  <span className="grid h-5 w-5 sm:h-5.5 sm:w-5.5 place-items-center rounded-full bg-white/20 text-white transition-transform duration-200 group-hover/cta:translate-x-0.5">
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </span>
                </motion.button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
