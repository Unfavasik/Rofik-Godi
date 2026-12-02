import React, { useEffect, useRef, useState } from 'react';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import {
  AlertCircle,
  ArrowRight,
  CarFront,
  Check,
  ChevronLeft,
  Eye,
  EyeOff,
  LoaderCircle,
  Lock,
  Mail,
  ShieldCheck,
  User,
  UserPlus,
  Wrench,
} from 'lucide-react';
import { UserProfile } from '../types';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { getAuthCallbackUrl } from '../lib/oauthRedirect';
import { IosToast } from './IosToast';

interface AuthScreenProps {
  initialMode?: 'signup' | 'login' | 'phone_otp';
  onSuccess: (user: UserProfile, isNewAccount?: boolean) => void;
  onBack: () => void;
  onOpenTerms?: () => void;
  onOpenPrivacy?: () => void;
  onOpenPersonalData?: () => void;
}

const EMAIL_REGEX = /^\S+@\S+\.\S+$/;

export const AuthScreen: React.FC<AuthScreenProps> = ({
  initialMode = 'signup',
  onSuccess,
  onBack,
  onOpenTerms,
  onOpenPrivacy,
  onOpenPersonalData,
}) => {
  const [mode, setMode] = useState<'signup' | 'login'>(
    initialMode === 'login' ? 'login' : 'signup',
  );

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agree, setAgree] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [isGooglePending, setIsGooglePending] = useState(false);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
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
    }, 2600);
  };

  const switchMode = (nextMode: 'signup' | 'login') => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setError('');
    setStatusMessage('');
  };

  const handleForgotPassword = async () => {
    if (isResettingPassword || isSubmitting) return;
    setError('');
    setStatusMessage('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
      setError('Enter your registered email address first to receive a password reset link.');
      emailInputRef.current?.focus();
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      setError('Service configuration unavailable. Please try again.');
      return;
    }

    setIsResettingPassword(true);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
        redirectTo: getAuthCallbackUrl(),
      });
      if (resetError) {
        setError(resetError.message || 'Unable to send reset link. Please try again.');
        return;
      }
      setStatusMessage(`Password reset link sent to ${trimmedEmail}.`);
      showToast('Reset link sent');
    } catch {
      setError('Unable to send password reset link right now. Please try again.');
    } finally {
      setIsResettingPassword(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError('');
    setStatusMessage('');

    if (!isSupabaseConfigured || !supabase) {
      setError('Service configuration unavailable. Please try again.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === 'signup') {
        if (!name.trim()) {
          setError('Enter your full name');
          return;
        }
        if (!email.trim() || !EMAIL_REGEX.test(email.trim())) {
          setError('Enter a valid email address');
          return;
        }
        if (password.length < 8) {
          setError('Password must be at least 8 characters');
          return;
        }
        if (!agree) {
          setError('Please accept the personal data terms to continue');
          return;
        }

        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: getAuthCallbackUrl(), data: { full_name: name.trim() } },
        });
        if (authError) {
          setError(
            authError.message.toLowerCase().includes('already')
              ? 'This email is already registered'
              : authError.message || 'Unable to create account. Please try again.',
          );
          return;
        }
        if (!data.user) {
          setError('Unable to create account. Please try again.');
          return;
        }
        if (!data.session) {
          setStatusMessage('Account created. Check your email inbox to confirm before signing in.');
          showToast('Check your email to confirm');
          return;
        }
        showToast('Account created');
        onSuccess(
          {
            id: data.user.id,
            name: name.trim(),
            email: data.user.email || email.trim(),
            phone: '',
            isGuest: false,
            vehicle: 'Hero Splendor Plus & Toto',
            joinedDate: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
          },
          true,
        );
      } else {
        if (!email.trim() || !EMAIL_REGEX.test(email.trim())) {
          setError('Enter a valid email address');
          return;
        }
        if (password.length < 8) {
          setError('Password must be at least 8 characters');
          return;
        }

        const { data, error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (authError || !data.user) {
          setError(authError?.message || 'Invalid email or password');
          return;
        }
        showToast('Signed in');
        onSuccess(
          {
            id: data.user.id,
            name: String(data.user.user_metadata?.full_name || 'Rider'),
            email: data.user.email || email.trim(),
            phone: '',
            isGuest: false,
            vehicle: 'Hero Splendor Plus & Toto',
            joinedDate: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
          },
          false,
        );
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : '';
      setError(message || 'Unable to connect to the sign-in service. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSocial = async () => {
    if (isGooglePending || isSubmitting) return;
    setError('');
    setStatusMessage('');
    if (!isSupabaseConfigured || !supabase) {
      setError('Service configuration unavailable. Please try again.');
      return;
    }
    const isNative = Capacitor.isNativePlatform();
    setIsGooglePending(true);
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
    } finally {
      setIsGooglePending(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full flex-col bg-[#F2F2F7] font-sans text-[#1C1C1E] antialiased select-none">
      {/* Frosted iOS Top Navigation Bar */}
      <header className="ios-glass-bar sticky top-0 z-20 w-full px-3 py-2 pt-[calc(env(safe-area-inset-top,0px)+8px)]">
        <div className="mx-auto flex w-full max-w-[920px] items-center justify-between">
          <button
            type="button"
            aria-label="Go back"
            onClick={onBack}
            className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center gap-0.5 rounded-full px-1.5 text-[16px] font-medium text-[#007AFF] transition-opacity hover:opacity-75 active:opacity-60"
          >
            <ChevronLeft className="h-[22px] w-[22px]" strokeWidth={2.2} aria-hidden="true" />
            <span>Back</span>
          </button>

          <span className="text-[17px] font-semibold tracking-[-0.015em] text-[#1C1C1E]">
            {mode === 'signup' ? 'Create Account' : 'Sign In'}
          </span>

          <span className="w-[68px]" aria-hidden="true" />
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto flex w-full max-w-[920px] flex-1 flex-col justify-center px-4 pb-[calc(env(safe-area-inset-bottom,0px)+32px)] pt-6 sm:px-6 lg:py-12">
        <div className="grid w-full grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
          {/* Desktop Workshop Context Panel (Pure Typographic + iOS Inset List, zero images) */}
          <aside className="hidden lg:col-span-5 lg:flex lg:flex-col lg:gap-5">
            <div className="overflow-hidden rounded-[22px] bg-white ring-1 ring-black/[0.05] shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
              <div className="p-6">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] bg-gradient-to-b from-[#0A84FF] to-[#0066D6] text-white shadow-[0_4px_12px_-3px_rgba(0,122,255,0.45)] ring-1 ring-inset ring-white/25">
                    <ShieldCheck className="h-5 w-5" strokeWidth={2.1} aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-[12px] font-semibold text-[#007AFF]">
                      Rofik Godi Centre
                    </p>
                    <p className="text-[12px] text-[#6E6E73]">
                      Berhampore · Since 2007
                    </p>
                  </div>
                </div>

                <h2 className="mt-4 text-[24px] font-bold tracking-[-0.025em] leading-[1.18] text-[#1C1C1E]">
                  Your bike &amp; Toto seat companion
                </h2>
                <p className="mt-2 text-[14px] leading-[1.5] text-[#6E6E73]">
                  Keep your pickup QR passes, saved vehicle fitment garage, and workshop order history synced in one place.
                </p>
              </div>

              <div className="divide-y divide-[#E5E5EA]/90 border-t border-[#E5E5EA]/90 px-6">
                <div className="flex items-center gap-3.5 py-3.5">
                  <span className="ios-icon-tile h-8 w-8 rounded-[9px] bg-[#34C759] text-white">
                    <ShieldCheck className="h-[17px] w-[17px]" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-[#1C1C1E]">Live Pickup Tracking</p>
                    <p className="text-[12.5px] text-[#6E6E73]">Order progress &amp; QR pass at checkout</p>
                  </div>
                </div>
                <div className="flex items-center gap-3.5 py-3.5">
                  <span className="ios-icon-tile h-8 w-8 rounded-[9px] bg-[#007AFF] text-white">
                    <CarFront className="h-[17px] w-[17px]" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-[#1C1C1E]">Saved Vehicle Garage</p>
                    <p className="text-[12.5px] text-[#6E6E73]">One-tap compatible covers for your ride</p>
                  </div>
                </div>
                <div className="flex items-center gap-3.5 py-3.5">
                  <span className="ios-icon-tile h-8 w-8 rounded-[9px] bg-[#FF9500] text-white">
                    <Wrench className="h-[17px] w-[17px]" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-[#1C1C1E]">Free On-Spot Fitment</p>
                    <p className="text-[12.5px] text-[#6E6E73]">Installed cleanly at our Raninagar workshop</p>
                  </div>
                </div>
              </div>
            </div>
          </aside>

          {/* Primary iOS Auth Column */}
          <section className="mx-auto w-full max-w-[420px] lg:col-span-7">
            {/* Pure iOS Emblem & Large Title Lockup (no photos or cartoon avatars) */}
            <div className="flex flex-col items-center pb-6 text-center">
              <div
                aria-hidden="true"
                className="mb-3.5 flex h-[54px] w-[54px] items-center justify-center rounded-[15px] bg-gradient-to-b from-[#0A84FF] to-[#0066D6] text-white shadow-[0_8px_20px_-6px_rgba(0,122,255,0.55)] ring-1 ring-inset ring-white/25"
              >
                {mode === 'signup' ? (
                  <UserPlus className="h-[24px] w-[24px]" strokeWidth={2.1} />
                ) : (
                  <Lock className="h-[23px] w-[23px]" strokeWidth={2.1} />
                )}
              </div>

              <h1 className="text-[28px] font-bold tracking-[-0.028em] leading-[1.14] text-[#1C1C1E]">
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
              <p className="mt-1.5 max-w-[300px] text-[14px] leading-[1.42] text-[#6E6E73]">
                {mode === 'signup'
                  ? 'Create your Rofik Godi Centre account to manage orders and vehicle fitment.'
                  : 'Sign in with your email or Google account to continue.'}
              </p>
            </div>

            {/* Native iOS Segmented Mode Switch */}
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="ios-segmented-track mb-5 grid grid-cols-2 gap-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => switchMode('login')}
                className={`min-h-[38px] cursor-pointer rounded-[8px] px-3 text-[14px] font-semibold transition-all duration-150 whitespace-nowrap ${
                  mode === 'login'
                    ? 'ios-segmented-pill-active'
                    : 'text-[#6E6E73] hover:text-[#1C1C1E]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                onClick={() => switchMode('signup')}
                className={`min-h-[38px] cursor-pointer rounded-[8px] px-3 text-[14px] font-semibold transition-all duration-150 whitespace-nowrap ${
                  mode === 'signup'
                    ? 'ios-segmented-pill-active'
                    : 'text-[#6E6E73] hover:text-[#1C1C1E]'
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {/* Inset Grouped iOS Form Card */}
              <div className="overflow-hidden rounded-[18px] bg-white ring-1 ring-black/[0.05] shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                {mode === 'signup' && (
                  <label className="relative flex min-h-[60px] items-center gap-3.5 px-4 py-2 transition-colors focus-within:bg-[#007AFF]/[0.03]">
                    <span className="ios-icon-tile h-8 w-8 shrink-0 rounded-[9px] bg-[#007AFF] text-white">
                      <User className="h-[17px] w-[17px]" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="block text-[11.5px] font-medium text-[#6E6E73]">
                        Full name
                      </span>
                      <input
                        id="n"
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Rahmat Ali"
                        autoComplete="name"
                        className="mt-0.5 w-full min-w-0 border-0 bg-transparent text-[16px] font-normal leading-[1.35] text-[#1C1C1E] placeholder:text-[#AEAEB2] focus:outline-none"
                      />
                    </div>
                    <span className="pointer-events-none absolute bottom-0 left-[62px] right-0 h-[0.5px] bg-[#C6C6C8]/65" />
                  </label>
                )}

                <label className="relative flex min-h-[60px] items-center gap-3.5 px-4 py-2 transition-colors focus-within:bg-[#007AFF]/[0.03]">
                  <span className="ios-icon-tile h-8 w-8 shrink-0 rounded-[9px] bg-[#5856D6] text-white">
                    <Mail className="h-[17px] w-[17px]" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block text-[11.5px] font-medium text-[#6E6E73]">
                      Email address
                    </span>
                    <input
                      ref={emailInputRef}
                      id="e"
                      type="email"
                      inputMode="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      autoComplete="email"
                      className="mt-0.5 w-full min-w-0 border-0 bg-transparent text-[16px] font-normal leading-[1.35] text-[#1C1C1E] placeholder:text-[#AEAEB2] focus:outline-none"
                    />
                  </div>
                  <span className="pointer-events-none absolute bottom-0 left-[62px] right-0 h-[0.5px] bg-[#C6C6C8]/65" />
                </label>

                <div className="flex min-h-[60px] items-center gap-3.5 py-2 pl-4 pr-2 transition-colors focus-within:bg-[#007AFF]/[0.03]">
                  <span className="ios-icon-tile h-8 w-8 shrink-0 rounded-[9px] bg-[#FF9500] text-white">
                    <Lock className="h-[17px] w-[17px]" aria-hidden="true" />
                  </span>
                  <label className="min-w-0 flex-1">
                    <span className="block text-[11.5px] font-medium text-[#6E6E73]">
                      Password
                    </span>
                    <input
                      id="p"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'signup' ? 'Minimum 8 characters' : 'Enter your password'}
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      className="mt-0.5 w-full min-w-0 border-0 bg-transparent text-[16px] font-normal leading-[1.35] text-[#1C1C1E] placeholder:text-[#AEAEB2] focus:outline-none"
                    />
                  </label>
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full text-[#8E8E93] transition-colors hover:bg-black/[0.04] hover:text-[#1C1C1E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
                    ) : (
                      <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {/* Grouped iOS Footer Note for Signup */}
              {mode === 'signup' && (
                <p className="px-2 text-[12px] leading-[1.45] text-[#6E6E73]">
                  Use at least 8 characters to keep your saved orders and pickup pass secure.
                </p>
              )}

              {/* Consent or Remember / Forgot Row */}
              {mode === 'signup' ? (
                <div className="rounded-[16px] bg-white px-4 py-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={agree}
                      aria-label="Agree to personal data processing"
                      onClick={() => setAgree((prev) => !prev)}
                      className={`mt-0.5 flex h-[22px] w-[22px] shrink-0 cursor-pointer items-center justify-center rounded-[7px] border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] ${
                        agree
                          ? 'border-[#007AFF] bg-[#007AFF] text-white'
                          : 'border-[#C7C7CC] bg-white text-transparent'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={2.75} aria-hidden="true" />
                    </button>
                    <p className="text-[13px] leading-[1.45] text-[#3C3C43]">
                      <button
                        type="button"
                        onClick={() => setAgree((prev) => !prev)}
                        className="cursor-pointer text-left"
                      >
                        I agree to the processing of
                      </button>{' '}
                      <button
                        type="button"
                        onClick={() => {
                          if (onOpenPersonalData) onOpenPersonalData();
                          else if (onOpenTerms) onOpenTerms();
                          else if (onOpenPrivacy) onOpenPrivacy();
                        }}
                        className="cursor-pointer font-semibold text-[#007AFF] hover:underline"
                      >
                        Personal data
                      </button>
                      {onOpenTerms || onOpenPrivacy ? (
                        <>
                          {' · '}
                          <button
                            type="button"
                            onClick={onOpenTerms ?? onOpenPrivacy}
                            className="cursor-pointer font-medium text-[#007AFF] hover:underline"
                          >
                            Terms &amp; Privacy
                          </button>
                        </>
                      ) : null}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[13.5px]">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={rememberMe}
                    onClick={() => setRememberMe((prev) => !prev)}
                    className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 font-medium text-[#1C1C1E]"
                  >
                    <span
                      className={`flex h-[20px] w-[20px] items-center justify-center rounded-[6px] border transition-colors ${
                        rememberMe
                          ? 'border-[#007AFF] bg-[#007AFF] text-white'
                          : 'border-[#C7C7CC] bg-white text-transparent'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={2.75} aria-hidden="true" />
                    </span>
                    <span>Remember me</span>
                  </button>

                  <button
                    type="button"
                    disabled={isResettingPassword}
                    onClick={() => void handleForgotPassword()}
                    className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 font-semibold text-[#007AFF] transition-opacity hover:underline disabled:cursor-wait disabled:opacity-60"
                  >
                    {isResettingPassword && <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                    <span>{isResettingPassword ? 'Sending…' : 'Forgot password?'}</span>
                  </button>
                </div>
              )}

              {/* Validation / Auth Error Callout */}
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-[14px] bg-[#FF3B30]/[0.1] px-3.5 py-3 text-[13.5px] font-medium leading-[1.4] text-[#C81E1E] ring-1 ring-[#FF3B30]/20"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D70015]" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              {/* Positive Confirmation Callout */}
              {statusMessage && !error && (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-[14px] bg-[#34C759]/[0.12] px-3.5 py-3 text-[13.5px] font-medium leading-[1.4] text-[#1D7A36] ring-1 ring-[#34C759]/25"
                >
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#248A3D]" aria-hidden="true" />
                  <span>{statusMessage}</span>
                </div>
              )}

              {/* Primary iOS Submit CTA */}
              <button
                type="submit"
                id="go"
                disabled={isSubmitting}
                className="group/cta flex h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] border-0 bg-[#007AFF] text-[16px] font-semibold tracking-[-0.01em] text-white shadow-[0_6px_16px_-4px_rgba(0,122,255,0.42)] transition-all hover:bg-[#0066D6] active:scale-[0.985] disabled:cursor-wait disabled:opacity-65"
              >
                {isSubmitting && <LoaderCircle className="h-[18px] w-[18px] animate-spin" aria-hidden="true" />}
                <span>
                  {isSubmitting
                    ? mode === 'signup'
                      ? 'Creating account…'
                      : 'Signing in…'
                    : mode === 'signup'
                      ? 'Create Account'
                      : 'Sign In'}
                </span>
                {!isSubmitting && (
                  <ArrowRight
                    className="h-[18px] w-[18px] transition-transform duration-200 group-hover/cta:translate-x-0.5"
                    strokeWidth={2.1}
                    aria-hidden="true"
                  />
                )}
              </button>
            </form>

            {/* Hairline Divider */}
            <div className="my-5 flex items-center gap-3 text-[12px] font-medium text-[#6E6E73]">
              <div className="h-[0.5px] flex-1 bg-[#C6C6C8]/80" />
              <span>or</span>
              <div className="h-[0.5px] flex-1 bg-[#C6C6C8]/80" />
            </div>

            {/* Continue with Google Button */}
            <button
              type="button"
              aria-label="Continue with Google"
              disabled={isGooglePending}
              onClick={() => void handleSocial()}
              className="flex h-[50px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-[14px] bg-white text-[15.5px] font-semibold text-[#1C1C1E] ring-1 ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:bg-[#FAFAFC] active:scale-[0.985] disabled:cursor-wait disabled:opacity-65"
            >
              {isGooglePending ? (
                <LoaderCircle className="h-5 w-5 animate-spin text-[#007AFF]" aria-hidden="true" />
              ) : (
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
              )}
              <span>{isGooglePending ? 'Opening Google…' : 'Continue with Google'}</span>
            </button>

            {/* Quick Mode Switch Link + Quiet Workshop Metadata */}
            <div className="mt-5 text-center text-[14px] font-medium text-[#6E6E73]">
              {mode === 'signup' ? (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="cursor-pointer font-semibold text-[#007AFF] hover:underline"
                  >
                    Sign in
                  </button>
                </>
              ) : (
                <>
                  New to Rofik Godi?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className="cursor-pointer font-semibold text-[#007AFF] hover:underline"
                  >
                    Create account
                  </button>
                </>
              )}
            </div>

            <p className="mt-4 text-center text-[12px] text-[#8E8E93]">
              Store pickup orders · Free workshop fitment · Berhampore
            </p>
          </section>
        </div>
      </main>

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
  );
};
