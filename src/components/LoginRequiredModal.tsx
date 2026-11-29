import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Lock, X, ShieldCheck, ArrowRight, Wrench, UserPlus } from 'lucide-react';

interface LoginRequiredModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenAuth: (mode?: 'signup' | 'login') => void;
  reason?: string;
}

export const LoginRequiredModal: React.FC<LoginRequiredModalProps> = ({
  isOpen,
  onClose,
  onOpenAuth,
  reason = 'Please login to place your order.',
}) => {
  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/45 backdrop-blur-xs"
        />

        {/* Modal Container */}
        <motion.div
          initial={{ y: '100%', opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '100%', opacity: 0 }}
          transition={{ type: 'spring', stiffness: 350, damping: 30 }}
          className="relative max-h-[92dvh] w-full max-w-full sm:max-w-[400px] bg-[#F2F2F7] rounded-t-[26px] sm:rounded-[26px] p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl ring-1 ring-black/[0.06] z-10 overflow-x-hidden overflow-y-auto font-sans text-[#1C1C1E]"
        >
          {/* Close button */}
          <button
            onClick={onClose}
            aria-label="Close sign-in prompt"
            className="absolute top-4 right-4 grid h-8 w-8 place-items-center rounded-full bg-black/[0.06] text-[#6E6E73] hover:bg-black/[0.1] hover:text-[#1C1C1E] active:scale-95 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Top Lock Badge */}
          <div className="flex flex-col items-center text-center space-y-1.5 pt-2">
            <div className="ios-icon-tile w-12 h-12 rounded-[14px] bg-[#007AFF] flex items-center justify-center text-white mb-1 shadow-[0_6px_16px_-4px_rgba(0,122,255,0.45)]">
              <Lock className="w-5.5 h-5.5 stroke-[2.2]" />
            </div>

            <h3 className="text-[20px] font-bold text-[#1C1C1E] tracking-[-0.02em] leading-tight">
              {reason}
            </h3>

            <p className="text-[13px] text-[#6E6E73] leading-relaxed max-w-[300px]">
              Sign in with your account to track pickup orders, save your vehicle profile and manage custom requests.
            </p>
          </div>

          {/* Value points */}
          <div className="bg-white ring-1 ring-black/[0.05] rounded-2xl p-3.5 my-4 divide-y divide-[#E5E5EA] text-left">
            <div className="flex items-center space-x-3 pb-2.5 text-[13px] font-medium text-[#1C1C1E]">
              <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#34C759] text-white">
                <ShieldCheck className="h-[18px] w-[18px]" strokeWidth={2} />
              </span>
              <span>Live workshop stitching &amp; pickup tracking</span>
            </div>
            <div className="flex items-center space-x-3 pt-2.5 text-[13px] font-medium text-[#1C1C1E]">
              <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#FF9500] text-white">
                <Wrench className="h-[18px] w-[18px]" strokeWidth={2} />
              </span>
              <span>Free on-spot fitment at our Murshidabad store</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="space-y-2.5 pt-0.5">
            <button
              onClick={() => onOpenAuth('signup')}
              className="group/cta w-full h-12 bg-[#007AFF] hover:bg-[#0066D6] active:scale-[0.98] text-white rounded-[14px] flex items-center justify-center space-x-2 shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition-colors font-semibold text-[15px]"
            >
              <UserPlus className="h-4 w-4 transition-transform duration-200 group-hover/cta:scale-105" />
              <span>Create an account</span>
            </button>

            <button
              onClick={() => onOpenAuth('login')}
              className="w-full h-11 bg-white hover:bg-[#FAFAFC] active:scale-[0.98] text-[#1C1C1E] ring-1 ring-black/[0.06] rounded-[14px] flex items-center justify-center space-x-2 transition-colors font-semibold text-[14px]"
            >
              <span>I already have an account — Sign in</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#007AFF]" />
            </button>

            <button
              onClick={onClose}
              className="min-h-9 w-full py-1.5 text-center text-[13px] font-medium text-[#6E6E73] hover:text-[#1C1C1E] transition-colors"
            >
              Continue browsing as Guest
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
