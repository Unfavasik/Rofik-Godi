import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';

type BottomSheetProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
};

export const BottomSheet: React.FC<BottomSheetProps> = ({ open, title, onClose, children, className = '' }) => {
  const sheetRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const backdropPressStartedRef = useRef(false);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      setPortalTarget(document.body);
    }
  }, []);

  useEffect(() => {
    if (!open) {
      backdropPressStartedRef.current = false;
      return;
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
      if (event.key !== 'Tab' || !sheetRef.current) return;
      const focusable = Array.from(
        sheetRef.current.querySelectorAll<HTMLElement>(
          'button, input, select, textarea, [href], [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((item) => !item.hasAttribute('disabled'));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    const focusTimer = window.setTimeout(() => {
      const container = sheetRef.current;
      if (!container) return;
      if (document.activeElement && container.contains(document.activeElement)) return;
      const preferredTarget =
        container.querySelector<HTMLElement>('[autofocus]') ||
        container.querySelector<HTMLElement>('button[aria-label="Close"]') ||
        container.querySelector<HTMLElement>('button, input, select, textarea');
      preferredTarget?.focus({ preventScroll: true });
    }, 0);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const content = (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[100] flex items-end justify-center overflow-x-hidden bg-slate-950/35 backdrop-blur-sm p-0 sm:items-center sm:p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onPointerDown={(event) => {
            backdropPressStartedRef.current = event.target === event.currentTarget;
          }}
          onClick={(event) => {
            const startedOnBackdrop = backdropPressStartedRef.current;
            backdropPressStartedRef.current = false;
            if (startedOnBackdrop && event.target === event.currentTarget) {
              onCloseRef.current();
            }
          }}
        >
          <motion.div
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="bottom-sheet-title"
            className={`ios-glass-sheet flex max-h-[88dvh] w-full max-w-full flex-col overflow-hidden overflow-x-hidden rounded-t-[28px] sm:max-w-lg sm:rounded-[26px] ${className}`}
            initial={{ y: 36 }}
            animate={{ y: 0 }}
            exit={{ y: 36 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onPointerDown={(event) => {
              backdropPressStartedRef.current = false;
              event.stopPropagation();
            }}
            onMouseDown={(event) => {
              event.stopPropagation();
            }}
            onTouchStart={(event) => {
              event.stopPropagation();
            }}
          >
            <div className="relative isolate shrink-0 border-b border-black/[0.08] bg-[#F2F2F7]/90 px-4 pb-3 pt-2.5 text-[#1C1C1E] backdrop-blur-xl sm:px-5 sm:pt-3.5">
              <div className="relative z-10 mx-auto mb-2.5 h-1.5 w-10 rounded-full bg-[#C7C7CC] sm:hidden" />
              <div className="relative z-10 flex items-center justify-between gap-3">
                <h2
                  id="bottom-sheet-title"
                  className="min-w-0 flex-1 truncate text-[17px] font-semibold tracking-[-0.015em] text-[#1C1C1E]"
                >
                  {title}
                </h2>
                <button
                  type="button"
                  onClick={() => onCloseRef.current()}
                  aria-label="Close"
                  className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-full bg-black/[0.06] text-[#3C3C43] transition-colors hover:bg-black/[0.1] active:scale-95 cursor-pointer"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>
            </div>
            <div className="relative min-h-0 min-w-0 overflow-x-hidden overflow-y-auto bg-[#F2F2F7] px-4 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-5">
              <div className="relative z-10">{children}</div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return portalTarget ? createPortal(content, portalTarget) : content;
};
