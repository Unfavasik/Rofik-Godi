import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import confetti from 'canvas-confetti';
import {
  Banknote,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Copy,
  CreditCard,
  LoaderCircle,
  Mail,
  MapPin,
  Minus,
  Pencil,
  Phone,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
  UserRound,
  X,
} from 'lucide-react';
import { WORKSHOP_INFO } from '../data/products';
import {
  getCheckoutVehicleCompanies,
  getCheckoutVehicleModels,
  parseVehicleFitmentValue,
  type CheckoutVehicleType,
} from '../lib/checkoutVehicleFitment';
import { getMaxSellableQuantity } from '../lib/productAvailability';
import { loadVehicleModels, type VehicleCatalogModel } from '../lib/supabaseVehicleCatalog';
import { CartItem, OrderDetails } from '../types';
import { cancelUnpaidOnlineOrder, createSupabaseOrder } from '../lib/supabaseOrders';
import { openRazorpayCheckout, RazorpayVerificationPendingError } from '../lib/razorpay';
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

  const tRef = useRef(t);
  tRef.current = t;
  const itemsSignatureRef = useRef(itemsSignature);
  itemsSignatureRef.current = itemsSignature;
  const couponRequestIdRef = useRef(0);

  useEffect(() => {
    if (!isOpen) return;
    setStep(1);
    setPendingOnlineOrder(null);
    setPlacedOrder(null);
    setCopiedOrderId(false);
    setSubmissionError('');
    setToastMessage('');
  }, [isOpen, userId]);

  useEffect(() => {
    if (!isOpen || !userId || !catalogReady) return;
    let active = true;
    setProfileLoad('loading');
    setProfileError('');
    setEditingPhone(false);
    setEditingVehicle(false);
    setPhoneError('');
    const loadProfile = async () => {
      if (!supabase) {
        if (active) {
          setProfileError(tRef.current('checkout.errorUnavailable'));
          setProfileLoad('error');
        }
        return;
      }
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user || authData.user.id !== userId) {
        if (active) {
          setProfileError(tRef.current('checkout.errorSessionChanged'));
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
        setProfileError(tRef.current('checkout.profileLoadFailed'));
        setProfileLoad('error');
        return;
      }
      const metadata = authData.user.user_metadata || {};
      const savedNumber = String(profile?.phone || '').trim();
      const savedVehicle = String(profile?.vehicle_model || '').trim();
      const parsedFitment = parseVehicleFitmentValue(savedVehicle, vehicleCatalogModels);
      setCustomerName(String(profile?.full_name || metadata.full_name || metadata.name || '').trim());
      setEmail(authData.user.email || '');
      setPhone(savedNumber);
      setSavedPhone(savedNumber);
      setPhoneCountry(getPhoneCountry(savedNumber));
      setPhoneTouched(false);
      setVehicleType(parsedFitment.type);
      setVehicleCompany(parsedFitment.company);
      setVehicleModel(parsedFitment.model);
      setHasSavedVehicle(Boolean(savedVehicle));
      setEditingPhone(!savedNumber);
      setEditingVehicle(!savedVehicle);
      setProfileLoad('ready');
    };
    void loadProfile();
    return () => { active = false; };
  }, [isOpen, userId, catalogReady, vehicleCatalogModels]);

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
    if (!isOpen) return;
    if (items.length === 0) {
      if (appliedCoupon) {
        setAppliedCoupon(null);
        setCouponError('');
        onCouponChange?.(0, '', null);
      }
      return;
    }
    if (!appliedCoupon || !userId) return;
    if (itemsSignature === validatedSignatureRef.current) return;
    let active = true;
    const requestSignature = itemsSignature;
    setIsValidatingCoupon(true);
    setPendingOnlineOrder(null);
    void applyCouponCodeForCheckout(appliedCoupon.code, items, userId, {
      emptyCode: t('cart.emptyCouponCode'),
      invalidCoupon: t('cart.invalidCoupon'),
      unavailable: t('cart.couponUnavailable'),
    }).then((result) => {
      if (!active || requestSignature !== itemsSignatureRef.current) return;
      validatedSignatureRef.current = requestSignature;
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
    const requestId = ++couponRequestIdRef.current;
    const requestSignature = itemsSignature;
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
    if (requestId !== couponRequestIdRef.current || requestSignature !== itemsSignatureRef.current) {
      if (requestId === couponRequestIdRef.current) setIsValidatingCoupon(false);
      return;
    }
    setIsValidatingCoupon(false);
    if (!result.ok) {
      setCouponError(result.error);
      return;
    }
    validatedSignatureRef.current = requestSignature;
    setAppliedCoupon(result.applied);
    setCouponInput('');
    setCouponError('');
    onCouponChange?.(result.applied.discount, result.applied.code, {
      subtotal: result.applied.subtotal,
      total: result.applied.total,
    });
  };

  const handleRemoveCheckoutCoupon = () => {
    couponRequestIdRef.current += 1;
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
    if (submitLockRef.current || isProcessing || isValidatingCoupon || items.length === 0) return;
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
      const isVerificationPending =
        error instanceof RazorpayVerificationPendingError ||
        Boolean((error as { verificationPending?: boolean } | null)?.verificationPending);
      if (
        !isVerificationPending &&
        paymentMethod === 'pay_online' &&
        savedOrder?.orderId &&
        savedOrder.paymentStatus !== 'paid'
      ) {
        await cancelUnpaidOnlineOrder(savedOrder.orderId).catch(() => undefined);
      }
      if (paymentMethod === 'pay_online') {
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
      className="min-w-0 max-w-full"
      aria-label={t('checkout.orderSummary')}
    >
      <div className="mb-2 flex items-center justify-between gap-2 px-4">
        <h3 className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
          {t('checkout.orderSummary')}
        </h3>
        <span className="shrink-0 whitespace-nowrap text-[12px] font-medium tracking-[0.04em] text-[#6B7280] tabular-nums">
          {items.length} {items.length === 1 ? 'item' : 'items'}
        </span>
      </div>

      <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] divide-y divide-[#E5E5EA]">
        {/* Card Header Row */}
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="ios-icon-tile h-8 w-8 shrink-0 rounded-[8px] bg-[#007AFF]">
              <ShoppingBag className="h-[18px] w-[18px] stroke-[2]" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
                {t('checkout.orderSummary')}
              </p>
              <p className="truncate text-[13px] font-normal leading-[1.45] text-[#6B7280]">
                {WORKSHOP_INFO.name} · {t('checkout.freePickup')}
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-full bg-[#007AFF]/10 px-2.5 py-0.5 text-[12px] font-medium tracking-normal text-[#007AFF] tabular-nums">
            {items.reduce((sum, item) => sum + item.quantity, 0)} qty
          </span>
        </div>

        {/* Cart Items Inset List */}
        <div className="max-h-64 divide-y divide-[#E5E5EA] overflow-y-auto overflow-x-hidden no-scrollbar">
          {items.map((item) => (
            <div
              key={item.cartItemId}
              className="flex min-w-0 items-center gap-3 px-4 py-3"
            >
              <img
                src={item.selectedColor?.images?.[0] ?? item.product.image}
                alt=""
                className="h-13 w-13 shrink-0 rounded-[12px] bg-[#F2F2F7] object-cover ring-1 ring-black/[0.06]"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 flex-1 break-words text-[15px] font-semibold tracking-[-0.01em] leading-snug text-[#1C1C1E] sm:truncate">
                    {item.product.title}
                  </p>
                  <b className="shrink-0 whitespace-nowrap text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] tabular-nums">
                    {indianMoney(item.unitPrice * item.quantity)}
                  </b>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-[13px] font-normal leading-[1.45] text-[#6B7280]">
                    {item.selectedColor?.name || 'Standard'}
                  </span>
                  <div
                    role="group"
                    aria-label={t('cart.quantityFor', { title: item.product.title })}
                    className="flex shrink-0 items-center rounded-[10px] bg-[#F2F2F7] p-0.5 ring-1 ring-black/[0.04]"
                  >
                    <button
                      type="button"
                      onClick={() => onUpdateQuantity(item.cartItemId, item.quantity - 1)}
                      disabled={item.quantity <= 1}
                      aria-label={t('cart.decreaseQuantity', { title: item.product.title })}
                      className="grid h-7 w-7 place-items-center rounded-[8px] bg-white text-[#1C1C1E] shadow-2xs transition-colors hover:text-[#007AFF] disabled:bg-transparent disabled:shadow-none disabled:opacity-35"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-7 text-center text-[14px] font-semibold tracking-normal text-[#1C1C1E] tabular-nums">
                      {item.quantity}
                    </span>
                    {(() => {
                      const maxQty = getMaxSellableQuantity(item.product, item.selectedColor, MAX_ORDER_ITEM_QUANTITY);
                      const atMax = maxQty <= 0 || item.quantity >= maxQty;
                      return (
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(item.cartItemId, item.quantity + 1)}
                          disabled={atMax}
                          aria-label={
                            atMax
                              ? t('cart.maxQuantity', { title: item.product.title })
                              : t('cart.increaseQuantity', { title: item.product.title })
                          }
                          className="grid h-7 w-7 place-items-center rounded-[8px] bg-white text-[#1C1C1E] shadow-2xs transition-colors hover:text-[#007AFF] disabled:bg-transparent disabled:shadow-none disabled:opacity-35"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      );
                    })()}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Inline Coupon Validator */}
        <div className="p-3.5 sm:p-4">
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
        </div>

        {/* Bill Summary Rows */}
        <div className="space-y-2.5 px-4 py-3.5">
          <div className="flex justify-between gap-2 text-[14px] font-normal leading-[1.45] text-[#3C3C43]">
            <span>{t('cart.subtotal')}</span>
            <span className="font-semibold text-[#1C1C1E] tabular-nums">{indianMoney(subtotal)}</span>
          </div>
          {effectiveDiscount > 0 && (
            <div className="flex justify-between gap-2 text-[14px] font-medium text-[#248A3D]">
              <span className="min-w-0 truncate">
                {t('checkout.discount')}
                {activeCouponCode ? ` · ${activeCouponCode}` : ''}
              </span>
              <span className="shrink-0 font-semibold tabular-nums">−{indianMoney(effectiveDiscount)}</span>
            </div>
          )}
          <div className="flex justify-between gap-2 text-[14px] font-normal leading-[1.45] text-[#3C3C43]">
            <span>{t('cart.storePickup')}</span>
            <span className="font-semibold text-[#248A3D]">{t('cart.free')}</span>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-[#E5E5EA] pt-3">
            <span className="text-[16px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
              {t('checkout.totalPayable')}
            </span>
            <span
              className="shrink-0 whitespace-nowrap text-[18px] font-bold tracking-[-0.02em] text-[#007AFF] tabular-nums"
              data-testid="checkout-summary-total"
            >
              {indianMoney(total)}
            </span>
          </div>
        </div>
      </div>
    </section>
  );

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[70] flex items-end justify-center overflow-x-hidden bg-black/45 p-0 backdrop-blur-[4px] sm:items-center sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label={t('checkout.title')}
      >
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 14 }}
          transition={{ duration: 0.2 }}
          className="relative flex h-full max-h-dvh w-full max-w-full flex-col overflow-hidden rounded-none bg-[#F2F2F7] font-sans text-[#1C1C1E] antialiased shadow-2xl sm:h-auto sm:max-h-[92vh] sm:max-w-[960px] sm:rounded-[28px] sm:border sm:border-black/[0.08]"
        >
          {/* Clean Apple iOS Frosted Navigation Bar */}
          <header className="sticky top-0 z-20 shrink-0 border-b border-black/[0.08] bg-[#F2F2F7]/88 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
            <div className="grid min-h-[48px] w-full grid-cols-[1fr_auto_1fr] items-center px-2.5 pb-1.5 pt-1 sm:px-5">
              <div className="flex items-center justify-start">
                <button
                  type="button"
                  onClick={() => {
                    if (step === 2) {
                      setPendingOnlineOrder(null);
                      setStep(1);
                      setSubmissionError('');
                    } else {
                      onClose();
                    }
                  }}
                  className="btn-squash-stretch inline-flex min-h-11 items-center gap-0.5 rounded-full px-1.5 text-[15px] font-medium tracking-normal text-[#007AFF] transition-opacity hover:opacity-75 active:opacity-50"
                >
                  <ChevronLeft className="h-6 w-6 -ml-1 stroke-[2.25]" />
                  <span>{step === 2 ? t('checkout.back') : 'Back'}</span>
                </button>
              </div>

              <h2 className="truncate px-2 text-center text-[17px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
                {step === 3 ? t('checkout.placedTitle') : t('checkout.title')}
              </h2>

              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={t('common.close')}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/[0.06] text-[#3C3C43] transition-colors hover:bg-black/[0.1] active:scale-95"
                >
                  <X className="h-4 w-4 stroke-[2.2]" />
                </button>
              </div>
            </div>

            {/* Native iOS Segmented Step Control */}
            {step < 3 && (
              <div className="border-t border-black/[0.06] px-4 py-2 sm:px-5">
                <div className="ios-segmented-track grid grid-cols-2 gap-1 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (step === 2) {
                        setPendingOnlineOrder(null);
                        setStep(1);
                        setSubmissionError('');
                      }
                    }}
                    className={`flex min-h-[34px] items-center justify-center gap-1.5 rounded-[8px] px-2.5 text-[14px] font-medium tracking-normal transition-all ${
                      step === 1
                        ? 'ios-segmented-pill-active font-semibold text-[#1C1C1E]'
                        : 'text-[#3C3C43] hover:text-[#1C1C1E]'
                    }`}
                  >
                    <span
                      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                        step === 1
                          ? 'bg-[#007AFF] text-white'
                          : 'bg-[#34C759] text-white'
                      }`}
                    >
                      {step > 1 ? <Check className="h-3 w-3 stroke-[2.5]" /> : '1'}
                    </span>
                    <span className="truncate">{t('checkout.progressPickup')}</span>
                  </button>

                  <div
                    className={`flex min-h-[34px] items-center justify-center gap-1.5 rounded-[8px] px-2.5 text-[14px] font-medium tracking-normal transition-all ${
                      step === 2
                        ? 'ios-segmented-pill-active font-semibold text-[#1C1C1E]'
                        : 'text-[#6B7280]'
                    }`}
                  >
                    <span
                      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                        step === 2
                          ? 'bg-[#007AFF] text-white'
                          : 'bg-black/[0.08] text-[#6B7280]'
                      }`}
                    >
                      2
                    </span>
                    <span className="truncate">{t('checkout.progressPayment')}</span>
                  </div>
                </div>
              </div>
            )}
          </header>

          {/* Scrollable iOS Canvas Body */}
          <main className="no-scrollbar relative min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain bg-[#F2F2F7]">
            <div className="mx-auto w-full max-w-4xl px-4 py-4 sm:px-6 sm:py-5">
              {/* iOS Large Title Block (Steps 1 & 2) */}
              {step < 3 && (
                <section className="mb-5">
                  <div className="mb-1.5 flex items-center gap-2">
                    <span className="ios-icon-tile h-6 w-6 rounded-[6px] bg-[#007AFF]">
                      <Store className="h-3.5 w-3.5 stroke-[2]" />
                    </span>
                    <span className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                      Rofik Godi Centre · {t('checkout.freePickup')}
                    </span>
                  </div>
                  <h1 className="text-[26px] font-bold tracking-[-0.02em] text-[#111827] leading-[1.15] sm:text-[28px]">
                    {step === 1 ? t('checkout.title') : t('checkout.paymentMethod')}
                  </h1>
                  <p className="mt-1 text-[14px] font-normal leading-[1.45] text-[#3C3C43] sm:text-[15px]">
                    {step === 1 ? t('checkout.slotHint') : t('checkout.cashOrUpi')}
                  </p>
                </section>
              )}

              {profileLoad === 'loading' && step < 3 && (
                <CheckoutPageSkeleton label={t('checkout.loading')} />
              )}

              {profileError && step < 3 && (
                <div
                  role="alert"
                  className="mb-4 rounded-2xl border border-[#FF9500]/30 bg-[#FF9500]/10 p-4 text-[14px] font-normal leading-[1.45] text-[#1C1C1E]"
                >
                  {profileError}
                  <button
                    type="button"
                    onClick={onClose}
                    className="ml-2 font-semibold text-[#007AFF] underline"
                  >
                    {t('checkout.closeRetry')}
                  </button>
                </div>
              )}

              {step === 1 && profileLoad === 'ready' && (
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.32fr)_minmax(0,0.95fr)] lg:items-start">
                  <div className="min-w-0 space-y-5">
                    {/* 1. Rider & Contact Details Inset-Grouped Card */}
                    <section className="min-w-0 max-w-full">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-4">
                        <h3 className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                          {t('checkout.details')}
                        </h3>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#34C759]/12 px-2.5 py-0.5 text-[12px] font-medium tracking-normal text-[#248A3D]">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          {t('checkout.account')}
                        </span>
                      </div>

                      <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] divide-y divide-[#E5E5EA]">
                        {/* Full Name Row */}
                        <div className="flex min-h-[58px] items-center gap-3 px-4 py-3">
                          <span className="ios-icon-tile h-8 w-8 shrink-0 rounded-[8px] bg-[#007AFF]">
                            <UserRound className="h-[18px] w-[18px] stroke-[2]" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                              {t('checkout.name')}
                            </p>
                            <p className="mt-0.5 break-words text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
                              {customerName || t('checkout.nameMissing')}
                            </p>
                          </div>
                        </div>

                        {/* Email Address Row */}
                        <div className="flex min-h-[58px] items-center gap-3 px-4 py-3">
                          <span className="ios-icon-tile h-8 w-8 shrink-0 rounded-[8px] bg-[#5856D6]">
                            <Mail className="h-[18px] w-[18px] stroke-[2]" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                              {t('checkout.email')}
                            </p>
                            <p className="mt-0.5 break-all text-[14px] font-normal leading-[1.45] text-[#3C3C43]">
                              {email}
                            </p>
                          </div>
                        </div>

                        {/* Mobile Number Row */}
                        <div className="px-4 py-3">
                          <div className="flex min-h-[42px] items-center justify-between gap-3">
                            <div className="flex min-w-0 flex-1 items-center gap-3">
                              <span className="ios-icon-tile h-8 w-8 shrink-0 rounded-[8px] bg-[#34C759]">
                                <Phone className="h-[18px] w-[18px] stroke-[2]" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                                  {t('checkout.mobile')}
                                </p>
                                <p className="mt-0.5 break-words text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E] tabular-nums">
                                  {phone && !editingPhone ? phone : t('checkout.addMobile')}
                                </p>
                                {savedPhone && !editingPhone && (
                                  <p className="mt-0.5 text-[13px] font-normal leading-[1.45] text-[#6B7280]">
                                    {t('checkout.changeNumber')}
                                  </p>
                                )}
                              </div>
                            </div>
                            {savedPhone && !editingPhone && (
                              <button
                                type="button"
                                onClick={() => setEditingPhone(true)}
                                className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-xl bg-[#007AFF]/10 px-3 py-1.5 text-[14px] font-medium tracking-normal text-[#007AFF] transition-colors hover:bg-[#007AFF]/15"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                <span>Edit</span>
                              </button>
                            )}
                          </div>

                          {editingPhone && (
                            <div className="mt-3 min-w-0 border-t border-[#E5E5EA] pt-3">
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
                                className="border-[#E5E5EA] bg-[#F2F2F7]"
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    </section>

                    {/* 2. Vehicle Fitment Inset-Grouped Card */}
                    <section className="min-w-0 max-w-full">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-4">
                        <h3 className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                          {t('checkout.vehicle')}
                        </h3>
                        {hasSavedVehicle && !editingVehicle && (
                          <button
                            type="button"
                            onClick={() => setEditingVehicle(true)}
                            className="text-[14px] font-medium tracking-normal text-[#007AFF] transition-opacity hover:opacity-75"
                          >
                            {t('checkout.changeModel')}
                          </button>
                        )}
                      </div>

                      <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] divide-y divide-[#E5E5EA]">
                        {/* Section Title Row */}
                        <div className="flex items-center justify-between gap-3 px-4 py-3">
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <span className="ios-icon-tile h-8 w-8 shrink-0 rounded-[8px] bg-[#5856D6]">
                              <Truck className="h-[18px] w-[18px] stroke-[2]" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
                                {t('checkout.vehicle')}
                              </p>
                              <p className="mt-0.5 break-words text-[14px] font-normal leading-[1.45] text-[#6B7280]">
                                {t('checkout.vehicleCompany')} → {t('checkout.vehicleModel')}
                              </p>
                            </div>
                          </div>
                        </div>

                        {!editingVehicle && hasSavedVehicle ? (
                          <div className="flex min-w-0 items-center justify-between gap-3 px-4 py-3.5">
                            <div className="flex min-w-0 flex-1 items-center gap-3.5">
                              {selectedFitment?.image ? (
                                <div className="h-14 w-20 shrink-0 overflow-hidden rounded-xl bg-[#F2F2F7] ring-1 ring-black/[0.06] sm:h-16 sm:w-24">
                                  <img
                                    src={selectedFitment.image}
                                    alt={selectedFitment.name}
                                    className="h-full w-full object-contain p-1"
                                  />
                                </div>
                              ) : (
                                <div className="ios-icon-tile h-11 w-11 shrink-0 rounded-[10px] bg-[#5856D6]">
                                  <Truck className="h-5 w-5 stroke-[2]" />
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#34C759]/12 px-2 py-0.5 text-[11px] font-medium uppercase tracking-[0.04em] text-[#248A3D]">
                                  <Check className="h-3 w-3" />
                                  {t('checkout.savedVehicle')}
                                </span>
                                <p className="mt-1 truncate text-[13px] font-normal leading-[1.45] text-[#6B7280]">
                                  {vehicleCompany || vehicleType}
                                </p>
                                <p className="break-words text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
                                  {vehicleModel || t('checkout.exampleVehicle')}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setEditingVehicle(true)}
                              className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-xl bg-[#007AFF]/10 px-3 py-1.5 text-[14px] font-medium tracking-normal text-[#007AFF] transition-colors hover:bg-[#007AFF]/15"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>{t('checkout.changeModel')}</span>
                            </button>
                          </div>
                        ) : (
                          <div className="min-w-0 space-y-3.5 p-4">
                            {/* Quick Vehicle Category Pills */}
                            <div
                              className="flex flex-wrap gap-1.5 sm:grid sm:grid-cols-5"
                              role="group"
                              aria-label="Quick vehicle category"
                            >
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
                                    className={`min-h-10 min-w-[calc(33%-4px)] flex-1 truncate whitespace-nowrap rounded-xl border px-2.5 py-1.5 text-[14px] font-medium tracking-normal transition-all sm:min-w-0 ${
                                      active
                                        ? 'border-[#007AFF] bg-[#007AFF] font-semibold text-white shadow-2xs'
                                        : 'border-transparent bg-[#F2F2F7] text-[#1C1C1E] hover:bg-[#E5E5EA]/70'
                                    }`}
                                  >
                                    {shortName}
                                  </button>
                                );
                              })}
                            </div>

                            <label className="block min-w-0 text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                              {t('checkout.vehicleType')}
                              <select
                                value={vehicleType}
                                onChange={(event) => {
                                  setVehicleType(event.target.value as VehicleType);
                                  setVehicleCompany('');
                                  setVehicleModel('');
                                }}
                                className="mt-1.5 min-h-11 w-full rounded-xl border border-[#E5E5EA] bg-[#F2F2F7] px-3.5 text-base font-normal leading-[1.45] text-[#1C1C1E] outline-none transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/20 sm:text-[15px]"
                              >
                                {vehicleTypes.map((type) => (
                                  <option key={type} value={type}>
                                    {vehicleTypeLabel(type)}
                                  </option>
                                ))}
                              </select>
                            </label>

                            {vehicleCompanies.length > 0 ? (
                              <div className="grid grid-cols-1 gap-3">
                                <label className="block min-w-0 text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                                  {t('checkout.vehicleCompany')}
                                  <select
                                    value={vehicleCompany}
                                    onChange={(event) => {
                                      setVehicleCompany(event.target.value);
                                      setVehicleModel('');
                                    }}
                                    className="mt-1.5 min-h-11 w-full rounded-xl border border-[#E5E5EA] bg-[#F2F2F7] px-3.5 text-base font-normal leading-[1.45] text-[#1C1C1E] outline-none transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/20 sm:text-[15px]"
                                  >
                                    <option value="">{t('checkout.chooseCompany')}</option>
                                    {vehicleCompanies.map((company) => (
                                      <option key={company} value={company}>
                                        {company}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                                <div className="block min-w-0">
                                  <span className="block text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                                    {t('checkout.vehicleModel')}
                                  </span>
                                  {!vehicleCompany ? (
                                    <p className="mt-1.5 rounded-xl border border-dashed border-[#C7C7CC] bg-[#F2F2F7] px-3.5 py-3 text-[14px] font-normal leading-[1.45] text-[#6B7280]">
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
                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <label className="block min-w-0 text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                                  {t('checkout.vehicleCompany')}
                                  <input
                                    value={vehicleCompany}
                                    onChange={(event) => setVehicleCompany(event.target.value)}
                                    maxLength={40}
                                    placeholder={t('checkout.exampleCompany')}
                                    className="mt-1.5 min-h-11 w-full rounded-xl border border-[#E5E5EA] bg-[#F2F2F7] px-3.5 text-base font-normal leading-[1.45] text-[#1C1C1E] outline-none transition placeholder:text-[#6B7280] focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/20 sm:text-[15px]"
                                  />
                                </label>
                                <label className="block min-w-0 text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                                  {t('checkout.vehicleModel')}
                                  <input
                                    value={vehicleModel}
                                    onChange={(event) => setVehicleModel(event.target.value)}
                                    maxLength={60}
                                    placeholder={t('checkout.exampleModel')}
                                    className="mt-1.5 min-h-11 w-full rounded-xl border border-[#E5E5EA] bg-[#F2F2F7] px-3.5 text-base font-normal leading-[1.45] text-[#1C1C1E] outline-none transition placeholder:text-[#6B7280] focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/20 sm:text-[15px]"
                                  />
                                </label>
                              </div>
                            )}

                            {hasSavedVehicle && (
                              <button
                                type="button"
                                onClick={() => setEditingVehicle(false)}
                                className="min-h-9 text-[14px] font-medium tracking-normal text-[#007AFF] hover:opacity-75"
                              >
                                {t('checkout.keepVehicle')}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </section>

                    {/* 3. Pickup Date & Time Slots Inset-Grouped Card */}
                    <section className="min-w-0 max-w-full">
                      <h3 className="mb-2 px-4 text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                        {t('checkout.chooseTime')}
                      </h3>

                      <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] divide-y divide-[#E5E5EA]">
                        <div className="flex min-w-0 items-center gap-3 px-4 py-3">
                          <span className="ios-icon-tile h-8 w-8 shrink-0 rounded-[8px] bg-[#FF9500]">
                            <CalendarDays className="h-[18px] w-[18px] stroke-[2]" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
                              {t('checkout.chooseTime')}
                            </p>
                            <p className="mt-0.5 text-[14px] font-normal leading-[1.45] text-[#6B7280]">
                              {t('checkout.slotHint')}
                            </p>
                          </div>
                        </div>

                        <div className="space-y-3.5 p-4">
                          {/* Horizontal iOS Date Carousel */}
                          <div className="no-scrollbar flex w-full max-w-full snap-x snap-mandatory gap-2 overflow-x-auto pb-1">
                            {pickupDates.map((date) => {
                              const value = isoDate(date);
                              const selected = pickupDate === value;
                              return (
                                <button
                                  key={value}
                                  type="button"
                                  onClick={() => setPickupDate(value)}
                                  aria-pressed={selected}
                                  className={`min-h-[58px] w-[78px] shrink-0 snap-start rounded-[14px] border px-3 py-2 text-left transition-all sm:w-auto sm:min-w-[84px] ${
                                    selected
                                      ? 'border-[#007AFF] bg-[#007AFF] text-white shadow-[0_6px_16px_-4px_rgba(0,122,255,0.45)]'
                                      : 'border-transparent bg-[#F2F2F7] text-[#1C1C1E] hover:bg-[#E5E5EA]/70'
                                  }`}
                                >
                                  <span
                                    className={`block text-[12px] font-medium uppercase tracking-[0.04em] ${
                                      selected ? 'text-white/85' : 'text-[#6B7280]'
                                    }`}
                                  >
                                    {date.toLocaleDateString(locale, { weekday: 'short' })}
                                  </span>
                                  <span className="mt-0.5 block text-[15px] font-semibold tracking-[-0.01em] tabular-nums">
                                    {date.getDate()} {date.toLocaleDateString(locale, { month: 'short' })}
                                  </span>
                                </button>
                              );
                            })}
                          </div>

                          {/* 2x2 iOS Time Slot Pills */}
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {timeSlots.map((slot) => {
                              const selected = pickupTime === slot;
                              return (
                                <button
                                  key={slot}
                                  type="button"
                                  onClick={() => setPickupTime(slot)}
                                  aria-pressed={selected}
                                  className={`flex min-h-[46px] min-w-0 items-center gap-2.5 rounded-[12px] border px-3.5 text-left text-[14px] font-medium tracking-normal transition-all tabular-nums ${
                                    selected
                                      ? 'border-[#007AFF] bg-[#007AFF]/10 font-semibold text-[#007AFF] ring-1 ring-[#007AFF]/20'
                                      : 'border-transparent bg-[#F2F2F7] text-[#1C1C1E] hover:bg-[#E5E5EA]/70'
                                  }`}
                                >
                                  <Clock3 className={`h-4 w-4 shrink-0 ${selected ? 'text-[#007AFF]' : 'text-[#6B7280]'}`} />
                                  <span className="min-w-0 truncate">{slot}</span>
                                  {selected && <Check className="ml-auto h-4 w-4 shrink-0 text-[#007AFF]" />}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </section>

                    {/* 4. Workshop Pickup Location & Optional Note Inset-Grouped Card */}
                    <section className="min-w-0 max-w-full">
                      <h3 className="mb-2 px-4 text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                        {t('checkout.pickupDetails')}
                      </h3>

                      <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] divide-y divide-[#E5E5EA]">
                        {/* Workshop Address Row */}
                        <div className="flex min-w-0 items-start gap-3 px-4 py-3.5">
                          <div className="ios-icon-tile mt-0.5 h-8 w-8 shrink-0 rounded-[8px] bg-[#FF3B30]">
                            <MapPin className="h-[18px] w-[18px] stroke-[2]" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="break-words text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
                                {t('checkout.pickupAt', { store: WORKSHOP_INFO.name })}
                              </h4>
                              <span className="rounded-full bg-[#34C759]/12 px-2.5 py-0.5 text-[12px] font-medium tracking-normal text-[#248A3D]">
                                {t('checkout.freePickup')}
                              </span>
                            </div>
                            <p className="mt-1 break-words text-[14px] font-normal leading-[1.45] text-[#3C3C43]">
                              {WORKSHOP_INFO.address}
                            </p>
                            <p className="mt-1 break-words text-[12px] font-medium tracking-[0.04em] text-[#6B7280]">
                              {WORKSHOP_INFO.workingHours}
                            </p>
                            <a
                              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${WORKSHOP_INFO.name}, ${WORKSHOP_INFO.address}`)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-2.5 inline-flex min-h-9 items-center gap-1 rounded-xl bg-[#007AFF]/10 px-3 py-1.5 text-[14px] font-medium tracking-normal text-[#007AFF] transition-colors hover:bg-[#007AFF]/15"
                            >
                              <span>{t('checkout.openMaps')}</span>
                              <ChevronRight className="h-4 w-4" />
                            </a>
                          </div>
                        </div>

                        {/* Optional Pickup Note Row */}
                        <label className="block min-w-0 px-4 py-3.5">
                          <span className="flex items-center gap-3">
                            <span className="ios-icon-tile h-8 w-8 shrink-0 rounded-[8px] bg-[#30B0C7]">
                              <Pencil className="h-[18px] w-[18px] stroke-[2]" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
                                {t('checkout.note')}{' '}
                                <span className="text-[12px] font-medium tracking-[0.04em] text-[#6B7280]">
                                  {t('checkout.optional')}
                                </span>
                              </span>
                            </span>
                          </span>
                          <textarea
                            value={note}
                            onChange={(event) => setNote(event.target.value)}
                            maxLength={240}
                            rows={2}
                            placeholder={t('checkout.noteHint')}
                            className="mt-2.5 w-full resize-none rounded-xl border border-[#E5E5EA] bg-[#F2F2F7] p-3 text-base font-normal leading-[1.45] text-[#1C1C1E] outline-none transition-colors placeholder:text-[#6B7280] focus:border-[#007AFF] focus:bg-white sm:text-[15px]"
                          />
                        </label>
                      </div>
                    </section>
                  </div>

                  {/* Right Sticky Summary Column on Desktop */}
                  <div className="min-w-0 lg:sticky lg:top-4">{renderSummary()}</div>
                </div>
              )}

              {step === 2 && (
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.32fr)_minmax(0,0.95fr)] lg:items-start">
                  <div className="min-w-0 space-y-5">
                    {/* Payment Method Inset-Grouped Section */}
                    <section className="min-w-0 max-w-full">
                      <h3 className="mb-2 px-4 text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                        {t('checkout.paymentMethod')}
                      </h3>

                      <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] divide-y divide-[#E5E5EA]">
                        <button
                          type="button"
                          onClick={() => {
                            setPendingOnlineOrder(null);
                            setPaymentMethod('pay_at_store');
                          }}
                          aria-pressed={paymentMethod === 'pay_at_store'}
                          className={`flex min-h-[68px] w-full min-w-0 items-center gap-3.5 px-4 py-3.5 text-left transition-colors ${
                            paymentMethod === 'pay_at_store'
                              ? 'bg-[#007AFF]/[0.05]'
                              : 'bg-white hover:bg-[#F2F2F7]/60'
                          }`}
                        >
                          <span className="ios-icon-tile h-9 w-9 shrink-0 rounded-[9px] bg-[#34C759]">
                            <Banknote className="h-[18px] w-[18px] stroke-[2]" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <b className="block break-words text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
                              {t('checkout.payAtWorkshop')}
                            </b>
                            <small className="mt-0.5 block break-words text-[14px] font-normal leading-[1.45] text-[#6B7280]">
                              {t('checkout.cashOrUpi')}
                            </small>
                          </span>
                          {paymentMethod === 'pay_at_store' ? (
                            <CheckCircle2 className="h-5 w-5 shrink-0 text-[#007AFF]" />
                          ) : (
                            <span className="h-5 w-5 shrink-0 rounded-full border-2 border-[#C7C7CC]" aria-hidden="true" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setPendingOnlineOrder(null);
                            setPaymentMethod('pay_online');
                          }}
                          aria-pressed={paymentMethod === 'pay_online'}
                          className={`flex min-h-[68px] w-full min-w-0 items-center gap-3.5 px-4 py-3.5 text-left transition-colors ${
                            paymentMethod === 'pay_online'
                              ? 'bg-[#007AFF]/[0.05]'
                              : 'bg-white hover:bg-[#F2F2F7]/60'
                          }`}
                        >
                          <span className="ios-icon-tile h-9 w-9 shrink-0 rounded-[9px] bg-[#007AFF]">
                            <CreditCard className="h-[18px] w-[18px] stroke-[2]" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <b className="block break-words text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
                              {t('checkout.onlinePayment')}
                            </b>
                            <small className="mt-0.5 block break-words text-[14px] font-normal leading-[1.45] text-[#6B7280]">
                              {t('checkout.onlinePaymentMethods')}
                            </small>
                          </span>
                          {paymentMethod === 'pay_online' ? (
                            <CheckCircle2 className="h-5 w-5 shrink-0 text-[#007AFF]" />
                          ) : (
                            <span className="h-5 w-5 shrink-0 rounded-full border-2 border-[#C7C7CC]" aria-hidden="true" />
                          )}
                        </button>

                        {paymentMethod === 'pay_online' && (
                          <div className="bg-[#007AFF]/[0.04] px-4 py-3.5">
                            <p className="text-[14px] font-semibold tracking-[-0.01em] text-[#007AFF]">
                              {t('checkout.razorpayPaymentInfo')}
                            </p>
                            <p className="mt-1 text-[13px] font-normal leading-[1.45] text-[#3C3C43]">
                              {t('checkout.paymentPending')}
                            </p>
                          </div>
                        )}
                      </div>
                    </section>

                    {/* Pickup Recap Inset-Grouped Section */}
                    <section className="min-w-0 max-w-full">
                      <div className="mb-2 flex items-center justify-between gap-2 px-4">
                        <h3 className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                          {t('checkout.pickupDetails')}
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setPendingOnlineOrder(null);
                            setStep(1);
                            setSubmissionError('');
                          }}
                          className="text-[14px] font-medium tracking-normal text-[#007AFF] hover:opacity-75"
                        >
                          Edit
                        </button>
                      </div>

                      <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] divide-y divide-[#E5E5EA]">
                        <div className="flex items-center gap-3 px-4 py-3.5">
                          <span className="ios-icon-tile h-8 w-8 shrink-0 rounded-[8px] bg-[#FF9500]">
                            <CalendarDays className="h-[18px] w-[18px] stroke-[2]" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                              {t('checkout.pickup')}
                            </p>
                            <p className="mt-0.5 break-words text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
                              {pickupDate &&
                                new Date(`${pickupDate}T00:00:00`).toLocaleDateString(locale, {
                                  weekday: 'long',
                                  day: 'numeric',
                                  month: 'long',
                                })}{' '}
                              · {pickupTime}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 px-4 py-3.5">
                          <span className="ios-icon-tile h-8 w-8 shrink-0 rounded-[8px] bg-[#5856D6]">
                            <Truck className="h-[18px] w-[18px] stroke-[2]" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                              {t('checkout.details')}
                            </p>
                            <p className="mt-0.5 break-words text-[14px] font-normal leading-[1.45] text-[#3C3C43]">
                              {customerName} · {phone} · {vehicleValue || vehicleType}
                            </p>
                          </div>
                        </div>
                      </div>
                    </section>
                  </div>

                  {/* Sticky Order Summary on Desktop */}
                  <div className="min-w-0 lg:sticky lg:top-4">{renderSummary()}</div>
                </div>
              )}

              {step === 3 && placedOrder && (
                <div className="mx-auto w-full min-w-0 max-w-md space-y-5 py-3 text-center sm:py-5">
                  <div className="ios-icon-tile mx-auto h-16 w-16 rounded-[18px] bg-[#34C759] shadow-[0_10px_24px_-6px_rgba(52,199,89,0.5)]">
                    <CheckCircle2 className="h-8 w-8 stroke-[2.2]" />
                  </div>
                  <div>
                    <h1 className="text-[26px] font-bold tracking-[-0.02em] text-[#111827] leading-[1.15] sm:text-[28px]">
                      {t('checkout.orderReceived')}
                    </h1>
                    <p className="mt-1.5 text-[14px] font-normal leading-[1.45] text-[#3C3C43] sm:text-[15px]">
                      {t('checkout.orderSaved')}
                    </p>
                  </div>

                  <div className="overflow-hidden rounded-2xl bg-white text-left ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] divide-y divide-[#E5E5EA]">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5">
                      <span className="text-[14px] font-normal leading-[1.45] text-[#6B7280]">
                        {t('checkout.orderId')}
                      </span>
                      <div className="flex items-center gap-2">
                        <b className="font-mono text-[15px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
                          #{placedOrder.orderId}
                        </b>
                        <button
                          type="button"
                          onClick={() => void handleCopyPlacedOrderId()}
                          aria-label={copiedOrderId ? 'Order ID copied' : 'Copy Order ID'}
                          className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F2F2F7] text-[#3C3C43] transition-colors hover:bg-[#007AFF]/10 hover:text-[#007AFF]"
                        >
                          {copiedOrderId ? (
                            <Check className="h-4 w-4 text-[#34C759]" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap justify-between gap-2 px-4 py-3 text-[14px]">
                      <span className="font-normal leading-[1.45] text-[#6B7280]">{t('checkout.pickup')}</span>
                      <b className="break-words text-right font-semibold tracking-[-0.01em] text-[#1C1C1E] tabular-nums">
                        {pickupDate} · {pickupTime}
                      </b>
                    </div>

                    <div className="flex flex-wrap justify-between gap-2 px-4 py-3 text-[14px]">
                      <span className="font-normal leading-[1.45] text-[#6B7280]">{t('checkout.payment')}</span>
                      <b className="text-right font-semibold tracking-[-0.01em] text-[#1C1C1E]">
                        {placedOrder.paymentMethod === 'pay_at_store'
                          ? t('checkout.payOnPickup')
                          : placedOrder.paymentStatus === 'paid'
                            ? t('checkout.paymentPaid')
                            : t('checkout.upiPending')}
                      </b>
                    </div>

                    <div className="flex items-center justify-between gap-2 px-4 py-3.5">
                      <span className="text-[16px] font-semibold tracking-[-0.01em] text-[#1C1C1E]">
                        {t('orders.total')}
                      </span>
                      <b className="shrink-0 whitespace-nowrap text-[18px] font-bold tracking-[-0.02em] text-[#007AFF] tabular-nums">
                        {indianMoney(placedOrder.total)}
                      </b>
                    </div>
                  </div>

                  <p className="text-[13px] font-medium tracking-[0.04em] text-[#6B7280]">
                    {t('checkout.trackOrder')}
                  </p>
                </div>
              )}

              {submissionError && step < 3 && (
                <p
                  role="alert"
                  className="mt-4 rounded-2xl border border-[#FF3B30]/25 bg-[#FF3B30]/10 px-4 py-3 text-[14px] font-medium leading-[1.45] text-[#D70015]"
                >
                  {submissionError}
                </p>
              )}
            </div>
          </main>

          {/* Frosted Apple iOS Sticky Action Footer */}
          <footer className="w-full shrink-0 border-t border-black/[0.08] bg-[#F2F2F7]/92 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-xl sm:px-6">
            {step === 3 ? (
              <button
                type="button"
                onClick={() => {
                  setStep(1);
                  setPlacedOrder(null);
                  onClose();
                }}
                className="banner-cta-shine group/cta min-h-[48px] w-full rounded-[14px] bg-[#007AFF] text-[15px] font-semibold tracking-normal text-white shadow-[0_8px_20px_-6px_rgba(0,122,255,0.45)] transition-all hover:bg-[#0066D6] active:scale-[0.98]"
              >
                {t('checkout.continueShopping')}
              </button>
            ) : (
              <div className="mx-auto flex w-full max-w-4xl min-w-0 flex-wrap items-center justify-between gap-3 sm:flex-nowrap">
                <div className="min-w-0 shrink-0">
                  <span className="block text-[12px] font-medium uppercase tracking-[0.04em] text-[#6B7280]">
                    {t('checkout.payable')}
                  </span>
                  <b className="whitespace-nowrap text-[18px] font-bold tracking-[-0.02em] text-[#111827] tabular-nums sm:text-[20px]">
                    {indianMoney(total)}
                  </b>
                </div>
                <div className="flex min-w-0 flex-1 items-center justify-end gap-2.5">
                  {step === 2 && (
                    <button
                      type="button"
                      onClick={() => {
                        setPendingOnlineOrder(null);
                        setStep(1);
                        setSubmissionError('');
                      }}
                      className="min-h-[48px] shrink-0 whitespace-nowrap rounded-[14px] border border-black/[0.08] bg-white px-4 text-[15px] font-medium tracking-normal text-[#1C1C1E] transition-colors hover:bg-[#E5E5EA]/60 active:scale-[0.98]"
                    >
                      {t('checkout.back')}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isProcessing || profileLoad !== 'ready'}
                    onClick={() => (step === 1 ? continueToPayment() : void handlePlaceOrder())}
                    className="banner-cta-shine group/cta flex min-h-[48px] min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[14px] bg-[#007AFF] px-5 text-[15px] font-semibold tracking-normal text-white shadow-[0_8px_20px_-6px_rgba(0,122,255,0.45)] transition-all hover:bg-[#0066D6] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none sm:flex-initial sm:min-w-[220px]"
                  >
                    {isProcessing ? (
                      <>
                        <LoaderCircle className="h-4.5 w-4.5 shrink-0 animate-spin" />
                        <span className="truncate">
                          {paymentMethod === 'pay_online' ? t('checkout.preparingPayment') : t('checkout.saving')}
                        </span>
                      </>
                    ) : step === 1 ? (
                      <>
                        <span className="truncate">{t('checkout.continueToPayment')}</span>
                        <ChevronRight className="h-4.5 w-4.5 shrink-0 transition-transform duration-200 group-hover/cta:translate-x-0.5" />
                      </>
                    ) : paymentMethod === 'pay_online' ? (
                      <>
                        <span className="truncate">{t('checkout.payWithRazorpay')}</span>
                        <ChevronRight className="h-4.5 w-4.5 shrink-0 transition-transform duration-200 group-hover/cta:translate-x-0.5" />
                      </>
                    ) : (
                      <>
                        <span className="truncate">{t('checkout.confirmPickup')}</span>
                        <ChevronRight className="h-4.5 w-4.5 shrink-0 transition-transform duration-200 group-hover/cta:translate-x-0.5" />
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
