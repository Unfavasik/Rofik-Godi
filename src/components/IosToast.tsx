import React from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  Check,
  ChevronRight,
  Info,
  Package,
  X,
} from 'lucide-react';
import {
  getIosToastMotionProps,
  getIosToastStyleTokens,
  inferIosToastTone,
  type IosToastPlacement,
  type IosToastTone,
  type IosToastVariant,
} from '../lib/iosToast';

export interface IosToastProps {
  open: boolean;
  title?: string;
  message?: string;
  tone?: IosToastTone;
  variant?: IosToastVariant;
  placement?: IosToastPlacement;
  timestamp?: string;
  icon?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  onClick?: () => void;
  onDismiss?: () => void;
  dismissLabel?: string;
  zIndexClass?: string;
  showGrabber?: boolean;
  testId?: string;
}

function getDefaultToneIcon(tone: IosToastTone, compact: boolean) {
  const iconClass = compact ? 'h-3.5 w-3.5 stroke-[2.5]' : 'h-[18px] w-[18px] stroke-[2.1]';
  switch (tone) {
    case 'error':
      return <AlertCircle className={iconClass} aria-hidden="true" />;
    case 'warning':
      return <AlertTriangle className={iconClass} aria-hidden="true" />;
    case 'order':
      return <Package className={iconClass} aria-hidden="true" />;
    case 'notification':
      return <Bell className={iconClass} aria-hidden="true" />;
    case 'info':
      return <Info className={iconClass} aria-hidden="true" />;
    case 'success':
    default:
      return <Check className={iconClass} aria-hidden="true" />;
  }
}

export const IosToast: React.FC<IosToastProps> = ({
  open,
  title,
  message,
  tone: explicitTone,
  variant = 'hud',
  placement = 'top',
  timestamp,
  icon,
  actionLabel,
  onAction,
  onClick,
  onDismiss,
  dismissLabel = 'Dismiss notification',
  zIndexClass = 'z-[110]',
  showGrabber = false,
  testId,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const combinedCopy = [title, message].filter(Boolean).join(' ');
  const resolvedTone = inferIosToastTone(combinedCopy, explicitTone);
  const tokens = getIosToastStyleTokens(resolvedTone);
  const motionProps = getIosToastMotionProps(shouldReduceMotion, placement);

  const placementClass =
    placement === 'bottom'
      ? 'inset-x-3 bottom-[max(1.25rem,env(safe-area-inset-bottom))]'
      : 'inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))]';

  const renderedIcon = icon ?? getDefaultToneIcon(resolvedTone, variant === 'hud');

  const content = (
    <AnimatePresence>
      {open && combinedCopy && (
        <div
          className={`pointer-events-none fixed ${placementClass} ${zIndexClass} flex justify-center`}
        >
          <motion.div
            key={`${variant}-${resolvedTone}-${combinedCopy}`}
            data-testid={testId}
            data-ios-toast-variant={variant}
            data-ios-toast-tone={resolvedTone}
            role={tokens.role}
            aria-live={tokens.ariaLive}
            initial={motionProps.initial}
            animate={motionProps.animate}
            exit={motionProps.exit}
            transition={motionProps.transition}
            className={
              variant === 'hud'
                ? `pointer-events-auto ios-toast-glass flex w-auto max-w-[min(calc(100vw-1.5rem),28rem)] items-center gap-2.5 rounded-full py-2 pl-2.5 pr-3.5 text-[#1C1C1E] ring-1 ${tokens.ringTintClass}`
                : `pointer-events-auto ios-toast-glass relative w-full max-w-[420px] overflow-hidden rounded-[22px] text-[#1C1C1E] ring-1 ${tokens.ringTintClass}`
            }
          >
            {variant === 'hud' ? (
              <>
                <span
                  className={`ios-toast-icon inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white ${tokens.badgeBgClass} ${tokens.badgeShadowClass}`}
                  aria-hidden="true"
                >
                  {renderedIcon}
                </span>
                <span className="min-w-0 flex-1 text-[13px] font-semibold leading-snug tracking-[-0.01em] text-[#1C1C1E] break-words">
                  {message || title}
                </span>
                {onAction && actionLabel && (
                  <button
                    type="button"
                    onClick={onAction}
                    className="shrink-0 rounded-full bg-[#007AFF]/10 px-2.5 py-1 text-[12px] font-semibold text-[#007AFF] transition-colors hover:bg-[#007AFF]/15 active:scale-95"
                  >
                    {actionLabel}
                  </button>
                )}
                {onDismiss && (
                  <button
                    type="button"
                    onClick={onDismiss}
                    aria-label={dismissLabel}
                    className="-mr-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-black/[0.06] text-[#6E6E73] transition-colors hover:bg-black/[0.1] hover:text-[#1C1C1E] active:scale-95"
                  >
                    <X className="h-3.5 w-3.5 stroke-[2.25]" aria-hidden="true" />
                  </button>
                )}
              </>
            ) : (
              <div className="px-3.5 pt-3 pb-2.5">
                <div className="flex items-start gap-3">
                  {onClick ? (
                    <button
                      type="button"
                      onClick={onClick}
                      className="flex min-w-0 flex-1 items-start gap-3 text-left transition-transform duration-150 active:scale-[0.985]"
                    >
                      <span
                        className={`ios-toast-icon mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-white ${tokens.badgeBgClass} ${tokens.badgeShadowClass}`}
                        aria-hidden="true"
                      >
                        {renderedIcon}
                      </span>
                      <span className="min-w-0 flex-1">
                        {title && (
                          <span className="flex items-center justify-between gap-2">
                            <span className="truncate text-[13.5px] font-semibold tracking-[-0.015em] text-[#1C1C1E]">
                              {title}
                            </span>
                            {timestamp && (
                              <span className="shrink-0 text-[11px] font-medium text-[#8E8E93]">
                                {timestamp}
                              </span>
                            )}
                          </span>
                        )}
                        {message && (
                          <span
                            className={`${
                              title ? 'mt-0.5' : ''
                            } line-clamp-3 block text-[12.5px] font-medium leading-[1.35] text-[#3C3C43]/85`}
                          >
                            {message}
                          </span>
                        )}
                      </span>
                      <ChevronRight
                        className="mt-2.5 h-4 w-4 shrink-0 text-[#C7C7CC]"
                        aria-hidden="true"
                      />
                    </button>
                  ) : (
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span
                        className={`ios-toast-icon inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-white ${tokens.badgeBgClass} ${tokens.badgeShadowClass}`}
                        aria-hidden="true"
                      >
                        {renderedIcon}
                      </span>
                      <div className="min-w-0 flex-1">
                        {title && (
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-[13.5px] font-semibold tracking-[-0.015em] text-[#1C1C1E]">
                              {title}
                            </p>
                            {timestamp && (
                              <span className="shrink-0 text-[11px] font-medium text-[#8E8E93]">
                                {timestamp}
                              </span>
                            )}
                          </div>
                        )}
                        {message && (
                          <p
                            className={`${
                              title ? 'mt-0.5' : ''
                            } text-[13px] font-medium leading-[1.38] text-[#1C1C1E]`}
                          >
                            {message}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {onAction && actionLabel ? (
                    <button
                      type="button"
                      onClick={onAction}
                      aria-label={dismissLabel}
                      className="min-h-9 shrink-0 self-center rounded-full bg-[#007AFF]/10 px-3 py-1.5 text-[12px] font-semibold text-[#007AFF] transition-colors hover:bg-[#007AFF]/15 active:scale-95"
                    >
                      {actionLabel}
                    </button>
                  ) : onDismiss ? (
                    <button
                      type="button"
                      onClick={onDismiss}
                      aria-label={dismissLabel}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black/[0.06] text-[#6E6E73] transition-colors hover:bg-black/[0.1] hover:text-[#1C1C1E] active:scale-95"
                    >
                      <X className="h-3.5 w-3.5 stroke-[2.25]" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>

                {showGrabber && (
                  <div
                    className="mx-auto mt-2 h-1 w-9 rounded-full bg-black/[0.14]"
                    aria-hidden="true"
                  />
                )}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );

  if (typeof document !== 'undefined') {
    return createPortal(content, document.body);
  }
  return content;
};
