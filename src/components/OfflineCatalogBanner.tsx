import React from 'react';
import { WifiOff } from 'lucide-react';

interface OfflineCatalogBannerProps {
  visible: boolean;
  className?: string;
}

export const OfflineCatalogBanner: React.FC<OfflineCatalogBannerProps> = ({
  visible,
  className = '',
}) => {
  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-center gap-2.5 rounded-2xl border border-[#FF9500]/25 bg-[#FFF9EC] px-3.5 py-2.5 text-[#1C1C1E] shadow-[0_1px_2px_rgba(0,0,0,0.03)] ${className}`.trim()}
    >
      <span
        aria-hidden="true"
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#FF9500]/15 text-[#B45309]"
      >
        <WifiOff className="h-4 w-4" strokeWidth={2} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[12px] font-semibold leading-tight text-[#1C1C1E]">
          Offline mode — Browsing saved catalog
        </p>
        <p className="mt-0.5 text-[11px] leading-snug text-[#636366]">
          Products, prices, and vehicle fitment remain available in low-signal workshop areas.
        </p>
      </div>
    </div>
  );
};
