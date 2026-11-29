import React from 'react';
import { AlertCircle, PackageSearch, RotateCw } from 'lucide-react';
import { CloudLoader } from './CloudLoader';
import { ProductGridSkeleton } from './AccountPageSkeleton';

export type CatalogStatusKind = 'loading' | 'error' | 'empty';

interface CatalogStatusProps {
  state: CatalogStatusKind;
  onRetry?: () => void;
  compact?: boolean;
  layoutMode?: 'grid' | 'list';
}

export const CatalogStatus: React.FC<CatalogStatusProps> = ({
  state,
  onRetry,
  compact = false,
  layoutMode = 'grid',
}) => {
  const spacing = compact ? 'px-4 py-5' : 'px-6 py-8';
  const baseClass = `w-full rounded-2xl bg-white text-center ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] ${spacing}`;

  if (state === 'loading') {
    return (
      <div className="space-y-4">
        <div className={baseClass} role="status" aria-live="polite">
          <CloudLoader label="Loading products…" />
        </div>
        {!compact && <ProductGridSkeleton count={4} layoutMode={layoutMode} />}
      </div>
    );
  }

  if (state === 'error') {
    return (
      <div className={baseClass} role="alert" aria-live="assertive">
        <span className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#FF9500] text-white shadow-xs" aria-hidden="true">
          <AlertCircle className="h-5 w-5" strokeWidth={2} />
        </span>
        <h2 className="mt-3 text-base font-bold text-[#1C1C1E]">Couldn’t load the product catalog</h2>
        <p className="mx-auto mt-1 max-w-sm text-sm text-[#636366]">
          Check your connection and try again. Your account and saved data are not affected.
        </p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#007AFF] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#0066D6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] focus-visible:ring-offset-2"
          >
            <RotateCw className="h-4 w-4" aria-hidden="true" />
            Try again
          </button>
        )}
      </div>
    );
  }

  return (
    <div className={baseClass} role="status" aria-live="polite">
      <span className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#8E8E93] text-white shadow-xs" aria-hidden="true">
        <PackageSearch className="h-5 w-5" strokeWidth={2} />
      </span>
      <h2 className="mt-3 text-base font-bold text-[#1C1C1E]">No active products yet</h2>
      <p className="mx-auto mt-1 max-w-sm text-sm text-[#636366]">
        New products will appear here once they’re published.
      </p>
    </div>
  );
};
