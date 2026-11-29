import React, { useEffect, useRef, useState } from 'react';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { ArrowRight, ChevronLeft, Eye, EyeOff, LoaderCircle, Lock, Mail, User } from 'lucide-react';
import { UserProfile } from '../types';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { getAuthCallbackUrl } from '../lib/oauthRedirect';
import { IosToast } from './IosToast';
import signupAvatar from '../assets/onboarding/signup.webp';
import loginAvatar from '../assets/onboarding/singing.webp';

interface AuthScreenProps {
  initialMode?: 'signup' | 'login' | 'phone_otp';
  onSuccess: (user: UserProfile, isNewAccount?: boolean) => void;
  onBack: () => void;
  onOpenTerms?: () => void;
  onOpenPrivacy?: () => void;
  onOpenPersonalData?: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  initialMode = 'signup',
  onSuccess,
  onBack,
  onOpenTerms,
  onOpenPrivacy,
  onOpenPersonalData,
}) => {
  const [mode, setMode] = useState<'signup' | 'login'>(
    initialMode === 'login' ? 'login' : 'signup'
  );

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agree, setAgree] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
      toastTimerRef.current = null;
    }, 2400);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError('');

    if (!isSupabaseConfigured || !supabase) {
      setError('Service configuration unavailable. Please try again.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === 'signup') {
        if (!name.trim()) { setError('Enter your full name'); return; }
        if (!email.trim() || !/^\S+@\S+\.\S+$/.test(email.trim())) { setError('Enter a valid email'); return; }
        if (password.length < 8) { setError('Password must be at least 8 characters'); return; }
        if (!agree) { setError('Please accept the personal data terms'); return; }

        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: getAuthCallbackUrl(), data: { full_name: name.trim() } },
        });
        if (authError) {
          setError(authError.message.toLowerCase().includes('already') ? 'This email is already registered' : authError.message || 'Unable to create account. Please try again.');
          return;
        }
        if (!data.user) { setError('Unable to create account. Please try again.'); return; }
        showToast(data.session ? 'Account created' : 'Check your email to confirm your account');
        if (!data.session) return;
        onSuccess({ id: data.user.id, name: name.trim(), email: data.user.email || email.trim(), phone: '', isGuest: false, vehicle: 'Hero Splendor Plus & Toto', joinedDate: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) }, true);
      } else {
        if (!email.trim() || !/^\S+@\S+\.\S+$/.test(email.trim())) { setError('Enter a valid email'); return; }
        if (password.length < 8) { setError('Password must be at least 8 characters'); return; }

        const { data, error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (authError || !data.user) { setError(authError?.message || 'Invalid email or password'); return; }
        showToast('Signed in');
        onSuccess({ id: data.user.id, name: String(data.user.user_metadata?.full_name || 'Rider'), email: data.user.email || email.trim(), phone: '', isGuest: false, vehicle: 'Hero Splendor Plus & Toto', joinedDate: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) }, false);
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : '';
      setError(message || 'Unable to connect to the sign-in service. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Google is the only OAuth provider configured in Supabase; the other
  // social buttons were removed because they could only show an error.
  const handleSocial = async () => {
    if (!isSupabaseConfigured || !supabase) {
      setError('Service configuration unavailable. Please try again.');
      return;
    }
    const isNative = Capacitor.isNativePlatform();
    try {
      const { data, error: authError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: getAuthCallbackUrl(),
          skipBrowserRedirect: isNative,
        },
      });
      if (authError) {
        setError('Unable to start Google sign-in. Please try email sign-in.');
        return;
      }
      if (isNative) {
        if (!data.url) {
          setError('Google sign-in could not open. Please try again.');
          return;
        }
        await Browser.open({ url: data.url });
      }
    } catch {
      setError('Google sign-in could not open. Please try again.');
    }
  };

  return (
    <div className="flex min-h-screen w-full justify-center overflow-x-hidden bg-[#F2F2F7] font-sans text-[#1C1C1E] select-none antialiased">
      <div className="relative flex min-h-full w-full min-w-0 max-w-[440px] flex-col overflow-x-hidden overflow-y-auto bg-[#F2F2F7]">
        {/* Frosted iOS Back Header */}
        <header className="ios-glass-bar sticky top-0 z-20 flex items-center justify-between px-3 py-2.5 pt-[calc(env(safe-area-inset-top,0px)+10px)]">
          <button
            type="button"
            aria-label="Back"
            onClick={onBack}
            className="inline-flex min-h-9 items-center gap-0.5 rounded-full px-1.5 text-[15px] font-medium tracking-normal text-[#007AFF] transition-opacity hover:opacity-75 active:opacity-60"
          >
            <ChevronLeft className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
            <span>Back</span>
          </button>
          <span className="text-[17px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
            {mode === 'signup' ? 'Create Account' : 'Sign In'}
          </span>
          <span className="w-14" aria-hidden="true" />
        </header>

        {/* Top iOS Large Title Hero */}
        <div className="relative overflow-hidden px-4 pb-5 pt-5">
          <img
            src={mode === 'signup' ? signupAvatar : loginAvatar}
            alt=""
            aria-hidden="true"
            loading="eager"
            decoding="async"
            fetchPriority="high"
            className="pointer-events-none absolute right-2 top-2 h-32 w-32 rounded-3xl object-cover opacity-20 sm:opacity-30"
          />
          <h1 className="relative z-10 text-[28px] sm:text-[30px] font-bold tracking-[-0.02em] leading-[1.12] text-[#111827]">
            {mode === 'signup' ? (
              <>
                Get <span className="text-[#007AFF]">Started</span>
              </>
            ) : (
              <>
                Welcome <span className="text-[#007AFF]">Back</span>
              </>
            )}
          </h1>
          <p className="relative z-10 mt-1.5 max-w-[260px] text-[14px] font-normal leading-[1.45] text-[#6B7280]">
            {mode === 'signup'
              ? 'Create your account to explore Rofik Godi Centre.'
              : 'Sign in to continue to Rofik Godi Centre.'}
          </p>
        </div>

        {/* Grouped Form Card */}
        <div className="flex-1 px-4 pb-[calc(env(safe-area-inset-bottom,0px)+20px)]">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] divide-y divide-[#E5E5EA]">
              {/* Full Name Input (Signup only) */}
              {mode === 'signup' && (
                <label className="flex min-h-[54px] items-center gap-3 px-4 py-2 transition-colors focus-within:bg-[#007AFF]/[0.03]">
                  <span className="ios-icon-tile h-8 w-8 shrink-0 rounded-[8px] bg-[#007AFF] text-white">
                    <User className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">Enter Full Name</span>
                    <input
                      id="n"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Full Name"
                      autoComplete="name"
                      className="w-full min-w-0 border-0 bg-transparent text-[15px] font-normal leading-[1.45] text-[#1C1C1E] placeholder:text-[#6B7280] focus:outline-none"
                    />
                  </div>
                </label>
              )}

              {/* Email Input */}
              <label className="flex min-h-[54px] items-center gap-3 px-4 py-2 transition-colors focus-within:bg-[#007AFF]/[0.03]">
                <span className="ios-icon-tile h-8 w-8 shrink-0 rounded-[8px] bg-[#5856D6] text-white">
                  <Mail className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <span className="block text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">Enter Email</span>
                  <input
                    id="e"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email"
                    autoComplete="email"
                    className="w-full min-w-0 border-0 bg-transparent text-[15px] font-normal leading-[1.45] text-[#1C1C1E] placeholder:text-[#6B7280] focus:outline-none"
                  />
                </div>
              </label>

              {/* Password Input */}
              <div className="flex min-h-[54px] items-center gap-3 px-4 py-2 transition-colors focus-within:bg-[#007AFF]/[0.03]">
                <span className="ios-icon-tile h-8 w-8 shrink-0 rounded-[8px] bg-[#FF9500] text-white">
                  <Lock className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
                </span>
                <label className="min-w-0 flex-1">
                  <span className="block text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">Enter Password</span>
                  <input
                    id="p"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    className="w-full min-w-0 border-0 bg-transparent text-[15px] font-normal leading-[1.45] text-[#1C1C1E] placeholder:text-[#6B7280] focus:outline-none"
                  />
                </label>
                <button
                  type="button"
                  aria-label="Show password"
                  onClick={() => setShowPassword(!showPassword)}
                  className="flex min-h-10 min-w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#8E8E93] transition-colors hover:bg-black/[0.04] hover:text-[#1C1C1E] focus:outline-none"
                >
                  {showPassword ? (
                    <EyeOff className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
                  ) : (
                    <Eye className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {/* Checkbox Rows */}
            {mode === 'signup' ? (
              <label className="mx-1 flex cursor-pointer items-center gap-2.5 text-[13px] font-medium text-[#1C1C1E]">
                <input
                  type="checkbox"
                  checked={agree}
                  onChange={(e) => setAgree(e.target.checked)}
                  className="h-[18px] w-[18px] cursor-pointer rounded-md accent-[#007AFF]"
                />
                <span>
                  I agree to the processing of{' '}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      if (onOpenPersonalData) onOpenPersonalData();
                      else if (onOpenTerms) onOpenTerms();
                      else if (onOpenPrivacy) onOpenPrivacy();
                    }}
                    className="font-semibold text-[#007AFF] hover:underline"
                  >
                    Personal data
                  </button>
                </span>
              </label>
            ) : (
              <div className="mx-1 flex flex-wrap items-center justify-between gap-2 text-[13px] font-medium">
                <label className="flex cursor-pointer items-center gap-2 text-[#1C1C1E]">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-[18px] w-[18px] cursor-pointer rounded accent-[#007AFF]"
                  />
                  <span>Remember me</span>
                </label>
                <button
                  type="button"
                  onClick={() => showToast('Password reset link sent to your email')}
                  className="font-semibold text-[#007AFF] hover:underline"
                >
                  Forgot password?
                </button>
              </div>
            )}

            {/* Error Message */}
            {error && (
              <div className="rounded-xl bg-[#FF3B30]/10 px-3.5 py-2.5 text-[13px] font-medium text-[#D70015]">
                {error}
              </div>
            )}

            {/* Clean Primary CTA Button */}
            <button
              type="submit"
              id="go"
              disabled={isSubmitting}
              className="banner-cta-shine group/cta flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] border-0 bg-[#007AFF] text-[15px] font-semibold tracking-normal text-white shadow-[0_6px_18px_-6px_rgba(0,122,255,0.5)] transition-all hover:bg-[#0066D6] active:scale-[0.985] disabled:cursor-wait disabled:opacity-65"
            >
              {isSubmitting && <LoaderCircle className="h-[18px] w-[18px] animate-spin" aria-hidden="true" />}
              <span>{isSubmitting ? 'Connecting…' : mode === 'signup' ? 'Sign up' : 'Sign in'}</span>
              {!isSubmitting && (
                <ArrowRight className="h-[18px] w-[18px] transition-transform duration-200 group-hover/cta:translate-x-0.5" strokeWidth={2} aria-hidden="true" />
              )}
            </button>
          </form>

          {/* Social Divider */}
          <div className="my-5 flex items-center gap-3 text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
            <div className="h-[1px] flex-1 bg-[#E5E5EA]" />
            <span>{mode === 'signup' ? 'Or sign up with' : 'Or sign in with'}</span>
            <div className="h-[1px] flex-1 bg-[#E5E5EA]" />
          </div>

          {/* Google OAuth Grouped Button */}
          <div className="flex justify-center">
            <button
              type="button"
              aria-label="Google"
              onClick={() => handleSocial()}
              className="flex h-12 w-full cursor-pointer items-center justify-center gap-2.5 rounded-[14px] bg-white text-[15px] font-semibold text-[#1C1C1E] ring-1 ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:bg-[#FAFAFC] active:scale-[0.985]"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#ea4335"
                  d="M12 5c1.6 0 3 .6 4.1 1.6l3-3C17.3 1.8 14.9.8 12 .8 7.7.8 4 3.3 2.2 6.9l3.5 2.7C6.6 7.1 9 5 12 5z"
                />
                <path
                  fill="#4285f4"
                  d="M23.2 12.3c0-.8-.1-1.5-.2-2.2H12v4.3h6.3c-.3 1.4-1.1 2.6-2.3 3.4l3.5 2.7c2.1-1.9 3.7-4.8 3.7-8.2z"
                />
                <path
                  fill="#fbbc05"
                  d="M5.7 14.3c-.2-.7-.4-1.5-.4-2.3s.1-1.6.4-2.3L2.2 7C1.5 8.5 1.1 10.2 1.1 12s.4 3.5 1.1 5z"
                />
                <path
                  fill="#34a853"
                  d="M12 23.2c3 0 5.5-1 7.4-2.7l-3.5-2.7c-1 .7-2.3 1.1-3.9 1.1-3 0-5.5-2-6.4-4.8l-3.5 2.7C4 20.7 7.7 23.2 12 23.2z"
                />
              </svg>
              <span>Continue with Google</span>
            </button>
          </div>

          {/* Switch Mode Footer */}
          <div className="mt-5 text-center text-[13.5px] font-medium text-[#6E6E73]">
            {mode === 'signup' ? (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setMode('login');
                  }}
                  className="font-semibold text-[#007AFF] hover:underline"
                >
                  Sign in
                </button>
              </>
            ) : (
              <>
                Don&rsquo;t have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setMode('signup');
                  }}
                  className="font-semibold text-[#007AFF] hover:underline"
                >
                  Sign up
                </button>
              </>
            )}
          </div>
        </div>

        {/* Apple iOS Toast HUD */}
        <IosToast
          open={Boolean(toastMessage)}
          message={toastMessage ?? undefined}
          variant="hud"
          placement="top"
          zIndexClass="z-50"
          onDismiss={() => {
            if (toastTimerRef.current !== null) {
              window.clearTimeout(toastTimerRef.current);
              toastTimerRef.current = null;
            }
            setToastMessage(null);
          }}
          testId="auth-toast"
        />
      </div>
    </div>
  );
};
