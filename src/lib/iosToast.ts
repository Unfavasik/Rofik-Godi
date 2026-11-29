export type IosToastTone = 'success' | 'error' | 'warning' | 'info' | 'order' | 'notification';

export type IosToastVariant = 'banner' | 'hud';

export type IosToastPlacement = 'top' | 'bottom';

export interface IosToastStyleTokens {
  tone: IosToastTone;
  badgeBgClass: string;
  badgeShadowClass: string;
  ringTintClass: string;
  accentTextClass: string;
  role: 'alert' | 'status';
  ariaLive: 'assertive' | 'polite';
}

const ERROR_PATTERN =
  /\b(could not|couldn't|unable to|failed|error|not saved|not deleted|not duplicated|not updated|not found|not be|invalid|enter a valid|add at least|choose an image|smaller than|missing|expired|unavailable|already signed up|still being created)\b/i;

const WARNING_PATTERN =
  /\b(no orders|no customers|report unavailable|please check|check them before|before saving|without a qr)\b/i;

const INFO_PATTERN =
  /\b(check your email|reset link|restored|synced|connected|ai details added|copied|app link copied)\b/i;

/**
 * Resolves the Apple iOS semantic tone from an explicit tone or natural-language toast copy.
 */
export function inferIosToastTone(
  message: string,
  explicitTone?: IosToastTone | null,
): IosToastTone {
  if (explicitTone) return explicitTone;
  const trimmed = message.trim();
  if (!trimmed) return 'info';
  if (ERROR_PATTERN.test(trimmed)) return 'error';
  if (WARNING_PATTERN.test(trimmed)) return 'warning';
  if (INFO_PATTERN.test(trimmed)) return 'info';
  return 'success';
}

/**
 * Returns Apple iOS system palette tokens and WCAG/ARIA live-region roles per tone.
 */
export function getIosToastStyleTokens(tone: IosToastTone): IosToastStyleTokens {
  switch (tone) {
    case 'error':
      return {
        tone,
        badgeBgClass: 'bg-[#FF3B30]',
        badgeShadowClass: 'shadow-[0_4px_12px_-3px_rgba(255,59,48,0.48)]',
        ringTintClass: 'ring-[#FF3B30]/25',
        accentTextClass: 'text-[#D70015]',
        role: 'alert',
        ariaLive: 'assertive',
      };
    case 'warning':
      return {
        tone,
        badgeBgClass: 'bg-[#FF9500]',
        badgeShadowClass: 'shadow-[0_4px_12px_-3px_rgba(255,149,0,0.44)]',
        ringTintClass: 'ring-[#FF9500]/28',
        accentTextClass: 'text-[#B25E00]',
        role: 'status',
        ariaLive: 'polite',
      };
    case 'order':
      return {
        tone,
        badgeBgClass: 'bg-[#007AFF]',
        badgeShadowClass: 'shadow-[0_4px_12px_-3px_rgba(0,122,255,0.45)]',
        ringTintClass: 'ring-[#007AFF]/20',
        accentTextClass: 'text-[#007AFF]',
        role: 'status',
        ariaLive: 'polite',
      };
    case 'notification':
      return {
        tone,
        badgeBgClass: 'bg-[#5856D6]',
        badgeShadowClass: 'shadow-[0_4px_12px_-3px_rgba(88,86,214,0.45)]',
        ringTintClass: 'ring-[#5856D6]/20',
        accentTextClass: 'text-[#5856D6]',
        role: 'status',
        ariaLive: 'polite',
      };
    case 'info':
      return {
        tone,
        badgeBgClass: 'bg-[#007AFF]',
        badgeShadowClass: 'shadow-[0_4px_12px_-3px_rgba(0,122,255,0.42)]',
        ringTintClass: 'ring-[#007AFF]/20',
        accentTextClass: 'text-[#007AFF]',
        role: 'status',
        ariaLive: 'polite',
      };
    case 'success':
    default:
      return {
        tone: 'success',
        badgeBgClass: 'bg-[#34C759]',
        badgeShadowClass: 'shadow-[0_4px_12px_-3px_rgba(52,199,89,0.44)]',
        ringTintClass: 'ring-[#34C759]/24',
        accentTextClass: 'text-[#1F7A38]',
        role: 'status',
        ariaLive: 'polite',
      };
  }
}

export interface IosToastMotionConfig {
  initial: { opacity: number; y: number; scale: number };
  animate: { opacity: number; y: number; scale: number };
  exit: { opacity: number; y: number; scale: number };
  transition:
    | { type: 'spring'; stiffness: number; damping: number; mass: number }
    | { duration: number };
}

/**
 * Returns Apple iOS spring entrance/exit animation configuration respecting reduced motion.
 */
export function getIosToastMotionProps(
  reducedMotion: boolean | null | undefined,
  placement: IosToastPlacement = 'top',
): IosToastMotionConfig {
  if (reducedMotion) {
    return {
      initial: { opacity: 0, y: 0, scale: 1 },
      animate: { opacity: 1, y: 0, scale: 1 },
      exit: { opacity: 0, y: 0, scale: 1 },
      transition: { duration: 0.14 },
    };
  }

  const offset = placement === 'bottom' ? 22 : -22;
  return {
    initial: { opacity: 0, y: offset, scale: 0.94 },
    animate: { opacity: 1, y: 0, scale: 1 },
    exit: { opacity: 0, y: offset * 0.65, scale: 0.96 },
    transition: {
      type: 'spring',
      stiffness: 460,
      damping: 32,
      mass: 0.85,
    },
  };
}
