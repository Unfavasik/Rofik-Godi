import React, { useEffect, useState } from 'react';
import { getBrandInitials, getBrandLogoUrl } from '../lib/brandLogos';

interface BrandLogoBadgeProps {
  brand: string;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md', string> = {
  xs: 'h-5 w-5 rounded-md text-[8.5px] p-0.5',
  sm: 'h-7 w-7 rounded-lg text-[10px] p-1',
  md: 'h-9 w-9 rounded-xl text-[11px] p-1',
};

export const BrandLogoBadge: React.FC<BrandLogoBadgeProps> = ({
  brand,
  size = 'sm',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);
  const logoUrl = getBrandLogoUrl(brand);
  const sizeClass = SIZE_CLASSES[size];

  useEffect(() => {
    setFailed(false);
  }, [brand]);

  if (logoUrl && !failed) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden bg-white ring-1 ring-black/[0.07] shadow-[0_1px_2px_rgba(0,0,0,0.03)] ${sizeClass} ${className}`}
      >
        <img
          src={logoUrl}
          alt=""
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-contain"
        />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center bg-[#F2F2F7] font-bold tracking-tight text-[#6E6E73] ring-1 ring-black/[0.07] ${sizeClass} ${className}`}
    >
      {getBrandInitials(brand) || '?'}
    </span>
  );
};
