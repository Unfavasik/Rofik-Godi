import React from 'react';
import { Home, ShoppingBag, Heart, User } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useI18n } from '../lib/i18n';

interface BottomNavProps {
  activeTab: 'home' | 'shop' | 'search' | 'custom' | 'wishlist' | 'account' | 'cart';
  setActiveTab: (tab: 'home' | 'shop' | 'search' | 'custom' | 'wishlist' | 'account' | 'cart') => void;
  isHidden?: boolean;
  cartCount: number;
  wishlistCount: number;
  onOpenCart: () => void;
  onOpenWishlist: () => void;
  onOpenCustomBuilder?: () => void;
  onOpenShop: () => void;
  onOpenSearch?: () => void;
  onOpenAccount: () => void;
  onScrollToTop: () => void;
  accountUpdateDot?: boolean;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  setActiveTab,
  isHidden = false,
  wishlistCount,
  onOpenWishlist,
  onOpenShop,
  onOpenAccount,
  onScrollToTop,
  accountUpdateDot = false,
}) => {
  const { t } = useI18n();
  const prefersReducedMotion = useReducedMotion();

  const items = [
    {
      id: 'home' as const,
      label: t('nav.home'),
      icon: Home,
      onClick: () => {
        setActiveTab('home');
        onScrollToTop();
      },
      badge: 0,
    },
    {
      id: 'shop' as const,
      label: t('nav.shop'),
      icon: ShoppingBag,
      onClick: () => {
        setActiveTab('shop');
        onOpenShop();
      },
      badge: 0,
    },
    {
      id: 'wishlist' as const,
      label: t('nav.saved'),
      icon: Heart,
      onClick: () => {
        setActiveTab('wishlist');
        onOpenWishlist();
      },
      badge: wishlistCount,
    },
    {
      id: 'account' as const,
      label: t('nav.account'),
      icon: User,
      onClick: () => {
        setActiveTab('account');
        onOpenAccount();
      },
      badge: 0,
      dot: accountUpdateDot,
    },
  ];

  const springTransition = prefersReducedMotion
    ? { duration: 0.14 }
    : { type: 'spring' as const, stiffness: 420, damping: 32, mass: 0.75 };

  const slideUpEntranceTransition = prefersReducedMotion
    ? { duration: 0.16 }
    : { type: 'spring' as const, stiffness: 360, damping: 30, mass: 0.78 };

  return (
    <nav
      aria-label="Primary navigation"
      aria-hidden={isHidden}
      data-dock-hidden={isHidden ? 'true' : 'false'}
      className={`pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] transition-[transform,opacity] duration-300 ease-out will-change-transform ${
        isHidden ? 'translate-y-full opacity-0' : 'translate-y-0 opacity-100'
      }`}
      data-purpose="mobile-navbar"
    >
      <motion.div
        initial={prefersReducedMotion ? false : { y: 24, opacity: 0 }}
        animate={
          isHidden
            ? { y: 16, opacity: 0.9, scale: 0.97 }
            : { y: 0, opacity: 1, scale: 1 }
        }
        transition={slideUpEntranceTransition}
        className={`${
          isHidden ? 'pointer-events-none' : 'pointer-events-auto'
        } ios-glass-dock relative isolate w-full max-w-[368px] sm:max-w-[404px] overflow-hidden rounded-[26px] p-1.5 will-change-transform`}
      >
        <div className="relative z-10 grid grid-cols-4 items-center gap-1">
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <motion.button
                key={item.id}
                type="button"
                tabIndex={isHidden ? -1 : 0}
                aria-current={isActive ? 'page' : undefined}
                whileTap={prefersReducedMotion ? undefined : { scaleX: 1.05, scaleY: 0.93 }}
                transition={{ type: 'spring', stiffness: 560, damping: 20, mass: 0.65 }}
                onClick={item.onClick}
                className="group relative flex min-h-[48px] flex-col items-center justify-center rounded-[20px] px-2 py-1.5 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]/60"
              >
                {isActive && (
                  <motion.span
                    layoutId="ios-dock-active-pill"
                    transition={springTransition}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-[20px] bg-[#007AFF]/10"
                  />
                )}

                <motion.div
                  animate={
                    prefersReducedMotion
                      ? undefined
                      : { scale: isActive ? 1.08 : 1, y: isActive ? -0.5 : 0 }
                  }
                  transition={springTransition}
                  className="relative z-10 flex items-center justify-center"
                >
                  <Icon
                    strokeWidth={isActive ? 2.15 : 1.9}
                    className={`h-[19px] w-[19px] transition-colors duration-200 ${
                      isActive
                        ? 'text-[#007AFF]'
                        : 'text-[#6B7280] group-hover:text-[#1C1C1E]'
                    }`}
                  />
                  {item.badge > 0 && (
                    <motion.span
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={springTransition}
                      className="absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full ring-2 ring-white bg-[#FF3B30] px-1 text-[9px] font-semibold text-white tabular-nums shadow-xs"
                    >
                      {item.badge}
                    </motion.span>
                  )}
                  {'dot' in item && item.dot && item.badge === 0 && (
                    <motion.span
                      data-testid="bottom-nav-account-update-dot"
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={springTransition}
                      aria-hidden="true"
                      className="absolute -top-0.5 -right-1.5 h-2.5 w-2.5 rounded-full ring-2 ring-white bg-[#FF3B30] shadow-[0_0_0_2px_rgba(255,59,48,0.22)]"
                    />
                  )}
                </motion.div>

                <span
                  className={`relative z-10 mt-0.5 text-[11px] tracking-normal transition-colors duration-200 ${
                    isActive
                      ? 'font-semibold text-[#007AFF]'
                      : 'font-medium text-[#6B7280] group-hover:text-[#1C1C1E]'
                  }`}
                >
                  {item.label}
                </span>
                {'dot' in item && item.dot && (
                  <span className="sr-only">, update available</span>
                )}
              </motion.button>
            );
          })}
        </div>
      </motion.div>
    </nav>
  );
};
