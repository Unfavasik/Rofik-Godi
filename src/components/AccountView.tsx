import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Package,
  Heart,
  MapPin,
  Settings,
  MessageCircle,
  Phone,
  Clock,
  ChevronRight,
  User,
  X,
  ShieldCheck,
  FileText,
  Camera,
  LockKeyhole,
  Trash2,
  Star,
  ShoppingBag,
  Wrench,
  LogOut,
  ArrowLeft,
  Bell,
  Pencil,
  SlidersHorizontal,
  ExternalLink,
  Bike,
  LoaderCircle,
  Mail,
  CheckCircle2,
} from 'lucide-react';
import { CustomerOrderRecord, Product, UserProfile } from '../types';
import { getMyOrderBySlug, listMyOrders } from '../lib/supabaseOrders';
import { listMyProductReviews, type ProductReviewRecord } from '../lib/supabaseReviews';
import { ReviewComposer } from './ReviewComposer';
import { AvatarCropModal } from './AvatarCropModal';
import { CustomerOrdersModal, type BuyAgainResult } from './CustomerOrdersModal';
import { SettingsView } from './SettingsView';
import { SupportCenter } from './SupportCenter';
import { ContactSupportView } from './ContactSupportView';
import { OrderHelpSupportView } from './OrderHelpSupportView';
import { PrivacyPolicyView } from './PrivacyPolicyView';
import { TermsConditionsView } from './TermsConditionsView';
import { WORKSHOP_INFO } from '../data/products';
import type { SettingsSectionRoute } from '../lib/appRoutes';
import {
  getCheckoutVehicleCompanies,
  getCheckoutVehicleModels,
  parseVehicleFitmentValue,
  resolveVehicleFitment,
  type CheckoutVehicleType,
} from '../lib/checkoutVehicleFitment';
import {
  getCachedVehicleModels,
  loadVehicleModels,
  slugifyVehicleModelName,
  VEHICLE_CATALOG_CHANGED_EVENT,
  type VehicleCatalogModel,
} from '../lib/supabaseVehicleCatalog';
import { deleteMyAvatar, getMyAuthEmail, getMyProfile, saveMyProfile, uploadMyAvatar } from '../lib/supabaseCustomer';
import { validateProfileFields } from '../lib/profileValidation';
import { ConfirmDialog } from './ConfirmDialog';
import { PhoneNumberField } from './PhoneNumberField';
import { VehicleModelPicker } from './VehicleModelPicker';
import { Avatar } from './ui/components-primitives-avatar';
import { UploadProgressBar } from './UploadProgressBar';
import { useUploadProgress } from '../lib/useUploadProgress';
import { getPhoneCountry, validatePhoneNumber, type CountryCode } from '../utils/phoneValidation';
import { useI18n } from '../lib/i18n';
import { AccountPageSkeleton, AccountProfileEditorSkeleton } from './AccountPageSkeleton';
import { isImageLoaded, markImageLoaded, readSwrCache, writeSwrCache } from '../lib/swrCache';
import { CUSTOMER_ORDERS_UPDATED_EVENT } from '../lib/localCache';
import { subscribePullToRefresh } from '../lib/pullToRefresh';
import type { AppUpdateInfo } from '../hooks/useAppUpdate';

interface AccountViewProps {
  currentUser?: UserProfile;
  isLoading?: boolean;
  isAdmin?: boolean;
  onOpenAdminPanel?: () => void;
  onOpenLogin?: () => void;
  onLogout?: () => void;
  onContinueShopping?: () => void;
  onBackToHome?: () => void;
  onOpenWishlist: () => void;
  wishlistCount?: number;
  notificationCount?: number;
  onOpenNotifications?: () => void;
  onOpenProduct?: (p: Product) => void;
  onOpenStoreInfo?: () => void;
  onOpenCustomBuilder?: () => void;
  onOpenShop?: () => void;
  onOpenOrdersPage?: () => void;
  onOpenProfileEditPage?: () => void;
  onSelectOrderRoute?: (orderSlug: string) => void;
  onBackToOrdersRoute?: () => void;
  helpOrderSlug?: string | null;
  onOpenOrderHelp?: (order: CustomerOrderRecord) => void;
  onCloseOrderHelp?: (orderSlug: string) => void;
  onOpenSettingsPage?: () => void;
  onOpenCouponsPage?: () => void;
  onOpenSupportPage?: (requestId?: string) => void;
  onOpenContactSupport?: (orderSlug?: string, relatedOrderId?: string) => void;
  onSelectSupportRequest?: (requestId: string) => void;
  onBackFromContactSupport?: () => void;
  onOpenPrivacyPage?: () => void;
  onOpenTermsPage?: () => void;
  onOpenPersonalData?: () => void;
  settingsSection?: SettingsSectionRoute | null;
  onOpenSettingsSection?: (section: SettingsSectionRoute) => void;
  onCloseSettingsSection?: () => void;
  onExitRoutedPage?: () => void;
  routeModal?: 'orders' | 'settings' | 'support' | 'contact-support' | 'profile' | null;
  initialOrderSlug?: string | null;
  initialSupportRequestId?: string | null;
  initialSupportOrderId?: string | null;
  onProfileChange?: (profile: Pick<UserProfile, 'name' | 'phone' | 'avatar' | 'vehicle'>) => void;
  onBuyAgain?: (order: CustomerOrderRecord) => Promise<BuyAgainResult>;
  products?: Product[];
  pwaInstallCard?: React.ReactNode;
  hasAppUpdate?: boolean;
  pendingAppUpdate?: AppUpdateInfo | null;
  onStartAppUpdate?: () => void;
}

export const AccountView: React.FC<AccountViewProps> = ({
  currentUser,
  isLoading = false,
  isAdmin = false,
  onOpenAdminPanel,
  onOpenLogin,
  onLogout,
  onOpenWishlist,
  wishlistCount = 0,
  notificationCount = 0,
  onOpenNotifications,
  onOpenStoreInfo,
  onOpenShop,
  onOpenCustomBuilder,
  onOpenOrdersPage,
  onOpenProfileEditPage,
  onSelectOrderRoute,
  onBackToOrdersRoute,
  helpOrderSlug = null,
  onOpenOrderHelp,
  onCloseOrderHelp,
  onOpenSettingsPage,
  onOpenCouponsPage,
  onOpenSupportPage,
  onOpenContactSupport,
  onSelectSupportRequest,
  onBackFromContactSupport,
  onOpenPrivacyPage,
  onOpenTermsPage,
  onOpenPersonalData,
  settingsSection = null,
  onOpenSettingsSection,
  onCloseSettingsSection,
  onExitRoutedPage,
  routeModal = null,
  initialOrderSlug,
  initialSupportRequestId,
  initialSupportOrderId,
  onProfileChange,
  onBuyAgain,
  products = [],
  pwaInstallCard,
  hasAppUpdate = false,
  pendingAppUpdate,
  onStartAppUpdate,
}) => {
  const { t } = useI18n();
  const [activeModal, setActiveModal] = useState<'orders' | 'pickupStore' | 'settings' | 'support' | 'contact-support' | 'profile' | 'privacy' | 'terms' | null>(routeModal);
  const previousRouteModal = useRef<'orders' | 'settings' | 'support' | 'contact-support' | 'profile' | null>(routeModal);
  const [initialOrderSlugForModal, setInitialOrderSlugForModal] = useState<string | null>(null);
  const [helpOrder, setHelpOrder] = useState<CustomerOrderRecord | null>(null);
  const [helpOrderLoading, setHelpOrderLoading] = useState(false);

  useEffect(() => {
    if (activeModal !== 'orders' && helpOrder) {
      setHelpOrder(null);
      setHelpOrderLoading(false);
    }
  }, [activeModal, helpOrder]);

  useEffect(() => {
    if (routeModal) {
      previousRouteModal.current = routeModal;
      setActiveModal(routeModal);
      setInitialOrderSlugForModal(routeModal === 'orders' ? initialOrderSlug ?? null : null);
    } else if (previousRouteModal.current) {
      previousRouteModal.current = null;
      setActiveModal(null);
      setInitialOrderSlugForModal(null);
    }
  }, [initialOrderSlug, routeModal]);

  const closeRoutedPage = () => {
    setInitialOrderSlugForModal(null);
    setActiveModal(null);
    if (routeModal) onExitRoutedPage?.();
  };

  const isGuest = currentUser?.isGuest ?? false;
  const currentUserRef = useRef(currentUser);
  currentUserRef.current = currentUser;

  const [customerOrders, setCustomerOrders] = useState<CustomerOrderRecord[]>(() =>
    currentUser && !currentUser.isGuest
      ? readSwrCache<CustomerOrderRecord[]>(`user:${currentUser.id}:orders`) ?? []
      : [],
  );
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState('');
  const [myReviews, setMyReviews] = useState<ProductReviewRecord[]>(() =>
    currentUser && !currentUser.isGuest
      ? readSwrCache<ProductReviewRecord[]>(`user:${currentUser.id}:reviews`) ?? []
      : [],
  );
  const [summaryLoading, setSummaryLoading] = useState(() => {
    if (!currentUser || currentUser.isGuest) return false;
    return (
      readSwrCache(`user:${currentUser.id}:orders`) === undefined ||
      readSwrCache(`user:${currentUser.id}:reviews`) === undefined
    );
  });
  const [heroAvatarLoaded, setHeroAvatarLoaded] = useState(() => isImageLoaded(currentUser?.avatar));
  const [vehicleCatalog, setVehicleCatalog] = useState<VehicleCatalogModel[]>(() => getCachedVehicleModels());
  const [garageImgError, setGarageImgError] = useState(false);
  const [reviewComposer, setReviewComposer] = useState<{ productId: string; orderId: string; orderNumber: string; productTitle: string; review?: ProductReviewRecord } | null>(null);
  const avatarUploadProgress = useUploadProgress('profile photo');

  useEffect(() => {
    setHeroAvatarLoaded(isImageLoaded(currentUser?.avatar));
  }, [currentUser?.avatar]);

  useEffect(() => {
    let active = true;
    const syncCatalog = () =>
      loadVehicleModels().then(({ data }) => {
        if (active && data.length) setVehicleCatalog(data);
      });
    void syncCatalog();
    const unsubscribePtr = subscribePullToRefresh(syncCatalog);
    if (typeof window === 'undefined') {
      return () => {
        active = false;
        unsubscribePtr();
      };
    }
    window.addEventListener(VEHICLE_CATALOG_CHANGED_EVENT, syncCatalog);
    return () => {
      active = false;
      unsubscribePtr();
      window.removeEventListener(VEHICLE_CATALOG_CHANGED_EVENT, syncCatalog);
    };
  }, []);
  useEffect(() => {
    let active = true;
    if (activeModal !== 'orders') return () => { active = false; };
    const ordersUser = currentUserRef.current;
    if (!ordersUser || ordersUser.isGuest) {
      setCustomerOrders([]);
      setOrdersLoading(false);
      setOrdersError('');
      return () => { active = false; };
    }
    const ordersKey = `user:${ordersUser.id}:orders`;
    const reviewsKey = `user:${ordersUser.id}:reviews`;
    const cachedOrders = readSwrCache<CustomerOrderRecord[]>(ordersKey);
    const cachedReviews = readSwrCache<ProductReviewRecord[]>(reviewsKey);
    if (cachedOrders !== undefined) setCustomerOrders(cachedOrders);
    if (cachedReviews !== undefined) setMyReviews(cachedReviews);
    setOrdersError('');
    setOrdersLoading(cachedOrders === undefined);
    void Promise.all([listMyOrders(ordersUser.id), listMyProductReviews(ordersUser.id)]).then(([orders, reviews]) => {
      if (active) {
        setCustomerOrders(orders);
        setMyReviews(reviews);
        writeSwrCache(ordersKey, orders);
        writeSwrCache(reviewsKey, reviews);
      }
    }).catch((error) => {
      if (active && cachedOrders === undefined) {
        setOrdersError(error instanceof Error ? error.message : 'Your order history could not be loaded.');
      }
    }).finally(() => {
      if (active) setOrdersLoading(false);
    });
    return () => { active = false; };
  }, [activeModal, currentUser?.id, currentUser?.isGuest]);

  // Keep the order help overlay in sync with /my-order/order/:slug/order-need-help.
  // The orders modal stays mounted underneath, so its scroll position survives the round trip.
  useEffect(() => {
    if (!helpOrderSlug) {
      setHelpOrder((current) => (current ? null : current));
      setHelpOrderLoading(false);
      return;
    }
    const normalizedSlug = helpOrderSlug.toLowerCase();
    if (helpOrder?.order_slug?.toLowerCase() === normalizedSlug) {
      setHelpOrderLoading(false);
      return;
    }
    const fromList = customerOrders.find((order) => order.order_slug?.toLowerCase() === normalizedSlug);
    if (fromList) {
      setHelpOrder(fromList);
      setHelpOrderLoading(false);
      return;
    }
    if (!currentUser || currentUser.isGuest) {
      setHelpOrderLoading(false);
      return;
    }
    const slugCacheKey = `user:${currentUser.id}:order-slug:${normalizedSlug}`;
    const cachedOrder = readSwrCache<CustomerOrderRecord>(slugCacheKey);
    if (cachedOrder) {
      setHelpOrder(cachedOrder);
      setHelpOrderLoading(false);
      return;
    }
    let active = true;
    setHelpOrderLoading(true);
    void getMyOrderBySlug(currentUser.id, normalizedSlug)
      .then((order) => {
        if (active && order) {
          setHelpOrder(order);
          writeSwrCache(slugCacheKey, order);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setHelpOrderLoading(false);
      });
    return () => { active = false; };
  }, [helpOrderSlug, helpOrder, customerOrders, currentUser]);

  const refreshCustomerOrders = useCallback(async () => {
    const ordersUser = currentUserRef.current;
    if (!ordersUser || ordersUser.isGuest) return;
    const ordersKey = `user:${ordersUser.id}:orders`;
    if (readSwrCache(ordersKey) === undefined) setOrdersLoading(true);
    setOrdersError('');
    try {
      const latestOrders = await listMyOrders(ordersUser.id);
      if (currentUserRef.current?.id !== ordersUser.id) return;
      setCustomerOrders(latestOrders);
      writeSwrCache(ordersKey, latestOrders);
    } catch (error) {
      if (readSwrCache(ordersKey) === undefined) {
        setOrdersError(error instanceof Error ? error.message : 'Your order history could not be refreshed.');
      }
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  useEffect(() => {
    const ordersUser = currentUserRef.current;
    if (!ordersUser || ordersUser.isGuest || typeof window === 'undefined') return;
    const handleOrdersUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ userId?: string }>).detail;
      if (detail?.userId && detail.userId !== ordersUser.id) return;
      void refreshCustomerOrders();
    };
    window.addEventListener(CUSTOMER_ORDERS_UPDATED_EVENT, handleOrdersUpdated);
    return () => {
      window.removeEventListener(CUSTOMER_ORDERS_UPDATED_EVENT, handleOrdersUpdated);
    };
  }, [currentUser?.id, currentUser?.isGuest, refreshCustomerOrders]);

  // Load live order and review counts for the account page summary; the orders
  // modal refreshes the same lists again when it opens.
  useEffect(() => {
    let active = true;
    const summaryUser = currentUserRef.current;
    if (!summaryUser || summaryUser.isGuest) {
      setCustomerOrders([]);
      setMyReviews([]);
      setSummaryLoading(false);
      return () => { active = false; };
    }
    const ordersKey = `user:${summaryUser.id}:orders`;
    const reviewsKey = `user:${summaryUser.id}:reviews`;
    const cachedOrders = readSwrCache<CustomerOrderRecord[]>(ordersKey);
    const cachedReviews = readSwrCache<ProductReviewRecord[]>(reviewsKey);
    if (cachedOrders !== undefined) setCustomerOrders(cachedOrders);
    if (cachedReviews !== undefined) setMyReviews(cachedReviews);
    setSummaryLoading(cachedOrders === undefined || cachedReviews === undefined);
    const refreshSummary = () =>
      Promise.all([
        listMyOrders(summaryUser.id).catch(() => null),
        listMyProductReviews(summaryUser.id).catch(() => null),
      ]).then(([orders, reviews]) => {
        if (!active) return;
        if (orders) {
          setCustomerOrders(orders);
          writeSwrCache(ordersKey, orders);
        }
        if (reviews) {
          setMyReviews(reviews);
          writeSwrCache(reviewsKey, reviews);
        }
      }).finally(() => {
        if (active) setSummaryLoading(false);
      });
    void refreshSummary();
    const unsubscribePtr = subscribePullToRefresh(refreshSummary);
    return () => {
      active = false;
      unsubscribePtr();
    };
  }, [currentUser?.id, currentUser?.isGuest]);

  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profilePhoneCountry, setProfilePhoneCountry] = useState<CountryCode>('IN');
  const [profilePhoneTouched, setProfilePhoneTouched] = useState(false);
  const [profileVehicle, setProfileVehicle] = useState('');
  const [profileVehicleType, setProfileVehicleType] = useState<CheckoutVehicleType>('Bike');
  const [profileVehicleCompany, setProfileVehicleCompany] = useState('');
  const [profileVehicleModel, setProfileVehicleModel] = useState('');
  const [profileEmail, setProfileEmail] = useState('');
  const [profileAvatarUrl, setProfileAvatarUrl] = useState<string | null>(null);
  const [profileAvatarFile, setProfileAvatarFile] = useState<File | null>(null);
  const [pendingCropFile, setPendingCropFile] = useState<File | null>(null);
  const [profileSnapshot, setProfileSnapshot] = useState({ name: '', phone: '', phoneCountry: 'IN' as CountryCode, vehicle: '', avatar: null as string | null });
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMetadataSyncFailed, setProfileMetadataSyncFailed] = useState(false);
  const [profileMessage, setProfileMessage] = useState('');
  const [confirmProfileClose, setConfirmProfileClose] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const profileSavingRef = useRef(false);
  const avatarFileInputRef = useRef<HTMLInputElement>(null);
  const profileVehicleCompanies = useMemo(
    () => getCheckoutVehicleCompanies(profileVehicleType, vehicleCatalog),
    [profileVehicleType, vehicleCatalog],
  );
  const profileVehicleModels = useMemo(
    () => getCheckoutVehicleModels(profileVehicleType, profileVehicleCompany, vehicleCatalog),
    [profileVehicleType, profileVehicleCompany, vehicleCatalog],
  );
  const hydrateProfileVehicle = useCallback((value: string) => {
    const parsed = parseVehicleFitmentValue(value, vehicleCatalog);
    setProfileVehicle(value);
    setProfileVehicleType(parsed.type);
    setProfileVehicleCompany(parsed.company);
    setProfileVehicleModel(parsed.model);
  }, [vehicleCatalog]);
  const garageFitment = useMemo(
    () => (currentUser?.vehicle?.trim() ? resolveVehicleFitment(currentUser.vehicle, vehicleCatalog) : null),
    [currentUser?.vehicle, vehicleCatalog],
  );
  const garageImageSrc = useMemo(() => {
    if (garageFitment?.image) return garageFitment.image;
    const raw = currentUser?.vehicle?.trim();
    if (!raw) return '';
    const parts = raw.split('·').map((part) => part.trim()).filter(Boolean);
    const firstLower = parts[0]?.toLowerCase() || '';
    if (firstLower === 'car' || firstLower === 'toto / e-rickshaw' || firstLower === 'other') return '';
    const modelText = garageFitment?.model || (parts.length > 1 ? parts[parts.length - 1] : parts[0]) || '';
    const slug = slugifyVehicleModelName(modelText);
    return slug ? `/vehicle-models/${slug}.webp` : '';
  }, [currentUser?.vehicle, garageFitment]);
  useEffect(() => {
    setGarageImgError(false);
  }, [garageImageSrc]);
  const profileDirty = profileName !== profileSnapshot.name
    || profilePhone !== profileSnapshot.phone
    || profilePhoneCountry !== profileSnapshot.phoneCountry
    || profileVehicle !== profileSnapshot.vehicle
    || profileAvatarUrl !== profileSnapshot.avatar
    || profileAvatarFile !== null
    || profileMetadataSyncFailed;
  const profileDirtyRef = useRef(profileDirty);
  profileDirtyRef.current = profileDirty;
  const profileFieldErrors = validateProfileFields({ full_name: profileName, phone: profilePhone, vehicle_model: profileVehicle, phoneCountry: profilePhoneCountry });
  const profilePhoneChanged = profilePhone.trim() !== profileSnapshot.phone.trim() || profilePhoneCountry !== profileSnapshot.phoneCountry;
  const profilePhoneError = profilePhoneTouched && profilePhoneChanged ? profileFieldErrors.phone : undefined;

  const accountProfileCompletion = useMemo(() => {
    if (!currentUser || currentUser.isGuest) {
      return { percent: 0, missingLabel: 'Sign in to sync your garage & orders' };
    }
    const hasName = Boolean(currentUser.name?.trim());
    const hasPhone = Boolean(currentUser.phone?.trim());
    const hasVehicle = Boolean(currentUser.vehicle?.trim());
    const hasAvatar = Boolean(currentUser.avatar?.trim());
    const completed = [hasName, hasPhone, hasVehicle, hasAvatar].filter(Boolean).length;
    const percent = Math.round((completed / 4) * 100);
    const missingLabel = !hasVehicle
      ? 'Add your bike or toto model for exact seat fitment'
      : !hasPhone
        ? 'Add your mobile number for faster delivery updates'
        : !hasAvatar
          ? 'Add a profile photo to personalize your rider card'
          : !hasName
            ? 'Add your full name'
            : 'Profile & fitment garage complete';
    return { percent, missingLabel };
  }, [currentUser]);

  const editorProfileCompletion = useMemo(() => {
    const hasName = Boolean(profileName.trim());
    const hasPhone = Boolean(profilePhone.trim());
    const hasVehicle = Boolean(profileVehicle.trim());
    const hasAvatar = Boolean(profileAvatarUrl || profileAvatarFile);
    const completed = [hasName, hasPhone, hasVehicle, hasAvatar].filter(Boolean).length;
    return Math.round((completed / 4) * 100);
  }, [profileName, profilePhone, profileVehicle, profileAvatarUrl, profileAvatarFile]);

  useEffect(() => {
    let active = true;
    if (activeModal !== 'profile') return () => { active = false; };
    const profileUser = currentUserRef.current;
    if (!profileUser || profileUser.isGuest) {
      setProfileName('');
      setProfilePhone('');
      setProfilePhoneCountry('IN');
      setProfilePhoneTouched(false);
      hydrateProfileVehicle('');
      setProfileEmail('');
      setProfileAvatarUrl(null);
      setProfileAvatarFile(null);
      setProfileSnapshot({ name: '', phone: '', phoneCountry: 'IN', vehicle: '', avatar: null });
      setProfileMetadataSyncFailed(false);
      setProfileLoading(false);
      return () => { active = false; };
    }
    const profileKey = `user:${profileUser.id}:profile`;
    const cachedProfile = readSwrCache<{ name: string; phone: string; phoneCountry: CountryCode; vehicle: string; avatar: string | null; email?: string }>(profileKey);
    const fallback = cachedProfile ?? {
      name: profileUser.name || '',
      phone: profileUser.phone || '',
      phoneCountry: getPhoneCountry(profileUser.phone || ''),
      vehicle: profileUser.vehicle || '',
      avatar: profileUser.avatar || null,
    };
    setProfileName(fallback.name);
    setProfilePhone(fallback.phone);
    setProfilePhoneCountry(fallback.phoneCountry);
    setProfilePhoneTouched(false);
    hydrateProfileVehicle(fallback.vehicle);
    setProfileEmail(cachedProfile?.email || profileUser.email || '');
    setProfileAvatarUrl(fallback.avatar);
    setProfileAvatarFile(null);
    setProfileSnapshot(fallback);
    setProfileMetadataSyncFailed(false);
    setProfileMessage('');
    setProfileLoading(!cachedProfile);
    const refreshProfile = (preserveDirtyEdits = false) =>
      Promise.all([getMyProfile(profileUser.id), getMyAuthEmail()]).then(([profile, email]) => {
        if (!active) return;
        const loaded = {
          name: profile?.full_name?.trim() || fallback.name,
          phone: profile?.phone || fallback.phone,
          phoneCountry: getPhoneCountry(profile?.phone || fallback.phone),
          vehicle: profile?.vehicle_model || fallback.vehicle,
          avatar: profile?.avatar_url || fallback.avatar,
        };
        const nextEmail = email || cachedProfile?.email || profileUser.email || '';
        writeSwrCache(profileKey, { ...loaded, email: nextEmail });
        if (preserveDirtyEdits && profileDirtyRef.current) return;
        setProfileName(loaded.name);
        setProfilePhone(loaded.phone);
        setProfilePhoneCountry(loaded.phoneCountry);
        setProfilePhoneTouched(false);
        hydrateProfileVehicle(loaded.vehicle);
        setProfileEmail(nextEmail);
        setProfileAvatarUrl(loaded.avatar);
        setProfileSnapshot(loaded);
      }).catch(() => {
        if (active && !cachedProfile && !preserveDirtyEdits) {
          setProfileMessage('Could not load the saved profile. You can still edit and try saving.');
        }
      }).finally(() => {
        if (active) setProfileLoading(false);
      });
    void refreshProfile(false);
    const unsubscribePtr = subscribePullToRefresh(() => refreshProfile(true));
    return () => {
      active = false;
      unsubscribePtr();
    };
  }, [activeModal, currentUser?.id, currentUser?.isGuest, hydrateProfileVehicle]);

  const handleSaveProfile = async () => {
    if (!currentUser || currentUser.isGuest || profileSavingRef.current) return;
    setProfilePhoneTouched(true);
    const errors = validateProfileFields({ full_name: profileName, phone: profilePhoneChanged ? profilePhone : '', vehicle_model: profileVehicle, phoneCountry: profilePhoneCountry });
    if (Object.keys(errors).length > 0) return;
    profileSavingRef.current = true;
    setProfileSaving(true);
    setProfileMessage('');
    let uploadedAvatarUrl: string | null = null;
    try {
      let nextAvatarUrl = profileAvatarUrl;
      if (profileAvatarFile) {
        avatarUploadProgress.startUpload(profileAvatarFile.name, { baseLabel: 'profile photo' });
        const upload = await uploadMyAvatar(profileAvatarFile);
        if (upload.error || !upload.data) {
          avatarUploadProgress.resetUpload();
          throw upload.error || new Error('Avatar upload failed. Please try again.');
        }
        avatarUploadProgress.finishUpload('Photo uploaded');
        uploadedAvatarUrl = upload.data.url;
        nextAvatarUrl = upload.data.url;
      }
      const cleanName = profileName.trim();
      const phoneChanged = profilePhoneChanged;
      const cleanPhone = phoneChanged
        ? (profilePhone.trim() ? validatePhoneNumber(profilePhone, profilePhoneCountry).e164 || profilePhone.trim() : '')
        : profileSnapshot.phone;
      const cleanVehicle = profileVehicle.trim();
      const { error, metadataError } = await saveMyProfile({
        full_name: cleanName,
        phone: cleanPhone,
        avatar_url: nextAvatarUrl,
        vehicle_model: cleanVehicle,
      });
      if (error) {
        if (uploadedAvatarUrl) {
          try { await deleteMyAvatar(uploadedAvatarUrl); } catch { /* The failed profile save remains the primary error. */ }
        }
        throw error;
      }
      let warning = '';
      if (profileSnapshot.avatar && profileSnapshot.avatar !== nextAvatarUrl) {
        try {
          const removed = await deleteMyAvatar(profileSnapshot.avatar);
          if (removed.error) warning = ' Profile saved, but the previous photo could not be deleted.';
        } catch {
          warning = ' Profile saved, but the previous photo could not be deleted.';
        }
      }
      const updated = { name: cleanName, phone: cleanPhone, phoneCountry: getPhoneCountry(cleanPhone), vehicle: cleanVehicle, avatar: nextAvatarUrl };
      setProfileName(updated.name);
      setProfilePhone(updated.phone);
      setProfilePhoneCountry(updated.phoneCountry);
      setProfilePhoneTouched(false);
      setProfileVehicle(updated.vehicle);
      setProfileAvatarFile(null);
      setProfileAvatarUrl(updated.avatar);
      setProfileSnapshot(updated);
      writeSwrCache(`user:${currentUser.id}:profile`, { ...updated, email: profileEmail });
      setProfileMetadataSyncFailed(Boolean(metadataError));
      onProfileChange?.({ name: updated.name, phone: updated.phone, vehicle: updated.vehicle, avatar: updated.avatar || undefined });
      setProfileMessage(metadataError
        ? `Profile saved, but account details could not be synced. Please try saving again.${warning}`
        : `Profile saved.${warning}`);
      // Mirror the vehicle-edit flow: a clean save returns to the profile page.
      // closeProfileModal() is avoided here because its snapshot reset would
      // read the stale pre-save avatar in this same tick.
      if (!metadataError) {
        setConfirmProfileClose(false);
        if (routeModal === 'profile') closeRoutedPage();
        else setActiveModal(null);
      }
    } catch (error) {
      setProfileMessage(error instanceof Error ? error.message : 'Unable to save profile. Please try again.');
    } finally {
      profileSavingRef.current = false;
      setProfileSaving(false);
    }
  };

  const handleAvatarFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setProfileMessage('Choose an image file.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setProfileMessage('The original image must be 5 MB or smaller.');
      return;
    }
    if (file.size === 0) {
      setProfileMessage('The selected image is empty. Choose another file.');
      return;
    }
    setProfileMessage('');
    setPendingCropFile(file);
  };

  const handleCroppedAvatar = (cropped: File) => {
    setPendingCropFile(null);
    setProfileMessage('');
    setProfileAvatarFile(cropped);
    setProfileAvatarUrl(URL.createObjectURL(cropped));
  };

  useEffect(() => {
    if (!profileAvatarUrl?.startsWith('blob:')) return;
    return () => URL.revokeObjectURL(profileAvatarUrl);
  }, [profileAvatarUrl]);

  const closeProfileModal = () => {
    setConfirmProfileClose(false);
    setProfileAvatarFile(null);
    setProfileAvatarUrl(profileSnapshot.avatar);
    if (routeModal === 'profile') closeRoutedPage();
    else setActiveModal(null);
  };

  const requestCloseProfile = () => {
    if (profileSavingRef.current) return;
    if (profileDirty) setConfirmProfileClose(true);
    else closeProfileModal();
  };

  const handleProtectedAction = (modalType: 'orders' | 'pickupStore' | 'settings' | 'profile' | 'privacy' | 'terms') => {
    if (modalType === 'profile' && onOpenProfileEditPage) return onOpenProfileEditPage();
    if (isGuest && (modalType === 'orders' || modalType === 'profile')) {
      if (modalType === 'orders' && onOpenOrdersPage) return onOpenOrdersPage();
      if (onOpenLogin) onOpenLogin();
      else if (modalType !== 'profile') setActiveModal(modalType);
    } else {
      if (modalType === 'orders' && onOpenOrdersPage) return onOpenOrdersPage();
      if (modalType === 'settings' && onOpenSettingsPage) return onOpenSettingsPage();
      if (modalType === 'privacy' && onOpenPrivacyPage) return onOpenPrivacyPage();
      if (modalType === 'terms' && onOpenTermsPage) return onOpenTermsPage();
      if (modalType === 'pickupStore' && onOpenStoreInfo) return onOpenStoreInfo();
      setActiveModal(modalType);
    }
  };


  if (activeModal === 'support') {
    return (
      <SupportCenter
        currentUserId={currentUser?.id || ''}
        customerName={currentUser?.name}
        isAuthenticated={Boolean(currentUser && !currentUser.isGuest)}
        initialRequestId={initialSupportRequestId}
        onBack={closeRoutedPage}
        onOpenLogin={onOpenLogin}
        onSelectRequest={onSelectSupportRequest ?? (() => undefined)}
      />
    );
  }

  if (activeModal === 'contact-support') {
    return <ContactSupportView
      currentUserId={currentUser?.id || ''}
      isAuthenticated={Boolean(currentUser && !currentUser.isGuest)}
      initialOrderId={initialSupportOrderId}
      onBack={onBackFromContactSupport ?? closeRoutedPage}
      onOpenLogin={onOpenLogin}
      onOpenSupportRequest={onSelectSupportRequest}
      onOpenSupportRequests={() => onOpenSupportPage?.()}
    />;
  }

  if (activeModal === 'settings') {
    return (
      <SettingsView
        onBack={closeRoutedPage}
        onLogout={onLogout}
        isAuthenticated={Boolean(currentUser && !currentUser.isGuest)}
        isLoading={isLoading}
        onOpenOrders={onOpenOrdersPage ?? (() => setActiveModal('orders'))}
        currentUserId={currentUser?.id}
        onOpenSupportRequests={() => onOpenSupportPage?.()}
        onOpenContactSupport={onOpenContactSupport}
        onOpenWishlist={onOpenWishlist}
        onOpenStoreInfo={onOpenStoreInfo}
        onOpenShop={onOpenShop}
        onOpenPrivacyPage={onOpenPrivacyPage}
        onOpenTermsPage={onOpenTermsPage}
        onOpenPersonalData={onOpenPersonalData}
        activeSection={settingsSection}
        onOpenSection={onOpenSettingsSection}
        onCloseSection={onCloseSettingsSection}
        pwaInstallCard={pwaInstallCard}
        pendingAppUpdate={pendingAppUpdate}
        onStartAppUpdate={onStartAppUpdate}
      />
    );
  }

  if (activeModal === 'privacy') {
    return (
      <PrivacyPolicyView
        onBack={closeRoutedPage}
        onOpenStoreInfo={onOpenStoreInfo}
        onOpenTerms={() => (onOpenTermsPage ? onOpenTermsPage() : setActiveModal('terms'))}
        onOpenPersonalData={onOpenPersonalData}
        onOpenDeleteAccount={
          onOpenSettingsSection
            ? () => {
                closeRoutedPage();
                onOpenSettingsSection('delete-account');
              }
            : undefined
        }
      />
    );
  }

  if (activeModal === 'terms') {
    return (
      <TermsConditionsView
        onBack={closeRoutedPage}
        onOpenStoreInfo={onOpenStoreInfo}
        onOpenPrivacy={() => (onOpenPrivacyPage ? onOpenPrivacyPage() : setActiveModal('privacy'))}
        onOpenDeleteAccount={
          onOpenSettingsSection
            ? () => {
                closeRoutedPage();
                onOpenSettingsSection('delete-account');
              }
            : undefined
        }
      />
    );
  }

  if (activeModal === null && isLoading) {
    return <AccountPageSkeleton />;
  }

  return (
    <div className="ios-glass-canvas w-full max-w-full flex-1 flex flex-col pb-10 overflow-x-hidden animate-fade-in text-[#1C1C1E]">
      {/* Account Apple iOS Classic Glass Sticky Header */}
      <header className="ios-glass-bar sticky top-0 z-30 relative isolate w-full pt-[env(safe-area-inset-top)]" data-purpose="account-header">
        <div className="relative z-10 mx-auto w-full max-w-3xl px-3.5 sm:px-5 pt-3 pb-3 flex justify-between items-center gap-2">
          <div>
            <h1 className="text-[26px] sm:text-[28px] font-bold tracking-[-0.02em] text-[#111827] leading-none">{t('account.title')}</h1>
            <p className="text-[14px] text-[#6B7280] font-normal leading-[1.45] mt-1">
              {isGuest ? t('account.guestSubtitle') : t('account.subtitle')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => (onOpenNotifications ? onOpenNotifications() : onOpenSupportPage?.())}
              aria-label={t('account.supportRequests')}
              className="ios-glass-pill relative min-h-10 min-w-10 h-10 w-10 rounded-full flex items-center justify-center text-[#1C1C1E] hover:text-[#007AFF] transition-all active:scale-95 cursor-pointer"
            >
              <Bell className="h-4.5 w-4.5" />
              {notificationCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#FF3B30] ring-2 ring-white"
                />
              )}
            </button>
            <button
              type="button"
              onClick={() => handleProtectedAction('settings')}
              aria-label={hasAppUpdate ? `${t('account.settings')}, update available` : t('account.settings')}
              className="ios-glass-pill relative min-h-10 min-w-10 h-10 w-10 rounded-full flex items-center justify-center text-[#1C1C1E] hover:text-[#007AFF] transition-all active:scale-95 cursor-pointer"
            >
              <Settings className="h-4.5 w-4.5" />
              {hasAppUpdate && (
                <span
                  data-testid="account-header-settings-update-dot"
                  aria-hidden="true"
                  className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#FF3B30] ring-2 ring-white"
                />
              )}
            </button>
          </div>
        </div>
      </header>

      <div className="relative flex-1 bg-[#F2F2F7]">
        <main className="relative z-10 mx-auto w-full max-w-3xl px-4 sm:px-5 pt-4 space-y-5">
        {/* BEGIN: ProfileHeroCard (Apple ID Style Inset Card) */}
        <section
          className="bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] group relative overflow-hidden rounded-[22px] transition-all duration-200"
          data-purpose="profile-hero-card"
        >
          <div className="relative p-4 space-y-3.5">
            {/* Top Row: Avatar + Name + Primary Action */}
            <div className={`flex items-center gap-3.5 ${isGuest ? 'flex-wrap sm:flex-nowrap' : ''}`}>
              {/* Interactive Avatar with Crisp iOS Ring & Camera Badge */}
              <button
                type="button"
                onClick={() => (isGuest && onOpenLogin ? onOpenLogin() : handleProtectedAction('profile'))}
                aria-label={isGuest ? t('account.login') : t('account.editProfile')}
                className="relative h-15 w-15 sm:h-16 sm:w-16 shrink-0 rounded-full text-left transition-transform active:scale-95 focus:outline-none"
              >
                <div className="h-full w-full rounded-full bg-white/80 p-[2px] ring-1 ring-black/[0.08] shadow-xs">
                  <div className="relative h-full w-full rounded-full bg-[#007AFF]/10 ring-2 ring-white flex items-center justify-center overflow-hidden">
                    {currentUser?.avatar ? (
                      <>
                        {!heroAvatarLoaded && (
                          <span
                            aria-hidden="true"
                            className="skeleton-shimmer absolute inset-0 rounded-full bg-[#007AFF]/15"
                          />
                        )}
                        <img
                          ref={(node) => {
                            if (node?.complete && node.naturalWidth > 0) {
                              markImageLoaded(currentUser.avatar);
                              setHeroAvatarLoaded(true);
                            }
                          }}
                          src={currentUser.avatar}
                          alt={`${currentUser.name || 'Rider'} avatar`}
                          referrerPolicy="no-referrer"
                          onLoad={() => {
                            markImageLoaded(currentUser.avatar);
                            setHeroAvatarLoaded(true);
                          }}
                          className={`h-full w-full object-cover transition-opacity duration-300 ${
                            heroAvatarLoaded ? 'opacity-100' : 'opacity-0'
                          }`}
                        />
                      </>
                    ) : (
                      <Avatar
                        blinking
                        size="lg"
                        shape="circle"
                        seed={currentUser?.id || currentUser?.email || currentUser?.name || 'guest-hero'}
                        className="!size-full"
                      />
                    )}
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className="absolute -bottom-0.5 -right-0.5 grid h-6 w-6 place-items-center rounded-full bg-[#007AFF] text-white ring-2 ring-white shadow-xs transition-transform group-hover:scale-105"
                >
                  <Camera className="h-3 w-3" />
                </span>
              </button>

              {/* Identity Headline + Contact Subline (Apple ID flow) */}
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-[17px] font-semibold tracking-[-0.01em] text-[#1C1C1E] leading-tight">
                  {currentUser?.name?.trim() || (isGuest ? t('account.guestTitle') : 'Rider')}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[14px] font-normal leading-[1.45] text-[#3C3C43]">
                  {currentUser?.email?.trim() && (
                    <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 shrink-0 text-[#6B7280]" aria-hidden="true" />
                      <span className="break-all sm:truncate">{currentUser.email.trim()}</span>
                    </span>
                  )}
                  {currentUser?.phone?.trim() ? (
                    <span className="inline-flex items-center gap-1.5 tabular-nums font-medium text-[#1C1C1E] whitespace-nowrap">
                      <Phone className="h-3.5 w-3.5 shrink-0 text-[#6B7280]" aria-hidden="true" />
                      <span>{currentUser.phone.trim()}</span>
                    </span>
                  ) : !isGuest ? (
                    <button
                      type="button"
                      onClick={() => handleProtectedAction('profile')}
                      className="inline-flex items-center gap-1 text-[14px] font-medium tracking-normal text-[#007AFF] hover:opacity-75"
                    >
                      <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>+ Add phone</span>
                    </button>
                  ) : (
                    <span className="text-[14px] text-[#6B7280] leading-[1.45]">{t('account.loginHint')}</span>
                  )}
                </div>
              </div>

              {/* Primary Top-Right Action Button */}
              <div className={isGuest ? 'w-full sm:w-auto sm:shrink-0' : 'shrink-0'}>
                {isGuest ? (
                  <button
                    type="button"
                    onClick={onOpenLogin}
                    className="banner-cta-shine group/cta inline-flex min-h-10 w-full items-center justify-center gap-1 rounded-full bg-[#007AFF] hover:bg-[#0066D6] active:scale-95 px-4 py-1.5 text-[14px] font-semibold tracking-normal text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition-all sm:w-auto"
                  >
                    <span>{t('account.login')}</span>
                    <ChevronRight className="h-4 w-4 transition-transform duration-200 group-hover/cta:translate-x-0.5" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleProtectedAction('profile')}
                    aria-label={t('account.editProfile')}
                    className="ios-glass-pill inline-flex min-h-9 min-w-9 items-center justify-center gap-1.5 rounded-full text-[#007AFF] hover:bg-white px-3 py-1.5 text-[14px] font-semibold tracking-normal transition-all active:scale-95"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">{t('account.editProfile')}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Profile Completeness Nudge (signed-in accounts < 100%) */}
            {!isGuest && accountProfileCompletion.percent < 100 && (
              <button
                type="button"
                onClick={() => handleProtectedAction('profile')}
                className="w-full rounded-2xl bg-[#F2F2F7]/80 hover:bg-[#E5E5EA]/70 border border-black/[0.05] px-3.5 py-2.5 text-left transition-colors group/complete"
              >
                <div className="flex items-center justify-between gap-2 text-[14px]">
                  <span className="font-medium text-[#1C1C1E] truncate">
                    {accountProfileCompletion.missingLabel}
                  </span>
                  <span className="shrink-0 font-semibold text-[#007AFF] tabular-nums">
                    {accountProfileCompletion.percent}%
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-black/[0.08]">
                  <div
                    className="h-full rounded-full bg-[#007AFF] transition-all duration-300"
                    style={{ width: `${accountProfileCompletion.percent}%` }}
                  />
                </div>
              </button>
            )}

            {/* Interactive "My Fitment Garage" Inset Glass Sub-Card */}
            <div className="rounded-2xl bg-[#F2F2F7]/75 border border-black/[0.05] p-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={() => handleProtectedAction('profile')}
                className="flex items-center gap-3 min-w-0 flex-1 text-left group/garage"
              >
                <div className="h-13 w-18 sm:h-14 sm:w-20 rounded-xl bg-white/90 border border-black/[0.06] text-[#007AFF] flex items-center justify-center shrink-0 overflow-hidden shadow-2xs transition-colors">
                  {garageImageSrc && !garageImgError ? (
                    <img
                      src={garageImageSrc}
                      alt={currentUser?.vehicle?.trim() || 'Saved vehicle'}
                      referrerPolicy="no-referrer"
                      onError={() => setGarageImgError(true)}
                      className="h-full w-full object-contain p-1"
                    />
                  ) : (
                    <span className="ios-icon-tile h-9 w-9 rounded-[9px] bg-[#30B0C7] text-white">
                      <Bike className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280] leading-tight whitespace-nowrap">
                    My Fitment Garage
                  </p>
                  {currentUser?.vehicle?.trim() ? (
                    <p className="mt-0.5 break-words text-[15px] font-semibold tracking-[-0.01em] leading-snug text-[#1C1C1E]">
                      {currentUser.vehicle.trim()}
                    </p>
                  ) : (
                    <p className="mt-0.5 text-[14px] font-normal leading-[1.45] text-[#6B7280]">
                      Add your bike, scooter or toto model
                    </p>
                  )}
                </div>
              </button>

              <div className="grid grid-cols-2 gap-2 border-t border-black/[0.06] pt-2.5 sm:flex sm:items-center sm:shrink-0 sm:border-t-0 sm:pt-0">
                {currentUser?.vehicle?.trim() && onOpenShop && (
                  <button
                    type="button"
                    onClick={onOpenShop}
                    className="banner-cta-shine group/cta inline-flex min-h-9.5 items-center justify-center gap-1 rounded-full bg-[#007AFF]/12 hover:bg-[#007AFF]/20 px-3.5 py-1.5 text-[14px] font-semibold tracking-normal text-[#007AFF] transition-all active:scale-[0.98] whitespace-nowrap"
                  >
                    <span>Browse seats</span>
                    <ChevronRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover/cta:translate-x-0.5" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleProtectedAction('profile')}
                  className={`inline-flex min-h-9.5 items-center justify-center rounded-full bg-white/90 hover:bg-white border border-black/[0.08] px-3.5 py-1.5 text-[14px] font-semibold tracking-normal text-[#1C1C1E] transition-colors active:scale-[0.98] whitespace-nowrap ${
                    !(currentUser?.vehicle?.trim() && onOpenShop) ? 'col-span-2 sm:col-span-1' : ''
                  }`}
                >
                  {currentUser?.vehicle?.trim() ? 'Change' : '+ Add vehicle'}
                </button>
              </div>
            </div>
          </div>

          {/* Interactive 3-Column Live Metrics Footer */}
          <div className="grid grid-cols-3 divide-x divide-[#E5E5EA] border-t border-[#E5E5EA] bg-[#FAFAFC]">
            <button
              type="button"
              onClick={() => handleProtectedAction('orders')}
              className="py-3 px-2 flex flex-col items-center justify-center hover:bg-white/60 active:bg-black/[0.04] transition-colors"
            >
              <div className="flex items-center gap-1.5 text-[#1C1C1E]">
                <Package className="h-3.5 w-3.5 text-[#FF9500]" aria-hidden="true" />
                {summaryLoading ? (
                  <span
                    aria-hidden="true"
                    data-testid="account-orders-metric-skeleton"
                    className="skeleton-shimmer inline-block h-4 w-6 rounded bg-black/[0.08]"
                  />
                ) : (
                  <span className="text-[15px] font-semibold tracking-[-0.01em] tabular-nums leading-none">{customerOrders.length}</span>
                )}
              </div>
              <span className="mt-1 text-[12px] font-medium tracking-[0.04em] text-[#6B7280]">Orders</span>
            </button>

            <button
              type="button"
              onClick={onOpenWishlist}
              className="py-3 px-2 flex flex-col items-center justify-center hover:bg-white/60 active:bg-black/[0.04] transition-colors"
            >
              <div className="flex items-center gap-1.5 text-[#1C1C1E]">
                <Heart className="h-3.5 w-3.5 text-[#FF2D55]" aria-hidden="true" />
                <span className="text-[15px] font-semibold tracking-[-0.01em] tabular-nums leading-none">{wishlistCount}</span>
              </div>
              <span className="mt-1 text-[12px] font-medium tracking-[0.04em] text-[#6B7280]">Saved</span>
            </button>

            <button
              type="button"
              onClick={() => handleProtectedAction('orders')}
              className="py-3 px-2 flex flex-col items-center justify-center hover:bg-white/60 active:bg-black/[0.04] transition-colors"
            >
              <div className="flex items-center gap-1.5 text-[#1C1C1E]">
                <Star className="h-3.5 w-3.5 text-[#FF9500]" aria-hidden="true" />
                {summaryLoading ? (
                  <span
                    aria-hidden="true"
                    data-testid="account-reviews-metric-skeleton"
                    className="skeleton-shimmer inline-block h-4 w-6 rounded bg-black/[0.08]"
                  />
                ) : (
                  <span className="text-[15px] font-semibold tracking-[-0.01em] tabular-nums leading-none">{myReviews.length}</span>
                )}
              </div>
              <span className="mt-1 text-[12px] font-medium tracking-[0.04em] text-[#6B7280]">Reviews</span>
            </button>
          </div>
        </section>
        {/* END: ProfileHeroCard */}

        {/* BEGIN: QuickActionsGrid (iOS Inset-Grouped Primary Account Menu) */}
        <section className="space-y-2" data-purpose="account-categories">
          <div className="flex items-center justify-between px-4">
            <h2 className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">{t('account.yourAccount')}</h2>
            <p className="text-[12px] font-medium tracking-[0.04em] text-[#6B7280]">{t('account.manageExperience')}</p>
          </div>
          <div className="bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] overflow-hidden rounded-2xl divide-y divide-[#E5E5EA]" data-purpose="quick-navigation-grid">
            {/* 1. My Orders */}
            <button
              type="button"
              onClick={() => handleProtectedAction('orders')}
              className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F2F2F7]/60 active:bg-[#E5E5EA]/70 transition-colors text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#FF9500] text-white shrink-0">
                  <Package className="h-[18px] w-[18px]" strokeWidth={2} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] leading-tight truncate">{t('account.myOrders')}</h3>
                  {summaryLoading ? (
                    <span
                      aria-hidden="true"
                      className="skeleton-shimmer mt-1 block h-2.5 w-16 rounded bg-black/[0.08]"
                    />
                  ) : (
                    <p className="text-[14px] text-[#6B7280] font-normal leading-[1.45] mt-0.5 truncate tabular-nums">
                      {customerOrders.length > 0 ? `${customerOrders.length} ${customerOrders.length === 1 ? 'order' : 'orders'}` : t('account.ordersHint')}
                    </p>
                  )}
                </div>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-[#C7C7CC]" />
            </button>

            {/* 2. Wishlist */}
            <button
              type="button"
              onClick={onOpenWishlist}
              className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F2F2F7]/60 active:bg-[#E5E5EA]/70 transition-colors text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#FF2D55] text-white shrink-0">
                  <Heart className="h-[18px] w-[18px]" strokeWidth={2} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] leading-tight truncate">{t('account.wishlist')}</h3>
                  <p className="text-[14px] text-[#6B7280] font-normal leading-[1.45] mt-0.5 truncate tabular-nums">
                    {wishlistCount > 0 ? t('account.savedCount', { count: wishlistCount }) : t('account.savedItems')}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-[#C7C7CC]" />
            </button>

            {/* 3. Coupons */}
            <button
              type="button"
              onClick={() => (onOpenCouponsPage ? onOpenCouponsPage() : handleProtectedAction('settings'))}
              aria-label={t('account.coupons')}
              className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F2F2F7]/60 active:bg-[#E5E5EA]/70 transition-colors text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#AF52DE] text-white shrink-0">
                  <svg className="h-[18px] w-[18px]" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      clipRule="evenodd"
                      d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2.5a1.5 1.5 0 0 0 0 3V16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2.5a1.5 1.5 0 0 0 0-3V6zm5.5 3a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm5 4a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm-5.2 2.7a.75.75 0 0 1 0-1.06l5-5a.75.75 0 1 1 1.06 1.06l-5 5a.75.75 0 0 1-1.06 0z"
                      fillRule="evenodd"
                    />
                  </svg>
                </div>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] leading-tight truncate">{t('account.coupons')}</h3>
                  <p className="text-[14px] text-[#6B7280] font-normal leading-[1.45] mt-0.5 truncate">{t('account.couponsHint')}</p>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-[#C7C7CC]" />
            </button>

            {/* 4. Settings */}
            <button
              type="button"
              onClick={() => handleProtectedAction('settings')}
              className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F2F2F7]/60 active:bg-[#E5E5EA]/70 transition-colors text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="ios-icon-tile relative h-8 w-8 rounded-[8px] bg-[#8E8E93] text-white shrink-0">
                  <SlidersHorizontal className="h-[18px] w-[18px]" strokeWidth={2} />
                  {hasAppUpdate && (
                    <span
                      data-testid="account-settings-update-dot"
                      aria-hidden="true"
                      className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-[#FF3B30] ring-2 ring-white shadow-xs"
                    />
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] leading-tight truncate">{t('account.settings')}</h3>
                  <p className={`text-[14px] leading-[1.45] mt-0.5 truncate ${hasAppUpdate ? 'font-semibold text-[#FF3B30]' : 'font-normal text-[#6B7280]'}`}>
                    {hasAppUpdate ? 'Update available' : t('account.preferences')}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-[#C7C7CC]" />
            </button>
          </div>
        </section>
        {/* END: QuickActionsGrid */}

        {/* BEGIN: ActivityServicesSection (iOS Inset-Grouped List) */}
        <section className="space-y-2" data-purpose="activity-services">
          <h2 className="px-4 text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">{t('account.activityServices')}</h2>

          <div className="bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] rounded-2xl divide-y divide-[#E5E5EA] overflow-hidden">
            {/* My reviews */}
            <button
              type="button"
              onClick={() => handleProtectedAction('orders')}
              className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F2F2F7]/60 active:bg-[#E5E5EA]/70 transition-colors text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#FF9500] text-white shrink-0">
                  <Star className="h-[18px] w-[18px]" strokeWidth={2} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] leading-tight truncate">{t('account.myReviews')}</h3>
                  {summaryLoading ? (
                    <span
                      aria-hidden="true"
                      className="skeleton-shimmer mt-1 block h-2.5 w-20 rounded bg-black/[0.08]"
                    />
                  ) : (
                    <p className="text-[14px] text-[#6B7280] font-normal leading-[1.45] mt-0.5 truncate tabular-nums">
                      {myReviews.length > 0 ? t('account.reviewsCount', { count: myReviews.length }) : t('account.reviewsHint')}
                    </p>
                  )}
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-[#C7C7CC] shrink-0" />
            </button>

            {/* Rating store — iframe-safe external anchor link */}
            <a
              href="https://g.page/r/CUiStgroG6BfEAE/review"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F2F2F7]/60 active:bg-[#E5E5EA]/70 transition-colors text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#FF9500] text-white shrink-0">
                  <Star className="h-[18px] w-[18px]" strokeWidth={2} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] leading-tight truncate">{t('account.ratingStore')}</h3>
                  <p className="text-[14px] text-[#6B7280] font-normal leading-[1.45] mt-0.5 truncate">{t('account.ratingStoreHint')}</p>
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-[#C7C7CC] shrink-0" />
            </a>

            {/* Support requests */}
            <button
              type="button"
              onClick={() => onOpenSupportPage?.()}
              className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F2F2F7]/60 active:bg-[#E5E5EA]/70 transition-colors text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#5856D6] text-white shrink-0">
                  <MessageCircle className="h-[18px] w-[18px]" strokeWidth={2} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] leading-tight truncate">{t('account.supportRequests')}</h3>
                  <p className="text-[14px] text-[#6B7280] font-normal leading-[1.45] mt-0.5 truncate">{t('account.supportRequestsHint')}</p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-[#C7C7CC] shrink-0" />
            </button>

            {/* Custom seat builder */}
            <button
              type="button"
              onClick={onOpenCustomBuilder}
              className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F2F2F7]/60 active:bg-[#E5E5EA]/70 transition-colors text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#30B0C7] text-white shrink-0">
                  <Wrench className="h-[18px] w-[18px]" strokeWidth={2} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] leading-tight truncate">{t('account.customSeat')}</h3>
                  <p className="text-[14px] text-[#6B7280] font-normal leading-[1.45] mt-0.5 truncate">{t('account.customSeatHint')}</p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-[#C7C7CC] shrink-0" />
            </button>

            {/* Browse shop */}
            <button
              type="button"
              onClick={onOpenShop}
              className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F2F2F7]/60 active:bg-[#E5E5EA]/70 transition-colors text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#007AFF] text-white shrink-0">
                  <ShoppingBag className="h-[18px] w-[18px]" strokeWidth={2} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] leading-tight truncate">{t('account.browseShop')}</h3>
                  <p className="text-[14px] text-[#6B7280] font-normal leading-[1.45] mt-0.5 truncate">{t('account.browseShopHint')}</p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-[#C7C7CC] shrink-0" />
            </button>
          </div>
        </section>
        {/* END: ActivityServicesSection */}

        {/* BEGIN: NeedHelpSection (iOS Support Card) */}
        <section className="space-y-2" data-purpose="help-section">
          <div className="flex justify-between items-center px-4">
            <h2 className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">{t('account.needHelp')}</h2>
            <button
              type="button"
              onClick={() => onOpenContactSupport?.()}
              className="text-[14px] font-medium tracking-normal text-[#007AFF] hover:opacity-75 flex items-center gap-0.5"
            >
              <span>{t('account.getSupport')}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="ios-icon-tile h-9 w-9 rounded-[9px] bg-[#34C759] text-white shrink-0">
                <MessageCircle className="h-[18px] w-[18px]" strokeWidth={2} />
              </div>
              <div className="min-w-0">
                <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] leading-tight truncate">{t('account.contactSupportTitle')}</h3>
                <p className="text-[14px] text-[#6B7280] font-normal leading-[1.45] mt-0.5 truncate">{t('account.quickAnswers')}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <a
                href={`tel:${WORKSHOP_INFO.phone.replace(/[^+\d]/g, '')}`}
                aria-label="Call workshop support"
                className="min-h-10 px-3.5 py-2 rounded-full bg-[#34C759]/12 hover:bg-[#34C759]/20 text-[#248A3D] text-[14px] font-semibold tracking-normal flex items-center justify-center gap-1.5 transition-colors flex-1 sm:flex-initial whitespace-nowrap"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Call us</span>
              </a>
              <button
                type="button"
                onClick={() => onOpenContactSupport?.()}
                className="btn-squash-stretch min-h-10 bg-[#007AFF] hover:bg-[#0066D6] text-white text-[14px] font-semibold tracking-normal px-4 py-2 rounded-full flex items-center justify-center gap-1.5 transition-colors flex-1 sm:flex-initial shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] whitespace-nowrap"
              >
                <span>{t('account.chatNow')}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>
        {/* END: NeedHelpSection */}

        {/* BEGIN: VisitOurStoreSection (iOS Workshop Location Card) */}
        <section className="space-y-2" data-purpose="store-locator-card">
          <h2 className="px-4 text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">Workshop location</h2>
          <div className="bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] rounded-2xl p-4 relative overflow-hidden">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-center">
            {/* Left details column */}
            <div className="min-w-0 sm:col-span-7 space-y-2">
              <div className="flex items-center gap-3">
                <div className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#FF3B30] text-white flex-shrink-0">
                  <MapPin className="h-[18px] w-[18px]" strokeWidth={2} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] leading-tight truncate">Visit our store</h3>
                  <p className="text-[14px] text-[#6B7280] font-normal leading-none mt-1 truncate">Rofik Godi Centre</p>
                </div>
              </div>

              <p className="text-[14px] text-[#3C3C43] font-normal leading-[1.45]">
                Local automotive accessories &amp; fitting service
              </p>

              <div className="divide-y divide-[#E5E5EA] rounded-xl bg-[#F2F2F7]/70 px-3 text-[14px] text-[#1C1C1E]">
                <div className="flex items-center gap-2.5 py-2">
                  <span className="ios-icon-tile h-7 w-7 rounded-[7px] bg-[#FF9500] text-white shrink-0">
                    <Clock className="h-4 w-4" strokeWidth={2} />
                  </span>
                  <span className="truncate font-medium">{WORKSHOP_INFO.workingHours}</span>
                </div>
                <div className="flex items-start gap-2.5 py-2">
                  <span className="ios-icon-tile h-7 w-7 rounded-[7px] bg-[#FF3B30] text-white shrink-0">
                    <MapPin className="h-4 w-4" strokeWidth={2} />
                  </span>
                  <span className="line-clamp-2 break-words text-[#3C3C43] leading-[1.45]">{WORKSHOP_INFO.address}</span>
                </div>
              </div>

              <div className="pt-1.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleProtectedAction('pickupStore')}
                  className="min-h-10 inline-flex items-center gap-1 bg-[#007AFF] hover:bg-[#0066D6] text-white text-[14px] font-semibold tracking-normal px-4 py-1.5 rounded-full shadow-[0_4px_12px_-4px_rgba(0,122,255,0.45)] transition-colors whitespace-nowrap"
                >
                  <span>Get directions</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal('pickupStore')}
                  className="min-h-10 inline-flex items-center gap-1 bg-black/[0.06] hover:bg-black/[0.1] text-[#1C1C1E] text-[14px] font-semibold tracking-normal px-3.5 py-1.5 rounded-full transition-colors whitespace-nowrap"
                >
                  <span>Pickup details</span>
                  <ChevronRight className="h-3.5 w-3.5 text-[#6B7280]" />
                </button>
              </div>
            </div>

            {/* Right Isometric Map / Store Preview Graphic */}
            <div
              onClick={() => handleProtectedAction('pickupStore')}
              role="presentation"
              className="min-w-0 sm:col-span-5 h-full min-h-[116px] rounded-2xl overflow-hidden relative bg-[#E7F0FA] border border-black/[0.05] flex items-center justify-center p-1 cursor-pointer"
            >
              <svg className="w-full h-full" fill="none" viewBox="0 0 140 140">
                <rect fill="#E8F4E8" height="140" rx="16" width="140" />
                <path d="M-10 60 L150 110" stroke="#FFFFFF" strokeLinecap="round" strokeWidth="18" />
                <path d="M-10 60 L150 110" stroke="#D1E2F0" strokeLinecap="round" strokeWidth="12" />
                <path d="M90 -10 L40 150" stroke="#FFFFFF" strokeWidth="14" />
                <path d="M90 -10 L40 150" stroke="#D1E2F0" strokeWidth="8" />
                <circle cx="20" cy="25" fill="#D3EDD8" r="14" />
                <circle cx="125" cy="40" fill="#D3EDD8" r="18" />
                <circle cx="120" cy="120" fill="#D3EDD8" r="16" />
                <g transform="translate(42, 45)">
                  <ellipse cx="28" cy="42" fill="#000000" opacity="0.12" rx="22" ry="7" />
                  <rect fill="#E2E8F0" height="24" rx="2" stroke="#94A3B8" strokeWidth="1" width="36" x="10" y="16" />
                  <rect fill="#7DD3FC" height="12" rx="1" width="12" x="14" y="24" />
                  <rect fill="#64748B" height="18" rx="1" width="12" x="30" y="22" />
                  <rect fill="#94A3B8" height="16" width="8" x="32" y="24" />
                  <path d="M 6,16 L 10,7 L 46,7 L 50,16 Z" fill="#007AFF" />
                  <path d="M 14,16 L 16.5,7 L 22.5,7 L 20,16 Z" fill="#FFFFFF" />
                  <path d="M 28,16 L 29.5,7 L 35.5,7 L 34,16 Z" fill="#FFFFFF" />
                  <path d="M 42,16 L 42.5,7 L 48.5,7 L 48,16 Z" fill="#FFFFFF" />
                  <path
                    d="M 6,16 Q 10,19 14,16 Q 18,19 22,16 Q 26,19 30,16 Q 34,19 38,16 Q 42,19 46,16 Q 50,19 54,16"
                    fill="none"
                    stroke="#0066D6"
                    strokeWidth="2"
                  />
                </g>
                <g transform="translate(90, 80)">
                  <ellipse cx="12" cy="27" fill="#1E293B" opacity="0.2" rx="6" ry="2.5" />
                  <path
                    d="M12 2C6.48 2 2 6.48 2 12c0 6.5 10 16 10 16s10-9.5 10-16c0-5.52-4.48-10-10-10z"
                    fill="#FF3B30"
                  />
                  <circle cx="12" cy="11" fill="#FFFFFF" r="4" />
                </g>
              </svg>
            </div>
          </div>
          </div>
        </section>
        {/* END: VisitOurStoreSection */}

        {/* BEGIN: MoreOptionsSection (iOS Inset-Grouped List) */}
        <section className="space-y-2" data-purpose="more-options-section">
          <h2 className="px-4 text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">More options</h2>

          <div className="bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] rounded-2xl divide-y divide-[#E5E5EA] overflow-hidden">
            {isAdmin && onOpenAdminPanel && (
              <button
                type="button"
                onClick={onOpenAdminPanel}
                className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#5856D6]/[0.06] active:bg-[#5856D6]/10 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#5856D6] text-white shrink-0">
                    <ShieldCheck className="h-[18px] w-[18px]" strokeWidth={2} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] leading-tight truncate">Go to admin panel</h3>
                    <p className="text-[14px] text-[#6B7280] font-normal leading-[1.45] mt-0.5 truncate">Manage products, orders and support</p>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-[#C7C7CC] shrink-0" />
              </button>
            )}

            {/* Privacy Policy Row */}
            <button
              type="button"
              onClick={() => handleProtectedAction('privacy')}
              className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F2F2F7]/60 active:bg-[#E5E5EA]/70 transition-colors text-left cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#34C759] text-white shrink-0">
                  <ShieldCheck className="h-[18px] w-[18px]" strokeWidth={2} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] leading-tight truncate">Privacy Policy</h3>
                  <p className="text-[14px] text-[#6B7280] font-normal leading-[1.45] mt-0.5 truncate">Your data &amp; vehicle specs protection</p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-[#C7C7CC] shrink-0" />
            </button>

            {/* Terms & Conditions Row */}
            <button
              type="button"
              onClick={() => handleProtectedAction('terms')}
              className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F2F2F7]/60 active:bg-[#E5E5EA]/70 transition-colors text-left cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#007AFF] text-white shrink-0">
                  <FileText className="h-[18px] w-[18px]" strokeWidth={2} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] leading-tight truncate">Terms &amp; Conditions</h3>
                  <p className="text-[14px] text-[#6B7280] font-normal leading-[1.45] mt-0.5 truncate">Rules for using Rofik Godi Centre app</p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-[#C7C7CC] shrink-0" />
            </button>

            {/* Log out Row */}
            {!isGuest && onLogout && (
              <button
                type="button"
                onClick={() => setConfirmLogout(true)}
                className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#FF3B30]/[0.06] active:bg-[#FF3B30]/10 transition-colors text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#FF3B30] text-white shrink-0">
                    <LogOut className="h-[18px] w-[18px]" strokeWidth={2} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#FF3B30] leading-tight truncate">{t('account.logout')}</h3>
                    <p className="text-[14px] text-[#6B7280] font-normal leading-[1.45] mt-0.5 truncate">{t('account.logoutHint')}</p>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-[#C7C7CC] shrink-0" />
              </button>
            )}
          </div>
        </section>
        {/* END: MoreOptionsSection */}
      </main>
      </div>

      {/* Sub-Modals for Account Features */}
      <AnimatePresence>
        {activeModal === 'orders' && (helpOrder || helpOrderSlug) && (
          <OrderHelpSupportView
            order={helpOrder}
            products={products}
            loading={helpOrderLoading || !helpOrder}
            currentUserId={currentUser?.id || ''}
            isAuthenticated={Boolean(currentUser && !currentUser.isGuest)}
            onBack={() => {
              const targetSlug = helpOrder?.order_slug || helpOrderSlug || '';
              setHelpOrder(null);
              setHelpOrderLoading(false);
              if (targetSlug) onCloseOrderHelp?.(targetSlug);
            }}
            onOpenLiveChat={(orderId) => {
              const targetSlug = helpOrder?.order_slug || helpOrderSlug || '';
              if (targetSlug) onOpenContactSupport?.(targetSlug, orderId);
            }}
            onOpenSupportRequest={(requestId) => onSelectSupportRequest?.(requestId)}
            onOpenSupportRequests={() => onOpenSupportPage?.()}
            onOpenStoreMap={onOpenStoreInfo}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {activeModal === 'orders' && (
          <CustomerOrdersModal
            orders={customerOrders}
            products={products}
            reviews={myReviews}
            loading={ordersLoading}
            error={ordersError}
            customerName={currentUser?.name || ''}
            currentUserId={currentUser?.id || ''}
            initialOrderSlug={initialOrderSlugForModal}
            onSelectOrderRoute={onSelectOrderRoute}
            onBackToOrdersRoute={onBackToOrdersRoute}
            onClose={closeRoutedPage}
            onRefresh={refreshCustomerOrders}
            onNeedHelp={(order) => {
              setHelpOrder(order);
              setHelpOrderLoading(true);
              onOpenOrderHelp?.(order);
            }}
            onBuyAgain={onBuyAgain}
            onReview={(order, productId, productTitle, review) =>
              setReviewComposer({
                productId,
                orderId: order.id,
                orderNumber: order.order_number,
                productTitle,
                review,
              })
            }
          />
        )}
      </AnimatePresence>

      {reviewComposer && <ReviewComposer productId={reviewComposer.productId} orderId={reviewComposer.orderId} orderNumber={reviewComposer.orderNumber} productTitle={reviewComposer.productTitle} review={reviewComposer.review} onClose={() => setReviewComposer(null)} onSaved={() => {
        setReviewComposer(null);
        if (currentUser && !currentUser.isGuest) void listMyProductReviews(currentUser.id).then(setMyReviews);
      }} />}

      {/* 2. Pickup Store Modal */}
      <AnimatePresence>
        {activeModal === 'pickupStore' && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-hidden">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setActiveModal(null)} className="fixed inset-0 bg-black/60 backdrop-blur-xs" />
            <motion.div initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 20 }} className="ios-glass-sheet relative w-full max-w-full sm:max-w-[400px] max-h-[90dvh] rounded-t-[26px] sm:rounded-[26px] flex flex-col z-10 overflow-hidden overflow-x-hidden pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <div className="ios-glass-bar relative isolate px-4 py-3 text-[#1C1C1E]">
                <div className="relative z-10 flex justify-between items-center gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#34C759] flex items-center justify-center text-white shrink-0">
                      <MapPin className="h-[18px] w-[18px]" strokeWidth={2} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-[15px] font-bold text-[#1C1C1E] truncate">Pickup Store</h3>
                      <p className="text-[11.5px] text-[#636366] truncate">Store pickup location and hours</p>
                    </div>
                  </div>
                  <button type="button" onClick={() => setActiveModal(null)} aria-label="Close pickup store details" className="w-9 h-9 shrink-0 rounded-full bg-black/[0.06] flex items-center justify-center text-[#3C3C43] hover:bg-black/[0.1] transition-colors cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="relative bg-[#F2F2F7] overflow-y-auto overflow-x-hidden px-4 py-3 space-y-2.5 flex-1 no-scrollbar">
                <div className="bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] relative z-10 rounded-2xl p-4 space-y-2">
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-[12px] font-semibold tracking-tight text-[#248A3D]">Pickup Location</span>
                    <span className="text-[11px] font-medium text-[#248A3D]">Free store pickup</span>
                  </div>
                  <div className="text-[15px] font-semibold text-[#1C1C1E] break-words">{WORKSHOP_INFO.name} ({WORKSHOP_INFO.phone})</div>
                  <p className="text-[13px] text-[#636366] break-words">{WORKSHOP_INFO.address}</p>
                  <p className="text-[12px] text-[#6E6E73] font-medium">{WORKSHOP_INFO.workingHours}</p>
                  <div className="pt-2 flex flex-wrap gap-2">
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${WORKSHOP_INFO.lat},${WORKSHOP_INFO.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#007AFF] px-4 py-1.5 text-[13px] font-semibold text-white shadow-[0_4px_12px_-4px_rgba(0,122,255,0.45)] hover:bg-[#0066D6] transition-colors"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      <span>Open in Google Maps</span>
                    </a>
                    {onOpenStoreInfo && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveModal(null);
                          onOpenStoreInfo();
                        }}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-black/[0.06] px-4 py-1.5 text-[13px] font-semibold text-[#1C1C1E] hover:bg-black/[0.1] transition-colors"
                      >
                        <span>Store details</span>
                        <ChevronRight className="h-3.5 w-3.5 text-[#8E8E93]" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 4. Profile Modal */}
      <AnimatePresence>
        {activeModal === 'profile' && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="profile-modal-title"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'tween', duration: 0.25, ease: 'easeOut' }}
            className="ios-glass-canvas fixed inset-0 z-50 flex w-full max-w-full flex-col overflow-hidden"
          >
            {/* iOS Classic Glass Top Bar */}
            <div className="ios-glass-bar sticky top-0 z-20 relative isolate px-3.5 pt-[max(0.65rem,env(safe-area-inset-top))] pb-2.5 sm:px-5">
              <div className="relative z-10 mx-auto flex max-w-[540px] items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={requestCloseProfile}
                    disabled={profileSaving}
                    aria-label="Close profile editor"
                    className="ios-glass-pill inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#007AFF] transition-colors hover:bg-white active:scale-95 disabled:opacity-50 cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <h3 id="profile-modal-title" className="text-[16px] font-bold tracking-[-0.015em] text-[#1C1C1E] truncate">
                    Edit Profile
                  </h3>
                </div>
                {profileDirty && !profileLoading && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FF9500]/30 bg-[#FF9500]/12 px-2.5 py-0.5 text-[10.5px] font-bold text-[#B26600]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#FF9500]" />
                    <span>Unsaved</span>
                  </span>
                )}
              </div>
            </div>

            <div className="relative bg-[#F2F2F7] overflow-y-auto overflow-x-hidden flex-1 no-scrollbar text-[#1C1C1E]">
              <div
                className={`relative z-10 mx-auto w-full max-w-[540px] px-3.5 sm:px-5 pt-3.5 space-y-3 ${
                  profileDirty || profileSaving ? 'pb-20' : 'pb-6'
                }`}
              >
                {profileLoading ? (
                  <AccountProfileEditorSkeleton />
                ) : (
                  <>
                {/* Live Rider Profile Card */}
                <div className="bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] rounded-2xl p-4 space-y-3.5">
                  <div className="flex items-center gap-3.5">
                    <div className="relative shrink-0">
                      <button
                        type="button"
                        disabled={profileSaving || profileLoading}
                        onClick={() => avatarFileInputRef.current?.click()}
                        aria-label="Choose profile photo"
                        className="group/avatar relative grid h-16 w-16 place-items-center overflow-hidden rounded-full border-2 border-white bg-[#007AFF]/10 text-base font-bold text-[#007AFF] ring-1 ring-black/[0.08] transition-transform active:scale-95 disabled:opacity-60"
                      >
                        {profileAvatarUrl ? (
                          <img
                            src={profileAvatarUrl}
                            alt={`${profileName || 'Rider'} profile photo`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Avatar
                            blinking
                            size="lg"
                            shape="circle"
                            seed={currentUser?.id || profileEmail || profileName || 'guest-editor'}
                            className="!size-full"
                          />
                        )}
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity group-hover/avatar:opacity-100"
                        >
                          <Camera className="h-4 w-4 text-white" />
                        </span>
                      </button>
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -bottom-0.5 -right-0.5 grid h-5.5 w-5.5 place-items-center rounded-full bg-[#007AFF] text-white ring-2 ring-white"
                      >
                        <Camera className="h-2.5 w-2.5" />
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[16px] font-semibold tracking-[-0.015em] text-[#1C1C1E] truncate">
                          {profileName.trim() || 'Rider Profile Photo'}
                        </p>
                        <span className="shrink-0 rounded-full bg-[#007AFF]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#007AFF] tabular-nums">
                          {editorProfileCompletion}% complete
                        </span>
                      </div>

                      {/* Live Identity & Fitment Preview Chips */}
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {profilePhone.trim() && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#F2F2F7] px-2 py-0.5 text-[11px] font-medium text-[#1C1C1E] tabular-nums">
                            <Phone className="h-2.5 w-2.5 text-[#8E8E93]" />
                            {profilePhone.trim()}
                          </span>
                        )}
                        {profileVehicle.trim() && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#F2F2F7] px-2 py-0.5 text-[11px] font-medium text-[#1C1C1E] truncate max-w-full">
                            <Bike className="h-2.5 w-2.5 shrink-0 text-[#007AFF]" />
                            <span className="truncate">{profileVehicle.trim()}</span>
                          </span>
                        )}
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <input
                          ref={avatarFileInputRef}
                          type="file"
                          accept="image/*"
                          aria-label="Choose profile photo"
                          className="sr-only"
                          onChange={handleAvatarFile}
                        />
                        {pendingCropFile && (
                          <AvatarCropModal
                            file={pendingCropFile}
                            onCancel={() => setPendingCropFile(null)}
                            onConfirm={handleCroppedAvatar}
                          />
                        )}
                        <button
                          type="button"
                          aria-label="Upload profile photo"
                          disabled={profileSaving || profileLoading}
                          onClick={() => avatarFileInputRef.current?.click()}
                          className="banner-cta-shine inline-flex h-8.5 items-center gap-1.5 rounded-full bg-[#007AFF] hover:bg-[#0066D6] px-3 text-[12px] font-semibold text-white transition-colors active:scale-95 disabled:opacity-50"
                        >
                          <Camera className="h-3.5 w-3.5" aria-hidden="true" /> Change photo
                        </button>
                        {(profileAvatarUrl || profileAvatarFile) && (
                          <button
                            type="button"
                            aria-label="Remove profile photo"
                            disabled={profileSaving || profileLoading}
                            onClick={() => {
                              setProfileAvatarFile(null);
                              setProfileAvatarUrl(null);
                              setProfileMessage('');
                            }}
                            className="inline-flex h-8.5 items-center gap-1.5 rounded-full bg-[#FF3B30]/10 hover:bg-[#FF3B30]/18 px-3 text-[12px] font-semibold text-[#FF3B30] transition-colors active:scale-95 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Remove photo
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Compact Completeness Bar & Checklist */}
                  <div className="rounded-xl bg-[#F2F2F7]/80 px-3 py-2.5 space-y-2">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/[0.08]">
                      <div
                        className="h-full rounded-full bg-[#007AFF] transition-all duration-300"
                        style={{ width: `${editorProfileCompletion}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[
                        { label: 'Name', done: Boolean(profileName.trim()) },
                        { label: 'Photo', done: Boolean(profileAvatarUrl || profileAvatarFile) },
                        { label: 'Phone', done: Boolean(profilePhone.trim()) },
                        { label: 'Vehicle', done: Boolean(profileVehicle.trim()) },
                      ].map((step) => (
                        <span
                          key={step.label}
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            step.done
                              ? 'bg-[#34C759]/15 text-[#248A3D]'
                              : 'bg-white/80 text-[#6E6E73]'
                          }`}
                        >
                          <CheckCircle2 className={`h-3 w-3 ${step.done ? 'text-[#34C759]' : 'text-[#8E8E93]'}`} />
                          {step.label}
                        </span>
                      ))}
                    </div>
                  </div>

                  <UploadProgressBar state={avatarUploadProgress.state} compact />
                </div>

                {/* Personal Information Card */}
                <div className="bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] rounded-2xl p-4 space-y-3.5">
                  <div className="flex items-center justify-between border-b border-[#E5E5EA] pb-3">
                    <div>
                      <h4 className="text-[15px] font-semibold text-[#1C1C1E]">Personal Details</h4>
                      <p className="text-[12px] text-[#6E6E73]">Used on invoices, order pickup &amp; support</p>
                    </div>
                    <div className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#007AFF] text-white shrink-0">
                      <User className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="profile-name" className="text-[13px] font-medium text-[#636366] block mb-1.5">
                      Your Name
                    </label>
                    <input
                      id="profile-name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={50}
                      autoComplete="name"
                      value={profileName}
                      onChange={(e) => {
                        setProfileName(e.target.value);
                        setProfileMessage('');
                      }}
                      aria-invalid={Boolean(profileFieldErrors.full_name)}
                      aria-describedby={profileFieldErrors.full_name ? 'profile-name-error' : undefined}
                      disabled={profileLoading || profileSaving}
                      className="min-h-11 w-full bg-[#F2F2F7]/85 text-[15px] font-medium text-[#1C1C1E] rounded-xl px-3.5 py-2 outline-none transition-all focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35"
                    />
                    {profileFieldErrors.full_name && (
                      <p id="profile-name-error" role="alert" className="mt-1 text-[12px] font-medium text-[#FF3B30]">
                        {profileFieldErrors.full_name}
                      </p>
                    )}
                  </div>

                  <div>
                    <PhoneNumberField
                      id="profile-phone"
                      label="Phone Number (optional)"
                      value={profilePhone}
                      country={profilePhoneCountry}
                      onChange={(value) => {
                        setProfilePhone(value);
                        setProfileMessage('');
                      }}
                      onCountryChange={setProfilePhoneCountry}
                      onBlur={() => setProfilePhoneTouched(true)}
                      error={profilePhoneError}
                      placeholder="Enter phone number"
                      disabled={profileLoading || profileSaving}
                      compact
                    />
                  </div>

                  <div>
                    <label htmlFor="profile-email" className="text-[13px] font-medium text-[#636366] block mb-1.5">
                      Email
                    </label>
                    <div className="relative">
                      <input
                        id="profile-email"
                        type="email"
                        value={profileEmail}
                        readOnly
                        disabled
                        aria-describedby="profile-email-hint"
                        className="min-h-11 w-full rounded-xl bg-[#E5E5EA]/70 px-3.5 py-2 pr-9 text-[14.5px] font-normal text-[#636366] disabled:cursor-not-allowed"
                      />
                      <LockKeyhole className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E8E93]" aria-hidden="true" />
                    </div>
                    <p id="profile-email-hint" className="mt-1 text-[11.5px] text-[#8E8E93]">
                      Email is linked to your login account and cannot be changed
                    </p>
                  </div>
                </div>

                {/* Vehicle Fitment Card */}
                <section
                  className="bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3.5 rounded-2xl p-4"
                  aria-label="Vehicle fitment"
                >
                  <div className="flex items-start justify-between gap-2.5 border-b border-[#E5E5EA] pb-3">
                    <div className="flex items-center gap-3">
                      <div className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#30B0C7] text-white shrink-0">
                        <Bike className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
                      </div>
                      <div>
                        <p className="text-[15px] font-semibold text-[#1C1C1E]">
                          Vehicle for fitment <span className="font-normal text-[#8E8E93]">(optional)</span>
                        </p>
                        <p className="text-[12px] leading-snug text-[#6E6E73]">
                          Choose vehicle type &amp; brand for compatible covers.
                        </p>
                      </div>
                    </div>
                    {profileVehicle.trim() && (
                      <button
                        type="button"
                        disabled={profileLoading || profileSaving}
                        onClick={() => {
                          setProfileVehicleCompany('');
                          setProfileVehicleModel('');
                          setProfileVehicle('');
                          setProfileMessage('');
                        }}
                        className="shrink-0 h-8 rounded-full bg-black/[0.06] hover:bg-black/[0.1] px-3 text-[12px] font-medium text-[#007AFF] transition-colors"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  {/* Quick Vehicle Category Pills (iOS Segmented Control) */}
                  <div className="ios-segmented-track grid grid-cols-5 gap-1" role="group" aria-label="Quick vehicle category selector">
                    {(['Bike', 'Scooter', 'Toto / E-rickshaw', 'Car', 'Other'] as CheckoutVehicleType[]).map((type) => {
                      const active = profileVehicleType === type;
                      const shortLabel =
                        type === 'Toto / E-rickshaw' ? 'Toto' : type;
                      return (
                        <button
                          key={type}
                          type="button"
                          disabled={profileLoading || profileSaving}
                          onClick={() => {
                            if (profileVehicleType === type) return;
                            setProfileVehicleType(type);
                            setProfileVehicleCompany('');
                            setProfileVehicleModel('');
                            setProfileVehicle('');
                            setProfileMessage('');
                          }}
                          className={`h-8 rounded-[9px] px-1.5 text-[11.5px] font-semibold transition-all ${
                            active
                              ? 'ios-segmented-pill-active text-[#1C1C1E]'
                              : 'text-[#636366] hover:text-[#1C1C1E]'
                          }`}
                        >
                          {shortLabel}
                        </button>
                      );
                    })}
                  </div>

                  <label htmlFor="profile-vehicle-type" className="block text-[13px] font-medium text-[#636366]">
                    {t('checkout.vehicleType')}
                    <select
                      id="profile-vehicle-type"
                      value={profileVehicleType}
                      onChange={(event) => {
                        setProfileVehicleType(event.target.value as CheckoutVehicleType);
                        setProfileVehicleCompany('');
                        setProfileVehicleModel('');
                        setProfileVehicle('');
                        setProfileMessage('');
                      }}
                      disabled={profileLoading || profileSaving}
                      className="mt-1.5 min-h-11 w-full rounded-xl bg-[#F2F2F7]/85 px-3.5 py-2 text-[15px] font-medium text-[#1C1C1E] outline-none focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35"
                    >
                      {(['Bike', 'Scooter', 'Toto / E-rickshaw', 'Car', 'Other'] as CheckoutVehicleType[]).map((type) => (
                        <option key={type} value={type}>
                          {type === 'Bike'
                            ? t('checkout.vehicleBike')
                            : type === 'Scooter'
                              ? t('checkout.vehicleScooter')
                              : type === 'Toto / E-rickshaw'
                                ? t('checkout.vehicleToto')
                                : type === 'Car'
                                  ? t('checkout.vehicleCar')
                                  : t('checkout.vehicleOther')}
                        </option>
                      ))}
                    </select>
                  </label>

                  {profileVehicleCompanies.length > 0 ? (
                    <div className="grid gap-3">
                      <label htmlFor="profile-vehicle-company" className="block min-w-0 text-[13px] font-medium text-[#636366]">
                        {t('checkout.vehicleCompany')}
                        <select
                          id="profile-vehicle-company"
                          value={profileVehicleCompany}
                          onChange={(event) => {
                            setProfileVehicleCompany(event.target.value);
                            setProfileVehicleModel('');
                            setProfileVehicle('');
                            setProfileMessage('');
                          }}
                          disabled={profileLoading || profileSaving}
                          className="mt-1.5 min-h-11 w-full rounded-xl bg-[#F2F2F7]/85 px-3.5 py-2 text-[15px] font-medium text-[#1C1C1E] outline-none focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35"
                        >
                          <option value="">{t('checkout.chooseCompany')}</option>
                          {profileVehicleCompanies.map((company) => (
                            <option key={company} value={company}>
                              {company}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="block min-w-0 text-[13px] font-medium text-[#636366]">
                        <span>
                          {t('checkout.vehicleModel')} <span className="font-normal text-[#8E8E93]">(optional)</span>
                        </span>
                        {!profileVehicleCompany ? (
                          <p className="mt-1.5 rounded-xl border border-dashed border-black/[0.12] bg-[#F2F2F7]/70 px-3.5 py-2.5 text-[12.5px] font-normal text-[#8E8E93]">
                            {t('checkout.chooseCompany')}
                          </p>
                        ) : (
                          <VehicleModelPicker
                            models={profileVehicleModels}
                            selectedModel={profileVehicleModel}
                            onSelect={(model) => {
                              setProfileVehicleModel(model);
                              setProfileVehicle(model ? `${profileVehicleType} · ${profileVehicleCompany} · ${model}` : '');
                              setProfileMessage('');
                            }}
                            selectedLabel={t('checkout.selectedVehicle')}
                            changeLabel={t('checkout.changeModel')}
                            ariaLabel={t('checkout.vehicleModel')}
                            disabled={profileLoading || profileSaving}
                            compact
                          />
                        )}
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label htmlFor="profile-vehicle" className="mb-1.5 block text-[13px] font-medium text-[#636366]">
                        Vehicle Model <span className="font-normal text-[#8E8E93]">(optional)</span>
                      </label>
                      <input
                        id="profile-vehicle"
                        type="text"
                        maxLength={60}
                        value={profileVehicle}
                        onChange={(event) => {
                          setProfileVehicle(event.target.value);
                          setProfileMessage('');
                        }}
                        aria-invalid={Boolean(profileFieldErrors.vehicle_model)}
                        aria-describedby={profileFieldErrors.vehicle_model ? 'profile-vehicle-error' : undefined}
                        disabled={profileLoading || profileSaving}
                        placeholder={t('checkout.exampleVehicle')}
                        className="min-h-11 w-full rounded-xl bg-[#F2F2F7]/85 px-3.5 py-2 text-[15px] font-medium text-[#1C1C1E] outline-none focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35"
                      />
                    </div>
                  )}
                  {profileFieldErrors.vehicle_model && (
                    <p id="profile-vehicle-error" role="alert" className="text-[12px] font-medium text-[#FF3B30]">
                      {profileFieldErrors.vehicle_model}
                    </p>
                  )}
                </section>

                {profileMessage && (
                  <p
                    role="status"
                    className={`rounded-2xl px-4 py-3 text-center text-[13px] font-medium ${
                      profileMessage.toLowerCase().includes('saved') && !profileMessage.toLowerCase().includes('could not')
                        ? 'bg-[#34C759]/12 text-[#248A3D]'
                        : 'bg-[#FF3B30]/10 text-[#D70015]'
                    }`}
                  >
                    {profileMessage}
                  </p>
                )}
                  </>
                )}
              </div>
            </div>

            {/* Conditional Bottom Save Bar — Only visible when user edits profile */}
            <AnimatePresence>
              {!profileLoading && (profileDirty || profileSaving) && (
                <motion.div
                  initial={{ y: 28, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 28, opacity: 0 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                  data-testid="profile-unsaved-bar"
                  className="ios-glass-bar border-t border-black/[0.08] border-b-0 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
                >
                  <div className="mx-auto flex max-w-[540px] flex-wrap sm:flex-nowrap items-center justify-between gap-2">
                    <span className="inline-flex min-w-0 items-center gap-2 text-[13px] font-medium text-[#1C1C1E] truncate">
                      <span className="h-2 w-2 shrink-0 rounded-full bg-[#FF9500]" />
                      <span className="truncate">Unsaved profile changes</span>
                    </span>
                    <div className="flex items-center gap-2 shrink-0 ml-auto">
                      <button
                        type="button"
                        disabled={profileSaving}
                        onClick={requestCloseProfile}
                        className="h-9.5 rounded-full bg-black/[0.06] hover:bg-black/[0.1] px-4 text-[13px] font-semibold text-[#1C1C1E] transition-colors whitespace-nowrap disabled:opacity-50"
                      >
                        Discard
                      </button>
                      <button
                        type="button"
                        aria-label="Save profile changes"
                        disabled={
                          profileSaving ||
                          profileLoading ||
                          !profileDirty ||
                          Object.keys(profileFieldErrors).length > 0
                        }
                        onClick={() => void handleSaveProfile()}
                        className="banner-cta-shine inline-flex h-9.5 items-center justify-center gap-1.5 rounded-full bg-[#007AFF] hover:bg-[#0066D6] px-4 text-[13px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition-colors active:scale-95 whitespace-nowrap disabled:opacity-45"
                      >
                        {profileSaving && <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                        {profileSaving ? 'Saving…' : 'Save changes'}
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
      <ConfirmDialog
        open={confirmProfileClose}
        title="Discard profile changes?"
        message="You have unsaved changes to your profile. Close without saving?"
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        onCancel={() => setConfirmProfileClose(false)}
        onConfirm={closeProfileModal}
      />
      <ConfirmDialog
        open={confirmLogout}
        title={t('account.logoutConfirmTitle')}
        message={t('account.logoutConfirmMessage')}
        confirmLabel={t('account.logoutConfirmYes')}
        cancelLabel={t('account.logoutConfirmNo')}
        onCancel={() => setConfirmLogout(false)}
        onConfirm={() => {
          setConfirmLogout(false);
          onLogout?.();
        }}
      />
    </div>
  );
};
