import React, { useEffect, useState } from 'react';
import { AlertCircle, ChevronLeft, Loader2, LogIn, ShieldCheck } from 'lucide-react';
import type { AuthStatus } from '../hooks/useAuth';

export const AdminAccessGate: React.FC<{
  children: React.ReactNode;
  onBackToStore: () => void;
  onSignIn: () => void;
  onSwitchAccount: () => void;
  authStatus: AuthStatus;
  isAdmin: boolean | null;
}> = ({ children, onBackToStore, onSignIn, onSwitchAccount, authStatus, isAdmin }) => {
  const [state, setState] = useState<'checking' | 'allowed' | 'denied'>('checking');
  const [message, setMessage] = useState('Verifying administrator access…');
  const [needsSignIn, setNeedsSignIn] = useState(false);

  useEffect(() => {
    if (authStatus === 'AUTH_LOADING' || isAdmin === null) {
      setState('checking');
      setNeedsSignIn(false);
      setMessage('Verifying administrator access…');
      return;
    }
    if (authStatus === 'AUTHENTICATED' && isAdmin) {
      setState('allowed');
      setNeedsSignIn(false);
      return;
    }
    setState('denied');
    setNeedsSignIn(authStatus === 'UNAUTHENTICATED');
    setMessage(authStatus === 'UNAUTHENTICATED'
      ? 'Your administrator session is missing or expired. Sign in again to open this workspace.'
      : 'This account does not have administrator access.');
  }, [authStatus, isAdmin]);

  if (state === 'allowed') return <>{children}</>;
  return (
    <div className="min-h-dvh w-full bg-[#F2F2F7] font-sans text-[#1C1C1E] antialiased flex flex-col">
      <header className="sticky top-0 z-20 border-b border-black/[0.08] bg-[#F2F2F7]/85 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur-xl">
        <div className="mx-auto grid min-h-[48px] w-full max-w-2xl grid-cols-[1fr_auto_1fr] items-center px-3 pb-2">
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex min-h-10 items-center gap-0.5 justify-self-start text-[17px] font-normal text-[#007AFF] hover:opacity-75"
          >
            <ChevronLeft className="h-5 w-5 -ml-1 stroke-[2.25]" />
            <span>Back</span>
          </button>
          <span className="text-[17px] font-semibold tracking-[-0.015em] text-[#1C1C1E]">
            Admin
          </span>
          <span />
        </div>
      </header>

      <div className="flex flex-1 items-center justify-center p-4">
        <div className="w-full max-w-sm overflow-hidden rounded-2xl bg-white p-5 ring-1 ring-black/[0.05] shadow-[0_2px_10px_rgba(0,0,0,0.04)]">
          <span
            className={`ios-icon-tile inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] text-white ${
              state === 'checking' ? 'bg-[#007AFF]' : 'bg-[#FF9500]'
            }`}
          >
            {state === 'checking' ? (
              <Loader2 className="h-[18px] w-[18px] animate-spin stroke-[2]" />
            ) : (
              <AlertCircle className="h-[18px] w-[18px] stroke-[2]" />
            )}
          </span>
          <p className="mt-4 text-[12px] font-medium uppercase tracking-[0.04em] text-[#6E6E73]">
            Rofik Godi · Admin
          </p>
          <h1 className="mt-1 text-[22px] font-bold tracking-[-0.025em] text-[#1C1C1E]">
            {state === 'checking' ? 'Checking access' : 'Admin access required'}
          </h1>
          <p className="mt-1.5 text-[14px] leading-relaxed text-[#636366]">{message}</p>
          <div className="mt-5 flex flex-col gap-2.5">
            {needsSignIn && (
              <button
                type="button"
                onClick={onSignIn}
                className="btn-squash-stretch inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#007AFF] px-4 py-2.5 text-[15px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6]"
              >
                <LogIn className="h-[18px] w-[18px] stroke-[2]" />
                <span>Sign in</span>
              </button>
            )}
            {!needsSignIn && (
              <button
                type="button"
                onClick={onSwitchAccount}
                className="btn-squash-stretch inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#007AFF] px-4 py-2.5 text-[15px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6]"
              >
                <LogIn className="h-[18px] w-[18px] stroke-[2]" />
                <span>Sign in with another account</span>
              </button>
            )}
            <button
              type="button"
              onClick={onBackToStore}
              className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-[#F2F2F7] px-4 py-2.5 text-[15px] font-semibold text-[#007AFF] transition hover:bg-[#E5E5EA]"
            >
              <ChevronLeft className="h-[18px] w-[18px] stroke-[2]" />
              <span>Back to storefront</span>
            </button>
            <div className="mt-1 flex items-center gap-2.5 rounded-xl bg-[#F2F2F7] px-3 py-2">
              <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#34C759] text-white">
                <ShieldCheck className="h-[18px] w-[18px] stroke-[2]" />
              </span>
              <span className="text-[13px] font-semibold text-[#1C1C1E]">Server-verified role</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
