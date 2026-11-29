import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, Download, Loader2, Rocket, ShieldCheck } from 'lucide-react';
import { useAppUpdate } from '../hooks/useAppUpdate';
import { useApkInstaller } from '../hooks/useApkInstaller';
import { sanitizeUrl } from '../lib/security';
import { getAppUpdateSheetMotion } from '../lib/appUpdateMotion';
import { clearUpdateIntent, hasUpdateIntent, UPDATE_INTENT_EVENT } from '../lib/updateIntent';

/** Bottom-sheet that tells Android users a new APK is available. Downloads & installs inside the app (APK 1.1.59+). */
export const AppUpdatePrompt = () => {
  const { update, required, dismiss } = useAppUpdate();
  const { phase, percent, busy, hasInAppUpdater, startInstall } = useApkInstaller(update);
  const prefersReducedMotion = Boolean(useReducedMotion());
  const sheetMotion = getAppUpdateSheetMotion(prefersReducedMotion);

  const safeApkUrl = update ? sanitizeUrl(update.apkUrl, { allowRelative: false }) : null;
  const isVisible = Boolean(update && safeApkUrl);

  const autoStarted = useRef(false);
  const startInstallRef = useRef<() => Promise<void>>(startInstall);
  startInstallRef.current = startInstall;
  const [intentTick, setIntentTick] = useState(0);

  useEffect(() => {
    const onIntent = () => setIntentTick((value) => value + 1);
    window.addEventListener(UPDATE_INTENT_EVENT, onIntent);
    return () => window.removeEventListener(UPDATE_INTENT_EVENT, onIntent);
  }, []);

  // Opened from the "Download" notification: start downloading right away, once.
  useEffect(() => {
    if (!update || !safeApkUrl || autoStarted.current || typeof window === 'undefined' || !hasUpdateIntent()) return;
    autoStarted.current = true;
    clearUpdateIntent();
    const params = new URLSearchParams(window.location.search);
    if (params.get('app_update') === '1') {
      params.delete('app_update');
      const query = params.toString();
      window.history.replaceState(null, '', window.location.pathname + (query ? `?${query}` : '') + window.location.hash);
    }
    if (hasInAppUpdater) void startInstallRef.current();
  }, [update, safeApkUrl, hasInAppUpdater, intentTick]);

  useEffect(() => {
    if (!isVisible) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !required && !busy) {
        dismiss();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isVisible, required, busy, dismiss]);

  const ctaLabel =
    phase === 'downloading'
      ? 'Downloading…'
      : phase === 'installing'
        ? 'Install again'
        : phase === 'error'
          ? 'Try again'
          : 'Update now';

  return (
    <AnimatePresence>
      {isVisible && update && safeApkUrl && (
        <motion.div
          key="app-update-backdrop"
          initial={sheetMotion.backdropInitial}
          animate={sheetMotion.backdropAnimate}
          exit={sheetMotion.backdropExit}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !required && !busy) {
              dismiss();
            }
          }}
          className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-[3px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="app-update-title"
        >
          <motion.div
            key="app-update-sheet"
            data-testid="app-update-sheet"
            initial={sheetMotion.sheetInitial}
            animate={sheetMotion.sheetAnimate}
            exit={{
              ...sheetMotion.sheetExit,
              transition: { duration: 0.18, ease: [0.16, 1, 0.3, 1] },
            }}
            transition={
              sheetMotion.enabled
                ? { type: 'spring', stiffness: 360, damping: 28, mass: 0.8 }
                : { duration: 0 }
            }
            className="ios-glass-sheet w-full max-w-md overflow-hidden rounded-t-[28px] sm:rounded-[28px] text-[#1C1C1E]"
          >
            {/* Apple iOS Classic Glass Header Band */}
            <div className="ios-glass-bar relative isolate overflow-hidden px-5 pb-5 pt-3 text-[#1C1C1E] sm:pt-4">
              {/* Mobile Drag Handle Affordance */}
              <div
                aria-hidden="true"
                className="relative z-10 mx-auto mb-3.5 h-1 w-10 rounded-full bg-[#C7C7CC] sm:hidden"
              />

              <div className="relative z-10 flex items-center gap-3.5">
                {/* Animated Floating Update Emblem */}
                <div className="relative flex h-13 w-13 shrink-0 items-center justify-center">
                  <motion.div
                    aria-hidden="true"
                    animate={sheetMotion.haloAnimate}
                    transition={
                      sheetMotion.enabled
                        ? { duration: 2.8, repeat: Infinity, ease: 'easeInOut' }
                        : { duration: 0 }
                    }
                    className="absolute inset-0 rounded-2xl bg-[#007AFF]/25 blur-[6px]"
                  />
                  <motion.div
                    animate={sheetMotion.emblemAnimate}
                    transition={
                      sheetMotion.enabled
                        ? { duration: 3.2, repeat: Infinity, ease: 'easeInOut' }
                        : { duration: 0 }
                    }
                    className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#007AFF] to-[#5856D6] text-white shadow-[0_10px_22px_-8px_rgba(0,122,255,0.55)]"
                  >
                    <Rocket className="h-5 w-5" />
                  </motion.div>
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280] tabular-nums">
                    Rofik Godi Center · version {update.versionName}
                  </p>
                  <h2
                    id="app-update-title"
                    className="mt-0.5 text-[17px] font-semibold tracking-[-0.01em] text-[#1C1C1E]"
                  >
                    {update.title || 'New update available'}
                  </h2>
                  {required && (
                    <p className="mt-0.5 text-[12px] font-medium tracking-[0.04em] text-[#FF3B30]">
                      Required release · Install to continue
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Sheet Body */}
            <div className="px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 sm:pb-5">
              {!!update.notes?.length && (
                <div className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05]">
                  <p className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                    What&apos;s new in this update
                  </p>
                  <ul className="mt-2 space-y-2">
                    {update.notes.map((note, index) => (
                      <motion.li
                        key={note}
                        initial={sheetMotion.getNoteInitial(index)}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{
                          delay: sheetMotion.getNoteDelay(index),
                          duration: 0.24,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        className="flex items-start gap-2.5 text-[14px] font-normal leading-[1.45] text-[#3C3C43]"
                      >
                        <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] bg-[#007AFF] text-white">
                          <Check className="h-3 w-3 stroke-[2.5]" />
                        </span>
                        <span>{note}</span>
                      </motion.li>
                    ))}
                  </ul>
                </div>
              )}

              {busy && (
                <div className="mt-4" role="status" aria-live="polite">
                  <div className="h-2.5 overflow-hidden rounded-full bg-black/[0.08]">
                    <div
                      className="h-full rounded-full bg-[#007AFF] transition-[width] duration-300"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                  <p className="mt-2 text-center text-xs font-semibold text-[#636366] tabular-nums">
                    {phase === 'downloading'
                      ? `Downloading… ${percent}%`
                      : 'Download complete. Tap Install on the next screen.'}
                  </p>
                </div>
              )}

              {phase === 'permission' && (
                <p
                  role="status"
                  className="mt-4 rounded-2xl border border-[#FF9500]/30 bg-[#FF9500]/10 p-3 text-xs font-semibold text-[#8A4F00]"
                >
                  Turn on &ldquo;Allow from this source&rdquo; for Rofik Godi Center, go back, then tap Update now again.
                </p>
              )}

              {phase === 'error' && (
                <p
                  role="alert"
                  className="mt-4 rounded-2xl border border-[#FF3B30]/25 bg-[#FF3B30]/[0.08] p-3 text-xs font-semibold text-[#FF3B30]"
                >
                  Download failed. Check your internet and try again.
                </p>
              )}

              {/* Thumb-Zone Primary Action Row */}
              <div className="mt-4 flex gap-2.5">
                {!required && !busy && (
                  <motion.button
                    type="button"
                    onClick={dismiss}
                    whileTap={sheetMotion.enabled ? { scale: 0.97 } : undefined}
                    className="min-h-12 flex-1 rounded-2xl border border-[#E5E5EA] bg-white px-4 text-sm font-semibold text-[#1C1C1E] transition-colors hover:bg-white/80"
                  >
                    Later
                  </motion.button>
                )}
                <motion.button
                  type="button"
                  disabled={phase === 'downloading'}
                  onClick={() => void startInstall()}
                  whileTap={sheetMotion.enabled && phase !== 'downloading' ? { scale: 0.97 } : undefined}
                  className="banner-cta-shine group relative flex min-h-12 flex-[1.45] items-center justify-center gap-2 overflow-hidden rounded-2xl bg-[#007AFF] px-5 text-sm font-bold text-white shadow-[0_12px_24px_-10px_rgba(0,122,255,0.45)] transition-colors hover:bg-[#0066D6] disabled:opacity-60"
                >
                  {phase === 'downloading' ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <motion.span
                      aria-hidden="true"
                      animate={sheetMotion.arrowAnimate}
                      transition={
                        sheetMotion.enabled
                          ? { duration: 1.8, repeat: Infinity, ease: 'easeInOut' }
                          : { duration: 0 }
                      }
                      className="inline-flex"
                    >
                      <Download className="h-4 w-4" />
                    </motion.span>
                  )}
                  <span>{ctaLabel}</span>
                </motion.button>
              </div>

              <p
                data-testid="app-update-installer-status"
                className="mt-3.5 flex items-center justify-center gap-1.5 text-center text-[11px] font-medium text-[#636366]"
              >
                <ShieldCheck
                  className={`h-3.5 w-3.5 shrink-0 ${hasInAppUpdater ? 'text-[#34C759]' : 'text-[#8E8E93]'}`}
                  aria-hidden="true"
                />
                <span>
                  {hasInAppUpdater
                    ? 'In-app installer ready'
                    : 'Install the latest APK once by hand to enable in-app updates'}
                </span>
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
