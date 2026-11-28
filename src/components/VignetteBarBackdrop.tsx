import React from 'react';

export const VIGNETTE_FADE_STAGE_CLASS = 'bg-[#F2F2F7]';

export const VIGNETTE_FADE_STAGE_SOFT_CLASS = 'bg-[#F2F2F7]';

interface VignetteBarBackdropProps {
  /** 'top' renders a clean Apple iOS frosted nav bar backdrop; 'bottom' renders a clean frosted tab bar backdrop. */
  variant?: 'top' | 'bottom';
}

export const VignetteBarBackdrop: React.FC<VignetteBarBackdropProps> = ({ variant = 'top' }) => {
  const isBottom = variant === 'bottom';

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 -z-10 overflow-hidden backdrop-blur-xl backdrop-saturate-[180%] ${
        isBottom
          ? 'bg-white/90 border-t border-black/[0.06]'
          : 'bg-[#F2F2F7]/85 border-b border-black/[0.08]'
      }`}
    />
  );
};

interface VignettePageCurtainProps {
  /** Reserved top stage spacer beneath sticky navigation bars. */
  className?: string;
}

export const VignettePageCurtain: React.FC<VignettePageCurtainProps> = ({
  className = 'h-[120px]',
}) => (
  <div
    aria-hidden="true"
    className={`absolute top-0 inset-x-0 pointer-events-none -mt-px z-0 bg-transparent ${className}`}
  />
);
