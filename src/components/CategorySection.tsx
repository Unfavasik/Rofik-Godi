import React, { useState } from 'react';
import { Bike, CarFront, Check, Layers, Tag, Wrench } from 'lucide-react';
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
  subtitle?: string;
  image: string;
};

const FALLBACK_CATEGORIES: Array<{
  id: VehicleCategory;
  titleKey: TranslationKey;
  subtitleKey: TranslationKey;
}> = [
  { id: 'bike', titleKey: 'home.bikeCovers', subtitleKey: 'home.bikeModels' },
  { id: 'toto', titleKey: 'home.totoCovers', subtitleKey: 'home.commercialSets' },
  { id: 'cushion', titleKey: 'home.cushions', subtitleKey: 'home.gelAirMesh' },
  { id: 'accessory', titleKey: 'home.accessories', subtitleKey: 'home.rainCare' },
];

const getDefaultSubtitleKey = (id: string): TranslationKey | null => {
  const key = id.toLowerCase();
  if (key === 'bike') return 'home.bikeModels';
  if (key === 'toto') return 'home.commercialSets';
  if (key === 'cushion') return 'home.gelAirMesh';
  if (key === 'accessory') return 'home.rainCare';
  return null;
};

const getCategoryTileMeta = (
  id: string,
): { Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>; bg: string } => {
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
    ? stored.map((category) => {
        const subKey = getDefaultSubtitleKey(category.key);
        return {
          id: category.key,
          title: category.name,
          subtitle: subKey ? t(subKey) : undefined,
          image: category.image,
        };
      })
    : FALLBACK_CATEGORIES.map((category) => ({
        id: category.id,
        title: t(category.titleKey),
        subtitle: t(category.subtitleKey),
        image: '',
      }));

  return (
    <section
      className={
        vignetteBackdrop
          ? 'relative px-3.5 pt-3 pb-4 sm:px-5 sm:pt-3.5 sm:pb-5'
          : 'mb-5 px-3.5 sm:px-5'
      }
      data-purpose="category-list"
    >
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[16px] sm:text-[17px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
            {t('home.shopByCategory')}
          </h2>
          <p className="mt-0.5 text-[14px] font-normal leading-[1.45] text-[#6B7280]">
            {t('home.categoryHint')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSelectCategory('all')}
          className="shrink-0 text-[14px] font-medium tracking-normal text-[#007AFF] hover:text-[#0066D6] transition-colors cursor-pointer"
        >
          {selectedCategory === 'all' ? t('home.showingAll') : t('home.viewAll')}
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {cards.map((cat) => {
          const isActive = selectedCategory === cat.id;
          const trimmedImage = cat.image?.trim() || '';
          const imageKey = `${cat.id}::${trimmedImage}`;
          const hasImageUrl = Boolean(trimmedImage) && !failedImages[imageKey];
          const isImageReady = hasImageUrl && Boolean(loadedImages[imageKey]);
          const { Icon, bg } = getCategoryTileMeta(cat.id);

          return (
            <button
              key={cat.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => onSelectCategory(isActive ? 'all' : cat.id)}
              data-has-category-image={isImageReady ? 'true' : 'false'}
              className={`group relative flex flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl px-3 py-3.5 text-center transition-all duration-200 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] active:scale-[0.98] ${
                isActive
                  ? 'bg-[#007AFF]/[0.07] ring-2 ring-[#007AFF] shadow-[0_6px_16px_-6px_rgba(0,122,255,0.28)]'
                  : 'bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:bg-[#FAFAFC]'
              }`}
            >
              {hasImageUrl && !isImageReady && (
                <img
                  src={trimmedImage}
                  alt=""
                  aria-hidden="true"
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
                  className="sr-only"
                  loading="eager"
                  decoding="async"
                />
              )}

              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-2 right-2 inline-flex h-4.5 w-4.5 items-center justify-center rounded-full bg-[#007AFF] text-white"
                >
                  <Check className="h-2.5 w-2.5 stroke-[2.75]" />
                </span>
              )}

              {isImageReady ? (
                <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-[10px] bg-[#F2F2F7] ring-1 ring-black/[0.06]">
                  <img
                    src={trimmedImage}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
                  />
                </span>
              ) : (
                <span
                  className={`ios-icon-tile h-9 w-9 rounded-[9px] transition-transform duration-200 group-hover:scale-105 ${bg}`}
                >
                  <Icon className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
                </span>
              )}

              <div className="min-w-0 w-full">
                <span
                  className={`block truncate text-[15px] font-semibold tracking-[-0.01em] leading-tight transition-colors ${
                    isActive ? 'text-[#007AFF]' : 'text-[#1C1C1E] group-hover:text-[#007AFF]'
                  }`}
                >
                  {cat.title}
                </span>
                {cat.subtitle && (
                  <span className="mt-0.5 block truncate text-[12px] font-medium tracking-[0.04em] text-[#6B7280]">
                    {cat.subtitle}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
