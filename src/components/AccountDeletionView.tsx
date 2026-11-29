import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BellOff,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Heart,
  HelpCircle,
  Loader2,
  Mail,
  Package,
  ShieldCheck,
  Trash2,
  UserRound,
} from 'lucide-react';
import {
  cancelAccountDeletion,
  getMyAccountDeletionRequest,
  requestAccountDeletion,
  sendAccountDeletionEmail,
  type AccountDeletionRequest,
} from '../lib/supabaseAccountDeletion';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';

export interface AccountDeletionViewProps {
  onBack: () => void;
  isAuthenticated: boolean;
  onOpenContactSupport?: () => void;
  onOpenNotificationSettings?: () => void;
  onOpenPrivacyPage?: () => void;
  onOpenOrders?: () => void;
}

const DELETION_REASONS = [
  {
    id: 'I no longer use the app',
    label: 'I no longer use the app',
    hint: 'Finished shopping or switched bikes',
  },
  {
    id: 'Too many notifications',
    label: 'Too many notifications',
    hint: 'Offers or inbox alerts feel noisy',
  },
  {
    id: 'Privacy concerns',
    label: 'Privacy concerns',
    hint: 'Want tighter control over account data',
  },
  {
    id: 'I found another service',
    label: 'I found another service',
    hint: 'Using a different store or workshop',
  },
  {
    id: 'Other',
    label: 'Other reason',
    hint: 'Share details in feedback below',
  },
] as const;

const GRACE_PERIOD_DAYS = 7;

const formatDate = (value: string | Date) =>
  new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(typeof value === 'string' ? new Date(value) : value);

export const AccountDeletionView: React.FC<AccountDeletionViewProps> = ({
  onBack,
  isAuthenticated,
  onOpenContactSupport,
  onOpenNotificationSettings,
  onOpenPrivacyPage,
  onOpenOrders,
}) => {
  const cachedDeletion = isAuthenticated
    ? readSwrCache<{ request: AccountDeletionRequest | null }>('user:account-deletion')
    : undefined;
  const [request, setRequest] = useState<AccountDeletionRequest | null>(() => cachedDeletion?.request ?? null);
  const [loading, setLoading] = useState(() => Boolean(isAuthenticated && cachedDeletion === undefined));
  const [saving, setSaving] = useState(false);
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState('');
  const [understood, setUnderstood] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    const cached = readSwrCache<{ request: AccountDeletionRequest | null }>('user:account-deletion');
    if (cached !== undefined) {
      setRequest(cached.request);
      setLoading(false);
    } else {
      setLoading(true);
    }
    void getMyAccountDeletionRequest()
      .then(({ data, error: loadError }) => {
        if (!active) return;
        const next = data?.status === 'scheduled' ? data : null;
        setRequest(next);
        if (!loadError) writeSwrCache('user:account-deletion', { request: next });
        setError(loadError);
      })
      .catch(() => {
        if (active && cached === undefined) setError('We could not load your account status. Please try again.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  const projectedDeletionDate = useMemo(
    () => formatDate(new Date(Date.now() + GRACE_PERIOD_DAYS * 86_400_000)),
    [],
  );

  const daysRemaining = useMemo(() => {
    if (!request) return GRACE_PERIOD_DAYS;
    return Math.max(
      0,
      Math.ceil((new Date(request.scheduled_for).getTime() - Date.now()) / 86_400_000),
    );
  }, [request]);

  const graceProgressPercent = useMemo(() => {
    if (!request) return 0;
    const elapsed = Math.min(GRACE_PERIOD_DAYS, Math.max(0, GRACE_PERIOD_DAYS - daysRemaining));
    return Math.round((elapsed / GRACE_PERIOD_DAYS) * 100);
  }, [daysRemaining, request]);

  const handleRequest = async () => {
    if (!understood) {
      setError('Confirm the checkbox above before scheduling account deletion.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    const result = await requestAccountDeletion(reason, feedback);
    if (result.error) {
      setError(result.error);
    } else if (result.scheduledFor) {
      const nextRequest: AccountDeletionRequest = {
        user_id: '',
        status: 'scheduled',
        requested_at: new Date().toISOString(),
        scheduled_for: result.scheduledFor,
        cancelled_at: null,
        reason: reason || null,
        feedback: feedback || null,
      };
      setRequest(nextRequest);
      writeSwrCache('user:account-deletion', { request: nextRequest });
      setNotice(
        'Deletion request scheduled. Your account remains active and you can cancel any time over the next 7 days.',
      );
      const emailResult = await sendAccountDeletionEmail('scheduled');
      if (!emailResult.sent) setError(emailResult.error);
    }
    setSaving(false);
  };

  const handleCancel = async () => {
    setSaving(true);
    setError('');
    const result = await cancelAccountDeletion();
    if (result.error || !result.cancelled) {
      setError(result.error || 'We could not cancel the request. Please try again.');
    } else {
      setRequest(null);
      writeSwrCache('user:account-deletion', { request: null });
      setUnderstood(false);
      setNotice('Deletion request cancelled. Your account and saved items remain active.');
      const emailResult = await sendAccountDeletionEmail('cancelled');
      if (!emailResult.sent) setError(emailResult.error);
    }
    setSaving(false);
  };

  return (
    <div className="ios-glass-canvas bg-[#F2F2F7] min-h-full w-full max-w-full flex-1 overflow-x-hidden font-sans text-[#1C1C1E]">
      {/* Sticky Apple iOS Classic Glass Sub-Page Header */}
      <header
        data-purpose="page-header"
        className="ios-glass-bar sticky top-0 z-20 relative isolate overflow-hidden pt-[env(safe-area-inset-top)] text-[#1C1C1E]"
      >
        <div className="relative z-10 mx-auto flex w-full max-w-4xl items-center gap-3 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to settings"
            className="ios-glass-pill grid h-11 w-11 shrink-0 place-items-center rounded-full text-[#007AFF] transition-colors hover:bg-white/95 active:scale-95 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#007AFF]/35"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#FF3B30]">
              Account &amp; Privacy
            </p>
            <h1 className="truncate text-lg sm:text-xl font-extrabold tracking-tight text-[#1C1C1E]">
              Delete account
            </h1>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl px-4 pb-[max(2.75rem,env(safe-area-inset-bottom))] pt-5 sm:px-6 sm:pt-7">
        {/* Status & Validation Feedback */}
        {notice && (
          <div
            role="status"
            className="mb-5 flex items-start gap-2.5 rounded-2xl border border-[#34C759]/25 bg-[#34C759]/[0.1] px-4 py-3 text-xs sm:text-sm font-semibold leading-relaxed text-[#1B7A37]"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#34C759]" />
            <span>{notice}</span>
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 rounded-2xl border border-[#FF9500]/25 bg-[#FF9500]/[0.1] px-4 py-3 text-xs sm:text-sm font-semibold leading-relaxed text-[#9A5200]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF9500]" />
            <span>{error}</span>
          </div>
        )}

        {!isAuthenticated ? (
          <section className="mx-auto max-w-md rounded-2xl bg-white ring-1 ring-black/[0.05] p-6 sm:p-8 text-center shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="mx-auto ios-icon-tile h-10 w-10 rounded-[10px] bg-[#FF3B30] text-white">
              <UserRound className="h-5 w-5" strokeWidth={2} />
            </div>
            <h2 className="mt-4 text-lg font-black text-[#1C1C1E]">
              Sign in to manage account deletion
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#636366]">
              Self-serve account deletion is available once you sign in to your customer profile.
            </p>
            <button
              type="button"
              onClick={onBack}
              className="mt-5 min-h-11 w-full rounded-2xl bg-[#007AFF] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#0066D6] cursor-pointer"
            >
              Back to settings
            </button>
          </section>
        ) : loading ? (
          <div
            role="status"
            aria-label="Loading account deletion status"
            className="grid grid-cols-1 gap-5 lg:grid-cols-12"
          >
            <div className="space-y-4 lg:col-span-5">
              <div className="skeleton-shimmer h-40 rounded-2xl bg-white ring-1 ring-black/[0.05]" />
              <div className="skeleton-shimmer h-56 rounded-2xl bg-white ring-1 ring-black/[0.05]" />
            </div>
            <div className="space-y-4 lg:col-span-7">
              <div className="skeleton-shimmer h-80 rounded-2xl bg-white ring-1 ring-black/[0.05]" />
            </div>
          </div>
        ) : request ? (
          /* ===================== SCHEDULED GRACE PERIOD STATE ===================== */
          <div className="mx-auto max-w-2xl space-y-5">
            <section className="rounded-2xl bg-white ring-1 ring-[#FF3B30]/20 p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-3.5">
                  <div className="ios-icon-tile h-9 w-9 shrink-0 rounded-[9px] bg-[#FF9500] text-white">
                    <Clock3 className="h-[18px] w-[18px]" strokeWidth={2} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#FF3B30]">
                      Grace period active
                    </p>
                    <h2 className="mt-1 text-xl font-black tracking-tight text-[#1C1C1E] tabular-nums">
                      {daysRemaining} {daysRemaining === 1 ? 'day' : 'days'} left before permanent removal
                    </h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#636366]">
                      Nothing has been deleted yet. Your account is scheduled for permanent removal on{' '}
                      <strong className="font-bold text-[#1C1C1E] tabular-nums">
                        {formatDate(request.scheduled_for)}
                      </strong>
                      .
                    </p>
                  </div>
                </div>
              </div>

              {/* 7-Day Grace Progress Track */}
              <div className="mt-5 pt-4 border-t border-[#E5E5EA]">
                <div className="flex items-center justify-between text-xs font-semibold text-[#636366] mb-2 tabular-nums">
                  <span>Requested {formatDate(request.requested_at)}</span>
                  <span>Deletes {formatDate(request.scheduled_for)}</span>
                </div>
                <div
                  aria-hidden="true"
                  className="h-2 w-full overflow-hidden rounded-full bg-[#FF3B30]/15"
                >
                  <div
                    className="h-full rounded-full bg-[#FF3B30] transition-all duration-300"
                    style={{ width: `${Math.max(8, graceProgressPercent)}%` }}
                  />
                </div>

                {request.reason && (
                  <p className="mt-3 text-xs text-[#636366]">
                    <span className="font-bold text-[#1C1C1E]">Selected reason:</span>{' '}
                    {request.reason}
                  </p>
                )}
              </div>

              <div className="mt-5 flex items-center gap-2.5 rounded-xl bg-[#F2F2F7] px-3.5 py-2.5 text-xs font-medium text-[#1C1C1E]">
                <span className="ios-icon-tile h-7 w-7 shrink-0 rounded-[7px] bg-[#FF3B30] text-white">
                  <CalendarDays className="h-4 w-4" strokeWidth={2} />
                </span>
                <span>
                  Cancel anytime before {formatDate(request.scheduled_for)} to keep your orders,
                  wishlist, and profile intact.
                </span>
              </div>
            </section>

            <div className="flex flex-col-reverse gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={onBack}
                className="min-h-12 flex-1 rounded-2xl bg-white ring-1 ring-black/[0.06] px-4 py-3 text-sm font-bold text-[#1C1C1E] transition-colors hover:bg-[#F2F2F7] cursor-pointer"
              >
                Back to settings
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleCancel()}
                className="min-h-12 flex-[1.4] flex items-center justify-center gap-2 rounded-2xl bg-[#007AFF] px-5 py-3 text-sm font-bold text-white transition-all hover:bg-[#0066D6] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {saving ? 'Restoring account…' : 'Keep my account & cancel deletion'}
              </button>
            </div>
          </div>
        ) : (
          /* ===================== REQUEST DELETION FLOW ===================== */
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            {/* Left Column: Clear Consequence Summary & 7-Day Timeline */}
            <div className="space-y-4 lg:col-span-5">
              {/* Calm Introductory Hero Card */}
              <section className="rounded-2xl bg-white ring-1 ring-black/[0.05] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <div className="flex items-start gap-3.5">
                  <div className="ios-icon-tile h-9 w-9 shrink-0 rounded-[9px] bg-[#FF3B30] text-white">
                    <Trash2 className="h-[18px] w-[18px]" strokeWidth={2} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-lg font-black tracking-tight text-[#1C1C1E]">
                      Before you delete your account
                    </h2>
                    <p className="mt-1 text-xs sm:text-sm leading-relaxed text-[#636366]">
                      Submitting this starts a{' '}
                      <strong className="font-bold text-[#1C1C1E]">7-day grace period</strong>.
                      Your data stays intact until{' '}
                      <strong className="font-bold text-[#1C1C1E] tabular-nums">
                        {projectedDeletionDate}
                      </strong>
                      .
                    </p>
                  </div>
                </div>

                {/* 3-Step Timeline */}
                <ol
                  aria-label="Account deletion timeline"
                  className="mt-4 space-y-3 border-t border-[#E5E5EA] pt-4 text-xs"
                >
                  <li className="flex items-start gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-[#FF3B30] text-xs font-extrabold text-white tabular-nums">
                      1
                    </span>
                    <div>
                      <p className="font-bold text-[#1C1C1E]">Request scheduled today</p>
                      <p className="text-[#636366]">
                        You receive an email confirmation with your cancellation link.
                      </p>
                    </div>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-[#FF9500] text-xs font-extrabold text-white tabular-nums">
                      2
                    </span>
                    <div>
                      <p className="font-bold text-[#1C1C1E]">7-day grace window</p>
                      <p className="text-[#636366]">
                        Your account remains active and you can cancel with one tap.
                      </p>
                    </div>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-[#8E8E93] text-xs font-extrabold text-white tabular-nums">
                      3
                    </span>
                    <div>
                      <p className="font-bold text-[#1C1C1E]">
                        Permanent removal ({projectedDeletionDate})
                      </p>
                      <p className="text-[#636366]">
                        Profile and saved personal data are permanently erased.
                      </p>
                    </div>
                  </li>
                </ol>
              </section>

              {/* Transparent Data Impact Breakdown */}
              <section className="rounded-2xl bg-white ring-1 ring-black/[0.05] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <h3 className="text-sm font-extrabold text-[#1C1C1E]">
                  What happens to your data
                </h3>
                <div className="mt-3 divide-y divide-[#E5E5EA]">
                  {[
                    {
                      icon: UserRound,
                      tone: 'bg-[#FF3B30] text-white',
                      label: 'Profile & phone removed',
                      detail: 'Name, mobile number, and sign-in credentials',
                    },
                    {
                      icon: Heart,
                      tone: 'bg-[#FF3B30] text-white',
                      label: 'Wishlist & stock alerts cleared',
                      detail: 'Saved covers, preferences, and alert subscriptions',
                    },
                    {
                      icon: Mail,
                      tone: 'bg-[#5856D6] text-white',
                      label: 'Inbox & support threads removed',
                      detail: 'Notifications and chat conversations',
                    },
                    {
                      icon: Package,
                      tone: 'bg-[#8E8E93] text-white',
                      label: 'Order records anonymized',
                      detail: 'Retained without your name or contact info for billing records',
                    },
                  ].map(({ icon: Icon, tone, label, detail }) => (
                    <div key={label} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                      <span
                        className={`ios-icon-tile h-8 w-8 shrink-0 rounded-[8px] ${tone}`}
                      >
                        <Icon className="h-[18px] w-[18px]" strokeWidth={2} />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#1C1C1E]">{label}</p>
                        <p className="mt-0.5 text-[11.5px] leading-snug text-[#636366]">{detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Quick Alternatives Before Deleting */}
              {(onOpenNotificationSettings || onOpenContactSupport || onOpenPrivacyPage || onOpenOrders) && (
                <section className="rounded-2xl bg-white ring-1 ring-black/[0.05] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                  <h3 className="text-sm font-extrabold text-[#1C1C1E]">
                    Try these quick fixes instead
                  </h3>
                  <p className="mt-0.5 text-xs text-[#636366]">
                    Solve common issues without losing your saved orders or wishlist.
                  </p>
                  <div className="mt-3 overflow-hidden rounded-xl border border-[#E5E5EA] divide-y divide-[#E5E5EA]">
                    {onOpenNotificationSettings && (
                      <button
                        type="button"
                        onClick={onOpenNotificationSettings}
                        className="flex w-full min-h-11 items-center justify-between bg-white px-3.5 py-2.5 text-left text-xs font-bold text-[#1C1C1E] transition-colors hover:bg-[#F2F2F7] cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5">
                          <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#FF9500] text-white">
                            <BellOff className="h-[18px] w-[18px]" strokeWidth={2} />
                          </span>
                          <span>Mute promotional notifications</span>
                        </span>
                        <span className="text-[11px] font-semibold text-[#007AFF]">Manage</span>
                      </button>
                    )}
                    {onOpenOrders && (
                      <button
                        type="button"
                        onClick={onOpenOrders}
                        className="flex w-full min-h-11 items-center justify-between bg-white px-3.5 py-2.5 text-left text-xs font-bold text-[#1C1C1E] transition-colors hover:bg-[#F2F2F7] cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5">
                          <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#007AFF] text-white">
                            <Package className="h-[18px] w-[18px]" strokeWidth={2} />
                          </span>
                          <span>Check open order status</span>
                        </span>
                        <span className="text-[11px] font-semibold text-[#007AFF]">View</span>
                      </button>
                    )}
                    {onOpenContactSupport && (
                      <button
                        type="button"
                        onClick={onOpenContactSupport}
                        className="flex w-full min-h-11 items-center justify-between bg-white px-3.5 py-2.5 text-left text-xs font-bold text-[#1C1C1E] transition-colors hover:bg-[#F2F2F7] cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5">
                          <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#5856D6] text-white">
                            <HelpCircle className="h-[18px] w-[18px]" strokeWidth={2} />
                          </span>
                          <span>Talk to workshop support</span>
                        </span>
                        <span className="text-[11px] font-semibold text-[#007AFF]">Contact</span>
                      </button>
                    )}
                    {onOpenPrivacyPage && (
                      <button
                        type="button"
                        onClick={onOpenPrivacyPage}
                        className="flex w-full min-h-11 items-center justify-between bg-white px-3.5 py-2.5 text-left text-xs font-bold text-[#1C1C1E] transition-colors hover:bg-[#F2F2F7] cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5">
                          <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#30B0C7] text-white">
                            <ShieldCheck className="h-[18px] w-[18px]" strokeWidth={2} />
                          </span>
                          <span>Review our privacy policy</span>
                        </span>
                        <span className="text-[11px] font-semibold text-[#007AFF]">Read</span>
                      </button>
                    )}
                  </div>
                </section>
              )}
            </div>

            {/* Right Column: Interactive Feedback & Explicit Confirmation */}
            <div className="space-y-4 lg:col-span-7">
              <section className="rounded-2xl bg-white ring-1 ring-black/[0.05] p-5 sm:p-6 space-y-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                {/* Reason Selection */}
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="text-sm font-extrabold text-[#1C1C1E]">
                      Why are you leaving?
                    </h2>
                    <span className="text-[11px] font-medium text-[#8E8E93]">Optional</span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#636366]">
                    Your response helps us improve seat fitment, orders, and alerts.
                  </p>

                  <div
                    role="radiogroup"
                    aria-label="Reason for leaving"
                    className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2"
                  >
                    {DELETION_REASONS.map((item) => {
                      const isSelected = reason === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={() => setReason(isSelected ? '' : item.id)}
                          className={`min-h-11 flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                            isSelected
                              ? 'border-[#007AFF] bg-[#007AFF]/[0.07] text-[#1C1C1E]'
                              : 'border-[#E5E5EA] bg-white hover:bg-[#F2F2F7] text-[#1C1C1E]'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                              isSelected
                                ? 'border-[#007AFF] bg-[#007AFF]'
                                : 'border-[#C7C7CC] bg-white'
                            }`}
                          >
                            {isSelected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-xs font-bold leading-snug">
                              {item.label}
                            </span>
                            <span className="mt-0.5 block text-[11px] text-[#636366]">
                              {item.hint}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Contextual Shortcut Based on Selected Reason */}
                  {reason === 'Too many notifications' && onOpenNotificationSettings && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#007AFF]/20 bg-[#007AFF]/[0.07] px-3.5 py-2.5 text-xs">
                      <span className="font-medium text-[#1C1C1E]">
                        You can turn off promotional alerts without deleting your account.
                      </span>
                      <button
                        type="button"
                        onClick={onOpenNotificationSettings}
                        className="font-bold text-[#007AFF] underline underline-offset-2 cursor-pointer"
                      >
                        Adjust notification settings
                      </button>
                    </div>
                  )}

                  {reason === 'Privacy concerns' && onOpenPrivacyPage && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E5EA] bg-[#F2F2F7] px-3.5 py-2.5 text-xs">
                      <span className="font-medium text-[#1C1C1E]">
                        Review exactly what Rofik Godi Centre stores and why.
                      </span>
                      <button
                        type="button"
                        onClick={onOpenPrivacyPage}
                        className="font-bold text-[#007AFF] underline underline-offset-2 cursor-pointer"
                      >
                        Open privacy policy
                      </button>
                    </div>
                  )}
                </div>

                {/* Additional Feedback */}
                <div className="border-t border-[#E5E5EA] pt-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <label
                      htmlFor="delete-account-feedback"
                      className="text-xs font-extrabold text-[#1C1C1E]"
                    >
                      Additional feedback
                    </label>
                    <span className="text-[11px] font-medium text-[#8E8E93] tabular-nums">
                      Optional · {feedback.length}/300
                    </span>
                  </div>
                  <textarea
                    id="delete-account-feedback"
                    value={feedback}
                    maxLength={300}
                    onChange={(event) => setFeedback(event.target.value)}
                    rows={3}
                    placeholder="Tell us what could have made your experience better"
                    className="mt-2 w-full resize-none rounded-xl border border-[#E5E5EA] bg-[#F2F2F7] px-3.5 py-2.5 text-base sm:text-sm font-medium text-[#1C1C1E] outline-hidden transition placeholder:text-[#8E8E93] focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/15"
                  />
                </div>

                {/* Explicit Acknowledgement & Dual Actions */}
                <div className="border-t border-[#E5E5EA] pt-4 space-y-4">
                  <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#E5E5EA] bg-[#F2F2F7] p-3.5 transition-colors hover:border-[#FF3B30]/40">
                    <input
                      type="checkbox"
                      checked={understood}
                      onChange={(event) => {
                        setUnderstood(event.target.checked);
                        if (event.target.checked && error) setError('');
                      }}
                      className="mt-0.5 h-5 w-5 shrink-0 rounded border-[#C7C7CC] accent-[#FF3B30] text-[#FF3B30] focus:ring-[#FF3B30]"
                    />
                    <span className="text-xs leading-relaxed text-[#1C1C1E]">
                      I understand that this schedules my account for permanent deletion on{' '}
                      <strong className="font-bold text-[#1C1C1E] tabular-nums">
                        {projectedDeletionDate}
                      </strong>
                      , and I can cancel any time within 7 days.
                    </span>
                  </label>

                  <div className="flex flex-col-reverse gap-2.5 sm:flex-row">
                    <button
                      type="button"
                      onClick={onBack}
                      className="min-h-12 flex-1 rounded-2xl bg-[#007AFF] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#0066D6] cursor-pointer"
                    >
                      Keep my account
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleRequest()}
                      className={`min-h-12 flex-[1.3] flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
                        understood
                          ? 'bg-[#FF3B30] text-white shadow-sm hover:bg-[#E0352B]'
                          : 'bg-[#FF3B30]/12 text-[#FF3B30] hover:bg-[#FF3B30]/20'
                      }`}
                    >
                      {saving ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                      {saving ? 'Scheduling deletion…' : 'Schedule account deletion'}
                    </button>
                  </div>
                </div>
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
