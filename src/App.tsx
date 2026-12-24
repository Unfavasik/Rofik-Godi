/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, useState, useMemo, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import { motion, MotionConfig } from 'motion/react';
import { lazyWithRetry } from './lib/lazyWithRetry';
import { sanitizeUrl } from './lib/security';
import { App as CapacitorApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { WORKSHOP_INFO } from './data/products';
import { Product, CartItem, CustomerOrderRecord, UserProfile } from './types';
import { Header } from './components/Header';
import { HeroBanner } from './components/HeroBanner';
import { CategorySection, type CategoryFilter } from './components/CategorySection';
import { CatalogStatus } from './components/CatalogStatus';
import { VehicleFinderSheet, VehicleFitmentTriggerBar } from './components/VehicleFinder';
import { ProductCard } from './components/ProductCard';
import { CartArcOverlay } from './components/CartArcOverlay';
import { PwaInstallCard } from './components/PwaInstallCard';
import { WebApkUpdateCard } from './components/WebApkUpdateCard';
import { OfflineCatalogBanner } from './components/OfflineCatalogBanner';
import { AppUpdatePrompt } from './components/AppUpdatePrompt';
import { SplashGate } from './components/SplashScreen';
import { useAppUpdate } from './hooks/useAppUpdate';
import {
  computeParabolicArcTrajectory,
  dispatchCartArcLandedEvent,
  findVisibleCartTargetPoint,
  getOriginPointFromEvent,
  type CartArcFlight,
} from './lib/motionChoreography';
const ProductDetailModal = lazyWithRetry(() => import('./components/ProductDetailModal').then((module) => ({ default: module.ProductDetailModal })));
const CustomSeatBuilder = lazyWithRetry(() => import('./components/CustomSeatBuilder').then((module) => ({ default: module.CustomSeatBuilder })));
const CartDrawer = lazyWithRetry(() => import('./components/CartDrawer').then((module) => ({ default: module.CartDrawer })));
const CheckoutModal = lazyWithRetry(() => import('./components/CheckoutModal').then((module) => ({ default: module.CheckoutModal })));
const WishlistModal = lazyWithRetry(() => import('./components/WishlistModal').then((module) => ({ default: module.WishlistModal })));
import { StoreLocationView } from './components/StoreLocationView';
import { PrivacyPolicyView } from './components/PrivacyPolicyView';
import { TermsConditionsView } from './components/TermsConditionsView';
import { PersonalDataView } from './components/PersonalDataView';
const CouponDetailsView = lazyWithRetry(() => import('./components/CouponDetailsView').then((module) => ({ default: module.CouponDetailsView })));
const AccountView = lazyWithRetry(() => import('./components/AccountView').then((module) => ({ default: module.AccountView })));
import {
  AccountPageSkeleton,
  AccountProfileEditorSkeleton,
  AdminWorkspaceSkeleton,
  ContactSupportPageSkeleton,
  NotificationsPageSkeleton,
  ProductGridSkeleton,
  SettingsPageSkeleton,
  ShopPageSkeleton,
  SupportCenterPageSkeleton,
} from './components/AccountPageSkeleton';
const CustomerReviews = lazyWithRetry(() => import('./components/CustomerReviews').then((module) => ({ default: module.CustomerReviews })));
import { BottomNav } from './components/BottomNav';
import { MaintenanceView } from './components/MaintenanceView';
import Onboarding from './components/Onboarding';
const RofikOnboarding = lazyWithRetry(() => import('./components/RofikOnboarding'));
const AuthScreen = lazyWithRetry(() => import('./components/AuthScreen').then((module) => ({ default: module.AuthScreen })));
const LoginRequiredModal = lazyWithRetry(() => import('./components/LoginRequiredModal').then((module) => ({ default: module.LoginRequiredModal })));
import { SearchView } from './components/SearchView';
const NotificationsView = lazyWithRetry(() => import('./components/NotificationsView').then((module) => ({ default: module.NotificationsView })));
import { ShopView } from './components/ShopView';
import { getHomeSearchPromptTerms } from './lib/searchProducts';
import { addOrMergeCartItem, buildReorderCartItems, createDefaultCartItem, getCartItemUnitPrice, hasMatchingCartItem, MAX_ORDER_ITEM_QUANTITY, refreshCartFromCatalog, toggleCartItem } from './lib/cart';
import { getMaxSellableQuantity, isColorSellable } from './lib/productAvailability';
import {
  arrangeHomeProducts,
  colorVariantKey,
  expandProductColorVariants,
} from './lib/productColorVariants';
import { isOrderComplete } from './lib/orderPresentation';
import { createMyStockAlert } from './lib/supabaseStockAlerts';
import { Outlet, useLocation, useNavigate, type NavigateFunction, type NavigateOptions, type To } from 'react-router-dom';
const AdminPanel = lazyWithRetry(() =>
  import('./components/AdminPanel').then((module) => ({ default: module.AdminPanel })),
);
import { AdminAccessGate } from './components/AdminAccessGate';
import { INITIAL_FILTERS, SORT_LABELS } from './data/filterOptions';
import { compareProductsByDisplayOrder } from './lib/productOrdering';
import type { FilterState, SortOption } from './data/filterOptions';
import {
  clearWishlistHeartbeatEntry,
  getWishlistHeartbeatEntry,
  triggerWishlistHeartbeatEntry,
  WISHLIST_HEARTBEAT_DURATION_MS,
  type WishlistHeartbeatMap,
} from './lib/wishlistHeartbeat';
import {
  SlidersHorizontal,
  LayoutGrid,
  List,
  PhoneCall,
  MessageCircle,
  ArrowUpDown,
  Bell,
  Truck,
} from 'lucide-react';
import { IosToast } from './components/IosToast';
import { supabase } from './lib/supabase';
import { NATIVE_AUTH_CALLBACK_URL } from './lib/oauthRedirect';
import { getPathForCustomerOrder, getPathForNotificationsSettings, getPathForOrderHelp, getPathForPhase, getPathForProduct, getPathForSettingsSection, getPathForStoreNavigation, getPathForTab, isAdminPath, requiresCustomerAuthentication, resolveAppRoute, shouldRedirectAdminToWorkspace, type RouteTab } from './lib/appRoutes';
import { applyRouteSeoMeta, resolveRouteSeoMeta } from './lib/seoMetadata';
import { loadCustomerCouponOffers, type CustomerCouponOffer } from './lib/supabaseCoupons';
import { getNotificationTargetPath } from './lib/notificationTarget';
import { signOutCurrentDevice } from './lib/authLogout';
import { CUSTOMER_PREFERENCES_CHANGED_EVENT, isNotificationEnabledByPreferences, prefersHapticFeedback, readCustomerAppPreferences, syncCustomerNotificationPreferencesFromServer } from './lib/customerPreferences';
import type { PreferredLanguage } from './lib/customerPreferences';
import { I18nProvider, translate } from './lib/i18n';
import { useAuth } from './hooks/useAuth';
import { useCart } from './hooks/useCart';
import { useCatalog } from './hooks/useCatalog';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { warmServiceWorkerRuntimeAssets } from './lib/swCatalogSync';
import { usePwaInstallPrompt } from './hooks/usePwaInstallPrompt';
import { useWebApkRelease } from './hooks/useWebApkRelease';
import { usePushNotifications } from './hooks/usePushNotifications';
import { getMyProfile, listMyNotifications, listMyWishlist, toggleWishlist } from './lib/supabaseCustomer';
import {
  CUSTOMER_NOTIFICATIONS_UPDATED_EVENT,
  notifyCustomerNotificationsUpdated,
  notifyCustomerOrdersUpdated,
  readCustomerNotificationCache,
  readCustomerNotificationCountCache,
  writeCustomerNotificationCache,
  writeCustomerNotificationCountCache,
  type CachedCustomerNotification,
} from './lib/localCache';
import { getCustomerNotificationCategory } from './lib/notificationCategory';
import { countUnreadGroupedNotifications } from './lib/notificationGrouping';
import { invalidateSwrCache, invalidateSwrCachePrefix, readSwrCache, writeSwrCache } from './lib/swrCache';
import { PullToRefresh } from './components/PullToRefresh';
import { computeNextDockScrollState, type DockScrollState } from './lib/dockScrollVisibility';
import { dispatchPullToRefresh, subscribePullToRefresh } from './lib/pullToRefresh';
import { getPopularPickProducts } from './lib/popularPicks';
const FilterSortModal = lazyWithRetry(() => import('./components/FilterSortModal').then((module) => ({ default: module.FilterSortModal })));
const LAST_ROUTE_KEY = 'rofik-godi:last-route:v1';
const SCROLL_KEY = 'rofik-godi:scroll:v1';
const isOverlayRouteKind = (kind: ReturnType<typeof resolveAppRoute>['kind']) =>
  kind === 'store' ||
  kind === 'store-navigation' ||
  kind === 'privacy' ||
  kind === 'terms' ||
  kind === 'personal-data';

function useScrollDirection(resetKey: string): boolean {
  const [isHidden, setIsHidden] = useState(false);
  const stateRef = useRef<DockScrollState>({
    isHidden: false,
    anchorY: typeof window !== 'undefined' ? Math.max(0, window.scrollY) : 0,
  });

  useEffect(() => {
    const currentY = typeof window !== 'undefined' ? Math.max(0, window.scrollY) : 0;
    stateRef.current = { isHidden: false, anchorY: currentY };
    setIsHidden(false);
  }, [resetKey]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let rafId: number | null = null;

    const onScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        const next = computeNextDockScrollState(stateRef.current, window.scrollY);
        stateRef.current = next;
        setIsHidden((prev) => (prev === next.isHidden ? prev : next.isHidden));
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return isHidden;
}

function AppContent() {
  const [hasActiveBanner, setHasActiveBanner] = useState(false);
  const location = useLocation();
  const routerNavigate = useNavigate();
  // Capture the outgoing page's scroll position before the DOM swaps, so the
  // route-level restore effect can put the customer back exactly where they
  // left when they return (e.g. Settings -> About -> Back).
  const outgoingRouteRef = useRef({ pathname: location.pathname, search: location.search });
  outgoingRouteRef.current = { pathname: location.pathname, search: location.search };
  // Guard against child effects resetting window.scrollY to 0 on the incoming
  // route before App's location effect runs and accidentally overwriting the
  // already-captured outgoing scroll offset.
  const savedOutgoingScrollKeyRef = useRef<string | null>(null);
  // The cast keeps react-router's two overloads (path and delta) while the
  // implementation only needs the path form.
  const navigate = useCallback(((to: To | number, options?: NavigateOptions) => {
    try {
      const { pathname, search } = outgoingRouteRef.current;
      if (!isOverlayRouteKind(resolveAppRoute(pathname).kind)) {
        const key = `${SCROLL_KEY}:${pathname}${search}`;
        const value = String(window.scrollY);
        sessionStorage.setItem(key, value);
        localStorage.setItem(key, value);
        savedOutgoingScrollKeyRef.current = key;
      }
    } catch {
      // Scroll restoration is best-effort when storage is unavailable.
    }
    routerNavigate(to as To, options);
  }) as NavigateFunction, [routerNavigate]);
  const resolvedRoute = resolveAppRoute(location.pathname);
  const backgroundRoute = useMemo(() => {
    if (isOverlayRouteKind(resolvedRoute.kind)) {
      const state = location.state as { returnTo?: unknown; originReturnTo?: unknown } | null;
      const candidatePath =
        typeof state?.originReturnTo === 'string' && state.originReturnTo.startsWith('/')
          ? state.originReturnTo.split('?')[0]
          : typeof state?.returnTo === 'string' && state.returnTo.startsWith('/')
            ? state.returnTo.split('?')[0]
            : null;
      if (candidatePath) {
        const candidate = resolveAppRoute(candidatePath);
        if (candidate.kind !== 'not-found' && !isOverlayRouteKind(candidate.kind)) return candidate;
      }
    }
    return resolvedRoute;
  }, [resolvedRoute, location.state]);
  const initialSupportOrderId = backgroundRoute.kind === 'contact-support'
    ? new URLSearchParams(location.search).get('order')
    : null;
  // Route flow: /Onboarding -> /home, and account creation opens at /signup.
  const phaseFromPath = (
    pathname: string,
  ): 'onboarding' | 'main' | 'account-onboarding' | 'auth' => {
    const route = pathname.replace(/\/$/, '') || '/';
    if (route === '/Onboarding' || route === '/onboarding') return 'onboarding';
    if (route === '/signup') return 'auth';
    if (route === '/signup/onboarding') return 'account-onboarding';
    return 'main';
  };
  const [appPhase, setAppPhase] = useState<
    'onboarding' | 'main' | 'account-onboarding' | 'auth'
  >(() => phaseFromPath(location.pathname));
  const {
    currentUser,
    setCurrentUser,
    authStatus,
    setAuthStatus,
    isAdmin,
    setIsAdmin,
    checkIsAdmin,
  } = useAuth();
  usePushNotifications(currentUser.isGuest ? null : currentUser.id, navigate);

  // Storefront closure: poll the admin maintenance flag (public RPC) so the
  // gate reacts within a minute of the admin toggling it. Fails open — if the
  // RPC is unreachable the store stays browsable rather than locking everyone out.
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let cancelled = false;
    const check = async () => {
      try {
        const { data, error } = await client.rpc('is_maintenance_mode');
        if (!cancelled) setMaintenanceMode(!error && data === true);
      } catch {
        if (!cancelled) setMaintenanceMode(false);
      }
    };
    void check();
    const interval = window.setInterval(check, 60000);
    const recheck = () => { if (document.visibilityState === 'visible') void check(); };
    window.addEventListener('focus', recheck);
    document.addEventListener('visibilitychange', recheck);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener('focus', recheck);
      document.removeEventListener('visibilitychange', recheck);
    };
  }, []);
  const launchPathRef = useRef(location.pathname);
  const restoredRouteRef = useRef(false);
  useEffect(() => {
    if (appPhase === 'main' && !['/auth/callback', '/signup', '/signup/onboarding', '/Onboarding', '/onboarding', '/checkout'].includes(location.pathname)) {
      try { localStorage.setItem(LAST_ROUTE_KEY, JSON.stringify({ path: `${location.pathname}${location.search}`, at: Date.now() })); } catch { /* optional persistence */ }
    }
  }, [appPhase, location.pathname, location.search]);
  useEffect(() => {
    if (restoredRouteRef.current || authStatus === 'AUTH_LOADING' || !['/', '/home'].includes(launchPathRef.current)) return;
    restoredRouteRef.current = true;
    if (new URLSearchParams(location.search).get('app_update') === '1') return;
    try {
      const saved = JSON.parse(localStorage.getItem(LAST_ROUTE_KEY) || 'null') as { path?: string; at?: number } | null;
      if (saved?.path && saved.at && Date.now() - saved.at < 24 * 60 * 60 * 1000 && saved.path !== '/home') navigate(saved.path, { replace: true });
    } catch { /* malformed storage is ignored */ }
  }, [authStatus, location.search, navigate]);
  useEffect(() => {
    // The route-level restore effect below owns scroll restoration; the
    // browser's native history restoration fires later with clamped values
    // and would override it (e.g. dropping the customer at the page bottom).
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  }, []);
  // Save the outgoing page's scroll position on every route change. The
  // wrapped navigate above only covers navigations issued inside App; child
  // components (e.g. the admin panel) call react-router's raw navigate, and
  // without this their scroll was never saved — so returning from the admin
  // order-details drawer restored a stale 0 and the orders list jumped to
  // the top. Runs before the restore effect; the window has not been
  // scrolled yet at effect time, so window.scrollY is still the outgoing
  // position.
  const previousLocationRef = useRef(location);
  useEffect(() => {
    const previous = previousLocationRef.current;
    previousLocationRef.current = location;
    if (previous.pathname === location.pathname && previous.search === location.search) return;
    const key = `${SCROLL_KEY}:${previous.pathname}${previous.search}`;
    if (savedOutgoingScrollKeyRef.current === key) {
      savedOutgoingScrollKeyRef.current = null;
      return;
    }
    if (isOverlayRouteKind(resolveAppRoute(previous.pathname).kind)) return;
    try {
      const value = String(window.scrollY);
      sessionStorage.setItem(key, value);
      localStorage.setItem(key, value);
    } catch {
      // Scroll persistence is best-effort when storage is unavailable.
    }
  }, [location]);
  useEffect(() => {
    // Overlay routes scroll inside their own fixed inset-0 container; never reset
    // the underlying page's window scroll position when an overlay opens.
    if (isOverlayRouteKind(resolveAppRoute(location.pathname).kind)) return;
    const key = `${SCROLL_KEY}:${location.pathname}${location.search}`;
    let savedValue = NaN;
    try {
      const raw = sessionStorage.getItem(key) ?? localStorage.getItem(key);
      if (raw !== null && raw !== '') savedValue = Number(raw);
    } catch { /* optional persistence */ }
    const restore = () => { if (Number.isFinite(savedValue)) window.scrollTo(0, savedValue); };
    restore();
    // Product grids and images grow after the first paint, so a single restore
    // can be clamped to a still-short document and drop the customer near the
    // top. Keep re-applying the saved offset until the document is tall enough
    // (or a short window passes), and stop as soon as the customer scrolls.
    let attempts = 0;
    let retryTimer: number | undefined;
    const stopRetrying = () => {
      if (retryTimer !== undefined) {
        window.clearInterval(retryTimer);
        retryTimer = undefined;
        window.removeEventListener('wheel', stopRetrying);
        window.removeEventListener('touchstart', stopRetrying);
        window.removeEventListener('keydown', stopRetrying);
      }
    };
    if (Number.isFinite(savedValue) && savedValue > 0) {
      retryTimer = window.setInterval(() => {
        attempts += 1;
        restore();
        if (attempts > 40 || document.documentElement.scrollHeight - window.innerHeight >= savedValue) stopRetrying();
      }, 50);
      window.addEventListener('wheel', stopRetrying, { passive: true });
      window.addEventListener('touchstart', stopRetrying, { passive: true });
      window.addEventListener('keydown', stopRetrying);
    }
    let scrollRaf: number | null = null;
    const save = () => {
      try {
        const value = String(window.scrollY);
        sessionStorage.setItem(key, value);
        localStorage.setItem(key, value);
      } catch { /* optional persistence */ }
    };
    const onScroll = () => {
      if (scrollRaf !== null) return;
      scrollRaf = window.requestAnimationFrame(() => {
        scrollRaf = null;
        save();
      });
    };
    const hidden = () => { if (document.visibilityState === 'hidden') save(); };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      stopRetrying();
      if (scrollRaf !== null) window.cancelAnimationFrame(scrollRaf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pagehide', save);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [location.pathname, location.search]);
  useEffect(() => {
    if (!supabase) return;
    const refreshSession = () => { void supabase?.auth.startAutoRefresh(); void supabase?.auth.getSession(); };
    const visible = () => { if (document.visibilityState === 'visible') refreshSession(); };
    document.addEventListener('visibilitychange', visible);
    let removeResume: (() => void) | null = null;
    void CapacitorApp.addListener('appStateChange', ({ isActive }) => { if (isActive) refreshSession(); }).then((listener) => { removeResume = () => { void listener.remove(); }; }).catch(() => {});
    return () => { document.removeEventListener('visibilitychange', visible); removeResume?.(); };
  }, []);
  const [uiLanguage, setUiLanguage] = useState<PreferredLanguage>(() => readCustomerAppPreferences(currentUser.id).language);
  useEffect(() => {
    const ownerId = currentUser.id || 'guest-user';
    const syncLanguage = (event?: Event) => {
      const changedOwner = (event as CustomEvent<{ userId?: string }> | undefined)?.detail?.userId;
      if (changedOwner && changedOwner !== ownerId) return;
      setUiLanguage(readCustomerAppPreferences(currentUser.id).language);
    };
    syncLanguage();
    window.addEventListener(CUSTOMER_PREFERENCES_CHANGED_EVENT, syncLanguage);
    return () => window.removeEventListener(CUSTOMER_PREFERENCES_CHANGED_EVENT, syncLanguage);
  }, [currentUser.id]);
  const pwaInstall = usePwaInstallPrompt(currentUser.id, currentUser.isGuest);
  const webApkUpdate = useWebApkRelease(currentUser.id, currentUser.isGuest);
  const isOnline = useOnlineStatus();
  const adminStorefrontRequested = useRef(false);
  // Set when an admin explicitly asks to sign in from the admin gate, so a
  // successful login lands back in the workspace instead of the storefront.
  const adminLoginIntentRef = useRef(false);
  const protectedRouteAfterAuth = useRef<string | null>(null);
  const handledNativeOAuthCallbacksRef = useRef(new Set<string>());
  // Keep this flag in React memory only. A website reload/new app launch must show
  // the guest welcome flow again, while completing it still unlocks guest browsing
  // for the rest of the current app session.
  const [guestWelcomeComplete, setGuestWelcomeComplete] = useState(
    () => new URLSearchParams(location.search).get('autostart') === '1',
  );
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  // Tracks whether the signed-in user still needs the personal-details setup step.
  const [, setPendingProfileSetup] = useState(false);
  const [loginModalReason, setLoginModalReason] = useState('Please login to place your order.');
  const [pendingCheckoutAfterLogin, setPendingCheckoutAfterLogin] = useState(false);
  const [authInitialMode, setAuthInitialMode] = useState<'signup' | 'login' | 'phone_otp'>(
    'signup',
  );
  const goToPhase = useCallback(
    (phase: 'onboarding' | 'main' | 'account-onboarding' | 'auth') => {
      setAppPhase(phase);
      const nextPath = getPathForPhase(phase, location.pathname);
      if (location.pathname !== nextPath) navigate(nextPath, { replace: true, state: { phase } });
    },
    [location.pathname, navigate],
  );

  const handleNativeOAuthCallback = useCallback(async (callbackUrl: string) => {
    if (!Capacitor.isNativePlatform() || !supabase) return;
    let callback: URL;
    try {
      callback = new URL(callbackUrl);
    } catch {
      return;
    }
    const expectedCallback = new URL(NATIVE_AUTH_CALLBACK_URL);
    if (callback.protocol !== expectedCallback.protocol || callback.hostname !== expectedCallback.hostname || callback.pathname !== expectedCallback.pathname) return;
    if (handledNativeOAuthCallbacksRef.current.has(callbackUrl)) return;
    handledNativeOAuthCallbacksRef.current.add(callbackUrl);
    try { await Browser.close(); } catch { /* Browser may already have closed itself. */ }

    const code = callback.searchParams.get('code');
    let completed = false;
    if (code) {
      const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
      completed = !exchangeError;
    } else {
      const callbackParams = new URLSearchParams(callback.hash.replace(/^#/, ''));
      const accessToken = callbackParams.get('access_token');
      const refreshToken = callbackParams.get('refresh_token');
      if (accessToken && refreshToken) {
        const { error: sessionError } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
        completed = !sessionError;
      }
    }
    if (completed) navigate('/home', { replace: true });
    else if (callback.searchParams.has('error') || callback.hash.includes('error=')) navigate('/signup', { replace: true });
  }, [navigate]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform() || !supabase) return;
    let active = true;
    let removeListener: (() => void) | null = null;
    void CapacitorApp.addListener('appUrlOpen', ({ url }) => {
      if (active) void handleNativeOAuthCallback(url);
    }).then((listener) => {
      if (active) removeListener = () => { void listener.remove(); };
      else void listener.remove();
    }).catch(() => {});
    void CapacitorApp.getLaunchUrl().then((launch) => {
      if (active && launch?.url) void handleNativeOAuthCallback(launch.url);
    }).catch(() => {});
    return () => {
      active = false;
      removeListener?.();
    };
  }, [handleNativeOAuthCallback]);

  const finishWelcomeOnboarding = () => {
    setGuestWelcomeComplete(true);
    const pendingPath = protectedRouteAfterAuth.current;
    goToPhase('main');
    if (!pendingPath || !requiresCustomerAuthentication(pendingPath)) {
      protectedRouteAfterAuth.current = null;
      return;
    }
    const resolved = resolveAppRoute(pendingPath);
    const kind = resolved.kind;
    setLoginModalReason(kind === 'orders'
      ? 'Sign in to view your orders.'
      : kind === 'support' || kind === 'contact-support'
        ? 'Sign in to continue to customer support.'
        : kind === 'settings-section' && resolved.section === 'delete-account'
          ? 'Sign in to manage account deletion.'
          : 'Please sign in to place your order.');
    if (kind === 'checkout') setPendingCheckoutAfterLogin(true);
    setIsLoginModalOpen(true);
  };

  useEffect(() => {
    if (currentUser.isGuest || !currentUser.id) return;
    void syncCustomerNotificationPreferencesFromServer(currentUser.id);
  }, [currentUser.id, currentUser.isGuest]);

  const [notificationCount, setNotificationCount] = useState(() => currentUser.isGuest ? 0 : readCustomerNotificationCountCache(currentUser.id) ?? 0);
  const [liveNotificationToast, setLiveNotificationToast] = useState<{
    id: string;
    kind: string;
    title: string;
    body: string;
    actionUrl: string | null;
  } | null>(null);
  const liveToastTimerRef = useRef<number | null>(null);
  const lastOrderUpdateToastKeyRef = useRef<{ key: string; at: number }>({ key: '', at: 0 });

  const showLiveNotificationToast = useCallback((toast: {
    id: string;
    kind: string;
    title: string;
    body: string;
    actionUrl: string | null;
  }) => {
    setLiveNotificationToast(toast);
    if (liveToastTimerRef.current !== null) window.clearTimeout(liveToastTimerRef.current);
    liveToastTimerRef.current = window.setTimeout(() => {
      setLiveNotificationToast((current) => (current?.id === toast.id ? null : current));
      liveToastTimerRef.current = null;
    }, 6000);
  }, []);

  useEffect(() => () => {
    if (liveToastTimerRef.current !== null) window.clearTimeout(liveToastTimerRef.current);
  }, []);

  const refreshNotificationCount = useCallback((notifyViews = false): Promise<void> => {
    if (currentUser.isGuest || !currentUser.id) {
      setNotificationCount(0);
      return Promise.resolve();
    }
    const targetUserId = currentUser.id;
    return listMyNotifications(targetUserId).then((notifications) => {
      const preferences = readCustomerAppPreferences(targetUserId).notifications;
      const count = countUnreadGroupedNotifications(notifications, (notification) =>
        isNotificationEnabledByPreferences(preferences, notification),
      );
      setNotificationCount(count);
      writeCustomerNotificationCountCache(targetUserId, count);
      writeCustomerNotificationCache(targetUserId, notifications as CachedCustomerNotification[]);
      if (notifyViews) notifyCustomerNotificationsUpdated(targetUserId);
    }).catch(() => {});
  }, [currentUser.id, currentUser.isGuest]);

  const handleCustomerOrderPlaced = useCallback((placedOrder?: { orderId?: string }) => {
    if (currentUser.isGuest || !currentUser.id) return;
    const targetUserId = currentUser.id;
    notifyCustomerOrdersUpdated(targetUserId);
    refreshNotificationCount(true);
    // Re-sync shortly after commit so the database trigger's new-order notification
    // is reflected in both the unread badge and cached inbox immediately.
    window.setTimeout(() => {
      refreshNotificationCount(true);
      notifyCustomerOrdersUpdated(targetUserId);
    }, 900);
    if (placedOrder?.orderId) {
      const orderNumber = placedOrder.orderId;
      const preferences = readCustomerAppPreferences(targetUserId).notifications;
      if (preferences.orderUpdates) {
        lastOrderUpdateToastKeyRef.current = { key: `${orderNumber}:NEW`, at: Date.now() };
        showLiveNotificationToast({
          id: `order-placed-${orderNumber}`,
          kind: 'order',
          title: 'Order placed',
          body: `Your order #${orderNumber} has been received. We’ll notify you as soon as it is updated.`,
          actionUrl: '/notifications',
        });
      }
    }
  }, [currentUser.id, currentUser.isGuest, refreshNotificationCount, showLiveNotificationToast]);

  useEffect(() => {
    let active = true;
    if (currentUser.isGuest || !supabase || !currentUser.id) {
      setNotificationCount(0);
      return () => {
        active = false;
      };
    }
    const userId = currentUser.id;
    const cachedCount = readCustomerNotificationCountCache(userId);
    if (cachedCount !== null) setNotificationCount(cachedCount);
    const notificationClient = supabase;
    const seenInsertIds = new Set<string>();
    let pendingCountRefresh: number | null = null;
    const refreshCount = () => {
      void listMyNotifications(userId).then((notifications) => {
        if (active) {
          const preferences = readCustomerAppPreferences(userId).notifications;
          const count = countUnreadGroupedNotifications(notifications, (notification) =>
            isNotificationEnabledByPreferences(preferences, notification),
          );
          setNotificationCount(count);
          writeCustomerNotificationCountCache(userId, count);
          writeCustomerNotificationCache(userId, notifications as CachedCustomerNotification[]);
        }
      }).catch(() => { if (active && cachedCount === null) setNotificationCount(0); });
    };
    const scheduleCountRefresh = () => {
      if (pendingCountRefresh !== null) window.clearTimeout(pendingCountRefresh);
      pendingCountRefresh = window.setTimeout(refreshCount, 300);
    };
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refreshCount();
    };
    const refreshOnNotificationEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ userId?: string }>).detail;
      if (detail?.userId && detail.userId !== userId) return;
      scheduleCountRefresh();
    };
    refreshCount();
    window.addEventListener(CUSTOMER_PREFERENCES_CHANGED_EVENT, refreshCount);
    window.addEventListener(CUSTOMER_NOTIFICATIONS_UPDATED_EVENT, refreshOnNotificationEvent);
    window.addEventListener('focus', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    const channel = notificationClient
      .channel(`notifications-user-${userId}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'notifications',
        filter: `user_id=eq.${userId}`,
      }, (payload) => {
        const row = payload.new as {
          id?: unknown;
          kind?: unknown;
          title?: unknown;
          body?: unknown;
          action_url?: unknown;
          image_url?: unknown;
          read_at?: unknown;
          created_at?: unknown;
          expires_at?: unknown;
        };
        if (typeof row.id !== 'string' || seenInsertIds.has(row.id)) return;
        seenInsertIds.add(row.id);
        const kind = typeof row.kind === 'string' ? row.kind : 'general';
        const title = typeof row.title === 'string' ? row.title : '';
        const body = typeof row.body === 'string' ? row.body : '';
        const actionUrl = typeof row.action_url === 'string' ? row.action_url : null;
        if (title && body) {
          const cached = readCustomerNotificationCache(userId);
          if (!cached.some((entry) => entry.id === row.id)) {
            writeCustomerNotificationCache(userId, [
              {
                id: row.id,
                kind,
                title,
                body,
                action_url: actionUrl,
                image_url: typeof row.image_url === 'string' ? row.image_url : null,
                read_at: typeof row.read_at === 'string' ? row.read_at : null,
                created_at: typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
                expires_at: typeof row.expires_at === 'string' ? row.expires_at : null,
              },
              ...cached,
            ]);
          }
          notifyCustomerNotificationsUpdated(userId);
        }
        const category = getCustomerNotificationCategory({ kind, title, body, action_url: actionUrl });
        if (category === 'Orders') {
          notifyCustomerOrdersUpdated(userId);
        }
        if (!row.read_at && title && body && isNotificationEnabledByPreferences(
          readCustomerAppPreferences(userId).notifications,
          { kind, title, body, action_url: actionUrl },
        )) {
          const preferences = readCustomerAppPreferences(userId).notifications;
          const updatedCache = readCustomerNotificationCache(userId);
          const count = countUnreadGroupedNotifications(updatedCache, (notification) =>
            isNotificationEnabledByPreferences(preferences, notification),
          );
          setNotificationCount(count);
          writeCustomerNotificationCountCache(userId, count);
          const orderNumMatch = `${title} ${body}`.match(/\bRGC-[A-Z0-9]{8,32}\b/i)?.[0]?.toUpperCase();
          if (orderNumMatch) {
            lastOrderUpdateToastKeyRef.current = { key: `${orderNumMatch}:${title.toUpperCase()}`, at: Date.now() };
          }
          showLiveNotificationToast({
            id: row.id,
            kind,
            title,
            body,
            actionUrl,
          });
        }
        scheduleCountRefresh();
      })
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'orders',
        filter: `user_id=eq.${userId}`,
      }, (payload) => {
        const nextRow = payload.new as {
          id?: unknown;
          order_number?: unknown;
          order_slug?: unknown;
          status?: unknown;
          payment_status?: unknown;
        };
        const prevRow = payload.old as {
          status?: unknown;
          payment_status?: unknown;
        };
        const statusChanged = typeof nextRow.status === 'string' && nextRow.status !== prevRow?.status;
        const paymentChanged =
          typeof nextRow.payment_status === 'string' &&
          nextRow.payment_status.toUpperCase() === 'PAID' &&
          String(prevRow?.payment_status || '').toUpperCase() !== 'PAID';
        if (!statusChanged && !paymentChanged) return;
        notifyCustomerOrdersUpdated(userId);
        scheduleCountRefresh();
        const orderNumber = typeof nextRow.order_number === 'string' ? nextRow.order_number : '';
        const orderSlug = typeof nextRow.order_slug === 'string' && /^[0-9a-f]{32}$/i.test(nextRow.order_slug)
          ? nextRow.order_slug.toLowerCase()
          : '';
        const actionUrl = orderSlug ? `/my-order/order/${orderSlug}` : '/my-orders';
        const preferences = readCustomerAppPreferences(userId).notifications;
        if (!preferences.orderUpdates || !orderNumber) return;
        const dedupeKey = `${orderNumber.toUpperCase()}:${statusChanged ? String(nextRow.status) : 'PAID'}`;
        if (lastOrderUpdateToastKeyRef.current.key === dedupeKey && Date.now() - lastOrderUpdateToastKeyRef.current.at < 4000) {
          return;
        }
        const statusCopy: Record<string, { title: string; body: string }> = {
          CONFIRMED: { title: 'Order confirmed', body: `Your order #${orderNumber} is confirmed. We’ll keep you updated.` },
          PREPARING: { title: 'Your order is being prepared', body: `Your order #${orderNumber} is being prepared at Rofik Godi Centre.` },
          READY_FOR_PICKUP: { title: 'Your order is ready for pickup', body: `Your order #${orderNumber} is ready at Rofik Godi Centre.` },
          PICKED_UP: { title: 'Order picked up', body: `Your order #${orderNumber} has been marked as picked up.` },
          COMPLETED: { title: 'Order completed', body: `Order #${orderNumber} has been successfully completed.` },
          CANCELLED: { title: 'Order cancelled', body: `Your order #${orderNumber} has been cancelled.` },
        };
        const copy = statusChanged
          ? statusCopy[String(nextRow.status)] || { title: 'Order update', body: `Your order #${orderNumber} status was updated.` }
          : { title: 'Payment confirmed', body: `Payment for order #${orderNumber} has been confirmed.` };
        lastOrderUpdateToastKeyRef.current = { key: dedupeKey, at: Date.now() };
        showLiveNotificationToast({
          id: `order-live-${orderNumber}-${Date.now()}`,
          kind: 'order',
          title: copy.title,
          body: copy.body,
          actionUrl,
        });
      })
      .subscribe();
    return () => {
      active = false;
      if (pendingCountRefresh !== null) window.clearTimeout(pendingCountRefresh);
      window.removeEventListener(CUSTOMER_PREFERENCES_CHANGED_EVENT, refreshCount);
      window.removeEventListener(CUSTOMER_NOTIFICATIONS_UPDATED_EVENT, refreshOnNotificationEvent);
      window.removeEventListener('focus', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
      void notificationClient.removeChannel(channel);
    };
  }, [currentUser.id, currentUser.isGuest, showLiveNotificationToast]);

  // Navigation & View State
  const tabToRoute = useCallback((tab: RouteTab) => getPathForTab(tab), []);
  const [activeTab, setActiveTab] = useState<RouteTab>(() => backgroundRoute.tab);
  const {
    pendingUpdate: pendingAppUpdate,
    showDeferredDot: hasDeferredAppUpdate,
  } = useAppUpdate();
  const isBottomNavHidden = useScrollDirection(`${activeTab}:${location.pathname}`);
  useEffect(() => {
    setAppPhase(phaseFromPath(location.pathname));
    setActiveTab(backgroundRoute.tab);
  }, [location.pathname, backgroundRoute.tab]);

  useEffect(() => {
    const route = location.pathname.replace(/\/$/, '') || '/';
    const publicAuthPath = [
      '/Onboarding',
      '/onboarding',
      '/signup',
      '/signup/onboarding',
    ].includes(route);
    const routeKind = resolveAppRoute(route).kind;
    const publicInfoPath = routeKind === 'privacy' || routeKind === 'terms' || routeKind === 'store' || routeKind === 'store-navigation' || routeKind === 'personal-data';
    if (authStatus === 'AUTHENTICATED' && isAdmin === null) {
      if (appPhase !== 'main' || route === '/' || route === '/signup/loading') goToPhase('main');
      return;
    }
    if (authStatus === 'AUTHENTICATED' && isAdmin !== null) {
      if (isAdmin) {
        // Push taps land on the customer notifications route with an order
        // number; admins go straight to the matching admin order details
        // instead of being bounced to the workspace home.
        const notificationOrderNumber = route === '/notifications'
          ? new URLSearchParams(location.search).get('order')?.match(/\bRGC-[A-Z0-9]{8,32}\b/i)?.[0]?.toUpperCase()
          : null;
        if (notificationOrderNumber) {
          navigate(`/admin/orders/${encodeURIComponent(notificationOrderNumber)}`, { replace: true });
          return;
        }
        // Role resolution can finish after login; enter admin unless the admin
        // explicitly chose to return to the storefront for this session. A
        // pending admin sign-in intent (set from the admin gate) overrides the
        // storefront request so the login lands back in the workspace.
        if (route === '/admin') {
          adminStorefrontRequested.current = false;
          adminLoginIntentRef.current = false;
        } else if (shouldRedirectAdminToWorkspace(route, adminStorefrontRequested.current && !adminLoginIntentRef.current)) {
          navigate('/admin', { replace: true });
        }
      } else {
        adminLoginIntentRef.current = false;
        if (route !== '/admin' && (appPhase !== 'main' || route === '/' || route === '/signup/loading')) {
          goToPhase('main');
        }
      }
      return;
    }
    if (authStatus === 'UNAUTHENTICATED' && (route === '/' || route === '/signup/loading')) {
      goToPhase(guestWelcomeComplete ? 'main' : 'onboarding');
      return;
    }
    if (authStatus !== 'UNAUTHENTICATED' || publicAuthPath || publicInfoPath || isAdminPath(route)) return;

    if (!guestWelcomeComplete) {
      if (requiresCustomerAuthentication(route)) protectedRouteAfterAuth.current = location.pathname;
      if (appPhase !== 'onboarding') goToPhase('onboarding');
      return;
    }

    if (requiresCustomerAuthentication(route)) {
      protectedRouteAfterAuth.current = location.pathname;
      const resolved = resolveAppRoute(route);
      const kind = resolved.kind;
      setLoginModalReason(kind === 'orders'
        ? 'Sign in to view your orders.'
        : kind === 'support' || kind === 'contact-support'
          ? 'Sign in to continue to customer support.'
          : kind === 'settings-section' && resolved.section === 'delete-account'
            ? 'Sign in to manage account deletion.'
            : 'Please sign in to place your order.');
      if (kind === 'checkout') setPendingCheckoutAfterLogin(true);
      setIsLoginModalOpen(true);
      navigate('/home', { replace: true });
    }
  }, [authStatus, isAdmin, location.pathname, location.search, appPhase, navigate, goToPhase, guestWelcomeComplete]);

  const lastSyncedTabRef = useRef<RouteTab>(activeTab);
  useEffect(() => {
    const tabChanged = lastSyncedTabRef.current !== activeTab;
    lastSyncedTabRef.current = activeTab;
    if (!tabChanged) return;
    if (isAdminPath(location.pathname)) return;
    if (appPhase !== 'main') return;
    // Supabase needs the callback URL (including its code/hash) to finish
    // exchanging an OAuth response for a session before tab routing can run.
    if (location.pathname === '/auth/callback' && authStatus === 'AUTH_LOADING') return;
    if (resolveAppRoute(location.pathname).kind !== 'tab') return;
    const nextPath = tabToRoute(activeTab);
    if (location.pathname !== nextPath) navigate(nextPath, { state: { tab: activeTab } });
  }, [activeTab, appPhase, authStatus, location.pathname, navigate, tabToRoute]);

  const previousTabRef = useRef<RouteTab>(activeTab);
  useLayoutEffect(() => {
    if (previousTabRef.current === activeTab) return;
    previousTabRef.current = activeTab;
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [activeTab]);

  useLayoutEffect(() => {
    const routeKind = resolveAppRoute(location.pathname).kind;
    if (routeKind !== 'contact-support' && routeKind !== 'support') return;
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [location.pathname, location.search]);

  const [shopLayoutMode, setShopLayoutMode] = useState<'grid' | 'list'>('grid');
  const searchOriginTabRef = useRef<'home' | 'shop'>('home');
  const searchOriginPathRef = useRef<string | null>(null);
  // Use the full responsive shell by default. The old 440px phone frame made
  // the website look squeezed on tablets and desktop browsers.
  const [isMobileFrameMode, setIsMobileFrameMode] = useState<boolean>(false);

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');
  const [vehicleFilter, setVehicleFilter] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>('manual');
  const [homeFilters, setHomeFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [isHomeSortOpen, setIsHomeSortOpen] = useState(false);
  const [isHomeFilterOpen, setIsHomeFilterOpen] = useState(false);
  const [isVehicleFinderOpen, setIsVehicleFinderOpen] = useState(false);

  // Modals & Drawers
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  // Colour name from a banner deep link (?color=…) that should be preselected
  // when the product page opens.
  const [selectedProductColor, setSelectedProductColor] = useState<string | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [cartReorderNotice, setCartReorderNotice] = useState<string | null>(null);
  const [stockAlertFeedback, setStockAlertFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const pendingStockAlertProductRef = useRef<string | null>(null);
  const stockAlertRequestLockRef = useRef(false);
  const stockAlertFeedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    applyRouteSeoMeta(
      resolveRouteSeoMeta(location.pathname, {
        product: selectedProduct,
      }),
    );
  }, [location.pathname, selectedProduct]);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isCustomBuilderOpen, setIsCustomBuilderOpen] = useState(false);
  const [isWishlistOpen, setIsWishlistOpen] = useState(false);
  const [isStoreInfoOpen, setIsStoreInfoOpen] = useState(false);
  const isPrivacyPolicyOpen = resolvedRoute.kind === 'privacy';
  const isTermsConditionsOpen = resolvedRoute.kind === 'terms';
  const isPersonalDataOpen = resolvedRoute.kind === 'personal-data';
  const [couponRouteCode, setCouponRouteCode] = useState<string | null>(null);
  const [couponRouteOffer, setCouponRouteOffer] = useState<CustomerCouponOffer | null>(null);
  const [couponRouteLoading, setCouponRouteLoading] = useState(false);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const listener = CapacitorApp.addListener('backButton', () => {
      if (isLoginModalOpen) {
        setIsLoginModalOpen(false);
        return;
      }
      if (isHomeSortOpen) {
        setIsHomeSortOpen(false);
        return;
      }
      if (isHomeFilterOpen) {
        setIsHomeFilterOpen(false);
        return;
      }

      const currentPath = location.pathname.replace(/\/+$/, '') || '/';
      const isRouteOverlay = ['/cart', '/wishlist', '/custom'].includes(currentPath);
      const hasOverlay = isCartOpen || isWishlistOpen || isCustomBuilderOpen;
      if (hasOverlay) {
        setIsCartOpen(false);
        setIsWishlistOpen(false);
        setIsCustomBuilderOpen(false);
        if (!isRouteOverlay) return;
      }

      const routerState = window.history.state as { idx?: unknown } | null;
      if (typeof routerState?.idx === 'number' && routerState.idx > 0) {
        navigate(-1);
        return;
      }

      if (currentPath !== '/' && currentPath !== '/home') {
        const route = resolveAppRoute(currentPath);
        const fallback = route.kind === 'product'
          ? '/shop'
          : route.kind === 'orders' || route.kind === 'support' || route.kind === 'contact-support' || route.kind === 'settings' || route.kind === 'coupon'
            ? '/profile'
            : route.kind === 'checkout'
              ? '/cart'
              : route.kind === 'admin-order'
                ? '/admin/orders'
                : route.kind === 'admin-customer'
                  ? '/admin/customers'
                  : route.kind === 'admin'
                    ? '/admin'
                    : '/home';
        navigate(fallback, { replace: true });
        return;
      }

      void CapacitorApp.exitApp();
    });
    return () => {
      void listener.then((handle) => handle.remove());
    };
  }, [
    isCartOpen,
    isCustomBuilderOpen,
    isHomeFilterOpen,
    isHomeSortOpen,
    isLoginModalOpen,
    isWishlistOpen,
    location.pathname,
    navigate,
  ]);

  // Cart and catalog behavior are isolated so the storefront shell stays focused on presentation.
  const {
    products: catalogProducts,
    isLoaded: catalogLoaded,
    isFresh: catalogFresh,
    isLoading: catalogLoading,
    error: catalogError,
    retry: retryCatalog,
  } = useCatalog(location.pathname);

  useEffect(() => {
    if (!import.meta.env.PROD || typeof window === 'undefined') return;
    let cancelled = false;
    const runPreload = () => {
      if (cancelled || navigator.onLine === false) return;
      void Promise.allSettled([
        import('./components/ProductDetailModal'),
        import('./components/FilterSortModal'),
        import('./components/VehicleModelPicker'),
      ]).then(() => {
        if (!cancelled) warmServiceWorkerRuntimeAssets();
      });
    };
    if (typeof window.requestIdleCallback === 'function') {
      const idleId = window.requestIdleCallback(runPreload, { timeout: 1500 });
      return () => {
        cancelled = true;
        window.cancelIdleCallback(idleId);
      };
    }
    const timer = window.setTimeout(runPreload, 400);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  const { cart, setCart, clearCart } = useCart(
    currentUser,
    catalogProducts,
    catalogLoaded,
    catalogError,
  );
  const isQuickAddInCart = useCallback(
    (product: Product) => hasMatchingCartItem(cart, createDefaultCartItem(product, `${product.id}-cart-check`)),
    [cart],
  );
  const [cartArcFlights, setCartArcFlights] = useState<CartArcFlight[]>([]);
  const cartArcSeqRef = useRef(0);
  const cartArcProductMapRef = useRef<Map<string, string>>(new Map());
  const cartArcTimersRef = useRef<Map<string, number>>(new Map());

  const handleCartArcComplete = useCallback((flightId: string) => {
    const timer = cartArcTimersRef.current.get(flightId);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      cartArcTimersRef.current.delete(flightId);
    }
    const productId = cartArcProductMapRef.current.get(flightId);
    if (productId !== undefined) {
      cartArcProductMapRef.current.delete(flightId);
      dispatchCartArcLandedEvent(productId);
    }
    setCartArcFlights((prev) => prev.filter((flight) => flight.id !== flightId));
  }, []);

  const launchCartArcFlight = useCallback(
    (product: Product, originEvent?: React.MouseEvent, imageOverride?: string) => {
      if (typeof window === 'undefined') return;
      const prefersReducedMotion =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (prefersReducedMotion) {
        dispatchCartArcLandedEvent(product.id);
        return;
      }

      const start = getOriginPointFromEvent(originEvent);
      const end = findVisibleCartTargetPoint();
      if (!start || !end) {
        dispatchCartArcLandedEvent(product.id);
        return;
      }

      cartArcSeqRef.current += 1;
      const flightId = `cart-arc-${cartArcSeqRef.current}-${product.id}`;
      const trajectory = computeParabolicArcTrajectory(start, end);
      const flight: CartArcFlight = {
        id: flightId,
        image: imageOverride || product.image,
        title: product.title,
        start,
        end,
        trajectory,
      };

      cartArcProductMapRef.current.set(flightId, product.id);
      setCartArcFlights((prev) => [...prev.slice(-3), flight]);

      const fallbackTimer = window.setTimeout(() => {
        handleCartArcComplete(flightId);
      }, Math.round(trajectory.durationSec * 1000) + 340);
      cartArcTimersRef.current.set(flightId, fallbackTimer);
    },
    [handleCartArcComplete],
  );

  useEffect(() => {
    const timers = cartArcTimersRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  useEffect(() => {
    if (appPhase !== 'main' || authStatus === 'AUTH_LOADING') return;
    const route = resolveAppRoute(location.pathname);
    const publicInfoPath = route.kind === 'privacy' || route.kind === 'terms' || route.kind === 'store' || route.kind === 'store-navigation' || route.kind === 'personal-data';
    if (authStatus === 'UNAUTHENTICATED' && !guestWelcomeComplete && !publicInfoPath) return;
    if (authStatus === 'UNAUTHENTICATED' && requiresCustomerAuthentication(location.pathname)) return;
    if (route.kind === 'not-found') {
      navigate('/home', { replace: true });
      return;
    }
    if (route.kind !== 'tab' && route.canonicalPath !== location.pathname) {
      navigate(`${route.canonicalPath}${location.search}`, { replace: true, state: location.state });
    }
    setIsCheckoutOpen(route.kind === 'checkout');
    setIsStoreInfoOpen(route.kind === 'store' || route.kind === 'store-navigation');
    setCouponRouteCode(route.kind === 'coupon' ? route.couponCode : null);
    if (route.kind !== 'product') {
      setSelectedProduct(null);
      setSelectedProductColor(null);
      return;
    }
    if (!catalogLoaded) {
      setSelectedProduct(null);
      setSelectedProductColor(null);
      return;
    }
    const product = catalogProducts.find((item) => item.id === route.slug || item.slug === route.slug);
    if (product) {
      setSelectedProduct(product);
      setSelectedProductColor(new URLSearchParams(location.search).get('color'));
      const canonicalProductPath = getPathForProduct(product.id);
      if (location.pathname !== canonicalProductPath) {
        navigate(`${canonicalProductPath}${location.search}`, { replace: true, state: location.state });
      }
    }
    // Wait for the live catalog before giving up: a just-listed product is not in
    // the cached/bundled catalog yet, so only redirect once the fetch has finished.
    else if (catalogFresh) navigate('/shop', { replace: true });
  }, [appPhase, authStatus, guestWelcomeComplete, catalogLoaded, catalogFresh, catalogProducts, location.pathname, location.search, location.state, navigate]);

  useEffect(() => {
    if (!couponRouteCode) return;
    let active = true;
    const cachedOffers = readSwrCache<CustomerCouponOffer[]>('public:customer-coupons');
    const cachedOffer = cachedOffers?.find((item) => item.code.toLowerCase() === couponRouteCode.toLowerCase()) || null;
    if (cachedOffers !== undefined) {
      setCouponRouteOffer(cachedOffer);
      setCouponRouteLoading(false);
    } else {
      setCouponRouteLoading(true);
      setCouponRouteOffer(null);
    }
    const refreshCouponRoute = () =>
      loadCustomerCouponOffers().then(({ data, error }) => {
        if (!active) return;
        if (!error) writeSwrCache('public:customer-coupons', data);
        const offer = data?.find((item) => item.code.toLowerCase() === couponRouteCode.toLowerCase()) || null;
        setCouponRouteOffer(offer);
        setCouponRouteLoading(false);
      });
    void refreshCouponRoute();
    const unsubscribePtr = subscribePullToRefresh(refreshCouponRoute);
    return () => {
      active = false;
      unsubscribePtr();
    };
  }, [couponRouteCode]);

  const openProductRoute = useCallback((product: Product) => {
    // Save the exact storefront position before opening the full-screen detail
    // route. The route-level restore effect will put it back when the customer
    // taps Back, instead of sending them to the top of Home or Shop.
    if (resolveAppRoute(location.pathname).kind !== 'product') {
      const key = `${SCROLL_KEY}:${location.pathname}${location.search}`;
      try {
        const value = String(window.scrollY);
        sessionStorage.setItem(key, value);
        localStorage.setItem(key, value);
      } catch {
        // Scroll restoration is best-effort when storage is unavailable.
      }
    }
    setSelectedProduct(product);
    setSelectedProductColor(product.variantColorName ?? null);
    // Colour-variant cards deep-link straight to their colour (?color=…).
    navigate(
      product.variantColorName
        ? `${getPathForProduct(product.id)}?color=${encodeURIComponent(product.variantColorName)}`
        : getPathForProduct(product.id),
      { state: { returnTo: location.pathname } },
    );
  }, [location.pathname, location.search, navigate]);
  const closeProductRoute = useCallback(() => {
    setSelectedProduct(null);
    if (resolveAppRoute(location.pathname).kind !== 'product') return;
    const routeState = location.state as { returnTo?: unknown } | null;
    const returnTo = typeof routeState?.returnTo === 'string' ? routeState.returnTo : '/shop';
    const returnRoute = resolveAppRoute(returnTo);
    if (returnRoute.kind === 'not-found') {
      navigate('/shop');
      return;
    }
    if (returnRoute.canonicalPath === '/search' && searchOriginPathRef.current) {
      navigate('/search', { state: { returnTo: searchOriginPathRef.current } });
      return;
    }
    navigate(returnRoute.canonicalPath);
  }, [location.pathname, location.state, navigate]);
  const openPageRoute = useCallback((path: string) => {
    const state = location.state as { returnTo?: unknown; originReturnTo?: unknown } | null;
    const currentIsOverlay = isOverlayRouteKind(resolveAppRoute(location.pathname).kind);
    const originReturnTo =
      currentIsOverlay && typeof state?.originReturnTo === 'string' && state.originReturnTo.startsWith('/')
        ? state.originReturnTo
        : currentIsOverlay && typeof state?.returnTo === 'string' && state.returnTo.startsWith('/')
          ? state.returnTo
          : location.pathname;
    navigate(path, { state: { returnTo: location.pathname, originReturnTo } });
  }, [location.pathname, location.state, navigate]);
  const navigateBackToPage = useCallback((fallback: string) => {
    const state = location.state as { returnTo?: unknown; originReturnTo?: unknown } | null;
    const returnTo = typeof state?.returnTo === 'string' && state.returnTo.startsWith('/') ? state.returnTo : fallback;
    const originReturnTo =
      typeof state?.originReturnTo === 'string' && state.originReturnTo.startsWith('/')
        ? state.originReturnTo
        : undefined;
    if (originReturnTo && isOverlayRouteKind(resolveAppRoute(returnTo.split('?')[0]).kind)) {
      navigate(returnTo, { state: { returnTo: originReturnTo, originReturnTo } });
      return;
    }
    navigate(returnTo);
  }, [location.state, navigate]);
  const openWishlistPage = () => {
    setActiveTab('wishlist');
    setIsWishlistOpen(true);
  };
  const openCustomBuilderPage = () => {
    setActiveTab('custom');
    setIsCustomBuilderOpen(true);
  };
  const [ownedWishlist, setOwnedWishlist] = useState<{ ownerId: string; items: string[] }>({
    ownerId: 'guest-user',
    items: [],
  });
  const [wishlistHeartbeatMap, setWishlistHeartbeatMap] = useState<WishlistHeartbeatMap>({});
  const wishlistHeartbeatPulseRef = useRef(0);
  const wishlistHeartbeatTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const clearProductWishlistHeartbeat = useCallback((productId: string) => {
    const existingTimer = wishlistHeartbeatTimersRef.current[productId];
    if (existingTimer) {
      clearTimeout(existingTimer);
      delete wishlistHeartbeatTimersRef.current[productId];
    }
    setWishlistHeartbeatMap((current) => clearWishlistHeartbeatEntry(current, productId));
  }, []);
  const triggerProductWishlistHeartbeat = useCallback((productId: string) => {
    if (!productId) return;
    const existingTimer = wishlistHeartbeatTimersRef.current[productId];
    if (existingTimer) {
      clearTimeout(existingTimer);
    }
    const nextPulse = ++wishlistHeartbeatPulseRef.current;
    setWishlistHeartbeatMap((current) =>
      triggerWishlistHeartbeatEntry(current, productId, nextPulse),
    );
    wishlistHeartbeatTimersRef.current[productId] = setTimeout(() => {
      delete wishlistHeartbeatTimersRef.current[productId];
      setWishlistHeartbeatMap((current) =>
        clearWishlistHeartbeatEntry(current, productId, nextPulse),
      );
    }, WISHLIST_HEARTBEAT_DURATION_MS);
  }, []);
  useEffect(
    () => () => {
      Object.values(wishlistHeartbeatTimersRef.current).forEach((timerId) => clearTimeout(timerId));
      wishlistHeartbeatTimersRef.current = {};
    },
    [],
  );
  const wishlist = useMemo(() => {
    const productsById = new Map<string, Product>();
    catalogProducts.forEach((product) => productsById.set(product.id, product));
    const wishlistIds = ownedWishlist.ownerId === currentUser.id ? ownedWishlist.items : [];
    return wishlistIds
      .map((id) => productsById.get(id))
      .filter((product): product is Product => Boolean(product));
  }, [catalogProducts, currentUser.id, ownedWishlist]);

  useEffect(() => {
    if (ownedWishlist.ownerId === currentUser.id) return;
    let savedWishlistIds: string[] = [];
    if (!currentUser.isGuest) {
      try {
        const stored = localStorage.getItem(`work-app:${currentUser.id}:wishlist`);
        const parsed: unknown = stored ? JSON.parse(stored) : [];
        if (Array.isArray(parsed)) {
          const ids = parsed.flatMap((entry): string[] => {
            if (typeof entry === 'string' && entry) return [entry];
            if (entry !== null && typeof entry === 'object' && 'id' in entry && typeof entry.id === 'string' && entry.id) {
              return [entry.id];
            }
            return [];
          });
          savedWishlistIds = [...new Set(ids)];
        }
      } catch {
        // Ignore malformed or unavailable browser storage and start this account empty.
      }
    }
    setOwnedWishlist({ ownerId: currentUser.id, items: savedWishlistIds });
  }, [currentUser.id, currentUser.isGuest, ownedWishlist.ownerId]);

  useEffect(() => {
    if (ownedWishlist.ownerId !== currentUser.id || currentUser.isGuest) return;
    try {
      localStorage.setItem(
        `work-app:${currentUser.id}:wishlist`,
        JSON.stringify(ownedWishlist.items),
      );
    } catch {
      // In-memory wishlist state still works when storage is blocked or full.
    }
  }, [ownedWishlist, currentUser.id, currentUser.isGuest]);

  useEffect(() => {
    if (
      ownedWishlist.ownerId !== currentUser.id ||
      currentUser.isGuest ||
      !catalogLoaded ||
      catalogError
    ) return;
    const catalogIds = new Set(catalogProducts.map((product) => product.id));
    setOwnedWishlist((state) => {
      if (state.ownerId !== currentUser.id) return state;
      const items = state.items.filter((id) => catalogIds.has(id));
      return items.length === state.items.length ? state : { ...state, items };
    });
  }, [catalogError, catalogLoaded, catalogProducts, currentUser.id, currentUser.isGuest, ownedWishlist.ownerId]);

  const setWishlist = useCallback(
    (next: Product[] | ((current: Product[]) => Product[])) => {
      setOwnedWishlist((state) => {
        const currentIds = state.ownerId === currentUser.id ? state.items : [];
        const productsById = new Map<string, Product>();
        catalogProducts.forEach((product) => productsById.set(product.id, product));
        const current = currentIds
          .map((id) => productsById.get(id))
          .filter((product): product is Product => Boolean(product));
        const updated = typeof next === 'function' ? next(current) : next;
        const unresolvedIds = !catalogLoaded || catalogError
          ? currentIds.filter((id) => !productsById.has(id))
          : [];
        return {
          ownerId: currentUser.id,
          items: [...new Set([...updated.map((product) => product.id), ...unresolvedIds])],
        };
      });
    },
    [catalogError, catalogLoaded, catalogProducts, currentUser.id],
  );
  const [checkoutItems, setCheckoutItems] = useState<CartItem[] | null>(null);
  const [checkoutReturnPath, setCheckoutReturnPath] = useState('/cart');
  const [checkoutReturnState, setCheckoutReturnState] = useState<unknown>(null);
  const [checkoutDiscount, setCheckoutDiscount] = useState(0);
  const [checkoutCoupon, setCheckoutCoupon] = useState('');
  const [checkoutQuote, setCheckoutQuote] = useState<{ subtotal: number; total: number } | null>(
    null,
  );

  useEffect(() => {
    if (
      currentUser.isGuest ||
      !supabase ||
      ownedWishlist.ownerId !== currentUser.id ||
      !catalogProducts.length
    )
      return;
    let active = true;
    void listMyWishlist()
      .then((rows) => {
        if (!active) return;
        const ids = new Set(rows.map((row) => String(row.product_id)));
        setWishlist(catalogProducts.filter((product) => ids.has(product.id)));
      })
      .catch(() => {
        // Keep cached/optimistic wishlist on transient fetch failures.
      });
    return () => {
      active = false;
    };
  }, [catalogProducts, currentUser.id, currentUser.isGuest, ownedWishlist.ownerId, setWishlist]);

  // Active home filters count
  const activeHomeFiltersCount = useMemo(() => {
    let count = 0;
    if (selectedCategory !== 'all' || homeFilters.category !== 'all') count += 1;
    if (vehicleFilter || homeFilters.vehicleBrand !== 'all') count += 1;
    if (homeFilters.priceRange !== 'all' || homeFilters.maxPrice < 2000) count += 1;
    if (homeFilters.waterproofOnly) count += 1;
    if (homeFilters.bestsellerOnly) count += 1;
    if (homeFilters.inStockOnly) count += 1;
    if (homeFilters.customizableOnly) count += 1;
    if (homeFilters.minRating > 0) count += 1;
    return count;
  }, [selectedCategory, vehicleFilter, homeFilters]);

  // Filtered Products
  const filteredProducts = useMemo(() => {
    return catalogProducts
      .filter((p) => {
        // Category check (sync selectedCategory with homeFilters)
        const effectiveCategory =
          homeFilters.category !== 'all' ? homeFilters.category : selectedCategory;
        if (effectiveCategory !== 'all' && p.category !== effectiveCategory) {
          return false;
        }

        // Vehicle filter
        if (vehicleFilter) {
          const matchesCompat = p.compatibility.some((comp) =>
            comp.toLowerCase().includes(vehicleFilter.toLowerCase()),
          );
          const matchesTitle = p.title.toLowerCase().includes(vehicleFilter.toLowerCase());
          if (!matchesCompat && !matchesTitle) return false;
        }

        if (homeFilters.vehicleBrand !== 'all') {
          const b = homeFilters.vehicleBrand.toLowerCase();
          const matchesBrand =
            p.compatibility.some((c) => c.toLowerCase().includes(b)) ||
            p.title.toLowerCase().includes(b) ||
            p.category.toLowerCase().includes(b);
          if (!matchesBrand) return false;
        }

        // Price filter
        if (homeFilters.priceRange === 'under_300' && p.price >= 300) return false;
        if (homeFilters.priceRange === '300_600' && (p.price < 300 || p.price > 600)) return false;
        if (homeFilters.priceRange === '600_1000' && (p.price < 600 || p.price > 1000))
          return false;
        if (homeFilters.priceRange === 'above_1000' && p.price <= 1000) return false;
        if (p.price > homeFilters.maxPrice) return false;

        // Feature toggles
        if (homeFilters.waterproofOnly && !p.isWaterproof) return false;
        if (homeFilters.bestsellerOnly && !p.isBestseller && p.badge !== 'Bestseller') return false;
        if (homeFilters.inStockOnly && !p.inStock) return false;
        if (homeFilters.customizableOnly && !p.isCustomizable) return false;
        if (homeFilters.minRating > 0 && p.rating < homeFilters.minRating) return false;

        // Search query
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchesName = p.title.toLowerCase().includes(q);
          const matchesDesc = p.description.toLowerCase().includes(q);
          const matchesCat = p.categoryLabel.toLowerCase().includes(q);
          const matchesCompat = p.compatibility.some((c) => c.toLowerCase().includes(q));
          if (!matchesName && !matchesDesc && !matchesCat && !matchesCompat) return false;
        }
        return true;
      })
      .sort((a, b) => {
        switch (sortBy) {
          case 'manual':
            return compareProductsByDisplayOrder(a, b);
          case 'price_asc':
            return a.price - b.price;
          case 'price_desc':
            return b.price - a.price;
          case 'rating':
            return b.rating - a.rating || b.reviewCount - a.reviewCount;
          case 'newest':
            return (b.isNew ? 1 : 0) - (a.isNew ? 1 : 0);
          case 'discount': {
            const discA = a.originalPrice > 0 ? ((a.originalPrice - a.price) / a.originalPrice) * 100 : 0;
            const discB = b.originalPrice > 0 ? ((b.originalPrice - b.price) / b.originalPrice) * 100 : 0;
            return discB - discA;
          }
          case 'popular':
          default:
            return (b.isBestseller ? 2 : 0) + b.rating - ((a.isBestseller ? 2 : 0) + a.rating);
        }
      });
  }, [catalogProducts, selectedCategory, vehicleFilter, searchQuery, sortBy, homeFilters]);

  // Every admin-visible colour of a multi-colour product gets its own card on
  // the home page. With the default "Storefront Order" sort the cards are
  // mixed by the home arrangement algorithm (pinned entries keep their spot,
  // the rest is shuffled with same-product colours spread apart); explicit
  // sort choices keep their sorted order.
  const homeListedProducts = useMemo(
    () =>
      sortBy === 'manual'
        ? arrangeHomeProducts(filteredProducts)
        : expandProductColorVariants(filteredProducts),
    [filteredProducts, sortBy],
  );

  const homeSearchPromptTerms = useMemo(
    () => getHomeSearchPromptTerms(catalogProducts, 10),
    [catalogProducts],
  );

  const popularPickProducts = useMemo(
    () => getPopularPickProducts(catalogProducts),
    [catalogProducts],
  );

  // Quick cart actions toggle the default product configuration.
  const handleToggleDefaultCartItem = (p: Product) => {
    const defaultItem = createDefaultCartItem(p);
    if (!isColorSellable(p, defaultItem.selectedColor)) return;
    setCart((current) => toggleCartItem(current, defaultItem));
  };

  const handleQuickAddToCart = (p: Product, e: React.MouseEvent) => {
    e.stopPropagation();
    const defaultItem = createDefaultCartItem(p);
    if (!isColorSellable(p, defaultItem.selectedColor)) return;
    const willAdd = !isQuickAddInCart(p);
    handleToggleDefaultCartItem(p);
    if (willAdd) {
      launchCartArcFlight(p, e);
    }
  };

  // Detailed Modal Add To Cart
  const handleDetailAddToCart = (
    product: Product,
    selectedColor: Product['colors'][number],
    selectedStitch: string,
    selectedThickness: { label: string; extraPrice: number } | undefined,
    customEmbroideryText?: string,
    quantity = 1,
    originEvent?: React.MouseEvent,
  ) => {
    if (!isColorSellable(product, selectedColor)) return;
    const maxQty = getMaxSellableQuantity(product, selectedColor, MAX_ORDER_ITEM_QUANTITY);
    if (maxQty <= 0) return;
    const clampedQty = Math.max(1, Math.min(maxQty, Math.floor(quantity || 1)));
    const unitPrice = getCartItemUnitPrice(product, selectedThickness, customEmbroideryText);

    const newItem: CartItem = {
      cartItemId: `${product.id}-${selectedColor.name}-${selectedStitch}-${Date.now()}`,
      product,
      quantity: clampedQty,
      selectedColor,
      selectedStitch,
      selectedThickness,
      customEmbroideryText,
      unitPrice,
    };

    const willAdd = !hasMatchingCartItem(cart, newItem);
    setCart((current) => addOrMergeCartItem(current, newItem));
    if (willAdd) {
      launchCartArcFlight(product, originEvent, selectedColor?.images?.[0] || product.image);
    }
  };

  const handleDetailBuyNow = (
    product: Product,
    selectedColor: Product['colors'][number],
    selectedStitch: string,
    selectedThickness: { label: string; extraPrice: number } | undefined,
    quantity: number,
    customEmbroideryText?: string,
  ) => {
    if (!isColorSellable(product, selectedColor)) return;
    const maxQty = getMaxSellableQuantity(product, selectedColor, MAX_ORDER_ITEM_QUANTITY);
    if (maxQty <= 0) return;
    const trimmedEmbroidery = product.isCustomizable
      ? customEmbroideryText?.trim().slice(0, 12) || undefined
      : undefined;
    const item: CartItem = {
      cartItemId: `buy-now-${product.id}-${Date.now()}`,
      product,
      quantity: Math.max(1, Math.min(maxQty, Math.floor(quantity || 1))),
      selectedColor,
      selectedStitch,
      selectedThickness,
      customEmbroideryText: trimmedEmbroidery,
      unitPrice: getCartItemUnitPrice(product, selectedThickness, trimmedEmbroidery),
    };
    setCheckoutItems([item]);
    setCheckoutReturnPath(location.pathname);
    setCheckoutReturnState(location.state);
    setCheckoutDiscount(0);
    setCheckoutCoupon('');
    setCheckoutQuote(null);
    setIsCartOpen(false);
    setSelectedProduct(null);
    if (currentUser.isGuest) {
      setLoginModalReason('Please sign in to place your order.');
      setPendingCheckoutAfterLogin(true);
      setIsLoginModalOpen(true);
      return;
    }
    setIsCheckoutOpen(true);
    navigate('/checkout');
  };

  // Wishlist toggle
  const handleToggleWishlist = async (p: Product, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const saved = wishlist.some((item) => item.id === p.id);
    setWishlist((current) =>
      saved ? current.filter((item) => item.id !== p.id) : [...current, p],
    );
    if (!saved) {
      triggerProductWishlistHeartbeat(p.id);
    } else {
      clearProductWishlistHeartbeat(p.id);
    }
    if (!currentUser.isGuest && supabase) {
      const result = await toggleWishlist(p.id, saved);
      if (result.error) {
        if (!saved) {
          clearProductWishlistHeartbeat(p.id);
        }
        setWishlist((current) =>
          saved ? [...current, p] : current.filter((item) => item.id !== p.id),
        );
      }
    }
  };

  const handleMoveWishlistToCart = (productsToMove: Product | Product[]) => {
    const list = (Array.isArray(productsToMove) ? productsToMove : [productsToMove]).filter((p) => {
      const defaultItem = createDefaultCartItem(p);
      return isColorSellable(p, defaultItem.selectedColor);
    });
    if (!list.length) return;
    const movedIds = new Set(list.map((p) => p.id));
    setCart((current) =>
      list.reduce(
        (nextCart, product) => addOrMergeCartItem(nextCart, createDefaultCartItem(product)),
        current,
      ),
    );
    setWishlist((current) => current.filter((item) => !movedIds.has(item.id)));
    if (!currentUser.isGuest && supabase) {
      list.forEach((product) => {
        void toggleWishlist(product.id, true).then((result) => {
          if (result.error) {
            setWishlist((current) => (current.some((item) => item.id === product.id) ? current : [...current, product]));
          }
        });
      });
    }
  };

  const handleUpdateQuantity = (cartItemId: string, newQty: number) => {
    if (newQty <= 0) {
      setCart((current) => current.filter((i) => i.cartItemId !== cartItemId));
    } else {
      setCart((current) =>
        current.map((i) => {
          if (i.cartItemId !== cartItemId) return i;
          const maxQty = Math.max(1, getMaxSellableQuantity(i.product, i.selectedColor, MAX_ORDER_ITEM_QUANTITY));
          return { ...i, quantity: Math.min(maxQty, Math.floor(newQty)) };
        }),
      );
    }
  };

  const handleCheckoutQuantity = (cartItemId: string, newQty: number) => {
    if (checkoutItems === null) {
      handleUpdateQuantity(cartItemId, newQty);
    } else {
      setCheckoutItems((current) => current?.map((item) => {
        if (item.cartItemId !== cartItemId) return item;
        const maxQty = Math.max(1, getMaxSellableQuantity(item.product, item.selectedColor, MAX_ORDER_ITEM_QUANTITY));
        return { ...item, quantity: Math.max(1, Math.min(maxQty, Math.floor(newQty))) };
      }) ?? null);
    }
    setCheckoutDiscount(0);
    setCheckoutCoupon('');
    setCheckoutQuote(null);
  };

  const handleRemoveCartItem = (cartItemId: string) => {
    setCart((current) => current.filter((i) => i.cartItemId !== cartItemId));
  };

  const handleOpenCart = () => {
    setSelectedProduct(null);
    setIsWishlistOpen(false);
    setActiveTab('cart');
    setIsCartOpen(true);
    navigate('/cart');
  };

  const showStockAlertFeedback = useCallback((tone: 'success' | 'error', message: string) => {
    if (stockAlertFeedbackTimerRef.current !== null) window.clearTimeout(stockAlertFeedbackTimerRef.current);
    setStockAlertFeedback({ tone, message });
    stockAlertFeedbackTimerRef.current = window.setTimeout(() => {
      setStockAlertFeedback(null);
      stockAlertFeedbackTimerRef.current = null;
    }, 6500);
  }, []);

  const submitStockAlert = useCallback(async (productId: string, userId: string, productTitle: string) => {
    if (stockAlertRequestLockRef.current) {
      showStockAlertFeedback('error', 'A restock alert is still being created. Please wait.');
      return;
    }
    stockAlertRequestLockRef.current = true;
    try {
      const result = await createMyStockAlert(productId, userId);
      if (result.error) {
        const alreadyAvailable = result.error.message.toLowerCase().includes('already in stock');
        showStockAlertFeedback(alreadyAvailable ? 'success' : 'error', alreadyAvailable
          ? `${productTitle} is back in stock now. Refresh the product page to shop.`
          : result.error.message);
      } else if (result.data) {
        showStockAlertFeedback('success', `You’ll be notified when ${productTitle} is back in stock.`);
      } else {
        showStockAlertFeedback('success', `You’re already signed up for a ${productTitle} restock alert.`);
      }
    } finally {
      stockAlertRequestLockRef.current = false;
    }
  }, [showStockAlertFeedback]);

  const handleNotifyMe = useCallback(async (product: Product) => {
    if (currentUser.isGuest) {
      pendingStockAlertProductRef.current = product.id;
      setLoginModalReason('Sign in to get a back-in-stock alert.');
      setIsLoginModalOpen(true);
      return;
    }
    await submitStockAlert(product.id, currentUser.id, product.title);
  }, [currentUser.id, currentUser.isGuest, submitStockAlert]);

  const handleBuyAgain = async (order: CustomerOrderRecord) => {
    if (!isOrderComplete(order.status)) {
      return { addedCount: 0, skippedItems: [], error: 'Only completed orders can be reordered.' };
    }
    if (!catalogLoaded || catalogError) {
      return { addedCount: 0, skippedItems: [], error: 'The current catalog could not be loaded. Please try again.' };
    }

    const { items, skippedItems } = buildReorderCartItems(order.order_items || [], catalogProducts);
    if (items.length) {
      setCart((current) => refreshCartFromCatalog([...current, ...items], catalogProducts));
    }
    const baseMessage = items.length
      ? `${translate(uiLanguage, 'reorder.added', { count: items.length, unit: items.length === 1 ? 'item' : 'items' })} ${translate(uiLanguage, 'orders.buyAgainHint')}`
      : skippedItems.length
        ? translate(uiLanguage, 'reorder.noneAvailable')
        : translate(uiLanguage, 'reorder.empty');
    const skippedMessage = skippedItems.length ? translate(uiLanguage, 'reorder.skipped', { items: skippedItems.join(', ') }) : '';
    setCartReorderNotice([baseMessage, skippedMessage].filter(Boolean).join(' '));
    handleOpenCart();
    return { addedCount: items.length, skippedItems };
  };

  const handleProceedToCheckout = (
    discount: number,
    coupon: string,
    quote?: { subtotal: number; total: number },
  ) => {
    setCheckoutItems(null);
    setCheckoutReturnPath('/cart');
    setCheckoutReturnState(null);
    setCheckoutDiscount(discount);
    setCheckoutCoupon(coupon);
    setCheckoutQuote(quote || null);

    // 🔐 GUEST USER CHECK: If guest, trigger Login Required modal
    if (currentUser.isGuest) {
      setIsCartOpen(false);
      setLoginModalReason('Please login to place your order.');
      setPendingCheckoutAfterLogin(true);
      setIsLoginModalOpen(true);
      return;
    }

    setIsCartOpen(false);
    setIsCheckoutOpen(true);
    navigate('/checkout');
  };

  const handleLoginSuccess = async (user: UserProfile, isNewAccount?: boolean) => {
    // Resolve the protected role before updating the route, so admins never flash the storefront.
    const admin = await checkIsAdmin();
    const adminLoginIntent = adminLoginIntentRef.current;
    adminLoginIntentRef.current = false;
    // AuthScreen builds its user from session metadata only (no avatar, default vehicle).
    // Merge over the session-derived user so the profile-loaded avatar/vehicle is not wiped.
    setCurrentUser((current) =>
      current.id === user.id
        ? {
            ...user,
            name: user.name || current.name,
            phone: user.phone || current.phone,
            avatar: current.avatar ?? user.avatar,
            vehicle: current.vehicle?.trim() ? current.vehicle : user.vehicle,
          }
        : user,
    );
    setAuthStatus('AUTHENTICATED');
    setIsAdmin(admin);
    setIsLoginModalOpen(false);
    setPendingProfileSetup(false);
    if (admin) {
      pendingStockAlertProductRef.current = null;
      setPendingCheckoutAfterLogin(false);
      setCheckoutItems(null);
      adminStorefrontRequested.current = true;
      protectedRouteAfterAuth.current = null;
      setAppPhase('main');
      if (adminLoginIntent) {
        navigate('/admin', { replace: true });
      } else {
        navigate('/profile', { replace: true });
      }
      return;
    }
    // Fresh email signups continue to the personal-details page before entering the app.
    if (isNewAccount) setPendingProfileSetup(true);
    const returnPath = protectedRouteAfterAuth.current;
    protectedRouteAfterAuth.current = null;
    if (returnPath) {
      setAppPhase('main');
      navigate(returnPath, { replace: true });
    } else {
      goToPhase('main');
    }
    if (pendingCheckoutAfterLogin) {
      setPendingCheckoutAfterLogin(false);
      setIsCheckoutOpen(true);
      navigate('/checkout');
    }
  };

  useEffect(() => {
    const productId = pendingStockAlertProductRef.current;
    if (!productId || authStatus !== 'AUTHENTICATED' || currentUser.isGuest) return;
    if (isAdmin) {
      pendingStockAlertProductRef.current = null;
      return;
    }
    if (!catalogLoaded && !catalogError) return;
    pendingStockAlertProductRef.current = null;
    if (catalogError) {
      showStockAlertFeedback('error', 'The product catalog could not be checked. Please try again.');
      return;
    }
    const product = catalogProducts.find((item) => item.id === productId);
    if (!product) {
      showStockAlertFeedback('error', 'This product is no longer available for restock alerts.');
      return;
    }
    void submitStockAlert(product.id, currentUser.id, product.title);
  }, [authStatus, currentUser.id, currentUser.isGuest, isAdmin, catalogLoaded, catalogError, catalogProducts, showStockAlertFeedback, submitStockAlert]);

  useEffect(() => () => {
    if (stockAlertFeedbackTimerRef.current !== null) window.clearTimeout(stockAlertFeedbackTimerRef.current);
  }, []);

  const handleLogout = async () => {
    const previousUserId = currentUser.id;
    const authClient = supabase?.auth;
    const signOutSucceeded = await signOutCurrentDevice(
      authClient ? (options) => authClient.signOut(options) : null,
    );
    for (const key of [`work-app:${previousUserId}:cart`, `work-app:${previousUserId}:wishlist`]) {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // Continue signing out even when browser storage is unavailable.
      }
    }
    try {
      clearCart();
    } catch {
      // Keep auth and route state consistent if cart storage cannot be cleared.
    }
    setOwnedWishlist({ ownerId: 'guest-user', items: [] });
    setIsAdmin(false);
    adminStorefrontRequested.current = false;
    setCurrentUser({ id: 'guest-user', name: 'Guest Rider', email: '', phone: '', isGuest: true });
    setNotificationCount(0);
    setPendingCheckoutAfterLogin(false);
    pendingStockAlertProductRef.current = null;
    setIsLoginModalOpen(false);
    setIsCheckoutOpen(false);
    setIsCartOpen(false);
    protectedRouteAfterAuth.current = null;
    setGuestWelcomeComplete(false);
    setAuthStatus('UNAUTHENTICATED');
    goToPhase('onboarding');
    if (!signOutSucceeded) console.warn('Supabase local sign-out could not be confirmed.');
  };

  // From the admin gate: the current session is not an administrator, so sign
  // it out and show the login form. The admin intent flag survives the sign-out
  // so the fresh login returns straight to the admin workspace.
  const handleAdminSwitchAccount = async () => {
    const previousUserId = currentUser.id;
    const authClient = supabase?.auth;
    await signOutCurrentDevice(
      authClient ? (options) => authClient.signOut(options) : null,
    );
    for (const key of [`work-app:${previousUserId}:cart`, `work-app:${previousUserId}:wishlist`]) {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // Continue signing out even when browser storage is unavailable.
      }
    }
    try {
      clearCart();
    } catch {
      // Keep auth and route state consistent if cart storage cannot be cleared.
    }
    setOwnedWishlist({ ownerId: 'guest-user', items: [] });
    setIsAdmin(false);
    adminStorefrontRequested.current = false;
    setCurrentUser({ id: 'guest-user', name: 'Guest Rider', email: '', phone: '', isGuest: true });
    setNotificationCount(0);
    setPendingCheckoutAfterLogin(false);
    setCheckoutItems(null);
    pendingStockAlertProductRef.current = null;
    setIsLoginModalOpen(false);
    setIsCheckoutOpen(false);
    setIsCartOpen(false);
    protectedRouteAfterAuth.current = null;
    setAuthStatus('UNAUTHENTICATED');
    adminLoginIntentRef.current = true;
    setAuthInitialMode('login');
    goToPhase('auth');
  };

  const scrollToShop = () => {
    const el = document.getElementById('shop-section');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const handleBannerClick = useCallback(
    (url: string) => {
      const target = url.trim();
      if (target.startsWith('/') && !target.startsWith('//')) {
        const safePath = sanitizeUrl(target, { allowRelative: true });
        if (safePath) navigate(safePath);
        return;
      }
      const candidate = /^www\./i.test(target) ? `https://${target}` : target;
      const safeExternal = sanitizeUrl(candidate, { allowRelative: false });
      if (safeExternal) window.open(safeExternal, '_blank', 'noopener,noreferrer');
    },
    [navigate],
  );

  // Haptics are an optional progressive enhancement: browsers without Vibration API stay silent.
  const handleGlobalPullRefresh = useCallback(async () => {
    invalidateSwrCache('public:customer-coupons');
    invalidateSwrCachePrefix('public:product-reviews:');
    if (isAdminPath(location.pathname)) {
      invalidateSwrCachePrefix('admin:');
    }

    const tasks: Array<Promise<unknown>> = [
      retryCatalog(),
      loadCustomerCouponOffers()
        .then(({ data, error }) => {
          if (!error) writeSwrCache('public:customer-coupons', data);
        })
        .catch(() => {}),
    ];

    if (supabase) {
      tasks.push(supabase.auth.getSession().catch(() => undefined));
    }

    if (!currentUser.isGuest && currentUser.id) {
      const targetUserId = currentUser.id;
      invalidateSwrCachePrefix(`user:${targetUserId}:`);
      invalidateSwrCachePrefix('user:order-history:');
      notifyCustomerOrdersUpdated(targetUserId);
      tasks.push(
        refreshNotificationCount(true),
        listMyWishlist()
          .then((rows) => {
            const ids = new Set(rows.map((row) => row.product_id));
            setWishlist(catalogProducts.filter((product) => ids.has(product.id)));
          })
          .catch(() => {}),
        getMyProfile(targetUserId)
          .then((profile) => {
            if (!profile) return;
            setCurrentUser((current) =>
              current.id === targetUserId
                ? {
                    ...current,
                    name: profile.full_name?.trim() || current.name,
                    phone: profile.phone || current.phone,
                    avatar: profile.avatar_url || undefined,
                    vehicle: profile.vehicle_model || current.vehicle,
                  }
                : current,
            );
          })
          .catch(() => {}),
      );
    }

    tasks.push(dispatchPullToRefresh(4500));

    await Promise.race([
      Promise.allSettled(tasks),
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, 4500);
      }),
    ]);
    // Pull-to-refresh is intentionally a hard refresh: after the latest data/session
    // work settles, restart the document so the app bundle and all in-memory state
    // are loaded from a clean WebView/browser context.
    window.location.reload();
  }, [
    catalogProducts,
    currentUser.id,
    currentUser.isGuest,
    location.pathname,
    refreshNotificationCount,
    retryCatalog,
    setCurrentUser,
    setWishlist,
  ]);

  const handleAppHapticTap = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!prefersHapticFeedback(currentUser.id) || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    const target = event.target instanceof Element ? event.target : null;
    const control = target?.closest('button, a[href], [role="button"], [role="switch"], input[type="checkbox"], input[type="radio"]');
    if (!control || control.matches(':disabled, [aria-disabled="true"]')) return;
    try { navigator.vibrate(10); } catch { /* Unsupported devices remain usable without haptics. */ }
  };

  // Phase 1: Product introduction. On each fresh unauthenticated app open, complete this before guest browsing.
  if (isAdminPath(location.pathname)) {
    return (
      <>
      <PullToRefresh
        onRefresh={handleGlobalPullRefresh}
        hapticsEnabled={prefersHapticFeedback(currentUser.id)}
      />
      <AdminAccessGate
        authStatus={authStatus}
        isAdmin={isAdmin}
        onBackToStore={() => {
          adminStorefrontRequested.current = true;
          navigate('/home', { replace: true });
        }}
        onSignIn={() => {
          adminLoginIntentRef.current = true;
          setAuthInitialMode('login');
          goToPhase('auth');
        }}
        onSwitchAccount={() => {
          void handleAdminSwitchAccount();
        }}
      >
        <Suspense fallback={<AdminWorkspaceSkeleton />}>
          <AdminPanel
            onBackToStore={() => {
              adminStorefrontRequested.current = true;
              navigate('/home', { replace: true });
            }}
          />
        </Suspense>
      </AdminAccessGate>
      </>
    );
  }

  // Maintenance gate: customers and guests see the closure screen; admins keep
  // full access (and /admin paths above stay reachable for sign-in). The auth
  // phase stays reachable while an admin sign-in is pending from the admin gate,
  // so staff can sign back in during a closure; customers can never set that
  // intent, so the closure still covers every surface they can reach.
  if (
    maintenanceMode &&
    isAdmin === false &&
    !isAdminPath(location.pathname) &&
    !(appPhase === 'auth' && adminLoginIntentRef.current)
  ) {
    return (
      <MaintenanceView
        onAdminLogin={() => {
          adminStorefrontRequested.current = true;
          navigate('/admin');
        }}
      />
    );
  }

  // Public info pages (privacy, terms, store, signup consent) must stay reachable
  // for unauthenticated deep links — the guest welcome funnel only gates app tabs.
  const gateRouteKind = resolveAppRoute(location.pathname).kind;
  const isPublicInfoRoute = gateRouteKind === 'privacy' || gateRouteKind === 'terms' || gateRouteKind === 'store' || gateRouteKind === 'store-navigation' || gateRouteKind === 'personal-data';
  if (authStatus === 'UNAUTHENTICATED' && appPhase === 'main' && !guestWelcomeComplete && !isPublicInfoRoute) {
    return <Suspense fallback={null}><Onboarding onFinish={finishWelcomeOnboarding} /></Suspense>;
  }
  if (authStatus !== 'AUTHENTICATED' && appPhase === 'onboarding') {
    return <Suspense fallback={null}><Onboarding onFinish={finishWelcomeOnboarding} /></Suspense>;
  }

  // Account creation starts with the dedicated Rofik welcome flow.
  if (authStatus !== 'AUTHENTICATED' && appPhase === 'account-onboarding') {
    return <Suspense fallback={null}><RofikOnboarding onFinish={() => goToPhase('auth')} /></Suspense>;
  }

  // Login / Signup Screen
  if (authStatus !== 'AUTHENTICATED' && appPhase === 'auth') {
    return (
      <Suspense fallback={null}>
      <div className="min-h-dvh w-full bg-[#F2F2F7] flex justify-center selection:bg-[#007AFF] selection:text-white font-sans antialiased text-[#1C1C1E]">
        <AuthScreen
          initialMode={authInitialMode}
          onSuccess={handleLoginSuccess}
          onBack={() => goToPhase(guestWelcomeComplete ? 'main' : 'onboarding')}
          onOpenTerms={() => openPageRoute('/terms-and-conditions')}
          onOpenPrivacy={() => openPageRoute('/privacy-policy')}
          onOpenPersonalData={() => openPageRoute('/personal-data')}
        />
      </div>
      </Suspense>
    );
  }

  // Phase 4: Main Application (Home / Shop / Account / Cart / Guest Mode)
  const isNotificationPage = activeTab === 'notifications';
  const isShopPage = activeTab === 'shop';
  const isSupportPage = resolvedRoute.kind === 'support' || resolvedRoute.kind === 'contact-support';
  const hidesBottomNavigation = isNotificationPage || isShopPage || isSupportPage;

  return (
    <MotionConfig reducedMotion="user">
    <I18nProvider language={uiLanguage}>
    <div className="min-h-dvh w-full overflow-x-clip bg-[#F2F2F7] flex justify-center selection:bg-[#007AFF] selection:text-white font-sans antialiased text-[#1C1C1E]">
      {/* Global Pull-to-Refresh across all pages */}
      <PullToRefresh
        onRefresh={handleGlobalPullRefresh}
        hapticsEnabled={prefersHapticFeedback(currentUser.id)}
      />

      {/* Live in-app Apple iOS notification toast banner */}
      <IosToast
        open={Boolean(liveNotificationToast)}
        variant="banner"
        placement="top"
        zIndexClass="z-[95]"
        showGrabber
        timestamp="now"
        testId="live-notification-toast"
        tone={
          liveNotificationToast?.kind.toLowerCase().includes('order')
            ? 'order'
            : 'notification'
        }
        title={liveNotificationToast?.title}
        message={liveNotificationToast?.body}
        icon={
          liveNotificationToast?.kind.toLowerCase().includes('order') ? (
            <Truck className="h-[18px] w-[18px]" strokeWidth={2.1} aria-hidden="true" />
          ) : (
            <Bell className="h-[18px] w-[18px]" strokeWidth={2.1} aria-hidden="true" />
          )
        }
        onClick={
          liveNotificationToast
            ? () => {
                const target = getNotificationTargetPath(liveNotificationToast.actionUrl);
                setLiveNotificationToast(null);
                setIsCheckoutOpen(false);
                navigate(target || '/notifications');
              }
            : undefined
        }
        onDismiss={() => setLiveNotificationToast(null)}
        dismissLabel="Dismiss notification"
      />

      {/* App Container (Edge-to-Edge Full Width or Mobile Frame toggle) */}
      <div
        onClickCapture={handleAppHapticTap}
        className={`ios-glass-canvas w-full min-w-0 overflow-x-clip min-h-dvh flex flex-col relative transition-all duration-300 ${
          hidesBottomNavigation ? '' : 'pb-[calc(5.25rem+env(safe-area-inset-bottom))] sm:pb-[calc(5.75rem+env(safe-area-inset-bottom))]'
        } ${isMobileFrameMode ? 'max-w-[440px] shadow-2xl' : 'w-full'}`}
      >
        {/* Main Header */}
        {!hidesBottomNavigation &&
          activeTab !== 'search' &&
          activeTab !== 'account' &&
          !['cart', 'wishlist', 'custom'].includes(activeTab) && (
            <Header
              cartCount={cart.reduce((s, i) => s + i.quantity, 0)}
              notificationCount={notificationCount}
              wishlistCount={wishlist.length}
              currentUser={currentUser}
              onOpenCart={() => {
                setActiveTab('cart');
                setIsCartOpen(true);
              }}
              onOpenWishlist={openWishlistPage}
              onOpenStoreInfo={() => openPageRoute('/store-map')}
              onOpenAccount={() => setActiveTab('account')}
              onOpenNotifications={() => {
                refreshNotificationCount();
                setActiveTab('notifications');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onOpenSearch={() => {
                searchOriginTabRef.current = 'home';
                searchOriginPathRef.current = null;
                setActiveTab('search');
              }}
              searchQuery={searchQuery}
              setSearchQuery={(q) => {
                setSearchQuery(q);
                if (q.trim()) {
                  searchOriginTabRef.current = 'home';
                  searchOriginPathRef.current = null;
                  setActiveTab('search');
                }
              }}
              searchPromptTerms={homeSearchPromptTerms}
              language={uiLanguage}
              hideSearchInput={false}
              isMobileFrameMode={isMobileFrameMode}
              setIsMobileFrameMode={setIsMobileFrameMode}
            />
          )}

        {/* View Switcher: Search View / Account View / Home & Shop Experience */}
        <Suspense
          fallback={
            activeTab === 'account' ? (
              <main className="flex-1 flex flex-col">
                {resolvedRoute.kind === 'settings' || resolvedRoute.kind === 'settings-section' ? (
                  <SettingsPageSkeleton />
                ) : resolvedRoute.kind === 'profile-edit' ? (
                  <AccountProfileEditorSkeleton />
                ) : resolvedRoute.kind === 'contact-support' ? (
                  <ContactSupportPageSkeleton />
                ) : resolvedRoute.kind === 'support' ? (
                  <SupportCenterPageSkeleton />
                ) : (
                  <AccountPageSkeleton />
                )}
              </main>
            ) : activeTab === 'notifications' ? (
              <main className="flex-1 flex flex-col">
                <NotificationsPageSkeleton />
              </main>
            ) : (
              <main className="flex-1 flex flex-col">
                <ShopPageSkeleton />
              </main>
            )
          }
        >
        {activeTab === 'notifications' ? (
          <NotificationsView
            userId={currentUser.id}
            isGuest={currentUser.isGuest}
            onBack={() => setActiveTab('home')}
            onNotificationsChanged={refreshNotificationCount}
            onOpenShop={() => setActiveTab('shop')}
            products={catalogProducts}
            onOpenProduct={openProductRoute}
            onOpenSupportRequest={(requestId) => navigate(`/support/${encodeURIComponent(requestId)}`)}
            onOpenContactSupport={() => navigate('/contact-support?from=notifications', { state: { returnTo: '/notifications' } })}
            onOpenActionUrl={(path) => navigate(getNotificationTargetPath(path))}
            onBuyAgain={handleBuyAgain}
            settingsRouteOpen={resolvedRoute.kind === 'notifications-settings'}
            onOpenSettingsRoute={() => openPageRoute(getPathForNotificationsSettings())}
            onCloseSettingsRoute={() => navigateBackToPage('/notifications')}
            onOpenMyOrders={(orderSlug) => {
              navigate(orderSlug && /^[0-9a-f]{32}$/i.test(orderSlug)
                ? getPathForCustomerOrder(orderSlug.toLowerCase())
                : '/notifications');
            }}
          />
        ) : activeTab === 'shop' ? (
          <ShopView
            products={filteredProducts}
            wishlist={wishlist}
            wishlistHeartbeatMap={wishlistHeartbeatMap}
            cartCount={cart.reduce((sum, item) => sum + item.quantity, 0)}
            isLoading={catalogLoading}
            error={catalogError}
            onRetry={retryCatalog}
            onBack={() => setActiveTab('home')}
            onSearch={(value) => {
              searchOriginTabRef.current = 'shop';
              searchOriginPathRef.current = null;
              setSearchQuery(value);
              setActiveTab('search');
            }}
            onSelectProduct={openProductRoute}
            onQuickAdd={handleQuickAddToCart}
            onNotifyMe={handleNotifyMe}
            isQuickAddInCart={isQuickAddInCart}
            onToggleWishlist={handleToggleWishlist}
            onOpenCart={handleOpenCart}
            sortLabel={SORT_LABELS[sortBy]?.label || 'Sort'}
            activeFilterCount={activeHomeFiltersCount}
            onOpenSort={() => setIsHomeSortOpen(true)}
            onOpenFilter={() => setIsHomeFilterOpen(true)}
            activeVehicleFilter={vehicleFilter}
            onOpenVehicleFinder={() => setIsVehicleFinderOpen(true)}
            isOffline={!isOnline}
          />
        ) : activeTab === 'search' ? (
          <motion.main
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="flex-1 flex flex-col"
          >
            <SearchView
              products={catalogProducts}
              isCatalogLoading={catalogLoading}
              catalogError={catalogError}
              onRetryCatalog={retryCatalog}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              onSelectProduct={openProductRoute}
              onQuickAddToCart={(p, e) => handleQuickAddToCart(p, e)}
              onNotifyMe={handleNotifyMe}
              isQuickAddInCart={isQuickAddInCart}
              onOpenCart={handleOpenCart}
              wishlist={wishlist}
              wishlistHeartbeatMap={wishlistHeartbeatMap}
              onToggleWishlist={(p, e) => handleToggleWishlist(p, e)}
              language={uiLanguage}
              onBackToHome={() => {
                const routeState = location.state as {
                  returnTo?: unknown;
                  fromProductSearch?: unknown;
                } | null;
                const stateReturnTo =
                  typeof routeState?.returnTo === 'string' && routeState.returnTo.startsWith('/')
                    ? routeState.returnTo
                    : null;
                const candidateReturnTo = stateReturnTo || searchOriginPathRef.current;
                searchOriginPathRef.current = null;
                if (candidateReturnTo && candidateReturnTo !== '/search') {
                  const targetRoute = resolveAppRoute(candidateReturnTo.split('?')[0]);
                  if (targetRoute.kind !== 'not-found') {
                    const routerState = window.history.state as { idx?: unknown } | null;
                    if (
                      routeState?.fromProductSearch === true &&
                      stateReturnTo === candidateReturnTo &&
                      typeof routerState?.idx === 'number' &&
                      routerState.idx > 0
                    ) {
                      navigate(-1);
                    } else {
                      navigate(candidateReturnTo);
                    }
                    return;
                  }
                }
                const returnTab = searchOriginTabRef.current;
                setActiveTab(returnTab);
                if (location.pathname === '/search') {
                  navigate(returnTab === 'shop' ? '/shop' : '/home');
                }
              }}
            />
          </motion.main>
        ) : activeTab === 'account' ? (
          <main className="flex-1 flex flex-col">
          <AccountView
              currentUser={currentUser}
              isAdmin={isAdmin === true}
              onOpenAdminPanel={() => {
                adminStorefrontRequested.current = false;
                navigate('/admin');
              }}
              products={catalogProducts}
              hasAppUpdate={hasDeferredAppUpdate}
              pendingAppUpdate={pendingAppUpdate}
              pwaInstallCard={pwaInstall.visible ? <PwaInstallCard visible={pwaInstall.visible} canInstall={pwaInstall.canInstall} isIOSSafari={pwaInstall.isIOSSafari} isInstalling={pwaInstall.isInstalling} installError={pwaInstall.installError} onInstall={pwaInstall.install} onDismiss={pwaInstall.dismiss} /> : null}
              onProfileChange={(profile) =>
                setCurrentUser((user) =>
                  user.id === currentUser.id ? { ...user, ...profile } : user,
                )
              }
              onOpenLogin={() => {
                protectedRouteAfterAuth.current = location.pathname;
                setLoginModalReason('Sign in or create an account to continue.');
                setIsLoginModalOpen(true);
              }}
              onLogout={handleLogout}
              onBackToHome={() => {
                setActiveTab('home');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onOpenWishlist={openWishlistPage}
              wishlistCount={wishlist.length}
              notificationCount={notificationCount}
              onOpenNotifications={() => {
                refreshNotificationCount();
                setActiveTab('notifications');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              routeModal={backgroundRoute.kind === 'profile-edit' ? 'profile' : backgroundRoute.kind === 'orders' || backgroundRoute.kind === 'order-help' ? 'orders' : backgroundRoute.kind === 'settings' || backgroundRoute.kind === 'settings-section' ? 'settings' : backgroundRoute.kind === 'support' ? 'support' : backgroundRoute.kind === 'contact-support' ? 'contact-support' : null}
              settingsSection={backgroundRoute.kind === 'settings-section' ? backgroundRoute.section : null}
              onOpenSettingsSection={(section) => navigate(getPathForSettingsSection(section))}
              onCloseSettingsSection={() => navigateBackToPage('/settings')}
              initialOrderSlug={backgroundRoute.kind === 'orders' || backgroundRoute.kind === 'order-help' ? backgroundRoute.orderSlug : null}
              helpOrderSlug={backgroundRoute.kind === 'order-help' ? backgroundRoute.orderSlug : null}
              onOpenOrderHelp={(order) => navigate(getPathForOrderHelp(order.order_slug))}
              onCloseOrderHelp={(orderSlug) => navigate(getPathForCustomerOrder(orderSlug), { replace: true })}
              initialSupportRequestId={backgroundRoute.kind === 'support' ? backgroundRoute.requestId : null}
              initialSupportOrderId={initialSupportOrderId}
              onOpenOrdersPage={() => openPageRoute('/my-orders')}
              onOpenProfileEditPage={() => openPageRoute('/profile/edit')}
            onBuyAgain={handleBuyAgain}
              onSelectOrderRoute={(orderSlug) => navigate(getPathForCustomerOrder(orderSlug))}
              onBackToOrdersRoute={() => navigateBackToPage('/my-orders')}
              onOpenSettingsPage={() => openPageRoute('/settings')}
              onOpenCouponsPage={() => openPageRoute('/settings/coupons')}
              onOpenSupportPage={(requestId) => navigate(requestId ? `/support/${encodeURIComponent(requestId)}` : '/contact-support/my-support-requests')}
              onOpenContactSupport={(orderSlug, relatedOrderId) => {
                if (orderSlug) {
                  const orderQuery = relatedOrderId ? `&order=${encodeURIComponent(relatedOrderId)}` : '';
                  const returnPath =
                    resolvedRoute.kind === 'order-help'
                      ? getPathForOrderHelp(orderSlug.toLowerCase())
                      : getPathForCustomerOrder(orderSlug.toLowerCase());
                  navigate(`/contact-support?from=orders${orderQuery}`, { state: { returnTo: returnPath } });
                  return;
                }
                const from = resolvedRoute.kind === 'settings' || resolvedRoute.kind === 'settings-section' ? 'settings' : 'profile';
                navigate(`/contact-support?from=${from}`, { state: { returnTo: from === 'settings' ? '/settings' : '/profile' } });
              }}
              onSelectSupportRequest={(requestId) => navigate(requestId ? `/support/${encodeURIComponent(requestId)}` : '/support')}
              onBackFromContactSupport={() => {
                const returnTo = (location.state as { returnTo?: string } | null)?.returnTo;
                const from = new URLSearchParams(location.search).get('from');
                navigate(from === 'notifications' || returnTo === '/notifications'
                  ? '/notifications'
                  : from === 'settings' || returnTo === '/settings'
                    ? '/settings'
                    : returnTo || '/profile');
              }}
              onOpenPrivacyPage={() => openPageRoute('/privacy-policy')}
              onOpenTermsPage={() => openPageRoute('/terms-and-conditions')}
              onOpenPersonalData={() => openPageRoute('/personal-data')}
              onExitRoutedPage={() => {
                if (resolvedRoute.kind === 'support') {
                  if (location.pathname.toLowerCase() === '/contact-support/my-support-requests') {
                    navigate('/contact-support');
                  } else if (resolvedRoute.requestId) {
                    navigate('/contact-support/my-support-requests');
                  } else {
                    navigate('/profile');
                  }
                  return;
                }
                navigate('/profile');
              }}
              onOpenStoreInfo={() => openPageRoute('/store-map')}
              onOpenCustomBuilder={openCustomBuilderPage}
              onOpenShop={() => {
                setActiveTab('shop');
              }}
            />
          </main>
        ) : activeTab === 'cart' || activeTab === 'wishlist' || activeTab === 'custom' ? (
          <main className="ios-glass-canvas min-h-dvh flex-1" aria-label={`${activeTab} view`} />
        ) : (
          <main className="flex-1 flex flex-col">
            {/* Hero Section Banner */}
            <HeroBanner
              onExploreClick={scrollToShop}
              onBannerClick={handleBannerClick}
              onVisibilityChange={setHasActiveBanner}
            />

            {webApkUpdate.release ? (
              <div className="mb-3 px-3.5 sm:px-5"><WebApkUpdateCard release={webApkUpdate.release} onDismiss={webApkUpdate.dismiss} /></div>
            ) : pwaInstall.visible ? (
              <div className="mb-3 px-3.5 sm:px-5"><PwaInstallCard visible={pwaInstall.visible} canInstall={pwaInstall.canInstall} isIOSSafari={pwaInstall.isIOSSafari} isInstalling={pwaInstall.isInstalling} installError={pwaInstall.installError} onInstall={pwaInstall.install} onDismiss={pwaInstall.dismiss} /></div>
            ) : null}

            {!isOnline && <div className="mb-3 px-3.5 sm:px-5"><OfflineCatalogBanner visible={!isOnline} /></div>}

            {/* Categories Section */}
            <CategorySection
              selectedCategory={selectedCategory}
              vignetteBackdrop={!hasActiveBanner}
              onSelectCategory={(cat) => {
                setSelectedCategory(cat);
                if (cat !== 'all') scrollToShop();
              }}
            />

            {/* Compact 1-Row Vehicle Fitment Trigger Bar (opens full sheet modal) */}
            <VehicleFitmentTriggerBar
              activeVehicleFilter={vehicleFilter}
              savedVehicle={currentUser.isGuest ? null : currentUser.vehicle}
              matchingCount={vehicleFilter ? filteredProducts.length : undefined}
              onOpen={() => setIsVehicleFinderOpen(true)}
              onClear={() => setVehicleFilter(null)}
            />

            {/* Popular Picks Horizontal Scroll */}
            {selectedCategory === 'all' &&
              !searchQuery &&
              !vehicleFilter &&
              (popularPickProducts.length > 0 ||
                ((catalogLoading || Boolean(catalogError)) && catalogProducts.length === 0)) && (
              <section className="px-3.5 sm:px-5 mb-4" data-purpose="popular-picks">
                <div className="flex justify-between items-baseline mb-2.5">
                  <div>
                    <h3 className="text-[16px] sm:text-[17px] font-semibold text-[#1C1C1E] tracking-[-0.01em]">
                      {translate(uiLanguage, 'home.popularPicks')}
                    </h3>
                    <p className="text-[14px] text-[#6B7280] font-normal leading-[1.45]">
                      {translate(uiLanguage, 'home.favourites')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={scrollToShop}
                    className="text-[14px] font-medium tracking-normal text-[#007AFF] hover:text-[#0066D6] flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <span>{translate(uiLanguage, 'home.seeAll')}</span>
                    <span aria-hidden="true" className="text-xs">→</span>
                  </button>
                </div>

                {/* Horizontal scrolling shelf */}
                {catalogError && catalogProducts.length === 0 ? (
                  <CatalogStatus state="error" onRetry={retryCatalog} compact />
                ) : catalogLoading && catalogProducts.length === 0 ? (
                  <CatalogStatus state="loading" compact />
                ) : (
                  <div className="flex space-x-2.5 overflow-x-auto no-scrollbar pb-2.5 pt-0.5 -mx-3.5 px-3.5 sm:-mx-5 sm:px-5">
                    {expandProductColorVariants(popularPickProducts).map((prod) => (
                      <ProductCard
                        key={colorVariantKey(prod)}
                        product={prod}
                        layoutMode="shelf"
                        onSelectProduct={openProductRoute}
                        onQuickAddToCart={(p, e) => handleQuickAddToCart(p, e)}
                        onNotifyMe={handleNotifyMe}
                        isInCart={isQuickAddInCart(prod)}
                        onOpenCart={handleOpenCart}
                        isWishlisted={wishlist.some((w) => w.id === prod.id)}
                        wishlistHeartbeat={getWishlistHeartbeatEntry(wishlistHeartbeatMap, prod.id)}
                        onToggleWishlist={(p, e) => handleToggleWishlist(p, e)}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Full Shop / Product Catalog Section */}
            <section id="shop-section" className="px-3.5 sm:px-5 mb-5">
              <div className="mb-2.5">
                <div>
                  <h3 className="text-[16px] sm:text-[17px] font-semibold text-[#1C1C1E] tracking-[-0.01em]">
                    {selectedCategory === 'all'
                      ? 'All Seat Covers & Essentials'
                      : `${selectedCategory.charAt(0).toUpperCase()}${selectedCategory.slice(1)} Collection`}
                  </h3>
                  <p className="text-[14px] text-[#6B7280] font-normal leading-[1.45] tabular-nums">
                    {homeListedProducts.length}{' '}
                    {homeListedProducts.length === 1 ? 'item' : 'items'} available
                  </p>
                </div>
              </div>

              {/* Sort & Filter toolbar — unified iOS Classic Glass with /shop */}
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsHomeSortOpen(true)}
                    aria-label="Sort products"
                    className="ios-glass-pill btn-squash-stretch flex min-h-9 items-center gap-1.5 rounded-full px-3.5 py-1 text-[14px] font-medium tracking-normal text-[#1C1C1E] hover:text-[#007AFF] transition-colors cursor-pointer"
                  >
                    <ArrowUpDown className="h-3.5 w-3.5 text-[#007AFF]" /> {SORT_LABELS[sortBy]?.label || 'Sort'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsHomeFilterOpen(true)}
                    aria-label="Filter products"
                    className="ios-glass-pill btn-squash-stretch flex min-h-9 items-center gap-1.5 rounded-full px-3.5 py-1 text-[14px] font-medium tracking-normal text-[#1C1C1E] hover:text-[#007AFF] transition-colors cursor-pointer"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5 text-[#007AFF]" /> Filter
                    {activeHomeFiltersCount > 0 && (
                      <span className="grid h-4 min-w-4 place-items-center rounded-full bg-[#007AFF] px-1 text-[10px] font-semibold text-white tabular-nums">
                        {activeHomeFiltersCount}
                      </span>
                    )}
                  </button>
                </div>
                <div className="ios-glass-pill flex shrink-0 items-center rounded-full p-0.5">
                  <button
                    type="button"
                    onClick={() => setShopLayoutMode('grid')}
                    aria-label="Grid view"
                    aria-pressed={shopLayoutMode === 'grid'}
                    className={`btn-squash-stretch grid h-8 w-8 place-items-center rounded-full transition-all cursor-pointer ${
                      shopLayoutMode === 'grid'
                        ? 'bg-[#007AFF] text-white shadow-xs'
                        : 'text-[#6B7280] hover:text-[#1C1C1E]'
                    }`}
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShopLayoutMode('list')}
                    aria-label="List view"
                    aria-pressed={shopLayoutMode === 'list'}
                    className={`btn-squash-stretch grid h-8 w-8 place-items-center rounded-full transition-all cursor-pointer ${
                      shopLayoutMode === 'list'
                        ? 'bg-[#007AFF] text-white shadow-xs'
                        : 'text-[#6B7280] hover:text-[#1C1C1E]'
                    }`}
                  >
                    <List className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Active Filter Chips */}
              {(selectedCategory !== 'all' ||
                vehicleFilter ||
                searchQuery ||
                activeHomeFiltersCount > 0) && (
                <div className="flex flex-wrap items-center gap-1.5 mb-3">
                  <span className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">Active filters:</span>

                  {(selectedCategory !== 'all' || homeFilters.category !== 'all') && (
                    <button
                      onClick={() => {
                        setSelectedCategory('all');
                        setHomeFilters((prev) => ({ ...prev, category: 'all' }));
                      }}
                      className="bg-[#007AFF]/10 text-[#007AFF] ring-1 ring-[#007AFF]/20 text-[14px] font-medium tracking-normal px-2.5 py-0.5 rounded-full flex items-center gap-1 cursor-pointer"
                    >
                      <span>
                        Category:{' '}
                        {homeFilters.category !== 'all' ? homeFilters.category : selectedCategory}
                      </span>
                      <span>✕</span>
                    </button>
                  )}

                  {(vehicleFilter || homeFilters.vehicleBrand !== 'all') && (
                    <button
                      onClick={() => {
                        setVehicleFilter(null);
                        setHomeFilters((prev) => ({ ...prev, vehicleBrand: 'all' }));
                      }}
                      className="bg-[#34C759]/12 text-[#1B7A37] ring-1 ring-[#34C759]/25 text-[14px] font-medium tracking-normal px-2.5 py-0.5 rounded-full flex items-center gap-1 cursor-pointer"
                    >
                      <span>Vehicle: {vehicleFilter || homeFilters.vehicleBrand}</span>
                      <span>✕</span>
                    </button>
                  )}

                  {homeFilters.priceRange !== 'all' && (
                    <button
                      onClick={() => setHomeFilters((prev) => ({ ...prev, priceRange: 'all' }))}
                      className="bg-[#FF9500]/12 text-[#B36200] ring-1 ring-[#FF9500]/25 text-[14px] font-medium tracking-normal px-2.5 py-0.5 rounded-full flex items-center gap-1 cursor-pointer"
                    >
                      <span>
                        {homeFilters.priceRange === 'under_300' && 'Under ₹300'}
                        {homeFilters.priceRange === '300_600' && '₹300 - ₹600'}
                        {homeFilters.priceRange === '600_1000' && '₹600 - ₹1000'}
                        {homeFilters.priceRange === 'above_1000' && 'Above ₹1000'}
                      </span>
                      <span>✕</span>
                    </button>
                  )}

                  {homeFilters.maxPrice < 2000 && (
                    <button
                      onClick={() => setHomeFilters((prev) => ({ ...prev, maxPrice: 2000 }))}
                      className="bg-[#FF9500]/12 text-[#B36200] ring-1 ring-[#FF9500]/25 text-[14px] font-medium tracking-normal px-2.5 py-0.5 rounded-full flex items-center gap-1 cursor-pointer"
                    >
                      <span>Max ₹{homeFilters.maxPrice}</span>
                      <span>✕</span>
                    </button>
                  )}

                  {homeFilters.waterproofOnly && (
                    <button
                      onClick={() => setHomeFilters((prev) => ({ ...prev, waterproofOnly: false }))}
                      className="bg-[#30B0C7]/12 text-[#146E7E] ring-1 ring-[#30B0C7]/25 text-[14px] font-medium tracking-normal px-2.5 py-0.5 rounded-full flex items-center gap-1 cursor-pointer"
                    >
                      <span>Waterproof</span>
                      <span>✕</span>
                    </button>
                  )}

                  {homeFilters.bestsellerOnly && (
                    <button
                      onClick={() => setHomeFilters((prev) => ({ ...prev, bestsellerOnly: false }))}
                      className="bg-[#FF9500]/12 text-[#B36200] ring-1 ring-[#FF9500]/25 text-[14px] font-medium tracking-normal px-2.5 py-0.5 rounded-full flex items-center gap-1 cursor-pointer"
                    >
                      <span>Bestseller</span>
                      <span>✕</span>
                    </button>
                  )}

                  {homeFilters.inStockOnly && (
                    <button
                      onClick={() => setHomeFilters((prev) => ({ ...prev, inStockOnly: false }))}
                      className="bg-[#34C759]/12 text-[#1B7A37] ring-1 ring-[#34C759]/25 text-[14px] font-medium tracking-normal px-2.5 py-0.5 rounded-full flex items-center gap-1 cursor-pointer"
                    >
                      <span>In Stock</span>
                      <span>✕</span>
                    </button>
                  )}

                  {homeFilters.customizableOnly && (
                    <button
                      onClick={() =>
                        setHomeFilters((prev) => ({ ...prev, customizableOnly: false }))
                      }
                      className="bg-[#AF52DE]/12 text-[#8938B8] ring-1 ring-[#AF52DE]/25 text-[14px] font-medium tracking-normal px-2.5 py-0.5 rounded-full flex items-center gap-1 cursor-pointer"
                    >
                      <span>Custom Fit</span>
                      <span>✕</span>
                    </button>
                  )}

                  {homeFilters.minRating > 0 && (
                    <button
                      onClick={() => setHomeFilters((prev) => ({ ...prev, minRating: 0 }))}
                      className="bg-[#FF9500]/12 text-[#B36200] ring-1 ring-[#FF9500]/25 text-[14px] font-medium tracking-normal px-2.5 py-0.5 rounded-full flex items-center gap-1 cursor-pointer"
                    >
                      <span>{homeFilters.minRating}+ Stars</span>
                      <span>✕</span>
                    </button>
                  )}

                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      className="bg-white text-[#1C1C1E] ring-1 ring-black/[0.08] text-[14px] font-medium tracking-normal px-2.5 py-0.5 rounded-full flex items-center gap-1 cursor-pointer"
                    >
                      <span>Search: "{searchQuery}"</span>
                      <span>✕</span>
                    </button>
                  )}

                  <button
                    onClick={() => {
                      setSelectedCategory('all');
                      setVehicleFilter(null);
                      setSearchQuery('');
                      setHomeFilters(INITIAL_FILTERS);
                    }}
                    className="text-[14px] font-medium tracking-normal text-[#007AFF] hover:underline ml-1 cursor-pointer"
                  >
                    Clear all
                  </button>
                </div>
              )}

              {/* Product Grid / List Display */}
              {catalogLoading && catalogProducts.length === 0 ? (
                <ProductGridSkeleton count={4} layoutMode={shopLayoutMode} />
              ) : filteredProducts.length === 0 ? (
                <div className="bg-white rounded-2xl p-8 text-center ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                  <p className="text-[#6B7280] text-[14px] font-normal leading-[1.45] mb-3">
                    No seat covers found matching your filter.
                  </p>
                  <button
                    onClick={() => {
                      setSelectedCategory('all');
                      setVehicleFilter(null);
                      setSearchQuery('');
                      setHomeFilters(INITIAL_FILTERS);
                    }}
                    className="bg-[#007AFF] hover:bg-[#0066D6] text-white text-[14px] font-semibold tracking-normal px-4 py-2 rounded-full cursor-pointer transition-colors"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : shopLayoutMode === 'grid' ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2 sm:gap-2.5">
                  {homeListedProducts.map((prod) => (
                    <ProductCard
                      key={colorVariantKey(prod)}
                      product={prod}
                      layoutMode="grid"
                      onSelectProduct={openProductRoute}
                      onQuickAddToCart={(p, e) => handleQuickAddToCart(p, e)}
                      onNotifyMe={handleNotifyMe}
                      isInCart={isQuickAddInCart(prod)}
                      onOpenCart={handleOpenCart}
                      isWishlisted={wishlist.some((w) => w.id === prod.id)}
                      wishlistHeartbeat={getWishlistHeartbeatEntry(wishlistHeartbeatMap, prod.id)}
                      onToggleWishlist={(p, e) => handleToggleWishlist(p, e)}
                    />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                  {homeListedProducts.map((prod) => (
                    <ProductCard
                      key={colorVariantKey(prod)}
                      product={prod}
                      layoutMode="list"
                      onSelectProduct={openProductRoute}
                      onQuickAddToCart={(p, e) => handleQuickAddToCart(p, e)}
                      onNotifyMe={handleNotifyMe}
                      isInCart={isQuickAddInCart(prod)}
                      onOpenCart={handleOpenCart}
                      isWishlisted={wishlist.some((w) => w.id === prod.id)}
                      wishlistHeartbeat={getWishlistHeartbeatEntry(wishlistHeartbeatMap, prod.id)}
                      onToggleWishlist={(p, e) => handleToggleWishlist(p, e)}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* Customer Reviews */}
            <CustomerReviews onOpenOrderHistory={() => openPageRoute('/my-orders')} />

            {/* Footer Brand Info */}
            <footer className="mx-3.5 sm:mx-5 mb-2 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] text-[#3C3C43]">
              <div className="space-y-3">
                <div className="flex justify-between items-start gap-3">
                  <div>
                    <h4 className="text-[16px] font-semibold tracking-[-0.01em] text-[#1C1C1E] flex items-center">
                      <span>ROFIK</span>
                      <span className="text-[#007AFF] ml-1.5">GODI</span>
                    </h4>
                    <p className="text-[12px] text-[#6B7280] mt-0.5 tracking-[0.04em] uppercase font-medium">
                      CENTRE · LOCAL RIDE ESSENTIALS
                    </p>
                  </div>

                  <div className="flex gap-2">
                    <a
                      href={`tel:${WORKSHOP_INFO.phone}`}
                      aria-label="Call Us"
                      title="Call Us"
                      className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#007AFF] transition-opacity hover:opacity-90"
                    >
                      <PhoneCall className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
                    </a>
                    <a
                      href={`https://wa.me/${WORKSHOP_INFO.whatsapp.replace(/\D/g, '')}`}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="WhatsApp"
                      title="WhatsApp"
                      className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#34C759] transition-opacity hover:opacity-90"
                    >
                      <MessageCircle className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
                    </a>
                  </div>
                </div>

                <p className="text-[14px] font-normal text-[#3C3C43] leading-[1.45]">
                  Leading seat cover manufacturer for bikes, toto e-rickshaws, and scooters.
                  Handcrafted with Japanese stitching cords, anti-fatigue memory foam, and
                  weather-proof rexine.
                </p>

                <div className="border-t border-[#E5E5EA] pt-2.5 flex flex-wrap justify-between items-center text-[12px] font-medium tracking-[0.04em] text-[#6B7280] gap-2">
                  <span>© 2026 ROFIK GODI CENTRE</span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => openPageRoute('/privacy-policy')}
                      className="text-[14px] font-medium tracking-normal text-[#007AFF] hover:underline underline-offset-2"
                    >
                      Privacy Policy
                    </button>
                    <span className="text-[#C7C7CC]">·</span>
                    <button
                      type="button"
                      onClick={() => openPageRoute('/terms-and-conditions')}
                      className="text-[14px] font-medium tracking-normal text-[#007AFF] hover:underline underline-offset-2"
                    >
                      Terms & Conditions
                    </button>
                  </div>
                  <span>100% Genuine Stitched</span>
                </div>
              </div>
            </footer>
          </main>
        )}
        </Suspense>

        {/* Bottom Tab Bar Navigation */}
        {!hidesBottomNavigation &&
          activeTab !== 'search' &&
          !['cart', 'wishlist', 'custom'].includes(activeTab) && (
            <BottomNav
              activeTab={activeTab as 'home' | 'shop' | 'custom' | 'wishlist' | 'account' | 'cart'}
              setActiveTab={(tab) => setActiveTab(tab as RouteTab)}
              isHidden={isBottomNavHidden}
              cartCount={cart.reduce((s, i) => s + i.quantity, 0)}
              wishlistCount={wishlist.length}
              onOpenCart={() => {
                setActiveTab('cart');
                setIsCartOpen(true);
              }}
              onOpenWishlist={openWishlistPage}
              onOpenCustomBuilder={openCustomBuilderPage}
              onOpenShop={() => {
                setActiveTab('shop');
              }}
              onOpenSearch={() => {
                searchOriginPathRef.current = null;
                setActiveTab('search');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onOpenAccount={() => {
                setActiveTab('account');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onScrollToTop={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              accountUpdateDot={hasDeferredAppUpdate}
            />
          )}

        {/* Modals & Slide-overs */}
        <Suspense fallback={null}>
        {selectedProduct && <ProductDetailModal
          products={catalogProducts}
          product={selectedProduct}
          onClose={closeProductRoute}
          onAddToCart={handleDetailAddToCart}
          cartItems={cart}
          isWishlisted={selectedProduct ? wishlist.some((w) => w.id === selectedProduct.id) : false}
          onToggleWishlist={(p) => handleToggleWishlist(p)}
          cartCount={cart.reduce((sum, item) => sum + item.quantity, 0)}
          onOpenCart={handleOpenCart}
          onOpenSearch={() => {
            const returnToPath = `${location.pathname}${location.search}`;
            searchOriginPathRef.current = returnToPath;
            setSelectedProduct(null);
            setActiveTab('search');
            navigate('/search', { state: { returnTo: returnToPath, fromProductSearch: true } });
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onBuyNow={handleDetailBuyNow}
          onSelectProduct={openProductRoute}
          onQuickAdd={handleToggleDefaultCartItem}
          onNotifyMe={handleNotifyMe}
          isAuthenticated={!currentUser.isGuest}
          customerId={currentUser.isGuest ? undefined : currentUser.id}
          onRequestLogin={() => {
            setLoginModalReason('Sign in to review products you have purchased.');
            setIsLoginModalOpen(true);
          }}
          onOpenOrderHistory={(orderRef) => {
            setSelectedProduct(null);
            const normalized = orderRef?.trim().toLowerCase() || '';
            openPageRoute(
              /^[0-9a-f]{32}$/.test(normalized) ? getPathForCustomerOrder(normalized) : '/my-orders',
            );
          }}
          initialColorName={selectedProductColor ?? undefined}
        />}

        {(isCustomBuilderOpen || activeTab === 'custom') && <CustomSeatBuilder
          isOpen={isCustomBuilderOpen || activeTab === 'custom'}
          onClose={() => {
            setIsCustomBuilderOpen(false);
            setActiveTab('home');
          }}
          onAddCustomSeatToCart={(p, col, stitch, thick, emb) => {
            handleDetailAddToCart(p, { ...col, bgClass: 'bg-[#1C1C1E]' }, stitch, thick, emb);
            setActiveTab('cart');
            setIsCartOpen(true);
          }}
        />}

        {(isCartOpen || activeTab === 'cart') && <CartDrawer
          isOpen={isCartOpen || activeTab === 'cart'}
          onClose={() => {
            setIsCartOpen(false);
            setActiveTab('home');
            setCartReorderNotice(null);
          }}
          items={cart}
          userId={currentUser.id}
          onUpdateQuantity={handleUpdateQuantity}
          onRemoveItem={handleRemoveCartItem}
          onProceedToCheckout={handleProceedToCheckout}
          onShopNow={() => {
            setIsCartOpen(false);
            setCartReorderNotice(null);
            setActiveTab('shop');
            navigate('/shop');
          }}
          reorderNotice={cartReorderNotice}
          onDismissReorderNotice={() => setCartReorderNotice(null)}
        />}

        {isCheckoutOpen && <CheckoutModal
          isOpen={isCheckoutOpen}
          userId={currentUser.id}
          onOrderPlaced={handleCustomerOrderPlaced}
          onClose={() => {
            const returnPath = checkoutReturnPath;
            const returnState = checkoutReturnState;
            setIsCheckoutOpen(false);
            setCheckoutItems(null);
            setCheckoutReturnPath('/cart');
            setCheckoutReturnState(null);
            navigate(returnPath, { state: returnState });
          }}
          items={checkoutItems ?? cart}
          onUpdateQuantity={handleCheckoutQuantity}
          discount={checkoutDiscount}
          couponCode={checkoutCoupon}
          couponSubtotal={checkoutQuote?.subtotal}
          couponTotal={checkoutQuote?.total}
          onCouponChange={(nextDiscount, nextCoupon, nextQuote) => {
            setCheckoutDiscount(nextDiscount);
            setCheckoutCoupon(nextCoupon);
            setCheckoutQuote(nextQuote ?? null);
          }}
          onClearCart={checkoutItems === null ? clearCart : () => undefined}
        />}

        {(isWishlistOpen || activeTab === 'wishlist') && <WishlistModal
          isOpen={isWishlistOpen || activeTab === 'wishlist'}
          isLoading={!catalogLoaded && catalogLoading}
          onClose={() => {
            setIsWishlistOpen(false);
            setActiveTab('home');
          }}
          wishlist={wishlist}
          onRemoveWishlist={(p) => handleToggleWishlist(p)}
          onSelectProduct={openProductRoute}
          onAddToCart={handleToggleDefaultCartItem}
          onMoveToCart={handleMoveWishlistToCart}
          isInCart={isQuickAddInCart}
          cartCount={cart.reduce((sum, item) => sum + item.quantity, 0)}
          onOpenCart={handleOpenCart}
        />}

        {(isStoreInfoOpen || resolvedRoute.kind === 'store' || resolvedRoute.kind === 'store-navigation') && (
          <StoreLocationView
            startInNavigation={resolvedRoute.kind === 'store-navigation'}
            onStartNavigation={() => navigate(getPathForStoreNavigation(), { state: location.state })}
            onExitNavigation={() => navigate('/store-map', { replace: true, state: location.state })}
            onClose={() => {
              setIsStoreInfoOpen(false);
              navigateBackToPage(resolvedRoute.kind === 'store-navigation' ? '/store-map' : '/home');
            }}
          />
        )}

        {/* 📜 Privacy Policy Modal / Slide-over */}
        {isPrivacyPolicyOpen && (
          <div className="fixed inset-0 z-50 bg-[#F2F2F7] overflow-y-auto">
            <PrivacyPolicyView
              onBack={() => navigateBackToPage('/home')}
              onOpenStoreInfo={() => openPageRoute('/store-map')}
              onOpenTerms={() => openPageRoute('/terms-and-conditions')}
              onOpenPersonalData={() => openPageRoute('/personal-data')}
              onOpenDeleteAccount={() => navigate(getPathForSettingsSection('delete-account'))}
            />
          </div>
        )}

        {/* ⚖️ Terms & Conditions Modal / Slide-over */}
        {isTermsConditionsOpen && (
          <div className="fixed inset-0 z-50 bg-[#F2F2F7] overflow-y-auto">
            <TermsConditionsView
              onBack={() => navigateBackToPage('/home')}
              onOpenStoreInfo={() => openPageRoute('/store-map')}
              onOpenPrivacy={() => openPageRoute('/privacy-policy')}
              onOpenDeleteAccount={() => navigate(getPathForSettingsSection('delete-account'))}
            />
          </div>
        )}

        {/* 🔐 Personal Data Processing In-App Overlay (no splash/router loader) */}
        {isPersonalDataOpen && (
          <div className="fixed inset-0 z-50 bg-[#F2F2F7] overflow-y-auto">
            <PersonalDataView
              onBack={() => navigateBackToPage('/settings')}
              onOpenStoreInfo={() => openPageRoute('/store-map')}
              onOpenPrivacy={() => openPageRoute('/privacy-policy')}
              onOpenTerms={() => openPageRoute('/terms-and-conditions')}
              onOpenDeleteAccount={() => navigate(getPathForSettingsSection('delete-account'))}
              primaryCtaLabel={
                (location.state as { returnTo?: unknown } | null)?.returnTo === '/signup'
                  ? 'Back to Sign Up'
                  : 'Back & Continue'
              }
            />
          </div>
        )}

        {/* 🎟️ Coupon details route (/coupons/<code>) */}
        {couponRouteCode && (
          <div className="fixed inset-0 z-50 bg-[#F2F2F7] overflow-y-auto">
            {couponRouteOffer ? (
              <Suspense fallback={null}>
                <CouponDetailsView
                  offer={couponRouteOffer}
                  onBack={() => navigateBackToPage('/profile')}
                  onShopNow={() => navigate('/shop')}
                />
              </Suspense>
            ) : (
              <main className="min-h-dvh w-full bg-[#F2F2F7] font-sans text-[#1C1C1E]">
                <header className="ios-glass-bar sticky top-0 z-10 flex items-center justify-between px-4 py-3">
                  <button
                    type="button"
                    onClick={() => navigateBackToPage('/profile')}
                    aria-label="Back"
                    className="inline-flex min-h-9 items-center gap-0.5 text-[15px] font-normal text-[#007AFF] transition-opacity hover:opacity-75"
                  >
                    <span aria-hidden="true" className="text-[20px] leading-none">‹</span>
                    <span>Back</span>
                  </button>
                  <h1 className="text-[17px] font-semibold tracking-[-0.015em] text-[#1C1C1E]">Coupon Details</h1>
                  <span className="w-12" aria-hidden="true" />
                </header>
                <section className="mx-auto max-w-xl px-4 py-10">
                  <div className="rounded-2xl bg-white p-6 text-center ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                    <h2 className="text-[18px] font-bold tracking-[-0.015em] text-[#1C1C1E]">
                      {couponRouteLoading ? 'Loading offer details…' : 'Offer details unavailable'}
                    </h2>
                    {!couponRouteLoading && (
                      <p role="status" className="mt-2 text-[14px] leading-relaxed text-[#6E6E73]">
                        This coupon is no longer active.
                      </p>
                    )}
                    {!couponRouteLoading && (
                      <button
                        type="button"
                        onClick={() => navigate('/shop')}
                        className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-[12px] bg-[#007AFF] px-6 py-2.5 text-[15px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition-colors hover:bg-[#0066D6]"
                      >
                        Shop Now
                      </button>
                    )}
                  </div>
                </section>
              </main>
            )}
          </div>
        )}

        {/* 🎛️ Filter & Sort Modal for Home Catalog */}
        {(isHomeFilterOpen || isHomeSortOpen) && <FilterSortModal
          isFilterOpen={isHomeFilterOpen}
          isSortOpen={isHomeSortOpen}
          onCloseFilter={() => setIsHomeFilterOpen(false)}
          onCloseSort={() => setIsHomeSortOpen(false)}
          currentSort={sortBy}
          onSelectSort={(newSort: SortOption) => setSortBy(newSort)}
          filters={homeFilters}
          onUpdateFilters={(newFilters: FilterState) => {
            setHomeFilters(newFilters);
            if (newFilters.category !== 'all') {
              setSelectedCategory(newFilters.category);
            }
          }}
          onResetFilters={() => {
            setHomeFilters(INITIAL_FILTERS);
            setSelectedCategory('all');
            setVehicleFilter(null);
          }}
          matchingCount={filteredProducts.length}
        />}

        {/* 🏍️ Vehicle Fitment Finder Modal Sheet (accessible from Home & Shop) */}
        <VehicleFinderSheet
          open={isVehicleFinderOpen}
          onClose={() => setIsVehicleFinderOpen(false)}
          onFilterVehicle={(model) => {
            setVehicleFilter(model);
            if (model && activeTab === 'home') scrollToShop();
          }}
          activeVehicleFilter={vehicleFilter}
          products={catalogProducts}
          savedVehicle={currentUser.isGuest ? null : currentUser.vehicle}
        />
        </Suspense>

        {/* 🔐 Login Required Modal (Triggered on Guest Checkout / Account Access) */}
        {isLoginModalOpen && <Suspense fallback={null}><LoginRequiredModal
          isOpen={isLoginModalOpen}
          onClose={() => {
            setIsLoginModalOpen(false);
            setPendingCheckoutAfterLogin(false);
            pendingStockAlertProductRef.current = null;
            protectedRouteAfterAuth.current = null;
          }}
          reason={loginModalReason}
          onOpenAuth={(mode) => {
            const nextMode = mode || 'signup';
            setIsLoginModalOpen(false);
            setAuthInitialMode(nextMode);
            goToPhase(nextMode === 'signup' ? 'account-onboarding' : 'auth');
          }}
        /></Suspense>}
        <IosToast
          open={Boolean(stockAlertFeedback)}
          variant="banner"
          placement="top"
          zIndexClass="z-[90]"
          testId="stock-alert-toast"
          tone={stockAlertFeedback?.tone === 'error' ? 'error' : 'success'}
          message={stockAlertFeedback?.message}
          icon={<Bell className="h-[18px] w-[18px]" strokeWidth={2.1} aria-hidden="true" />}
          actionLabel="Dismiss"
          onAction={() => {
            if (stockAlertFeedbackTimerRef.current !== null) window.clearTimeout(stockAlertFeedbackTimerRef.current);
            stockAlertFeedbackTimerRef.current = null;
            setStockAlertFeedback(null);
          }}
          dismissLabel="Dismiss restock alert message"
        />
        <CartArcOverlay flights={cartArcFlights} onFlightComplete={handleCartArcComplete} />
        <AppUpdatePrompt />
        <Outlet />
      </div>
    </div>
    </I18nProvider>
    </MotionConfig>
  );
}

export default function App() {
  return (
    <>
      <AppContent />
      <SplashGate />
    </>
  );
}
