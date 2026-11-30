export const SPLASH_DEFAULT_DURATION_MS = 3500;
export const SPLASH_FADE_DURATION_MS = 450;
export const SPLASH_DONE_EVENT = 'rg:splash-done';

export interface SplashSchedule {
  fadeDelayMs: number;
  removeDelayMs: number;
}

/**
 * Computes non-negative fade and removal delays relative to navigation start.
 * Clamps elapsed time to >= 0 and caps fadeDelayMs so abnormal clocks never hang the splash.
 */
export function computeSplashSchedule(
  durationMs: number,
  elapsedMs: number,
  fadeDurationMs = SPLASH_FADE_DURATION_MS,
): SplashSchedule {
  const safeDuration = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : SPLASH_DEFAULT_DURATION_MS;
  const safeElapsed = Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
  const safeFade = Number.isFinite(fadeDurationMs) && fadeDurationMs >= 0 ? fadeDurationMs : SPLASH_FADE_DURATION_MS;
  const fadeDelayMs = Math.max(0, Math.min(safeDuration, Math.round(safeDuration - safeElapsed)));
  return {
    fadeDelayMs,
    removeDelayMs: fadeDelayMs + safeFade,
  };
}
