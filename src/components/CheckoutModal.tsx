import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import confetti from 'canvas-confetti';
import {
  Banknote,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Copy,
  CreditCard,
  LoaderCircle,
  MapPin,
  Minus,
  Pencil,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
  UserRound,
  X,
} from 'lucide-react';
import { VEHICLE_BRANDS, WORKSHOP_INFO } from '../data/products';
import {
  getCheckoutVehicleCompanies,
  getCheckoutVehicleModels,
  type CheckoutVehicleType,
} from '../lib/checkoutVehicleFitment';
import { loadVehicleModels, type VehicleCatalogModel } from '../lib/supabaseVehicleCatalog';
import { CartItem, OrderDetails } from '../types';
import { cancelUnpaidOnlineOrder, createSupabaseOrder } from '../lib/supabaseOrders';
import { openRazorpayCheckout } from '../lib/razorpay';
import { supabase } from '../lib/supabase';
import { validateProfileName } from '../lib/profileValidation';
import { getPhoneCountry, validatePhoneNumber, type CountryCode } from '../utils/phoneValidation';
import { PhoneNumberField } from './PhoneNumberField';
import { VehicleModelPicker } from './VehicleModelPicker';
import { MAX_ORDER_ITEM_QUANTITY } from '../lib/cart';
import { formatInr, useI18n } from '../lib/i18n';
import { loadCustomerCouponOffers, type CustomerCouponOffer } from '../lib/supabaseCoupons';
import {
  applyCouponCodeForCheckout,
  calculateItemsSubtotal,
  getCheckoutPricingSummary,
  type CheckoutCouponState,
} from '../lib/checkoutCoupon';
import { CheckoutCouponValidator } from './CheckoutCouponValidator';
import { CheckoutPageSkeleton } from './AccountPageSkeleton';
import { IosToast } from './IosToast';
import { subscribePullToRefresh } from '../lib/pullToRefresh';

interface CheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  discount: number;
  couponCode: string;
  couponSubtotal?: number;
  couponTotal?: number;
  onCouponChange?: (discount: number, couponCode: string, quote?: { subtotal: number; total: number } | null) => void;
  onClearCart: () => void;
  userId: string;
  onOrderPlaced: (order?: OrderDetails) => void;
  onUpdateQuantity: (cartItemId: string, newQuantity: number) => void;
}
type VehicleType = CheckoutVehicleType;
type ProfileLoad = 'loading' | 'ready' | 'error';
const vehicleTypes: VehicleType[] = ['Bike', 'Scooter', 'Car', 'Toto / E-rickshaw', 'Other'];
const timeSlots = ['10:00 AM – 12:00 PM', '12:00 PM – 2:00 PM', '2:00 PM – 4:00 PM', '4:00 PM – 6:00 PM'];
const indianMoney = formatInr;
const isoDate = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  isOpen,
  onClose,
  items,
  discount,
  couponCode,
  couponSubtotal,
  couponTotal,
  onCouponChange,
  onClearCart,
  userId,
  onOrderPlaced,
  onUpdateQuantity,
}) => {
  const { t, language } = useI18n();
  const locale = language === 'bn' ? 'bn-IN' : 'en-IN';
  const [customerName, setCustomerName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneCountry, setPhoneCountry] = useState<CountryCode>('IN');
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [savedPhone, setSavedPhone] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('Bike');
  const [vehicleCompany, setVehicleCompany] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');
  const [vehicleCatalogModels, setVehicleCatalogModels] = useState<VehicleCatalogModel[]>([]);
  const [catalogReady, setCatalogReady] = useState(false);
  const [hasSavedVehicle, setHasSavedVehicle] = useState(false);
  const [editingPhone, setEditingPhone] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState(false);
  const [profileLoad, setProfileLoad] = useState<ProfileLoad>('loading');
  const [profileError, setProfileError] = useState('');
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [pickupDate, setPickupDate] = useState('');
  const [pickupTime, setPickupTime] = useState('');
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'pay_at_store' | 'pay_online'>('pay_at_store');
  const [pendingOnlineOrder, setPendingOnlineOrder] = useState<OrderDetails | null>(null);
  const [placedOrder, setPlacedOrder] = useState<OrderDetails | null>(null);
  const [copiedOrderId, setCopiedOrderId] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const submitLockRef = useRef(false);
  const [submissionError, setSubmissionError] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [toastMessage, setToastMessage] = useState('');
  const toastTimerRef = useRef<number | null>(null);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<CheckoutCouponState | null>(() => {
    const normalized = couponCode.trim().toUpperCase();
    if (!normalized) return null;
    const baseSubtotal = couponSubtotal ?? calculateItemsSubtotal(items);
    const safeDiscount = Math.max(0, discount);
    return {
      code: normalized,
      discount: safeDiscount,
      subtotal: baseSubtotal,
      total: couponTotal ?? Math.max(0, baseSubtotal - safeDiscount),
    };
  });
  const [couponError, setCouponError] = useState('');
  const [isValidatingCoupon, setIsValidatingCoupon] = useState(false);
  const [couponOffers, setCouponOffers] = useState<CustomerCouponOffer[]>([]);

  const itemsSignature = useMemo(
    () => items.map((item) => `${item.cartItemId}:${item.quantity}:${item.unitPrice}`).join('|'),
    [items],
  );
  const validatedSignatureRef = useRef(itemsSignature);

  const pricing = useMemo(
    () => getCheckoutPricingSummary(items, appliedCoupon),
    [items, appliedCoupon],
  );
  const subtotal = pricing.subtotal;
  const effectiveDiscount = pricing.discount;
  const total = pricing.total;
  const activeCouponCode = pricing.couponCode;
  const visiblePhoneError = phoneTouched ? validatePhoneNumber(phone, phoneCountry).message : phoneError;
  const pickupDates = useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() + index + 1);
    return date;
  }), []);
  const vehicleCompanies = useMemo(
    () => getCheckoutVehicleCompanies(vehicleType, vehicleCatalogModels),
    [vehicleType, vehicleCatalogModels],
  );
  const vehicleModelOptions = useMemo(
    () => getCheckoutVehicleModels(vehicleType, vehicleCompany, vehicleCatalogModels),
    [vehicleType, vehicleCompany, vehicleCatalogModels],
  );
  const selectedFitment = vehicleModelOptions.find((model) => model.name === vehicleModel);
  const vehicleValue = vehicleModel.trim()
    ? `${vehicleType} · ${vehicleCompany ? `${vehicleCompany} · ` : ''}${vehicleModel.trim()}`
    : '';
  const vehicleTypeLabel = (type: VehicleType) =>
    type === 'Bike'
      ? t('checkout.vehicleBike')
      : type === 'Scooter'
        ? t('checkout.vehicleScooter')
        : type === 'Car'
          ? t('checkout.vehicleCar')
          : type === 'Toto / E-rickshaw'
            ? t('checkout.vehicleToto')
            : t('checkout.vehicleOther');

  // The vehicle catalog loads once per open. It must stay in its own effect:
  // loadVehicleModels() returns a fresh array every call, so letting the profile
  // effect both fetch it and depend on it loops forever and pins the modal on
  // the "Loading your secure account details…" state.
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setCatalogReady(false);
    setVehicleCatalogModels([]);
    void loadVehicleModels().then(({ data }) => {
      if (!active) return;
      setVehicleCatalogModels(data);
      setCatalogReady(true);
    });
    return () => { active = false; };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !userId || !catalogReady) return;
    let active = true;
    setProfileLoad('loading');
    setProfileError('');
    setSubmissionError('');
    setToastMessage('');
    setStep(1);
    setPendingOnlineOrder(null);
    setPlacedOrder(null);
    setCopiedOrderId(false);
    setEditingPhone(false);
    setEditingVehicle(false);
    setPhoneError('');
    const loadProfile = async () => {
      if (!supabase) {
        if (active) {
          setProfileError(t('checkout.errorUnavailable'));
          setProfileLoad('error');
        }
        return;
      }
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user || authData.user.id !== userId) {
        if (active) {
          setProfileError(t('checkout.errorSessionChanged'));
          setProfileLoad('error');
        }
        return;
      }
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('id,full_name,phone,vehicle_model')
        .eq('id', authData.user.id)
        .maybeSingle();
      if (!active) return;
      if (error) {
        setProfileError(t('checkout.profileLoadFailed'));
        setProfileLoad('error');
        return;
      }
      const metadata = authData.user.user_metadata || {};
      const savedNumber = String(profile?.phone || '').trim();
      const savedVehicle = String(profile?.vehicle_model || '').trim();
      const matchedType = vehicleTypes.find((type) => savedVehicle.toLowerCase().startsWith(`${type.toLowerCase()} ·`));
      const savedType = matchedType || 'Bike';
      const vehicleDetails = matchedType ? savedVehicle.slice(savedVehicle.indexOf('·') + 1).trim() : savedVehicle;
      const vehicleParts = vehicleDetails.split('·').map((part) => part.trim()).filter(Boolean);
      const savedCompany = vehicleParts.length > 1 ? vehicleParts[0] : '';
      const savedModel = vehicleParts.length > 1 ? vehicleParts.slice(1).join(' · ') : vehicleParts[0] || '';
      const savedCatalogType = savedType === 'Bike' ? 'bike' : savedType === 'Scooter' ? 'scooter' : null;
      const savedCatalogVehicle = savedCatalogType
        ? vehicleCatalogModels.find((model) => model.type === savedCatalogType && model.name.toLowerCase() === savedModel.toLowerCase()) ||
          vehicleCatalogModels.find(
            (model) =>
              model.type === savedCatalogType &&
              (model.name.toLowerCase().endsWith(` ${savedModel.toLowerCase()}`) ||
                model.name.toLowerCase().startsWith(`${savedModel.toLowerCase()} `)),
          )
        : undefined;
      const savedTotoGroup = matchedType === 'Toto / E-rickshaw'
        ? VEHICLE_BRANDS.toto.find(
            (group) => group.brand === savedCompany || group.models.some((model) => savedModel.toLowerCase().endsWith(model.toLowerCase())),
          )
        : undefined;
      const savedTotoModel = savedTotoGroup?.models.find((model) => savedModel.toLowerCase().endsWith(model.toLowerCase()));
      setCustomerName(String(profile?.full_name || metadata.full_name || metadata.name || '').trim());
      setEmail(authData.user.email || '');
      setPhone(savedNumber);
      setSavedPhone(savedNumber);
      setPhoneCountry(getPhoneCountry(savedNumber));
      setPhoneTouched(false);
      setVehicleType(savedType);
      setVehicleCompany(savedCatalogVehicle?.brand || savedTotoGroup?.brand || savedCompany);
      setVehicleModel(savedCatalogVehicle?.name || savedTotoModel || savedModel);
      setHasSavedVehicle(Boolean(savedVehicle));
      setEditingPhone(!savedNumber);
      setEditingVehicle(!savedVehicle);
      setProfileLoad('ready');
    };
    void loadProfile();
    return () => { active = false; };
  }, [isOpen, t, userId, catalogReady, vehicleCatalogModels]);

  useEffect(() => () => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const normalized = couponCode.trim().toUpperCase();
    const baseSubtotal = couponSubtotal ?? calculateItemsSubtotal(items);
    const safeDiscount = Math.max(0, discount);
    setAppliedCoupon(
      normalized
        ? {
            code: normalized,
            discount: safeDiscount,
            subtotal: baseSubtotal,
            total: couponTotal ?? Math.max(0, baseSubtotal - safeDiscount),
          }
        : null,
    );
    setCouponInput('');
    setCouponError('');
    setIsValidatingCoupon(false);
    validatedSignatureRef.current = itemsSignature;
    // Seed coupon state only when the checkout modal opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !userId || items.length === 0) return;
    let active = true;
    const fetchOffers = () =>
      loadCustomerCouponOffers().then(({ data }) => {
        if (!active) return;
        setCouponOffers(data);
      });
    void fetchOffers();
    const unsubscribePtr = subscribePullToRefresh(fetchOffers);
    return () => {
      active = false;
      unsubscribePtr();
    };
  }, [isOpen, items.length, userId]);

  useEffect(() => {
    if (!isOpen || !appliedCoupon || !userId || items.length === 0) return;
    if (itemsSignature === validatedSignatureRef.current) return;
    let active = true;
    setIsValidatingCoupon(true);
    setPendingOnlineOrder(null);
    void applyCouponCodeForCheckout(appliedCoupon.code, items, userId, {
      emptyCode: t('cart.emptyCouponCode'),
      invalidCoupon: t('cart.invalidCoupon'),
      unavailable: t('cart.couponUnavailable'),
    }).then((result) => {
      if (!active) return;
      validatedSignatureRef.current = itemsSignature;
      setIsValidatingCoupon(false);
      if (result.ok) {
        setAppliedCoupon(result.applied);
        setCouponError('');
        onCouponChange?.(result.applied.discount, result.applied.code, {
          subtotal: result.applied.subtotal,
          total: result.applied.total,
        });
      } else {
        setAppliedCoupon(null);
        setCouponError(result.error);
        onCouponChange?.(0, '', null);
      }
    });
    return () => { active = false; };
  }, [appliedCoupon, isOpen, items, itemsSignature, onCouponChange, t, userId]);

  if (!isOpen) return null;

  const handleApplyCheckoutCoupon = async (overrideCode?: string) => {
    if (isValidatingCoupon) return;
    setCouponError('');
    setIsValidatingCoupon(true);
    setPendingOnlineOrder(null);
    const result = await applyCouponCodeForCheckout(
      overrideCode ?? couponInput,
      items,
      userId,
      {
        emptyCode: t('cart.emptyCouponCode'),
        invalidCoupon: t('cart.invalidCoupon'),
        unavailable: t('cart.couponUnavailable'),
      },
    );
    setIsValidatingCoupon(false);
    if (!result.ok) {
      setCouponError(result.error);
      return;
    }
    validatedSignatureRef.current = itemsSignature;
    setAppliedCoupon(result.applied);
    setCouponInput('');
    setCouponError('');
    onCouponChange?.(result.applied.discount, result.applied.code, {
      subtotal: result.applied.subtotal,
      total: result.applied.total,
    });
  };

  const handleRemoveCheckoutCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput('');
    setCouponError('');
    setPendingOnlineOrder(null);
    onCouponChange?.(0, '', null);
  };

  const showToast = (message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage('');
      toastTimerRef.current = null;
    }, 3500);
  };

  const saveCustomerPreferences = async (verifiedUserId: string) => {
    if (!supabase) throw new Error(t('checkout.errorUnavailable'));
    const patch: { phone?: string; vehicle_model?: string } = {};
    if (phone.trim() !== savedPhone || phoneCountry !== getPhoneCountry(savedPhone)) {
      patch.phone = validatePhoneNumber(phone, phoneCountry).e164 || phone.trim();
    }
    const nextVehicle = vehicleValue;
    if (editingVehicle && nextVehicle) patch.vehicle_model = nextVehicle;
    if (!Object.keys(patch).length) return;
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user || authData.user.id !== verifiedUserId) throw new Error(t('checkout.errorSessionChanged'));
    const { data: existing, error: readError } = await supabase.from('profiles').select('id').eq('id', verifiedUserId).maybeSingle();
    if (readError) throw new Error(t('checkout.errorProfileCheck'));
    const result = existing
      ? await supabase.from('profiles').update(patch).eq('id', verifiedUserId)
      : await supabase.from('profiles').upsert({ id: verifiedUserId, ...patch }, { onConflict: 'id' });
    if (result.error) throw new Error(t('checkout.errorPreferences'));
    if (patch.phone) setSavedPhone(patch.phone);
    if (patch.vehicle_model) setHasSavedVehicle(true);
  };

  const handlePlaceOrder = async () => {
    if (submitLockRef.current || isProcessing) return;
    setSubmissionError('');
    if (profileLoad !== 'ready') {
      setSubmissionError(t('checkout.errorAccountLoading'));
      return;
    }
    if (validateProfileName(customerName)) {
      setSubmissionError(t('checkout.errorName'));
      return;
    }
    const phoneResult = validatePhoneNumber(phone, phoneCountry);
    setPhoneTouched(true);
    if (!phoneResult.valid) {
      setPhoneError(t('checkout.errorPhone'));
      setStep(1);
      return;
    }
    if (!pickupDate || !pickupTime) {
      setSubmissionError('');
      showToast(t('checkout.errorPickup'));
      setStep(1);
      return;
    }
    submitLockRef.current = true;
    setPhoneError('');
    setIsProcessing(true);
    let savedOrder: OrderDetails | null = pendingOnlineOrder;
    try {
      const { data: authData, error: authError } = await supabase!.auth.getUser();
      if (authError || !authData.user || authData.user.id !== userId) throw new Error(t('checkout.errorSessionChanged'));
      await saveCustomerPreferences(authData.user.id);
      const pickupLabel = `${new Date(`${pickupDate}T00:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })}, ${pickupTime}`;
      const pickupNote = [`Pickup requested: ${pickupLabel}`, note.trim()].filter(Boolean).join(' · ');
      const order: OrderDetails = {
        orderId: '',
        items: [...items],
        subtotal,
        discount: effectiveDiscount,
        total,
        customerName: customerName.trim(),
        phone: phoneResult.e164!,
        vehicleType,
        vehicleCompany: vehicleCompany.trim(),
        vehicleModel: vehicleValue,
        note: pickupNote,
        paymentMethod,
        paymentStatus: 'pending',
        fulfillmentMethod: 'STORE_PICKUP',
        pickupStore: WORKSHOP_INFO.name,
        status: 'NEW',
        createdAt: new Date().toISOString(),
      };
      if (!savedOrder) {
        const persisted = await createSupabaseOrder(order, userId, activeCouponCode);
        if (persisted.error || !persisted.order) {
          throw new Error(persisted.error?.message || 'Unable to save your order. Please try again.');
        }
        savedOrder = persisted.order;
        if (paymentMethod === 'pay_online') setPendingOnlineOrder(savedOrder);
      }
      if (paymentMethod === 'pay_online') {
        await openRazorpayCheckout(savedOrder.orderId);
        savedOrder = { ...savedOrder, paymentStatus: 'paid' };
        setPendingOnlineOrder(null);
      }
      setPlacedOrder(savedOrder);
      setStep(3);
      onClearCart();
      onCouponChange?.(0, '', null);
      onOrderPlaced(savedOrder);
      confetti({
        particleCount: 70,
        spread: 58,
        origin: { y: 0.65 },
        colors: ['#007AFF', '#34C759', '#FF9500', '#5856D6'],
      });
    } catch (error) {
      if (paymentMethod === 'pay_online' && savedOrder?.orderId && savedOrder.paymentStatus !== 'paid') {
        await cancelUnpaidOnlineOrder(savedOrder.orderId).catch(() => undefined);
        setPendingOnlineOrder(null);
      }
      setSubmissionError(error instanceof Error ? error.message : 'Unable to save your order. Please try again.');
    } finally {
      submitLockRef.current = false;
      setIsProcessing(false);
    }
  };

  const continueToPayment = () => {
    setSubmissionError('');
    const phoneResult = validatePhoneNumber(phone, phoneCountry);
    setPhoneTouched(true);
    if (!customerName.trim() || !email) {
      setSubmissionError(t('checkout.errorMissingNameEmail'));
      return;
    }
    if (!phoneResult.valid) {
      setPhoneError(t('checkout.errorPhone'));
      return;
    }
    if (!pickupDate || !pickupTime) {
      showToast(t('checkout.errorPickupFirst'));
      return;
    }
    setPhoneError('');
    setStep(2);
  };

  const handleCopyPlacedOrderId = async () => {
    if (!placedOrder?.orderId) return;
    try {
      await navigator.clipboard.writeText(placedOrder.orderId);
      setCopiedOrderId(true);
      window.setTimeout(() => setCopiedOrderId(false), 1800);
    } catch {
      // Clipboard access can be blocked; order ID remains visible.
    }
  };

  const renderSummary = () => (
    <section
      className="min-w-0 max-w-full rounded-2xl bg-white p-3.5 sm:p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
      aria-label={t('checkout.orderSummary')}
    >
      <div className="mb-3 flex items-center justify-between gap-2 border-b border-[#E5E5EA] pb-2.5">
        <h3 className="flex min-w-0 items-center gap-2.5 text-[14px] font-semibold tracking-tight text-[#1C1C1E]">
          <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#007AFF]">
            <ShoppingBag className="h-[18px] w-[18px] stroke-[2]" />
          </span>
          <span className="truncate">{t('checkout.orderSummary')}</span>
        </h3>
        <span className="shrink-0 whitespace-nowrap text-[11.5px] font-medium text-[#6E6E73] tabular-nums">
          {items.length} {items.length === 1 ? 'item' : 'items'}
        </span>
      </div>

      <div className="max-h-56 space-y-2 overflow-y-auto overflow-x-hidden pr-0.5 no-scrollbar">
        {items.map((item) => (
          <div
            key={item.cartItemId}
            className="flex min-w-0 items-start gap-2.5 rounded-xl bg-[#F2F2F7] p-2 sm:items-center"
          >
            <img
              src={item.selectedColor?.images?.[0] ?? item.product.image}
              alt=""
              className="h-11 w-11 shrink-0 rounded-lg bg-white object-cover ring-1 ring-black/[0.06] sm:h-12 sm:w-12"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 flex-1 break-words text-xs font-semibold leading-snug text-[#1C1C1E] sm:truncate">
                  {item.product.title}
                </p>
                <b className="shrink-0 whitespace-nowrap text-xs font-bold text-[#1C1C1E] tabular-nums">
                  {indianMoney(item.unitPrice * item.quantity)}
                </b>
              </div>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 truncate text-[10.5px] font-medium text-[#6E6E73]">
                  {item.selectedColor?.name || 'Standard'}
                </span>
                <div
                  role="group"
                  aria-label={t('cart.quantityFor', { title: item.product.title })}
                  className="flex shrink-0 items-center rounded-lg bg-white p-0.5 ring-1 ring-black/[0.06] shadow-2xs"
                >
                  <button
                    type="button"
                    onClick={() => onUpdateQuantity(item.cartItemId, item.quantity - 1)}
                    disabled={item.quantity <= 1}
                    aria-label={t('cart.decreaseQuantity', { title: item.product.title })}
                    className="grid h-8 w-8 place-items-center rounded-md text-[#1C1C1E] transition-colors hover:bg-[#007AFF]/10 hover:text-[#007AFF] disabled:opacity-40"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-6 text-center text-xs font-extrabold text-[#1C1C1E] tabular-nums">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateQuantity(item.cartItemId, item.quantity + 1)}
                    disabled={!item.product.inStock || item.quantity >= MAX_ORDER_ITEM_QUANTITY}
                    aria-label={
                      item.quantity >= MAX_ORDER_ITEM_QUANTITY
                        ? t('cart.maxQuantity', { title: item.product.title })
                        : t('cart.increaseQuantity', { title: item.product.title })
                    }
                    className="grid h-8 w-8 place-items-center rounded-md text-[#1C1C1E] transition-colors hover:bg-[#007AFF]/10 hover:text-[#007AFF] disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <CheckoutCouponValidator
        couponInput={couponInput}
        onCouponInputChange={(value) => {
          setCouponInput(value);
          if (couponError) setCouponError('');
        }}
        appliedCoupon={appliedCoupon}
        errorMessage={couponError}
        isValidating={isValidatingCoupon}
        eligibleOffers={couponOffers}
        onApply={(code) => void handleApplyCheckoutCoupon(code)}
        onRemove={handleRemoveCheckoutCoupon}
      />

      <div className="mt-4 space-y-2 border-t border-dashed border-[#E5E5EA] pt-3.5 text-xs">
        <div className="flex justify-between gap-2 text-[#6E6E73]">
          <span>{t('cart.subtotal')}</span>
          <span className="font-semibold text-[#1C1C1E] tabular-nums">{indianMoney(subtotal)}</span>
        </div>
        {effectiveDiscount > 0 && (
          <div className="flex justify-between gap-2 font-semibold text-[#248A3D]">
            <span className="min-w-0 truncate">
              {t('checkout.discount')}
              {activeCouponCode ? ` · ${activeCouponCode}` : ''}
            </span>
            <span className="shrink-0 tabular-nums">−{indianMoney(effectiveDiscount)}</span>
          </div>
        )}
        <div className="flex justify-between gap-2 text-[#6E6E73]">
          <span>{t('cart.storePickup')}</span>
          <span className="font-bold text-[#248A3D]">{t('cart.free')}</span>
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-[#E5E5EA] pt-2.5 text-sm font-bold text-[#1C1C1E]">
          <span>{t('checkout.totalPayable')}</span>
          <span className="shrink-0 whitespace-nowrap text-base font-extrabold text-[#007AFF] tabular-nums" data-testid="checkout-summary-total">
            {indianMoney(total)}
          </span>
        </div>
      </div>
    </section>
  );

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[70] flex items-end justify-center overflow-x-hidden bg-black/50 p-0 backdrop-blur-[3px] sm:items-center sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label={t('checkout.title')}
      >
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 14 }}
          transition={{ duration: 0.2 }}
          className="ios-glass-canvas relative flex h-full sm:h-auto max-h-dvh sm:max-h-[92vh] w-full max-w-full flex-col overflow-hidden rounded-none text-[#1C1C1E] shadow-2xl sm:max-w-[960px] sm:rounded-[28px] sm:border sm:border-black/[0.08]"
        >
          {/* Apple iOS Classic Glass Header & Step Progress */}
          <header className="ios-glass-bar relative isolate shrink-0 overflow-hidden pt-[env(safe-area-inset-top)]">
            <div className="relative z-10 flex min-w-0 items-center justify-between gap-2.5 px-4 py-2.5 sm:px-5">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <div className="ios-icon-tile h-9 w-9 rounded-[9px] bg-[#007AFF]">
                  <Store className="h-[18px] w-[18px] stroke-[2]" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-[#007AFF]">Rofik Godi Centre</p>
                  <h2 className="truncate text-[16px] font-bold tracking-tight text-[#1C1C1E]">
                    {step === 3 ? t('checkout.placedTitle') : t('checkout.title')}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={t('common.close')}
                className="ios-glass-pill flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#1C1C1E] transition-colors hover:bg-white/95 active:scale-95"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {step < 3 && (
              <div className="relative z-10 flex min-w-0 items-center gap-2.5 border-t border-black/[0.06] px-4 py-2 sm:px-5">
                <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-black/[0.08]">
                  <i
                    className={`block h-full rounded-full bg-[#007AFF] transition-all duration-300 ${
                      step === 1 ? 'w-1/2' : 'w-full'
                    }`}
                  />
                </span>
                <span className="shrink-0 whitespace-nowrap text-[10.5px] font-bold text-[#636366] tabular-nums">
                  {step === 1 ? t('checkout.progressPickup') : t('checkout.progressPayment')} · {step}/2
                </span>
              </div>
            )}
          </header>

          {/* Scrollable Body */}
          <main className="no-scrollbar ios-glass-canvas relative -mt-px min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain">
            <div className="relative z-10 px-3.5 py-3 sm:px-5 sm:py-4">
            {profileLoad === 'loading' && step < 3 && (
              <CheckoutPageSkeleton label={t('checkout.loading')} />
            )}

            {profileError && step < 3 && (
              <div
                role="alert"
                className="rounded-xl border border-amber-200 bg-amber-50/95 p-3.5 text-xs font-medium leading-relaxed text-amber-900 shadow-2xs"
              >
                {profileError}
                <button type="button" onClick={onClose} className="ml-2 font-black underline">
                  {t('checkout.closeRetry')}
                </button>
              </div>
            )}

            {step === 1 && profileLoad === 'ready' && (
              <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.95fr)] lg:items-start">
                <div className="min-w-0 space-y-3">
                  {/* 1. Customer Details Card */}
                  <section className="min-w-0 max-w-full rounded-2xl bg-white p-3.5 sm:p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex min-w-0 items-center gap-2.5 text-[14px] font-semibold tracking-tight text-[#1C1C1E]">
                        <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#007AFF]">
                          <UserRound className="h-[18px] w-[18px] stroke-[2]" />
                        </span>
                        <span className="truncate">{t('checkout.details')}</span>
                      </h3>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#34C759]/12 px-2 py-0.5 text-[10.5px] font-semibold text-[#248A3D]">
                        <ShieldCheck className="h-3 w-3" />
                        {t('checkout.account')}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div className="min-w-0 rounded-xl bg-[#F2F2F7] px-3 py-2.5">
                        <p className="text-[10.5px] font-medium text-[#6E6E73]">{t('checkout.name')}</p>
                        <p className="mt-0.5 break-words text-sm font-semibold text-[#1C1C1E] sm:text-xs">
                          {customerName || t('checkout.nameMissing')}
                        </p>
                      </div>
                      <div className="min-w-0 rounded-xl bg-[#F2F2F7] px-3 py-2.5">
                        <p className="text-[10.5px] font-medium text-[#6E6E73]">{t('checkout.email')}</p>
                        <p className="mt-0.5 break-all text-sm font-medium text-[#1C1C1E] sm:text-xs">{email}</p>
                      </div>
                    </div>

                    <div className="mt-2.5 min-w-0 rounded-xl bg-[#F2F2F7] p-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-[10.5px] font-medium text-[#6E6E73]">{t('checkout.mobile')}</p>
                          <p className="mt-0.5 break-words text-sm font-semibold text-[#1C1C1E] tabular-nums sm:text-xs">
                            {phone && !editingPhone ? phone : t('checkout.addMobile')}
                          </p>
                          {savedPhone && !editingPhone && (
                            <p className="mt-0.5 text-[11px] text-[#636366]">{t('checkout.changeNumber')}</p>
                          )}
                        </div>
                        {savedPhone && !editingPhone && (
                          <button
                            type="button"
                            onClick={() => setEditingPhone(true)}
                            className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-xl border border-black/[0.08] bg-white px-2.5 py-1 text-xs font-semibold text-[#007AFF] hover:bg-[#007AFF]/[0.06]"
                          >
                            <Pencil className="h-3 w-3" /> Edit
                          </button>
                        )}
                      </div>
                      {editingPhone && (
                        <div className="mt-2.5 min-w-0">
                          <PhoneNumberField
                            id="checkout-phone"
                            label={t('checkout.mobile')}
                            value={phone}
                            country={phoneCountry}
                            onChange={(value) => {
                              setPhone(value);
                              setPhoneError('');
                              setPhoneTouched(false);
                            }}
                            onCountryChange={(country) => {
                              setPhoneCountry(country);
                              setPhoneError('');
                              setPhoneTouched(false);
                            }}
                            onBlur={() => {
                              setPhoneTouched(true);
                              setPhoneError(validatePhoneNumber(phone, phoneCountry).message || '');
                            }}
                            error={visiblePhoneError}
                            placeholder={t('checkout.mobile')}
                            className="border-[#E5E5EA] bg-white"
                          />
                        </div>
                      )}
                    </div>
                  </section>

                  {/* 2. Vehicle Fitment Card with Quick Category Pills */}
                  <section className="min-w-0 max-w-full rounded-2xl bg-white p-3.5 sm:p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#5856D6]">
                          <Truck className="h-[18px] w-[18px] stroke-[2]" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-[14px] font-semibold tracking-tight text-[#1C1C1E]">{t('checkout.vehicle')}</h3>
                          <p className="mt-0.5 break-words text-[11px] font-normal text-[#6E6E73]">
                            {t('checkout.vehicleCompany')} → {t('checkout.vehicleModel')}
                          </p>
                        </div>
                      </div>
                      {hasSavedVehicle && !editingVehicle && (
                        <button
                          type="button"
                          onClick={() => setEditingVehicle(true)}
                          className="min-h-9 shrink-0 rounded-xl bg-[#007AFF]/10 px-2.5 text-xs font-semibold text-[#007AFF] transition-colors hover:bg-[#007AFF]/15"
                        >
                          {t('checkout.changeModel')}
                        </button>
                      )}
                    </div>

                    {!editingVehicle && hasSavedVehicle ? (
                      <div className="mt-3 flex min-w-0 items-center gap-3 rounded-xl bg-[#F2F2F7] p-2.5 sm:p-3">
                        {selectedFitment?.image ? (
                          <div className="h-14 w-20 shrink-0 overflow-hidden rounded-lg bg-white ring-1 ring-black/[0.06] sm:h-16 sm:w-24">
                            <img src={selectedFitment.image} alt={selectedFitment.name} className="h-full w-full object-contain p-1 sm:scale-110 sm:p-0" />
                          </div>
                        ) : (
                          <div className="ios-icon-tile h-11 w-11 rounded-[10px] bg-[#5856D6]">
                            <Truck className="h-5 w-5 stroke-[2]" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-[10.5px] font-medium text-[#6E6E73]">{t('checkout.savedVehicle')}</p>
                          <p className="mt-0.5 truncate text-[11px] font-medium text-[#636366]">
                            {vehicleCompany || vehicleType}
                          </p>
                          <p className="mt-0.5 break-words text-xs font-bold text-[#1C1C1E] sm:text-sm">
                            {vehicleModel || t('checkout.exampleVehicle')}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-3 min-w-0 space-y-3">
                        {/* Quick Vehicle Category Pills */}
                        <div className="flex flex-wrap gap-1.5 sm:grid sm:grid-cols-5" role="group" aria-label="Quick vehicle category">
                          {vehicleTypes.map((type) => {
                            const active = vehicleType === type;
                            const shortName = type === 'Toto / E-rickshaw' ? 'Toto' : vehicleTypeLabel(type);
                            return (
                              <button
                                key={type}
                                type="button"
                                onClick={() => {
                                  if (vehicleType === type) return;
                                  setVehicleType(type);
                                  setVehicleCompany('');
                                  setVehicleModel('');
                                }}
                                className={`min-h-9.5 min-w-[calc(33%-4px)] flex-1 rounded-xl border px-2 py-1 text-xs font-semibold transition-all whitespace-nowrap truncate sm:min-w-0 sm:text-[11px] ${
                                  active
                                    ? 'border-[#007AFF] bg-[#007AFF] text-white shadow-2xs'
                                    : 'border-transparent bg-[#F2F2F7] text-[#1C1C1E] hover:bg-[#E5E5EA]/70'
                                }`}
                              >
                                {shortName}
                              </button>
                            );
                          })}
                        </div>

                        <label className="block min-w-0 text-[11.5px] font-semibold text-[#636366]">
                          {t('checkout.vehicleType')}
                          <select
                            value={vehicleType}
                            onChange={(event) => {
                              setVehicleType(event.target.value as VehicleType);
                              setVehicleCompany('');
                              setVehicleModel('');
                            }}
                            className="mt-1 min-h-10.5 w-full rounded-xl border border-[#E5E5EA] bg-[#F2F2F7] px-3 text-base font-semibold text-[#1C1C1E] outline-none transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/20 sm:text-sm"
                          >
                            {vehicleTypes.map((type) => (
                              <option key={type} value={type}>
                                {vehicleTypeLabel(type)}
                              </option>
                            ))}
                          </select>
                        </label>

                        {vehicleCompanies.length > 0 ? (
                          <div className="grid grid-cols-1 gap-2.5">
                            <label className="block min-w-0 text-[11.5px] font-semibold text-[#636366]">
                              {t('checkout.vehicleCompany')}
                              <select
                                value={vehicleCompany}
                                onChange={(event) => {
                                  setVehicleCompany(event.target.value);
                                  setVehicleModel('');
                                }}
                                className="mt-1 min-h-10.5 w-full rounded-xl border border-[#E5E5EA] bg-[#F2F2F7] px-3 text-base font-semibold text-[#1C1C1E] outline-none transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/20 sm:text-sm"
                              >
                                <option value="">{t('checkout.chooseCompany')}</option>
                                {vehicleCompanies.map((company) => (
                                  <option key={company} value={company}>
                                    {company}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <div className="block min-w-0 text-[11.5px] font-semibold text-[#6E6E73]">
                              <span>{t('checkout.vehicleModel')}</span>
                              {!vehicleCompany ? (
                                <p className="mt-1 rounded-xl border border-dashed border-[#C7C7CC] bg-[#F2F2F7] px-3 py-3 text-xs font-medium text-[#8E8E93]">
                                  {t('checkout.chooseCompany')}
                                </p>
                              ) : (
                                <VehicleModelPicker
                                  models={vehicleModelOptions}
                                  selectedModel={vehicleModel}
                                  onSelect={setVehicleModel}
                                  selectedLabel={t('checkout.selectedVehicle')}
                                  changeLabel={t('checkout.changeModel')}
                                  ariaLabel={t('checkout.vehicleModel')}
                                />
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            <label className="block min-w-0 text-[11.5px] font-semibold text-[#6E6E73]">
                              {t('checkout.vehicleCompany')}
                              <input
                                value={vehicleCompany}
                                onChange={(event) => setVehicleCompany(event.target.value)}
                                maxLength={40}
                                placeholder={t('checkout.exampleCompany')}
                                className="mt-1 min-h-10.5 w-full rounded-xl border border-[#E5E5EA] bg-[#F2F2F7] px-3 text-base font-semibold text-[#1C1C1E] outline-none transition placeholder:font-normal placeholder:text-[#8E8E93] focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/20 sm:text-sm"
                              />
                            </label>
                            <label className="block min-w-0 text-[11.5px] font-semibold text-[#636366]">
                              {t('checkout.vehicleModel')}
                              <input
                                value={vehicleModel}
                                onChange={(event) => setVehicleModel(event.target.value)}
                                maxLength={60}
                                placeholder={t('checkout.exampleModel')}
                                className="mt-1 min-h-10.5 w-full rounded-xl border border-[#E5E5EA] bg-[#F2F2F7] px-3 text-base font-semibold text-[#1C1C1E] outline-none transition placeholder:font-normal placeholder:text-[#8E8E93] focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/20 sm:text-sm"
                              />
                            </label>
                          </div>
                        )}
                        {hasSavedVehicle && (
                          <button
                            type="button"
                            onClick={() => setEditingVehicle(false)}
                            className="min-h-9 text-xs font-semibold text-[#007AFF] underline underline-offset-4 hover:opacity-75"
                          >
                            {t('checkout.keepVehicle')}
                          </button>
                        )}
                      </div>
                    )}
                  </section>

                  {/* 3. Pickup Date & Time Slots Card */}
                  <section className="min-w-0 max-w-full overflow-hidden rounded-2xl bg-white p-3.5 sm:p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#FF9500]">
                        <CalendarDays className="h-[18px] w-[18px] stroke-[2]" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-[14px] font-semibold tracking-tight text-[#1C1C1E]">{t('checkout.chooseTime')}</h3>
                        <p className="mt-0.5 text-[11px] text-[#6E6E73]">{t('checkout.slotHint')}</p>
                      </div>
                    </div>

                    <div className="no-scrollbar mt-3 flex w-full max-w-full snap-x snap-mandatory gap-1.5 overflow-x-auto pb-1">
                      {pickupDates.map((date) => {
                        const value = isoDate(date);
                        const selected = pickupDate === value;
                        return (
                          <button
                            key={value}
                            type="button"
                            onClick={() => setPickupDate(value)}
                            aria-pressed={selected}
                            className={`min-h-12 w-[72px] shrink-0 snap-start rounded-xl border px-2.5 py-1.5 text-left transition-all sm:w-auto sm:min-w-[78px] ${
                              selected
                                ? 'border-[#007AFF] bg-[#007AFF]/10 text-[#007AFF] shadow-2xs ring-1 ring-[#007AFF]/20'
                                : 'border-[#E5E5EA] bg-[#F2F2F7]/70 text-[#636366] hover:border-[#007AFF]/30 hover:bg-white'
                            }`}
                          >
                            <span className="block text-[9.5px] font-bold uppercase opacity-75">
                              {date.toLocaleDateString(locale, { weekday: 'short' })}
                            </span>
                            <span className="mt-0.5 block text-xs font-bold tabular-nums">
                              {date.getDate()} {date.toLocaleDateString(locale, { month: 'short' })}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {timeSlots.map((slot) => {
                        const selected = pickupTime === slot;
                        return (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => setPickupTime(slot)}
                            aria-pressed={selected}
                            className={`flex min-h-10 min-w-0 items-center gap-2 rounded-xl border px-3 text-left text-xs font-semibold transition-all tabular-nums ${
                              selected
                                ? 'border-[#007AFF] bg-[#007AFF]/10 text-[#007AFF] shadow-2xs'
                                : 'border-[#E5E5EA] bg-[#F2F2F7]/70 text-[#1C1C1E] hover:border-[#007AFF]/30 hover:bg-white'
                            }`}
                          >
                            <Clock3 className="h-3.5 w-3.5 shrink-0" />
                            <span className="min-w-0 truncate">{slot}</span>
                            {selected && <Check className="ml-auto h-3.5 w-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* 4. Workshop Pickup Location Card */}
                  <section className="flex min-w-0 max-w-full items-start gap-3 rounded-2xl bg-white p-3.5 sm:p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                    <div className="ios-icon-tile h-9 w-9 rounded-[9px] bg-[#FF3B30]">
                      <MapPin className="h-[18px] w-[18px] stroke-[2]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="break-words text-[13px] font-semibold text-[#1C1C1E]">
                          {t('checkout.pickupAt', { store: WORKSHOP_INFO.name })}
                        </h3>
                        <span className="rounded-lg bg-[#34C759]/12 px-2 py-0.5 text-[10.5px] font-semibold text-[#248A3D]">
                          {t('checkout.freePickup')}
                        </span>
                      </div>
                      <p className="mt-1 break-words text-[12px] leading-relaxed text-[#636366]">{WORKSHOP_INFO.address}</p>
                      <p className="mt-0.5 break-words text-[11px] font-medium text-[#6E6E73]">{WORKSHOP_INFO.workingHours}</p>
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${WORKSHOP_INFO.name}, ${WORKSHOP_INFO.address}`)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-flex min-h-9 items-center gap-1 rounded-xl bg-[#007AFF]/10 px-3 py-1.5 text-xs font-semibold text-[#007AFF] transition-colors hover:bg-[#007AFF]/15"
                      >
                        {t('checkout.openMaps')}
                      </a>
                    </div>
                  </section>

                  {/* 5. Optional Pickup Note */}
                  <label className="block min-w-0 max-w-full rounded-2xl bg-white p-3.5 sm:p-4 text-xs font-semibold text-[#1C1C1E] ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                    {t('checkout.note')} <span className="font-normal text-[#8E8E93]">{t('checkout.optional')}</span>
                    <textarea
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                      maxLength={240}
                      rows={2}
                      placeholder={t('checkout.noteHint')}
                      className="mt-1.5 w-full resize-none rounded-xl border border-[#E5E5EA] bg-[#F2F2F7] p-2.5 text-base font-medium text-[#1C1C1E] outline-none transition-colors focus:border-[#007AFF] focus:bg-white sm:text-sm"
                    />
                  </label>
                </div>

                {/* Right Sticky Summary Column on Desktop */}
                <div className="min-w-0 lg:sticky lg:top-0">{renderSummary()}</div>
              </div>
            )}

            {step === 2 && (
              <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.95fr)] lg:items-start">
                <div className="min-w-0 space-y-3">
                  {/* Payment Method Cards */}
                  <section className="min-w-0 max-w-full rounded-2xl bg-white p-3.5 sm:p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                    <h3 className="mb-3 flex items-center gap-2.5 text-[14px] font-semibold tracking-tight text-[#1C1C1E]">
                      <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#007AFF]">
                        <CreditCard className="h-[18px] w-[18px] stroke-[2]" />
                      </span>
                      <span className="truncate">{t('checkout.paymentMethod')}</span>
                    </h3>

                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPendingOnlineOrder(null);
                          setPaymentMethod('pay_at_store');
                        }}
                        aria-pressed={paymentMethod === 'pay_at_store'}
                        className={`flex min-h-[60px] w-full min-w-0 items-center gap-3 rounded-xl border p-3 text-left transition-all ${
                          paymentMethod === 'pay_at_store'
                            ? 'border-[#007AFF] bg-[#007AFF]/[0.06] shadow-2xs ring-1 ring-[#007AFF]/20'
                            : 'border-[#E5E5EA] bg-[#F2F2F7]/60 hover:border-[#007AFF]/30 hover:bg-white'
                        }`}
                      >
                        <span className="ios-icon-tile h-9 w-9 rounded-[9px] bg-[#34C759]">
                          <Banknote className="h-[18px] w-[18px] stroke-[2]" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <b className="block break-words text-[13px] font-semibold text-[#1C1C1E]">{t('checkout.payAtWorkshop')}</b>
                          <small className="mt-0.5 block break-words text-[11px] font-normal text-[#636366]">
                            {t('checkout.cashOrUpi')}
                          </small>
                        </span>
                        {paymentMethod === 'pay_at_store' && <CheckCircle2 className="h-5 w-5 shrink-0 text-[#007AFF]" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setPendingOnlineOrder(null);
                          setPaymentMethod('pay_online');
                        }}
                        aria-pressed={paymentMethod === 'pay_online'}
                        className={`flex min-h-[60px] w-full min-w-0 items-center gap-3 rounded-xl border p-3 text-left transition-all ${
                          paymentMethod === 'pay_online'
                            ? 'border-[#007AFF] bg-[#007AFF]/[0.06] shadow-2xs ring-1 ring-[#007AFF]/20'
                            : 'border-[#E5E5EA] bg-[#F2F2F7]/60 hover:border-[#007AFF]/30 hover:bg-white'
                        }`}
                      >
                        <span className="ios-icon-tile h-9 w-9 rounded-[9px] bg-[#007AFF]">
                          <CreditCard className="h-[18px] w-[18px] stroke-[2]" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <b className="block break-words text-[13px] font-semibold text-[#1C1C1E]">{t('checkout.onlinePayment')}</b>
                          <small className="mt-0.5 block break-words text-[11px] font-normal text-[#636366]">
                            {t('checkout.onlinePaymentMethods')}
                          </small>
                        </span>
                        {paymentMethod === 'pay_online' && <CheckCircle2 className="h-5 w-5 shrink-0 text-[#007AFF]" />}
                      </button>
                    </div>

                    {paymentMethod === 'pay_online' && (
                      <div className="mt-3 rounded-xl border border-[#007AFF]/20 bg-[#007AFF]/[0.07] p-3 text-xs text-[#1C1C1E]">
                        <p className="font-semibold text-[#007AFF]">{t('checkout.razorpayPaymentInfo')}</p>
                        <p className="mt-1 text-[11px] leading-relaxed text-[#636366]">{t('checkout.paymentPending')}</p>
                      </div>
                    )}
                  </section>

                  {/* Pickup Recap Card */}
                  <div className="min-w-0 max-w-full rounded-2xl bg-white p-3.5 sm:p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                    <div className="flex items-center justify-between gap-2 border-b border-[#E5E5EA] pb-2">
                      <h3 className="min-w-0 truncate text-xs font-semibold tracking-tight text-[#1C1C1E]">{t('checkout.pickupDetails')}</h3>
                      <button
                        type="button"
                        onClick={() => {
                          setPendingOnlineOrder(null);
                          setStep(1);
                          setSubmissionError('');
                        }}
                        className="min-h-8 shrink-0 px-2 text-xs font-semibold text-[#007AFF] hover:underline"
                      >
                        Edit
                      </button>
                    </div>
                    <p className="mt-2.5 break-words text-xs font-semibold text-[#1C1C1E]">
                      {pickupDate &&
                        new Date(`${pickupDate}T00:00:00`).toLocaleDateString(locale, {
                          weekday: 'long',
                          day: 'numeric',
                          month: 'long',
                        })}{' '}
                      · {pickupTime}
                    </p>
                    <p className="mt-0.5 break-words text-[11px] font-normal text-[#636366]">
                      {customerName} · {phone} · {vehicleValue || vehicleType}
                    </p>
                  </div>
                </div>

                {/* Sticky Order Summary on Desktop */}
                <div className="min-w-0 lg:sticky lg:top-0">{renderSummary()}</div>
              </div>
            )}

            {step === 3 && placedOrder && (
              <div className="mx-auto w-full min-w-0 max-w-md space-y-4 py-2 text-center sm:py-3">
                <div className="ios-icon-tile mx-auto h-14 w-14 rounded-2xl bg-[#34C759] shadow-sm">
                  <CheckCircle2 className="h-8 w-8 stroke-[2]" />
                </div>
                <div>
                  <h3 className="text-lg font-bold tracking-tight text-[#1C1C1E]">{t('checkout.orderReceived')}</h3>
                  <p className="mt-1 text-xs font-normal text-[#636366]">{t('checkout.orderSaved')}</p>
                </div>

                <div className="rounded-2xl bg-white p-3.5 text-left ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E5EA] pb-3">
                    <span className="text-xs font-medium text-[#636366]">{t('checkout.orderId')}</span>
                    <div className="flex items-center gap-2">
                      <b className="font-mono text-sm font-bold text-[#1C1C1E]">#{placedOrder.orderId}</b>
                      <button
                        type="button"
                        onClick={() => void handleCopyPlacedOrderId()}
                        aria-label={copiedOrderId ? 'Order ID copied' : 'Copy Order ID'}
                        className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F2F2F7] text-[#636366] hover:bg-[#007AFF]/10 hover:text-[#007AFF]"
                      >
                        {copiedOrderId ? <Check className="h-3.5 w-3.5 text-[#34C759]" /> : <Copy className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs">
                    <span className="text-[#636366]">{t('checkout.pickup')}</span>
                    <b className="break-words text-right font-semibold text-[#1C1C1E] tabular-nums">
                      {pickupDate} · {pickupTime}
                    </b>
                  </div>
                  <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs">
                    <span className="text-[#636366]">{t('checkout.payment')}</span>
                    <b className="text-right font-semibold text-[#1C1C1E]">
                      {placedOrder.paymentMethod === 'pay_at_store'
                        ? t('checkout.payOnPickup')
                        : placedOrder.paymentStatus === 'paid'
                          ? t('checkout.paymentPaid')
                          : t('checkout.upiPending')}
                    </b>
                  </div>
                  <div className="mt-2.5 flex justify-between gap-2 border-t border-[#E5E5EA] pt-2.5 text-sm">
                    <span className="font-semibold text-[#1C1C1E]">{t('orders.total')}</span>
                    <b className="shrink-0 whitespace-nowrap font-bold text-[#007AFF] tabular-nums">{indianMoney(placedOrder.total)}</b>
                  </div>
                </div>

                <p className="text-[11px] font-medium text-[#6E6E73]">{t('checkout.trackOrder')}</p>
              </div>
            )}

            {submissionError && step < 3 && (
              <p
                role="alert"
                className="mt-3 rounded-xl border border-[#FF3B30]/25 bg-[#FF3B30]/10 px-3.5 py-2.5 text-xs font-semibold text-[#D70015]"
              >
                {submissionError}
              </p>
            )}
            </div>
          </main>

          {/* Compact Sticky Action Footer */}
          <footer
            className="w-full shrink-0 border-t border-[#E5E5EA] bg-[#F2F2F7]/92 px-3.5 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-xl sm:px-5"
          >
            {step === 3 ? (
              <button
                type="button"
                onClick={() => {
                  setStep(1);
                  setPlacedOrder(null);
                  onClose();
                }}
                className="banner-cta-shine group/cta min-h-11 w-full rounded-xl bg-[#007AFF] text-xs font-semibold text-white shadow-sm transition-all hover:bg-[#0066D6] active:scale-[0.98] sm:text-sm"
              >
                {t('checkout.continueShopping')}
              </button>
            ) : (
              <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-2.5 sm:flex-nowrap sm:gap-3">
                <div className="min-w-0 shrink-0">
                  <span className="block text-[10px] font-medium uppercase tracking-wider text-[#6E6E73]">
                    {t('checkout.payable')}
                  </span>
                  <b className="whitespace-nowrap text-base font-bold text-[#1C1C1E] tabular-nums sm:text-lg">{indianMoney(total)}</b>
                </div>
                <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
                  {step === 2 && (
                    <button
                      type="button"
                      onClick={() => {
                        setPendingOnlineOrder(null);
                        setStep(1);
                        setSubmissionError('');
                      }}
                      className="min-h-11 shrink-0 whitespace-nowrap rounded-xl border border-black/[0.08] bg-white px-3 text-xs font-semibold text-[#1C1C1E] transition-colors hover:bg-[#F2F2F7] active:scale-[0.98] sm:px-4"
                    >
                      {t('checkout.back')}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isProcessing || profileLoad !== 'ready'}
                    onClick={() => (step === 1 ? continueToPayment() : void handlePlaceOrder())}
                    className="banner-cta-shine group/cta flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#007AFF] px-4 text-xs font-semibold text-white shadow-[0_8px_20px_-6px_rgba(0,122,255,0.42)] transition-all hover:bg-[#0066D6] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none sm:flex-initial sm:min-w-[210px] sm:px-5 sm:text-[13px]"
                  >
                    {isProcessing ? (
                      <>
                        <LoaderCircle className="h-4 w-4 shrink-0 animate-spin" />
                        <span className="truncate">{paymentMethod === 'pay_online' ? t('checkout.preparingPayment') : t('checkout.saving')}</span>
                      </>
                    ) : step === 1 ? (
                      <>
                        <span className="truncate">{t('checkout.continueToPayment')}</span>
                        <ChevronRight className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover/cta:translate-x-0.5" />
                      </>
                    ) : paymentMethod === 'pay_online' ? (
                      <>
                        <span className="truncate">{t('checkout.payWithRazorpay')}</span>
                        <ChevronRight className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover/cta:translate-x-0.5" />
                      </>
                    ) : (
                      <>
                        <span className="truncate">{t('checkout.confirmPickup')}</span>
                        <ChevronRight className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover/cta:translate-x-0.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </footer>
        </motion.div>

        <IosToast
          open={Boolean(toastMessage)}
          message={toastMessage}
          tone="error"
          variant="banner"
          placement="top"
          zIndexClass="z-[100]"
          dismissLabel="Dismiss checkout alert"
          onDismiss={() => {
            if (toastTimerRef.current !== null) {
              window.clearTimeout(toastTimerRef.current);
              toastTimerRef.current = null;
            }
            setToastMessage('');
          }}
          testId="checkout-toast"
        />
      </div>
    </AnimatePresence>
  );
};
