import React, { useState } from 'react';
import { Bike, CarFront, Layers, Tag, Wrench } from 'lucide-react';
import { VehicleCategory } from '../types';
import { useI18n, type TranslationKey } from '../lib/i18n';
import { useStorefrontCategories } from '../lib/supabaseCategories';

// Category keys are usually one of the VehicleCategory values, but admins can
// add custom categories; the extra (string & {}) branch keeps autocomplete
// for the known keys while allowing those custom keys.
export type CategoryFilter = VehicleCategory | 'all' | (string & {});

interface CategorySectionProps {
  selectedCategory: CategoryFilter;
  onSelectCategory: (cat: CategoryFilter) => void;
  vignetteBackdrop?: boolean;
}

type CategoryCard = {
  id: string;
  title: string;
  image: string;
};

const FALLBACK_CATEGORIES: Array<{ id: VehicleCategory; titleKey: TranslationKey }> = [
  { id: 'bike', titleKey: 'home.bikeCovers' },
  { id: 'toto', titleKey: 'home.totoCovers' },
  { id: 'cushion', titleKey: 'home.cushions' },
  { id: 'accessory', titleKey: 'home.accessories' },
];

const getCategoryTileMeta = (id: string): { Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>; bg: string } => {
  const key = id.toLowerCase();
  if (key.includes('bike') || key.includes('scoot')) {
    return { Icon: Bike, bg: 'bg-[#007AFF]' };
  }
  if (key.includes('toto') || key.includes('rickshaw') || key.includes('car')) {
    return { Icon: CarFront, bg: 'bg-[#30B0C7]' };
  }
  if (key.includes('cushion') || key.includes('gel') || key.includes('foam')) {
    return { Icon: Layers, bg: 'bg-[#5856D6]' };
  }
  if (key.includes('accessor') || key.includes('care') || key.includes('tool')) {
    return { Icon: Wrench, bg: 'bg-[#FF9500]' };
  }
  return { Icon: Tag, bg: 'bg-[#AF52DE]' };
};

const renderCategoryFallbackIcon = (id: string) => {
  const { Icon } = getCategoryTileMeta(id);
  return <Icon className="h-[18px] w-[18px] text-white" strokeWidth={2} aria-hidden="true" />;
};

export const CategorySection: React.FC<CategorySectionProps> = ({
  selectedCategory,
  onSelectCategory,
  vignetteBackdrop = false,
}) => {
  const { t } = useI18n();
  const { categories: stored, ready } = useStorefrontCategories();
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [loadedImages, setLoadedImages] = useState<Record<string, boolean>>({});

  const cards: CategoryCard[] = ready
    ? stored.map((category) => ({
        id: category.key,
        title: category.name,
        image: category.image,
      }))
    : FALLBACK_CATEGORIES.map((category) => ({
        id: category.id,
        title: t(category.titleKey),
        image: '',
      }));

  return (
    <section
      className={
        vignetteBackdrop
          ? 'relative mb-3 px-3.5 pt-3.5 pb-4 sm:px-5 sm:pt-4 sm:pb-5'
          : 'px-3.5 sm:px-5 mb-4'
      }
      data-purpose="category-list"
    >
      <div className="flex justify-between items-baseline mb-2.5">
        <div>
          <h3 className="text-[15.5px] sm:text-base font-extrabold tracking-[-0.015em] text-[#1C1C1E]">
            {t('home.shopByCategory')}
          </h3>
          <p className="text-[11.5px] font-medium text-[#636366]">
            {t('home.categoryHint')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSelectCategory('all')}
          className={`text-[12px] font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
            selectedCategory === 'all'
              ? 'text-[#007AFF]'
              : 'text-[#636366] hover:text-[#1C1C1E]'
          }`}
        >
          <span>{selectedCategory === 'all' ? t('home.showingAll') : t('home.viewAll')}</span>
          <span aria-hidden="true" className="text-xs">→</span>
        </button>
      </div>

      <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-8 gap-2.5">
        {cards.map((cat) => {
          const isActive = selectedCategory === cat.id;
          const trimmedImage = cat.image?.trim() || '';
          const imageKey = `${cat.id}::${trimmedImage}`;
          const hasImageUrl = Boolean(trimmedImage) && !failedImages[imageKey];
          const isImageReady = hasImageUrl && Boolean(loadedImages[imageKey]);

          return (
            <button
              key={cat.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => onSelectCategory(isActive ? 'all' : cat.id)}
              data-has-category-image={isImageReady ? 'true' : 'false'}
              className={`relative isolate aspect-square w-full overflow-hidden rounded-2xl flex flex-col text-center transition-[transform,scale,translate,box-shadow,border-color,background-color] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer border group select-none hover:scale-[1.02] hover:-translate-y-0.5 active:scale-[0.96] motion-reduce:transform-none motion-reduce:hover:scale-100 motion-reduce:hover:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] ${
                isImageReady
                  ? isActive
                    ? 'justify-end border-[#007AFF] ring-2 ring-[#007AFF]/30 shadow-[0_6px_16px_-6px_rgba(0,122,255,0.35)]'
                    : 'justify-end border-transparent ring-1 ring-black/[0.06] shadow-[0_1px_3px_rgba(0,0,0,0.05)]'
                  : isActive
                    ? 'justify-center items-center gap-1.5 px-1.5 py-2 bg-white border-[#007AFF] ring-2 ring-[#007AFF]/20 shadow-[0_4px_14px_-6px_rgba(0,122,255,0.3)]'
                    : 'justify-center items-center gap-1.5 px-1.5 py-2 bg-white border-transparent ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:bg-[#FAFAFC]'
              }`}
            >
              {hasImageUrl && (
                <img
                  src={trimmedImage}
                  alt={cat.title}
                  referrerPolicy="no-referrer"
                  ref={(el) => {
                    if (el && el.complete && el.naturalWidth > 0 && !loadedImages[imageKey]) {
                      queueMicrotask(() => {
                        setLoadedImages((prev) => (prev[imageKey] ? prev : { ...prev, [imageKey]: true }));
                      });
                    }
                  }}
                  onLoad={() =>
                    setLoadedImages((prev) => (prev[imageKey] ? prev : { ...prev, [imageKey]: true }))
                  }
                  onError={() =>
                    setFailedImages((prev) => (prev[imageKey] ? prev : { ...prev, [imageKey]: true }))
                  }
                  className={`pointer-events-none absolute inset-0 h-full w-full object-cover object-center transition-all duration-300 ease-out group-hover:scale-105 ${
                    isImageReady ? 'opacity-100' : 'opacity-0'
                  }`}
                  loading="eager"
                  decoding="async"
                />
              )}

              {isImageReady ? (
                <>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-[linear-gradient(160deg,rgba(255,255,255,0.22)_0%,rgba(255,255,255,0.03)_34%,rgba(28,28,30,0.12)_60%,rgba(28,28,30,0.68)_100%)] ring-1 ring-inset ring-white/35 rounded-2xl"
                  />
                  <div
                    className={`relative z-10 w-full px-1 py-1 sm:px-1.5 sm:py-1 backdrop-blur-md backdrop-saturate-150 border-t transition-colors ${
                      isActive
                        ? 'bg-[#007AFF]/88 border-white/40'
                        : 'bg-[#1C1C1E]/52 border-white/25 group-hover:bg-[#1C1C1E]/65'
                    }`}
                  >
                    <span className="line-clamp-2 block text-[9.5px] sm:text-[10.5px] font-bold leading-[1.15] text-center break-words text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]">
                      {cat.title}
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <div
                    className={`ios-icon-tile relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] text-white shadow-xs transition-transform duration-200 group-hover:scale-105 ${
                      getCategoryTileMeta(cat.id).bg
                    }`}
                  >
                    {renderCategoryFallbackIcon(cat.id)}
                  </div>

                  <span
                    className={`relative z-10 line-clamp-2 text-[10px] sm:text-[11px] font-semibold leading-[1.15] text-center break-words w-full px-0.5 transition-colors ${
                      isActive
                        ? 'text-[#007AFF]'
                        : 'text-[#1C1C1E] group-hover:text-[#007AFF]'
                    }`}
                  >
                    {cat.title}
                  </span>

                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-1 left-1/2 -translate-x-1/2 h-0.5 w-4 rounded-full bg-[#007AFF]"
                    />
                  )}
                </>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
};
