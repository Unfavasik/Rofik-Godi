import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Star, Globe, Bell, Tag, Truck, MessageCircle, Package, Heart, ShieldCheck, Share2, Search, ChevronDown, ShoppingBag, MapPin, CreditCard, Wrench, HelpCircle, Clock3, Phone, CheckCircle2, Trash2, ExternalLink, Layers3, Award, Download, Loader2, Rocket, Check } from 'lucide-react';
import { PrivacyPolicyView } from './PrivacyPolicyView';
import { TermsConditionsView } from './TermsConditionsView';
import { PersonalDataView } from './PersonalDataView';
import { loadCustomerCouponOffers, type CustomerCouponOffer } from '../lib/supabaseCoupons';
import { CouponDetailsView } from './CouponDetailsView';
import { WORKSHOP_INFO } from '../data/products';
import { readCustomerAppPreferences, saveCustomerAppPreferences, type CustomerNotificationPreferences, type PreferredLanguage } from '../lib/customerPreferences';
import { translate, useI18n } from '../lib/i18n';
import type { SettingsSectionRoute } from '../lib/appRoutes';
import { AccountDeletionView } from './AccountDeletionView';
import { SettingsCouponsSkeleton, SettingsPageSkeleton } from './AccountPageSkeleton';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';
import { SrishtiLabsLogo } from './SrishtiLabsLogo';
import { subscribePullToRefresh } from '../lib/pullToRefresh';
import { useAppUpdate, type AppUpdateInfo } from '../hooks/useAppUpdate';
import { useApkInstaller } from '../hooks/useApkInstaller';
import { getSettingsUpdateCardMotion } from '../lib/appUpdateMotion';
import { sanitizeUrl } from '../lib/security';
import { IosToast } from './IosToast';

interface SettingsViewProps {
  onBack: () => void;
  onLogout?: () => void | Promise<void>;
  onOpenOrders?: () => void;
  onOpenSupportRequests?: (requestId?: string) => void;
  onOpenContactSupport?: () => void;
  currentUserId?: string;
  onOpenWishlist?: () => void;
  onOpenStoreInfo?: () => void;
  onOpenShop?: () => void;
  onOpenPrivacyPage?: () => void;
  onOpenTermsPage?: () => void;
  onOpenPersonalData?: () => void;
  /** Active settings sub-section, driven by the router (/settings/notifications, /settings/app, ...). */
  activeSection?: SettingsSectionRoute | null;
  /** Navigate to a settings sub-section route. Falls back to local state when omitted. */
  onOpenSection?: (section: SettingsSectionRoute) => void;
  /** Return from a sub-section to the /settings hub. */
  onCloseSection?: () => void;
  isAuthenticated: boolean;
  isLoading?: boolean;
  pwaInstallCard?: React.ReactNode;
  pendingAppUpdate?: AppUpdateInfo | null;
  onStartAppUpdate?: () => void;
}

const ChevronRight = () => (
  <svg className="w-4.5 h-4.5 text-[#C7C7CC] stroke-[2.25] shrink-0 transition-transform group-hover/row:translate-x-0.5 group-hover/row:text-[#007AFF]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path d="M8.25 4.5l7.5 7.5-7.5 7.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const BackArrow = () => (
  <svg className="w-5.5 h-5.5 stroke-[2.25]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path d="M15.75 19.5L8.25 12l7.5-7.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

interface SettingsRowProps {
  icon: React.ReactNode;
  iconBg: string;
  title: string;
  subtitle: string;
  badge?: string;
  onClick: () => void;
  danger?: boolean;
}

const SettingsRow: React.FC<SettingsRowProps> = ({ icon, iconBg, title, subtitle, badge, onClick, danger }) => (
  <button
    onClick={onClick}
    type="button"
    className={`group/row w-full min-h-[56px] flex items-center justify-between px-4 py-3 hover:bg-[#F2F2F7]/60 active:bg-[#E5E5EA]/70 transition-colors duration-150 text-left ${
      danger ? 'hover:bg-[#FF3B30]/[0.06]' : ''
    }`}
  >
    <div className="flex items-center gap-3 min-w-0 pr-2">
      <div className={`ios-icon-tile h-8 w-8 rounded-[8px] flex items-center justify-center flex-shrink-0 ${iconBg}`}>{icon}</div>
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <h2 className={`text-[15px] font-semibold tracking-[-0.01em] leading-snug truncate ${danger ? 'text-[#FF3B30]' : 'text-[#1C1C1E]'}`}>{title}</h2>
          {badge && (
            <span className="shrink-0 rounded-full bg-black/[0.06] px-2 py-0.5 text-[12px] font-medium tracking-[0.04em] text-[#6B7280] tabular-nums">
              {badge}
            </span>
          )}
        </div>
        <p className="text-[14px] text-[#6B7280] font-normal leading-[1.45] truncate mt-0.5">{subtitle}</p>
      </div>
    </div>
    <ChevronRight />
  </button>
);

const SettingsGroup: React.FC<{ label: string; children: React.ReactNode; lightLabel?: boolean }> = ({ label, children }) => (
  <section className="space-y-2">
    <h2 className="px-4 text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">{label}</h2>
    <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] divide-y divide-[#E5E5EA]">{children}</div>
  </section>
);

interface SectionPageProps {
  title: string;
  subtitle: string;
  eyebrow?: string;
  onBack: () => void;
  children: React.ReactNode;
}

/** Full-screen shell for routed settings sub-sections. */
const SectionPage: React.FC<SectionPageProps> = ({ title, subtitle, eyebrow = 'Settings', onBack, children }) => (
  <div className="ios-glass-canvas w-full max-w-full flex-1 overflow-x-hidden min-h-full flex flex-col animate-fade-in font-sans text-[#1C1C1E]">
    <section className="ios-glass-bar sticky top-0 z-20 relative isolate overflow-hidden px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 sm:px-6" data-purpose="page-header">
      <div className="relative z-10 mx-auto flex w-full max-w-3xl items-center gap-3">
        <button
          onClick={onBack}
          aria-label="Back to settings"
          className="ios-glass-pill h-10 w-10 rounded-full text-[#007AFF] hover:bg-white/95 flex items-center justify-center transition-all active:scale-95 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]/35 cursor-pointer"
          type="button"
        >
          <BackArrow />
        </button>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
            <span className="font-semibold text-[#007AFF]">Settings</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{eyebrow}</span>
          </p>
          <h1 className="mt-0.5 text-[26px] sm:text-[28px] font-bold text-[#111827] tracking-[-0.02em] leading-[1.12] truncate">{title}</h1>
          <p className="text-[14px] text-[#6B7280] font-normal leading-[1.45] truncate">{subtitle}</p>
        </div>
      </div>
    </section>
    <div className="relative flex-1 flex flex-col">
      <div className="relative z-10 mx-auto w-full max-w-3xl flex-1 px-4 pb-[max(3rem,env(safe-area-inset-bottom))] pt-4 space-y-3.5 sm:px-6">{children}</div>
    </div>
  </div>
);

export const SettingsView: React.FC<SettingsViewProps> = ({
  onBack,
  onLogout,
  onOpenOrders,
  onOpenWishlist,
  onOpenContactSupport,
  currentUserId,
  onOpenStoreInfo,
  onOpenShop,
  onOpenPrivacyPage,
  onOpenTermsPage,
  onOpenPersonalData,
  activeSection = null,
  onOpenSection,
  onCloseSection,
  isAuthenticated,
  isLoading = false,
  pwaInstallCard,
  pendingAppUpdate,
  onStartAppUpdate,
}) => {
  const { t } = useI18n();
  const prefersReducedMotion = Boolean(useReducedMotion());
  const updateCardMotion = getSettingsUpdateCardMotion(prefersReducedMotion);
  const hookAppUpdate = useAppUpdate();
  const resolvedAppUpdate = pendingAppUpdate !== undefined ? pendingAppUpdate : hookAppUpdate.pendingUpdate;
  const {
    phase: updatePhase,
    percent: updatePercent,
    busy: updateBusy,
    hasInAppUpdater,
    startInstall,
  } = useApkInstaller(resolvedAppUpdate);
  const safeAppUpdateUrl = resolvedAppUpdate
    ? sanitizeUrl(resolvedAppUpdate.apkUrl, { allowRelative: false })
    : null;
  const handleStartAppUpdate = () => {
    if (onStartAppUpdate) {
      onStartAppUpdate();
      return;
    }
    void startInstall();
  };
  const updateCtaLabel =
    updatePhase === 'downloading'
      ? 'Downloading…'
      : updatePhase === 'installing'
        ? 'Install again'
        : updatePhase === 'error'
          ? 'Try again'
          : 'Update now';
  const [localSection, setLocalSection] = useState<SettingsSectionRoute | null>(null);
  const section = activeSection ?? localSection;
  const savedHubScrollYRef = useRef<number | null>(null);
  const previousSectionRef = useRef<SettingsSectionRoute | null>(section);

  const openSection = (next: SettingsSectionRoute) => {
    if (!section && typeof window !== 'undefined') {
      savedHubScrollYRef.current = window.scrollY;
    }
    if (onOpenSection) onOpenSection(next);
    else setLocalSection(next);
  };
  const closeSection = () => {
    if (onCloseSection) onCloseSection();
    else setLocalSection(null);
  };

  const [activeDialog, setActiveDialog] = useState<'logout' | 'privacy' | 'terms' | 'personal-data' | null>(null);

  // States for sub-pages
  const [copiedCoupon, setCopiedCoupon] = useState<string | null>(null);
  const [selectedCouponOffer, setSelectedCouponOffer] = useState<CustomerCouponOffer | null>(null);
  const [couponOffers, setCouponOffers] = useState<CustomerCouponOffer[]>(
    () => readSwrCache<CustomerCouponOffer[]>('public:customer-coupons') ?? [],
  );
  const [couponOffersLoading, setCouponOffersLoading] = useState(
    () => readSwrCache('public:customer-coupons') === undefined,
  );
  const [couponOffersError, setCouponOffersError] = useState('');
  const preferenceOwnerId = currentUserId || 'guest-user';
  const [notificationState, setNotificationState] = useState<CustomerNotificationPreferences>(() => readCustomerAppPreferences(preferenceOwnerId).notifications);
  const [language, setLanguage] = useState<PreferredLanguage>(() => readCustomerAppPreferences(preferenceOwnerId).language);
  const [hapticFeedback, setHapticFeedback] = useState(() => readCustomerAppPreferences(preferenceOwnerId).hapticFeedback);
  const [settingsNotice, setSettingsNotice] = useState('');
  const settingsNoticeTimerRef = useRef<number | null>(null);
  const [logoutConfirmed, setLogoutConfirmed] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const [copyError, setCopyError] = useState('');
  const [faqQuery, setFaqQuery] = useState('');
  const [openFaq, setOpenFaq] = useState<string | null>(null);

  useEffect(() => () => {
    if (settingsNoticeTimerRef.current !== null) window.clearTimeout(settingsNoticeTimerRef.current);
  }, []);

  const showSettingsNotice = (message: string) => {
    setSettingsNotice(message);
    if (settingsNoticeTimerRef.current !== null) window.clearTimeout(settingsNoticeTimerRef.current);
    settingsNoticeTimerRef.current = window.setTimeout(() => {
      setSettingsNotice('');
      settingsNoticeTimerRef.current = null;
    }, 3200);
  };

  const dismissSettingsNotice = () => {
    if (settingsNoticeTimerRef.current !== null) {
      window.clearTimeout(settingsNoticeTimerRef.current);
      settingsNoticeTimerRef.current = null;
    }
    setSettingsNotice('');
  };

  useEffect(() => {
    const syncPreferences = () => {
      const preferences = readCustomerAppPreferences(preferenceOwnerId);
      setNotificationState(preferences.notifications);
      setLanguage(preferences.language);
      setHapticFeedback(preferences.hapticFeedback);
    };
    syncPreferences();
    return subscribePullToRefresh(syncPreferences);
  }, [preferenceOwnerId]);

  // Start sub-section pages at the top, and restore the exact Settings hub scroll position when returning.
  useLayoutEffect(() => {
    const prev = previousSectionRef.current;
    previousSectionRef.current = section;
    if (typeof window === 'undefined') return;
    if (section && !prev) {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      return;
    }
    if (!section && prev && savedHubScrollYRef.current !== null) {
      const targetY = savedHubScrollYRef.current;
      window.scrollTo({ top: targetY, left: 0, behavior: 'auto' });
      const frame = window.requestAnimationFrame(() => {
        window.scrollTo({ top: targetY, left: 0, behavior: 'auto' });
      });
      return () => window.cancelAnimationFrame(frame);
    }
  }, [section]);

  useEffect(() => {
    if (section !== 'coupons') return;
    let active = true;
    const cached = readSwrCache<CustomerCouponOffer[]>('public:customer-coupons');
    if (cached !== undefined) {
      setCouponOffers(cached);
      setCouponOffersLoading(false);
    } else {
      setCouponOffersLoading(true);
    }
    setCouponOffersError('');
    const fetchCouponOffers = () =>
      loadCustomerCouponOffers().then(({ data, error }) => {
        if (!active) return;
        setCouponOffers(data);
        setCouponOffersError(error);
        if (!error) writeSwrCache('public:customer-coupons', data);
      }).catch(() => {
        if (active && cached === undefined) setCouponOffersError('Offers are temporarily unavailable. Please try again later.');
      }).finally(() => {
        if (active) setCouponOffersLoading(false);
      });
    void fetchCouponOffers();
    const unsubscribePtr = subscribePullToRefresh(fetchCouponOffers);
    return () => {
      active = false;
      unsubscribePtr();
    };
  }, [section]);

  if (isLoading) {
    return <SettingsPageSkeleton />;
  }

  const handleCopyCoupon = async (code: string) => {
    setCopyError('');
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        const input = document.createElement('textarea');
        input.value = code;
        input.setAttribute('readonly', '');
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.select();
        const copied = document.execCommand('copy');
        input.remove();
        if (!copied) throw new Error('Clipboard unavailable');
      }
      setCopiedCoupon(code);
      window.setTimeout(() => setCopiedCoupon((current) => current === code ? null : current), 2000);
    } catch {
      setCopiedCoupon(null);
      setCopyError('Could not copy the coupon code. Select the code and copy it manually.');
    }
  };

  const saveNotifications = () => {
    const saved = saveCustomerAppPreferences(preferenceOwnerId, { notifications: notificationState });
    setNotificationState(saved.notifications);
    showSettingsNotice('Notification preferences saved on this device.');
  };

  const saveAppPreferences = () => {
    const saved = saveCustomerAppPreferences(preferenceOwnerId, { language, hapticFeedback });
    setLanguage(saved.language);
    setHapticFeedback(saved.hapticFeedback);
    const notice =
      saved.language === 'en'
        ? 'App preferences saved on this device.'
        : translate(saved.language, saved.language === 'hi' ? 'settings.hindiHint' : 'settings.banglaHint');
    showSettingsNotice(notice);
  };

  const handleShareApp = async () => {
    const shareUrl = window.location.origin;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Rofik Godi Centre', text: 'Premium seat covers for bikes and totos', url: shareUrl });
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      showSettingsNotice('App link copied. Share it with your friends!');
    } catch {
      // User closed the share sheet or the clipboard is unavailable; nothing to show.
    }
  };

  const couponBenefit = (offer: CustomerCouponOffer) => offer.discount_type === 'PERCENTAGE'
    ? `${offer.discount_value}% off${offer.max_discount ? ` · up to ₹${offer.max_discount}` : ''}`
    : `₹${offer.discount_value} off`;
  const couponDetails = (offer: CustomerCouponOffer) => {
    const parts = [offer.description?.trim() || ''];
    if (offer.minimum_order_value > 0) parts.push(`Minimum order ₹${offer.minimum_order_value}`);
    if (offer.apply_to === 'SELECTED_PRODUCTS' && offer.product_names.length) parts.push(`Selected products: ${offer.product_names.join(', ')}`);
    else if (offer.apply_to === 'SELECTED_CATEGORIES' && offer.category_keys.length) parts.push(`Categories: ${offer.category_keys.join(', ')}`);
    else if (offer.apply_to === 'ALL_PRODUCTS') parts.push('Valid on all products');
    if (offer.eligibility === 'FIRST_ORDER') parts.push('First order only');
    if (offer.eligibility === 'EXISTING_CUSTOMERS') parts.push('Returning customers');
    return parts.filter(Boolean).join(' · ');
  };

  const enabledNotificationsCount = Object.values(notificationState).filter(Boolean).length;
  const languageLabel = language === 'bn' ? 'বাংলা' : language === 'hi' ? 'हिन्दी' : 'English';

  /* ------------------------------ Section pages ------------------------------ */

  if (section === 'notifications') {
    return (
      <SectionPage title={t('settings.notifications')} subtitle="Choose what appears in your in-app inbox" eyebrow="Inbox & Alerts" onBack={closeSection}>
        <IosToast
          open={Boolean(settingsNotice)}
          message={settingsNotice}
          variant="hud"
          placement="top"
          zIndexClass="z-[95]"
          onDismiss={dismissSettingsNotice}
          testId="settings-toast"
        />
        <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] divide-y divide-[#E5E5EA]">
          {[
            { key: 'offers', label: 'Festival Discounts & Coupons', desc: 'Alerts about seasonal flash sales & discounts', icon: <Tag className="h-[18px] w-[18px]" strokeWidth={2} />, tone: 'bg-[#AF52DE]' },
            { key: 'orderUpdates', label: 'Order Status & Tracking', desc: 'Realtime updates when stitching starts or completes', icon: <Truck className="h-[18px] w-[18px]" strokeWidth={2} />, tone: 'bg-[#007AFF]' },
            { key: 'workshopAlerts', label: 'Support & Workshop Replies', desc: 'Responses to your support requests', icon: <MessageCircle className="h-[18px] w-[18px]" strokeWidth={2} />, tone: 'bg-[#5856D6]' },
            { key: 'systemUpdates', label: 'Product & Account Updates', desc: 'New products, profile and service notices', icon: <Package className="h-[18px] w-[18px]" strokeWidth={2} />, tone: 'bg-[#FF9500]' },
          ].map((item) => {
            const checked = notificationState[item.key as keyof typeof notificationState];
            return (
              <div key={item.key} className="flex justify-between items-center px-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className={`ios-icon-tile h-8 w-8 rounded-[8px] ${item.tone}`}>{item.icon}</div>
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-2">
                      <div className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] truncate">{item.label}</div>
                      <span className={`rounded-md px-1.5 py-0.5 text-[12px] font-medium uppercase tracking-[0.04em] ${checked ? 'bg-[#34C759]/12 text-[#1F7A38]' : 'bg-[#F2F2F7] text-[#6B7280]'}`}>
                        {checked ? 'Active' : 'Muted'}
                      </span>
                    </div>
                    <div className="text-[14px] font-normal leading-[1.45] text-[#6B7280] mt-0.5">{item.desc}</div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-label={item.label}
                  aria-checked={checked}
                  onClick={() => setNotificationState({ ...notificationState, [item.key]: !checked })}
                  className={`relative ml-2.5 h-[31px] w-[51px] shrink-0 rounded-full transition-colors ${checked ? 'bg-[#34C759]' : 'bg-[#E5E5EA]'}`}
                >
                  <span className={`absolute left-0.5 top-0.5 h-[27px] w-[27px] rounded-full bg-white shadow-sm transition-transform ${checked ? 'translate-x-5' : 'translate-x-0'}`} />
                </button>
              </div>
            );
          })}
        </div>

        <p className="text-[14px] font-normal leading-[1.45] text-[#6B7280] px-1">These preferences filter your in-app inbox, unread badge, and push notifications. WhatsApp delivery is not affected.</p>

        <button
          onClick={saveNotifications}
          className="w-full min-h-11 py-2.5 bg-[#007AFF] hover:bg-[#0066D6] text-white text-[14px] font-semibold tracking-normal rounded-xl active:scale-[0.99] transition-colors"
        >
          Save Preferences
        </button>
      </SectionPage>
    );
  }

  if (section === 'app') {
    return (
      <SectionPage title={t('settings.appPreferences')} subtitle={t('settings.appSettingsHint')} eyebrow="Language & Haptics" onBack={closeSection}>
        <IosToast
          open={Boolean(settingsNotice)}
          message={settingsNotice}
          variant="hud"
          placement="top"
          zIndexClass="z-[95]"
          onDismiss={dismissSettingsNotice}
          testId="settings-toast"
        />

        <div className="p-4 bg-white rounded-2xl ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
          <label className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] flex items-center gap-2.5">
            <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#007AFF]">
              <Globe className="h-[18px] w-[18px]" strokeWidth={2} />
            </span>
            <span>{t('settings.language')}</span>
          </label>
          <div className="flex flex-wrap gap-2 sm:grid sm:grid-cols-3">
            {[
              { id: 'en', label: 'English' },
              { id: 'bn', label: 'বাংলা' },
              { id: 'hi', label: 'हिन्दी' },
            ].map((l) => (
              <button
                key={l.id}
                onClick={() => setLanguage(l.id as PreferredLanguage)}
                className={`min-h-10 min-w-[88px] flex-1 py-2 px-3 rounded-xl text-[14px] font-semibold tracking-normal transition-all flex items-center justify-center gap-1.5 ${
                  language === l.id
                    ? 'bg-[#007AFF] text-white shadow-xs'
                    : 'bg-[#F2F2F7] text-[#1C1C1E] hover:bg-[#E5E5EA]'
                }`}
              >
                <span>{l.label}</span>
                {language === l.id && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
              </button>
            ))}
          </div>
          <p className="text-[14px] font-normal leading-[1.45] text-[#6B7280]">{language === 'hi' ? t('settings.hindiHint') : t('settings.banglaHint')}</p>
        </div>

        <label className="flex items-center justify-between p-4 bg-white rounded-2xl ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] cursor-pointer">
          <span className="pr-3">
            <span className="block text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">{t('settings.haptic')}</span>
            <span className="mt-0.5 block text-[14px] font-normal leading-[1.45] text-[#6B7280]">{t('settings.hapticHint')}</span>
          </span>
          <input
            type="checkbox"
            role="switch"
            aria-label={t('settings.haptic')}
            checked={hapticFeedback}
            onChange={(event) => setHapticFeedback(event.target.checked)}
            className="h-5 w-5 cursor-pointer rounded accent-[#34C759] text-[#34C759] focus:ring-[#34C759]"
          />
        </label>

        <button
          onClick={saveAppPreferences}
          className="w-full min-h-11 py-2.5 bg-[#007AFF] hover:bg-[#0066D6] text-white text-[14px] font-semibold tracking-normal rounded-xl active:scale-[0.99] transition-colors"
        >
          {t('settings.savePreferences')}
        </button>
      </SectionPage>
    );
  }

  if (section === 'delete-account') {
    return (
      <AccountDeletionView
        onBack={closeSection}
        isAuthenticated={isAuthenticated}
        onOpenContactSupport={onOpenContactSupport}
        onOpenNotificationSettings={() => openSection('notifications')}
        onOpenPrivacyPage={onOpenPrivacyPage}
        onOpenOrders={onOpenOrders}
      />
    );
  }

  if (section === 'coupons') {
    if (selectedCouponOffer) {
      return (
        <CouponDetailsView
          offer={selectedCouponOffer}
          onBack={() => setSelectedCouponOffer(null)}
          onShopNow={() => {
            setSelectedCouponOffer(null);
            closeSection();
            onOpenShop?.();
          }}
        />
      );
    }
    return (
      <SectionPage title={t('settings.coupons')} subtitle="Tap an offer for details or copy its code" eyebrow="Exclusive Rewards" onBack={closeSection}>
        {couponOffersLoading ? <SettingsCouponsSkeleton />
          : couponOffersError ? <p role="status" className="rounded-xl border border-[#FF9500]/25 bg-[#FF9500]/10 p-3 text-center text-xs font-semibold text-[#B26200]">{couponOffersError}</p>
          : couponOffers.length === 0 ? <div className="rounded-2xl bg-white py-8 px-4 text-center ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"><div className="ios-icon-tile mx-auto mb-3 h-9 w-9 rounded-[9px] bg-[#AF52DE]"><Tag className="h-[18px] w-[18px]" strokeWidth={2} /></div><p className="text-[13px] font-medium text-[#636366]">No active coupon offers right now. Please check back later.</p></div>
          : couponOffers.map((offer) => (
            <div key={offer.code} className="relative overflow-hidden rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition hover:bg-[#FAFAFC]">
              <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                <button type="button" onClick={() => setSelectedCouponOffer(offer)} className="min-w-0 flex-1 flex items-start gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] focus-visible:ring-offset-2 rounded-xl">
                  <span className="ios-icon-tile mt-0.5 h-8 w-8 rounded-[8px] bg-[#AF52DE]">
                    <Tag className="h-[18px] w-[18px]" strokeWidth={2} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md border border-dashed border-[#007AFF]/40 bg-[#007AFF]/[0.06] px-2 py-0.5 font-mono text-[13px] font-bold tracking-wider text-[#007AFF]">{offer.code}</span>
                      <span className="rounded-full bg-[#34C759] px-2 py-0.5 text-[10px] font-semibold text-white">{couponBenefit(offer)}</span>
                    </div>
                    <p className="mt-1 break-words text-[12px] font-normal text-[#636366]">{couponDetails(offer)}</p>
                    <p className="mt-1 text-[11px] font-medium text-[#8E8E93]">Valid until {new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date(offer.expires_at))}</p>
                  </div>
                </button>
                <button type="button" onClick={() => handleCopyCoupon(offer.code)} className={`min-h-10 shrink-0 rounded-xl px-3.5 py-1.5 text-[13px] font-semibold transition-all active:scale-95 ${copiedCoupon === offer.code ? 'bg-[#34C759] text-white' : 'bg-[#007AFF]/10 text-[#007AFF] hover:bg-[#007AFF]/15'}`}>
                  {copiedCoupon === offer.code ? 'Copied!' : 'Copy'}
                </button>
              </div>
            </div>
          ))}
        {copyError && <p role="alert" className="rounded-xl bg-[#FF9500]/10 px-3 py-2 text-[11px] leading-relaxed text-[#B26200]">{copyError}</p>}
      </SectionPage>
    );
  }

  if (section === 'reviews') {
    return (
      <SectionPage title={t('settings.reviews')} subtitle="Help other riders with your feedback" eyebrow="Verified Reviews" onBack={closeSection}>
        <div className="space-y-3 py-6 text-center bg-white rounded-2xl ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5">
          <div className="ios-icon-tile mx-auto h-9 w-9 rounded-[9px] bg-[#FF9500]">
            <Star className="h-[18px] w-[18px] fill-current" strokeWidth={2} />
          </div>
          <h2 className="text-[17px] font-bold text-[#1C1C1E]">Verified product reviews</h2>
          <p className="text-[13px] leading-relaxed text-[#636366] max-w-[300px] mx-auto">Reviews are tied to products in a completed order. Open your order history to choose a purchased product and submit a verified review.</p>
          <button
            type="button"
            onClick={() => onOpenOrders?.()}
            className="w-full min-h-11 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] py-2.5 text-[14px] font-semibold text-white transition-colors"
          >
            {isAuthenticated ? 'Open order history' : 'Sign in to review a purchase'}
          </button>
        </div>
      </SectionPage>
    );
  }

  if (section === 'about') {
    const workshopYears = Math.max(18, new Date().getFullYear() - 2007);
    const telHref = `tel:${WORKSHOP_INFO.phone.replace(/[^+\d]/g, '')}`;
    const whatsappHref = `https://wa.me/${WORKSHOP_INFO.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent('Hello Rofik Godi Centre, I would like to ask about seat covers and fitment.')}`;

    const craftPillars = [
      {
        icon: Layers3,
        tone: 'bg-[#007AFF]',
        title: 'Automotive-Grade Rexine',
        detail: 'Weather-resistant materials selected to hold grip and color through heat and monsoon rain.',
      },
      {
        icon: Award,
        tone: 'bg-[#5856D6]',
        title: 'High-Tensile Precision Stitching',
        detail: 'Reinforced seams and neat piping built for daily commuting and commercial Toto routes.',
      },
      {
        icon: ShieldCheck,
        tone: 'bg-[#34C759]',
        title: 'Comfort-Tuned Foam & On-Spot Fitment',
        detail: 'Density options tailored to your seat shape with complimentary workshop installation.',
      },
    ];

    return (
      <SectionPage title={t('settings.about')} subtitle="The craft and people behind your ride comfort" eyebrow="Our Workshop" onBack={closeSection}>
        {/* Editorial Workshop Hero */}
        <section className="relative overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
          <img
            src="/images/rofik-godi-store.webp"
            alt="Rofik Godi Centre workshop in Berhampore"
            className="h-44 w-full object-cover sm:h-52"
          />
          <div className="flex items-center gap-3.5 p-4">
            <img
              src="/images/rofik-center-splash.webp"
              alt="Rofik Godi Centre emblem"
              className="h-14 w-14 shrink-0 rounded-2xl object-cover ring-1 ring-black/[0.08] sm:h-16 sm:w-16"
            />
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-x-1.5 text-[11px] font-semibold text-[#007AFF]">
                <span>Est. 2007</span>
                <span aria-hidden="true">·</span>
                <span>Berhampore, Murshidabad</span>
              </p>
              <h2 className="mt-0.5 text-[20px] font-bold leading-tight tracking-tight text-[#1C1C1E] [text-wrap:balance] sm:text-[22px]">
                {WORKSHOP_INFO.name}
              </h2>
              <p className="mt-1 text-[12.5px] leading-snug text-[#636366]">
                Custom bike, scooter &amp; Toto seat tailoring crafted for everyday Indian roads.
              </p>
            </div>
          </div>
        </section>

        {/* Quiet Quantitative Proof Bar */}
        <section
          aria-label="Workshop highlights"
          className="grid grid-cols-3 divide-x divide-[#E5E5EA] rounded-2xl bg-white py-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
        >
          <div className="px-3 text-center">
            <p className="text-[19px] font-bold tracking-tight text-[#007AFF] tabular-nums sm:text-xl">4.8 / 5</p>
            <p className="mt-0.5 text-[11px] font-medium text-[#6E6E73]">Rider rating</p>
          </div>
          <div className="px-3 text-center">
            <p className="text-[19px] font-bold tracking-tight text-[#1C1C1E] tabular-nums sm:text-xl">{workshopYears}+ yrs</p>
            <p className="mt-0.5 text-[11px] font-medium text-[#6E6E73]">Craft since 2007</p>
          </div>
          <div className="px-3 text-center">
            <p className="text-[19px] font-bold tracking-tight text-[#1C1C1E] tabular-nums sm:text-xl">{WORKSHOP_INFO.services.length}</p>
            <p className="mt-0.5 text-[11px] font-medium text-[#6E6E73]">Core services</p>
          </div>
        </section>

        {/* Story & Craft Standards */}
        <section className="rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
          <div className="space-y-2">
            <h2 className="text-[16px] font-bold tracking-tight text-[#1C1C1E]">
              Local craftsmanship, built for everyday riding
            </h2>
            <p className="text-[13px] leading-[1.6] text-[#636366] sm:text-[13.5px]">
              At <strong className="font-semibold text-[#1C1C1E]">{WORKSHOP_INFO.name}</strong>, we design and stitch durable, comfortable seat covers and custom seat upgrades for motorcycles, scooters, and Toto e-rickshaws across Murshidabad.
            </p>
            <p className="text-[13px] leading-[1.6] text-[#636366] sm:text-[13.5px]">
              From a quick same-day fitment to custom piping, foam reinforcement, and personalized machine embroidery, every cover is cut and finished hands-on at our Berhampore workshop.
            </p>
          </div>

          <div className="mt-4 divide-y divide-[#E5E5EA] border-t border-[#E5E5EA] pt-1">
            {craftPillars.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div key={pillar.title} className="flex items-start gap-3 py-3 last:pb-0.5">
                  <span className={`ios-icon-tile h-8 w-8 rounded-[8px] ${pillar.tone}`}>
                    <Icon className="h-[18px] w-[18px]" strokeWidth={2} />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-[14px] font-semibold text-[#1C1C1E]">{pillar.title}</h3>
                    <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#636366]">{pillar.detail}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Numbered Workshop Services */}
        <section className="rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
          <div className="flex items-center gap-3">
            <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#FF9500]">
              <Wrench className="h-[18px] w-[18px]" strokeWidth={2} />
            </span>
            <div>
              <h2 className="text-[16px] font-bold text-[#1C1C1E]">What we do at the workshop</h2>
              <p className="text-[12px] text-[#6E6E73]">Tailoring and on-spot installation for your vehicle</p>
            </div>
          </div>
          <ol className="mt-3.5 divide-y divide-[#E5E5EA] border-t border-[#E5E5EA]">
            {WORKSHOP_INFO.services.map((service, index) => (
              <li key={service} className="flex items-start gap-3 py-2.5 last:pb-0.5">
                <span className="mt-0.5 text-[12px] font-bold text-[#007AFF] tabular-nums">
                  {String(index + 1).padStart(2, '0')}.
                </span>
                <span className="text-[13.5px] font-medium leading-snug text-[#1C1C1E]">{service}</span>
              </li>
            ))}
          </ol>
        </section>

        {/* Visit & Contact Workshop */}
        <section className="rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
          <h2 className="text-[16px] font-bold text-[#1C1C1E]">Visit the workshop</h2>
          <p className="mt-0.5 text-[12.5px] text-[#6E6E73]">Drop in for free on-spot seat fitment or custom order pickup</p>

          <div className="mt-3.5 divide-y divide-[#E5E5EA] border-t border-[#E5E5EA] text-[13px] font-medium text-[#1C1C1E]">
            <div className="flex items-start gap-3 py-2.5">
              <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#FF3B30]">
                <MapPin className="h-[18px] w-[18px]" strokeWidth={2} />
              </span>
              <span className="leading-relaxed text-[#636366]">{WORKSHOP_INFO.address}</span>
            </div>
            <div className="flex items-center gap-3 py-2.5">
              <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#FF9500]">
                <Clock3 className="h-[18px] w-[18px]" strokeWidth={2} />
              </span>
              <span className="tabular-nums text-[#1C1C1E]">{WORKSHOP_INFO.workingHours}</span>
            </div>
            <div className="flex items-center gap-3 py-2.5">
              <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#007AFF]">
                <Phone className="h-[18px] w-[18px]" strokeWidth={2} />
              </span>
              <span className="tabular-nums text-[#1C1C1E]">{WORKSHOP_INFO.phone} · {WORKSHOP_INFO.phoneAlt}</span>
            </div>
          </div>

          <div className="mt-3.5 flex flex-wrap gap-2 border-t border-[#E5E5EA] pt-3.5">
            <a
              href={telHref}
              className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#007AFF]/10 px-3.5 text-[13px] font-semibold text-[#007AFF] transition-colors hover:bg-[#007AFF]/15 whitespace-nowrap"
            >
              <Phone className="h-4 w-4" />
              <span>Call Workshop</span>
            </a>
            <a
              href={whatsappHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#34C759] px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#2EB350] whitespace-nowrap"
            >
              <MessageCircle className="h-4 w-4" />
              <span>WhatsApp</span>
              <ExternalLink className="h-3.5 w-3.5 opacity-80" />
            </a>
          </div>

          {onOpenStoreInfo && (
            <button
              type="button"
              onClick={() => onOpenStoreInfo()}
              className="mt-2.5 flex w-full min-h-11 items-center justify-center gap-2 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] py-2.5 text-[14px] font-semibold text-white transition-colors active:scale-[0.99]"
            >
              <MapPin className="h-4 w-4" />
              <span>Open store map</span>
            </button>
          )}
        </section>

        {/* Policies & Transparency Quick Links */}
        <section
          aria-label="Workshop policies and legal links"
          className="grid grid-cols-1 gap-2 sm:grid-cols-3"
        >
          <button
            type="button"
            onClick={() => (onOpenPrivacyPage ? onOpenPrivacyPage() : setActiveDialog('privacy'))}
            className="group/row flex min-h-11 items-center justify-between gap-2 rounded-xl bg-white px-3.5 py-2.5 text-left text-[13px] font-semibold text-[#1C1C1E] ring-1 ring-black/[0.05] transition-colors hover:text-[#007AFF]"
          >
            <span>Privacy Policy</span>
            <ChevronRight />
          </button>
          <button
            type="button"
            onClick={() => (onOpenTermsPage ? onOpenTermsPage() : setActiveDialog('terms'))}
            className="group/row flex min-h-11 items-center justify-between gap-2 rounded-xl bg-white px-3.5 py-2.5 text-left text-[13px] font-semibold text-[#1C1C1E] ring-1 ring-black/[0.05] transition-colors hover:text-[#007AFF]"
          >
            <span>Terms &amp; Conditions</span>
            <ChevronRight />
          </button>
          <button
            type="button"
            onClick={() => (onOpenPersonalData ? onOpenPersonalData() : setActiveDialog('personal-data'))}
            className="group/row flex min-h-11 items-center justify-between gap-2 rounded-xl bg-white px-3.5 py-2.5 text-left text-[13px] font-semibold text-[#1C1C1E] ring-1 ring-black/[0.05] transition-colors hover:text-[#007AFF]"
          >
            <span>Personal Data</span>
            <ChevronRight />
          </button>
        </section>

        {/* Powered by Srishti Labs */}
        <footer
          aria-label="Powered by Srishti Labs"
          className="flex flex-col items-center justify-center gap-1 pt-4 pb-2 text-center"
        >
          <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#8E8E93]">
            Powered by
          </p>
          <SrishtiLabsLogo
            transparent
            tone="light"
            compact
            align="center"
            dotPitch={6.6}
            animated
            interactive
            className="w-[186px] sm:w-[210px]"
          />
        </footer>
      </SectionPage>
    );
  }

  if (section === 'help') {
    const faqGroups = [
      {
        label: 'Orders & pickup',
        icon: ShoppingBag,
        tone: 'bg-[#007AFF]',
        items: [
          { q: 'How do I place an order?', a: 'Choose a product, select your vehicle fitment, add any available customization, then add it to your cart and complete checkout.' },
          { q: 'Where can I see my order status?', a: 'Open Account → Order history. Select an order to see its status timeline, payment details, pickup information and invoice.' },
          { q: 'How does store pickup work?', a: 'We prepare your order for pickup at Rofik Godi Centre. Keep your order ID ready and show it to the workshop team when you arrive.' },
        ],
      },
      {
        label: 'Products & fitment',
        icon: Wrench,
        tone: 'bg-[#FF9500]',
        items: [
          { q: 'How does on-spot fitting work?', a: 'Free on-spot seat fitment is available at our workshop. Contact the team before travelling so we can confirm timing and availability.' },
          { q: 'How do I find the right vehicle model?', a: 'Use Vehicle Fitment Finder on the shop or home page. Select your vehicle category, company and model before choosing a cover.' },
          { q: 'Can I customize piping, stitching or foam?', a: 'Yes. Open Custom Fit to choose colors, piping, stitch patterns and foam options. Custom requests may affect preparation time.' },
          { q: 'Are the covers waterproof?', a: 'Materials and water resistance vary by product. Check the product details for the specific cover, or contact us before ordering.' },
        ],
      },
      {
        label: 'Payment & after-sales',
        icon: CreditCard,
        tone: 'bg-[#34C759]',
        items: [
          { q: 'Which payment methods are supported?', a: 'Available payment options are shown during checkout. Your order page also shows the payment method and payment status.' },
          { q: 'Can I change or cancel an order?', a: 'Open the order details as soon as possible. Cancellation or changes depend on the preparation status; contact support for help.' },
          { q: 'How do returns or exchanges work?', a: 'Contact the workshop with your order ID and a description of the issue. We will review product fitment, condition and eligibility before arranging the next step.' },
        ],
      },
      {
        label: 'Store & app',
        icon: MapPin,
        tone: 'bg-[#FF3B30]',
        items: [
          { q: 'Where is Rofik Godi Centre?', a: `${WORKSHOP_INFO.address}. We are open ${WORKSHOP_INFO.workingHours}.`, action: 'store' },
          { q: 'How does the store map work?', a: 'Open Store map to see the workshop, check drive, bike or walking time from your location, and start turn-by-turn directions.' },
          { q: 'Why does the app need my location for directions?', a: 'Location is used only to calculate your route, live speed and estimated arrival. You can deny permission and still open the destination in Google Maps.' },
        ],
      },
    ];
    const normalizedQuery = faqQuery.trim().toLowerCase();
    const visibleGroups = faqGroups.map((group) => ({
      ...group,
      items: group.items.filter((item) => !normalizedQuery || `${item.q} ${item.a}`.toLowerCase().includes(normalizedQuery)),
    })).filter((group) => group.items.length > 0);

    return (
      <SectionPage title={t('settings.help')} subtitle="Answers for shopping, pickup, fitment and support" eyebrow="Help & FAQ" onBack={closeSection}>
        <div className="rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-start gap-3">
            <div className="ios-icon-tile h-9 w-9 rounded-[9px] bg-[#5856D6]">
              <HelpCircle className="h-[18px] w-[18px]" strokeWidth={2} />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#007AFF]">Rofik Godi Centre</p>
              <h2 className="mt-0.5 text-[17px] font-bold text-[#1C1C1E]">How can we help?</h2>
              <p className="mt-0.5 text-[12px] leading-relaxed text-[#636366]">Search answers about your order, vehicle fitment or workshop visit.</p>
            </div>
          </div>
          <label className="mt-3 flex min-h-10 items-center gap-2 rounded-xl border border-[#E5E5EA] bg-[#F2F2F7] px-3 py-1.5 text-[#8E8E93] focus-within:border-[#007AFF] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#007AFF]/15 transition-all">
            <Search className="h-4 w-4 shrink-0" />
            <input value={faqQuery} onChange={(event) => setFaqQuery(event.target.value)} placeholder="Search help topics" aria-label="Search help topics" className="min-w-0 flex-1 bg-transparent text-base sm:text-[13px] font-medium text-[#1C1C1E] outline-none placeholder:text-[#8E8E93]" />
          </label>
        </div>

        {visibleGroups.length ? visibleGroups.map((group) => {
          const GroupIcon = group.icon;
          return (
            <section key={group.label} className="space-y-2">
              <div className="flex items-center gap-2.5 px-1 pt-1.5">
                <span className={`ios-icon-tile h-8 w-8 rounded-[8px] ${group.tone}`}>
                  <GroupIcon className="h-[18px] w-[18px]" strokeWidth={2} />
                </span>
                <h2 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#6E6E73]">{group.label}</h2>
              </div>
              <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] divide-y divide-[#E5E5EA]">
                {group.items.map((faq) => {
                  const faqKey = `${group.label}:${faq.q}`;
                  const isOpen = openFaq === faqKey;
                  return (
                    <div key={faq.q}>
                      <button type="button" onClick={() => setOpenFaq(isOpen ? null : faqKey)} aria-expanded={isOpen} className="flex w-full items-center justify-between gap-2.5 px-4 py-3 text-left transition-colors hover:bg-[#F2F2F7]/70">
                        <span className="text-[14px] font-medium leading-snug text-[#1C1C1E]">{faq.q}</span>
                        <ChevronDown className={`h-4 w-4 shrink-0 text-[#C7C7CC] transition-transform ${isOpen ? 'rotate-180 text-[#007AFF]' : ''}`} />
                      </button>
                      {isOpen && <div className="px-4 pb-3.5 text-[13px] leading-relaxed text-[#636366]"><p>{faq.a}</p>{faq.action === 'store' && onOpenStoreInfo && <button type="button" onClick={onOpenStoreInfo} className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#34C759]/12 px-3 py-1 text-[11px] font-semibold text-[#1F7A38]">Open store map <MapPin className="h-3.5 w-3.5" /></button>}</div>}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        }) : <div className="rounded-2xl bg-white p-6 text-center ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"><Search className="mx-auto h-6 w-6 text-[#C7C7CC]" /><p className="mt-2 text-[14px] font-semibold text-[#1C1C1E]">No matching help topics</p><button type="button" onClick={() => setFaqQuery('')} className="mt-2 text-[12px] font-semibold text-[#007AFF] hover:underline">Clear search</button></div>}

        <div className="rounded-2xl bg-white p-4 text-center ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"><p className="text-[14px] font-semibold text-[#1C1C1E]">Still need help?</p><p className="mt-0.5 text-[12px] text-[#636366]">Our workshop team can help with a specific order or fitment.</p>{onOpenContactSupport && <button type="button" onClick={() => onOpenContactSupport()} className="mt-3 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] px-5 py-2.5 text-[13px] font-semibold text-white transition-colors active:scale-[0.98]">Contact support</button>}</div>
      </SectionPage>
    );
  }

  /* -------------------------------- Settings hub ------------------------------- */

  return (
    <div className="ios-glass-canvas w-full max-w-full flex-1 overflow-x-hidden min-h-full flex flex-col animate-fade-in font-sans text-[#1C1C1E]">
      {/* BEGIN: NavigationHeader */}
      <section className="ios-glass-bar sticky top-0 z-20 relative isolate overflow-hidden px-3.5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3" data-purpose="page-header">
        <div className="relative z-10 mx-auto flex w-full max-w-3xl items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={onBack}
              aria-label={t('common.back')}
              className="ios-glass-pill h-10 w-10 rounded-full text-[#007AFF] hover:bg-white/95 flex items-center justify-center transition-colors active:scale-95 shrink-0 cursor-pointer"
              type="button"
            >
              <BackArrow />
            </button>
            <div className="min-w-0">
              <h1 className="text-[26px] sm:text-[28px] font-bold text-[#111827] tracking-[-0.02em] leading-[1.12] truncate">{t('settings.title')}</h1>
              <p className="text-[14px] text-[#6B7280] font-normal leading-[1.45] truncate">
                {t('settings.subtitle')}
              </p>
            </div>
          </div>
          <div className="hidden sm:flex flex-col items-end gap-1 shrink-0">
            <span className="ios-glass-pill rounded-full px-3 py-1 text-[14px] font-medium tracking-normal text-[#1C1C1E]">
              {languageLabel}
            </span>
          </div>
        </div>
      </section>
      {/* END: NavigationHeader */}

      <div className="relative flex-1 flex flex-col">
        {pwaInstallCard && <div className="relative z-10 mx-auto w-full max-w-3xl px-3.5 pt-3">{pwaInstallCard}</div>}

        {/* BEGIN: SettingsMenuList */}
        <nav aria-label={t('settings.title')} className="relative z-10 mx-auto w-full max-w-3xl flex-1 px-3.5 space-y-4 mt-3 pb-8">
          {resolvedAppUpdate && safeAppUpdateUrl && (
            <SettingsGroup label="App update" lightLabel={!pwaInstallCard}>
              <motion.section
                aria-labelledby="settings-app-update-title"
                data-testid="settings-app-update-card"
                initial={updateCardMotion.cardInitial}
                animate={updateCardMotion.cardAnimate}
                transition={
                  updateCardMotion.enabled
                    ? { type: 'spring', stiffness: 360, damping: 28, mass: 0.78 }
                    : { duration: 0 }
                }
                className="relative overflow-hidden rounded-2xl bg-white p-4 text-[#1C1C1E]"
              >
                <div className="relative z-10">
                  <div className="flex items-start gap-3">
                    {/* Animated Update Emblem */}
                    <div className="relative flex h-11 w-11 shrink-0 items-center justify-center">
                      <motion.span
                        aria-hidden="true"
                        animate={updateCardMotion.ringAnimate}
                        transition={
                          updateCardMotion.enabled
                            ? { duration: 2.4, repeat: Infinity, ease: 'easeOut' }
                            : { duration: 0 }
                        }
                        className="absolute inset-0 rounded-xl border border-[#007AFF]/35"
                      />
                      <motion.div
                        animate={updateCardMotion.emblemAnimate}
                        transition={
                          updateCardMotion.enabled
                            ? { duration: 3.1, repeat: Infinity, ease: 'easeInOut' }
                            : { duration: 0 }
                        }
                        className="ios-icon-tile relative h-9 w-9 rounded-[9px] bg-[#007AFF]"
                      >
                        <Rocket className="h-[18px] w-[18px]" strokeWidth={2} />
                      </motion.div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold tracking-tight text-[#007AFF] tabular-nums">
                        <span>v{resolvedAppUpdate.versionName}</span>
                        <span aria-hidden="true" className="mx-1.5 text-[#C7C7CC]">·</span>
                        <span>Ready to install</span>
                      </p>
                      <h2
                        id="settings-app-update-title"
                        className="mt-0.5 text-[16px] font-bold tracking-tight text-[#1C1C1E] leading-snug"
                      >
                        {resolvedAppUpdate.title || 'New update available'}
                      </h2>
                    </div>
                  </div>

                  {!!resolvedAppUpdate.notes?.length && (
                    <ul className="mt-3 space-y-1.5 border-t border-[#E5E5EA] pt-2.5">
                      {resolvedAppUpdate.notes.slice(0, 3).map((note, index) => (
                        <motion.li
                          key={note}
                          initial={updateCardMotion.getNoteInitial(index)}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{
                            delay: updateCardMotion.getNoteDelay(index),
                            duration: 0.22,
                            ease: [0.16, 1, 0.3, 1],
                          }}
                          className="flex items-start gap-2 text-[12.5px] leading-snug text-[#636366]"
                        >
                          <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-[#007AFF]/10 text-[#007AFF]">
                            <Check className="h-2.5 w-2.5 stroke-[3]" aria-hidden="true" />
                          </span>
                          <span>{note}</span>
                        </motion.li>
                      ))}
                    </ul>
                  )}

                  {updateBusy && (
                    <div className="mt-3 border-t border-[#E5E5EA] pt-3" role="status" aria-live="polite">
                      <div className="h-2 overflow-hidden rounded-full bg-[#F2F2F7]">
                        <div
                          className="h-full rounded-full bg-[#007AFF] transition-[width] duration-300"
                          style={{ width: `${updatePercent}%` }}
                        />
                      </div>
                      <p className="mt-1.5 text-xs font-semibold text-[#636366] tabular-nums">
                        {updatePhase === 'downloading'
                          ? `Downloading… ${updatePercent}%`
                          : 'Download complete. Tap Install on the next screen.'}
                      </p>
                    </div>
                  )}

                  {updatePhase === 'permission' && (
                    <p
                      role="status"
                      className="mt-3 rounded-xl border border-[#FF9500]/25 bg-[#FF9500]/10 p-2.5 text-[11.5px] font-semibold text-[#B26200]"
                    >
                      Turn on &ldquo;Allow from this source&rdquo; for Rofik Godi Center, go back, then tap Update now again.
                    </p>
                  )}

                  {updatePhase === 'error' && (
                    <p
                      role="alert"
                      className="mt-3 rounded-xl border border-[#FF3B30]/20 bg-[#FF3B30]/10 p-2.5 text-[11.5px] font-semibold text-[#FF3B30]"
                    >
                      Download failed. Check your internet and try again.
                    </p>
                  )}

                  <div className="mt-3.5 flex flex-col gap-2.5 border-t border-[#E5E5EA] pt-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="flex items-center gap-1.5 text-[11.5px] text-[#636366]">
                      <ShieldCheck
                        className={`h-4 w-4 shrink-0 ${hasInAppUpdater ? 'text-[#34C759]' : 'text-[#8E8E93]'}`}
                        aria-hidden="true"
                      />
                      <span>
                        {hasInAppUpdater
                          ? 'In-app installer ready'
                          : 'Install the latest APK once by hand to enable in-app updates'}
                      </span>
                    </p>
                    <motion.button
                      type="button"
                      disabled={updatePhase === 'downloading'}
                      onClick={handleStartAppUpdate}
                      whileTap={updateCardMotion.enabled && updatePhase !== 'downloading' ? { scale: 0.97 } : undefined}
                      className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 overflow-hidden rounded-xl bg-[#007AFF] px-5 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0066D6] disabled:opacity-60"
                    >
                      {updatePhase === 'downloading' ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <motion.span
                          aria-hidden="true"
                          animate={updateCardMotion.arrowAnimate}
                          transition={
                            updateCardMotion.enabled
                              ? { duration: 1.8, repeat: Infinity, ease: 'easeInOut' }
                              : { duration: 0 }
                          }
                          className="inline-flex"
                        >
                          <Download className="h-4 w-4" />
                        </motion.span>
                      )}
                      <span>{updateCtaLabel}</span>
                    </motion.button>
                  </div>
                </div>
              </motion.section>
            </SettingsGroup>
          )}

          <SettingsGroup label="Preferences" lightLabel={!(resolvedAppUpdate && safeAppUpdateUrl) && !pwaInstallCard}>
          <SettingsRow
            onClick={() => openSection('notifications')}
            iconBg="bg-[#FF3B30] text-white"
            icon={<Bell className="h-[18px] w-[18px]" strokeWidth={2} />}
            title={t('settings.notifications')}
            subtitle={t('settings.offersUpdates')}
            badge={`${enabledNotificationsCount}/4 on`}
          />
          <SettingsRow
            onClick={() => openSection('app')}
            iconBg="bg-[#007AFF] text-white"
            icon={<Globe className="h-[18px] w-[18px]" strokeWidth={2} />}
            title={t('settings.appSettings')}
            subtitle={t('settings.appSettingsHint')}
            badge={languageLabel}
          />
          <SettingsRow
            onClick={() => void handleShareApp()}
            iconBg="bg-[#34C759] text-white"
            icon={<Share2 className="h-[18px] w-[18px]" strokeWidth={2} />}
            title="Invite friends"
            subtitle="Share the app with other riders"
          />
        </SettingsGroup>

        <SettingsGroup label="Offers & activity">
          <SettingsRow
            onClick={() => { setSelectedCouponOffer(null); openSection('coupons'); }}
            iconBg="bg-[#AF52DE] text-white"
            icon={<Tag className="h-[18px] w-[18px]" strokeWidth={2} />}
            title={t('settings.coupons')}
            subtitle={t('settings.saveMore')}
          />
          {onOpenWishlist && (
            <SettingsRow
              onClick={onOpenWishlist}
              iconBg="bg-[#FF3B30] text-white"
              icon={<Heart className="h-[18px] w-[18px]" strokeWidth={2} />}
              title="Wishlist"
              subtitle="Saved seat covers & favorites"
            />
          )}
          <SettingsRow
            onClick={() => {
              if (onOpenOrders) onOpenOrders();
              else openSection('help');
            }}
            iconBg="bg-[#FF9500] text-white"
            icon={<Clock3 className="h-[18px] w-[18px]" strokeWidth={2} />}
            title={t('settings.orderHistory')}
            subtitle={t('settings.pastPurchases')}
          />
          <SettingsRow
            onClick={() => openSection('reviews')}
            iconBg="bg-[#FF9500] text-white"
            icon={<Star className="h-[18px] w-[18px]" strokeWidth={2} />}
            title={t('settings.reviews')}
            subtitle={t('settings.reviewPurchases')}
          />
        </SettingsGroup>

        <SettingsGroup label="Workshop & support">
          <SettingsRow
            onClick={() => onOpenContactSupport?.()}
            iconBg="bg-[#5856D6] text-white"
            icon={<Phone className="h-[18px] w-[18px]" strokeWidth={2} />}
            title="Contact Support"
            subtitle="Message the workshop team"
          />
          {onOpenStoreInfo && (
            <SettingsRow
              onClick={onOpenStoreInfo}
              iconBg="bg-[#FF3B30] text-white"
              icon={<MapPin className="h-[18px] w-[18px]" strokeWidth={2} />}
              title="Store & Workshop"
              subtitle="Timings, location and store details"
            />
          )}
        </SettingsGroup>

        <SettingsGroup label="Legal & about">
          <SettingsRow
            onClick={() => onOpenPrivacyPage ? onOpenPrivacyPage() : setActiveDialog('privacy')}
            iconBg="bg-[#34C759] text-white"
            icon={<ShieldCheck className="h-[18px] w-[18px]" strokeWidth={2} />}
            title={t('settings.privacy')}
            subtitle={t('settings.dataSecurity')}
          />
          <SettingsRow
            onClick={() => onOpenTermsPage ? onOpenTermsPage() : setActiveDialog('terms')}
            iconBg="bg-[#007AFF] text-white"
            icon={
              <svg className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            }
            title={t('settings.terms')}
            subtitle={t('settings.appRules')}
          />
          <SettingsRow
            onClick={() => (onOpenPersonalData ? onOpenPersonalData() : setActiveDialog('personal-data'))}
            iconBg="bg-[#30B0C7] text-white"
            icon={<Layers3 className="h-[18px] w-[18px]" strokeWidth={2} />}
            title="Personal Data"
            subtitle="How your data is processed"
          />
          <SettingsRow
            onClick={() => openSection('about')}
            iconBg="bg-[#8E8E93] text-white"
            icon={<Award className="h-[18px] w-[18px]" strokeWidth={2} />}
            title={t('settings.about')}
            subtitle={t('settings.ourStory')}
          />
          <SettingsRow
            onClick={() => openSection('help')}
            iconBg="bg-[#5856D6] text-white"
            icon={<HelpCircle className="h-[18px] w-[18px]" strokeWidth={2} />}
            title={t('settings.help')}
            subtitle="Common questions"
          />
        </SettingsGroup>

        <SettingsGroup label="Session">
          <SettingsRow
            danger
            onClick={() => openSection('delete-account')}
            iconBg="bg-[#FF3B30] text-white"
            icon={<Trash2 className="h-[18px] w-[18px]" strokeWidth={2} />}
            title="Delete account"
            subtitle="Schedule deletion with a 7-day grace period"
          />
          <SettingsRow
            danger
            onClick={() => {
              setLogoutConfirmed(false);
              setLogoutError('');
              setActiveDialog('logout');
            }}
            iconBg="bg-[#FF3B30] text-white"
            icon={
              <svg className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            }
            title="Logout"
            subtitle="Sign out from your account"
          />
        </SettingsGroup>
      </nav>
      {/* END: SettingsMenuList */}

      <p className="relative z-10 pb-5 text-center text-[11px] font-medium text-[#8E8E93]">Rofik Godi Centre • App version 1.0.0</p>

      <IosToast
        open={Boolean(settingsNotice)}
        message={settingsNotice}
        variant="hud"
        placement="top"
        zIndexClass="z-[95]"
        onDismiss={dismissSettingsNotice}
        testId="settings-toast"
      />
      </div>

      {/* --- DIALOGS (logout confirmation + offline privacy/terms fallback) --- */}

      <AnimatePresence>
        {activeDialog === 'privacy' && (
          <motion.div
            initial={{ opacity: 0, x: '100%' }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: '100%' }}
            transition={{ type: 'spring', damping: 26, stiffness: 220 }}
            className="fixed inset-0 z-50 overflow-y-auto bg-[#F2F2F7]"
          >
            <PrivacyPolicyView
              onBack={() => setActiveDialog(null)}
              onOpenStoreInfo={onOpenStoreInfo}
              onOpenTerms={() => (onOpenTermsPage ? onOpenTermsPage() : setActiveDialog('terms'))}
              onOpenPersonalData={onOpenPersonalData}
              onOpenDeleteAccount={() => {
                setActiveDialog(null);
                openSection('delete-account');
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {activeDialog === 'terms' && (
          <motion.div
            initial={{ opacity: 0, x: '100%' }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: '100%' }}
            transition={{ type: 'spring', damping: 26, stiffness: 220 }}
            className="fixed inset-0 z-50 overflow-y-auto bg-[#F2F2F7]"
          >
            <TermsConditionsView
              onBack={() => setActiveDialog(null)}
              onOpenStoreInfo={onOpenStoreInfo}
              onOpenPrivacy={() => (onOpenPrivacyPage ? onOpenPrivacyPage() : setActiveDialog('privacy'))}
              onOpenDeleteAccount={() => {
                setActiveDialog(null);
                openSection('delete-account');
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {activeDialog === 'personal-data' && (
          <motion.div
            initial={{ opacity: 0, x: '100%' }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: '100%' }}
            transition={{ type: 'spring', damping: 26, stiffness: 220 }}
            className="fixed inset-0 z-50 overflow-y-auto bg-[#F2F2F7]"
          >
            <PersonalDataView
              onBack={() => setActiveDialog(null)}
              onOpenStoreInfo={onOpenStoreInfo}
              onOpenPrivacy={() => (onOpenPrivacyPage ? onOpenPrivacyPage() : setActiveDialog('privacy'))}
              onOpenTerms={() => (onOpenTermsPage ? onOpenTermsPage() : setActiveDialog('terms'))}
              onOpenDeleteAccount={() => {
                setActiveDialog(null);
                openSection('delete-account');
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {activeDialog === 'logout' && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => { if (!logoutConfirmed) setActiveDialog(null); }} className="fixed inset-0 bg-black/50 backdrop-blur-xs" />
            <motion.div role="dialog" aria-modal="true" aria-labelledby="logout-dialog-title" initial={{ scale: 0.95, y: 15 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 15 }} className="relative z-10 w-full max-w-full sm:max-w-[360px] overflow-x-hidden rounded-t-2xl sm:rounded-2xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl space-y-3.5 text-center">
              <div className="ios-icon-tile h-9 w-9 rounded-[9px] bg-[#D70015] mx-auto">
                <svg className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>

              <div>
                <h3 id="logout-dialog-title" className="text-[17px] font-bold text-[#1C1C1E]">Sign out of account?</h3>
                <p className="text-[13px] text-[#636366] mt-1">You'll need to sign in again to access your account.</p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <button
                  onClick={() => setActiveDialog(null)}
                  className="min-h-11 py-2.5 bg-[#F2F2F7] text-[#1C1C1E] text-[14px] font-semibold rounded-xl hover:bg-[#E5E5EA] transition-colors"
                >
                  Cancel
                </button>
                <button
                  disabled={logoutConfirmed}
                  onClick={async () => {
                    if (!onLogout) {
                      setLogoutError('Logout is unavailable right now. Please try again.');
                      return;
                    }
                    setLogoutConfirmed(true);
                    setLogoutError('');
                    try {
                      await onLogout();
                    } catch {
                      setLogoutConfirmed(false);
                      setLogoutError('Could not sign out. Please try again.');
                    }
                  }}
                  className="min-h-11 py-2.5 bg-[#FF3B30] hover:bg-[#E0352B] text-white text-[14px] font-semibold rounded-xl transition-colors"
                >
                  {logoutConfirmed ? 'Signing out...' : 'Sign Out'}
                </button>
              </div>
              {logoutError && <p role="alert" className="text-xs font-semibold text-[#FF3B30]">{logoutError}</p>}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
