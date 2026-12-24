import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Bike,
  Bell,
  Check,
  ChevronRight,
  ClipboardList,
  Command,
  Download,
  ExternalLink,
  Eye,
  Filter,
  Image,
  LayoutDashboard,
  LoaderCircle,
  Menu,
  MessageSquareText,
  MoreHorizontal,
  Package,
  Printer,
  RefreshCw,
  Rocket,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Star,
  Store,
  Tag,
  TrendingUp,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import {
  loadOnboardingConfigResult,
  saveOnboardingConfig,
  uploadOnboardingSlideImage,
  type OnboardingConfig,
} from '../lib/onboardingConfig';
import slide1Thumb from '../assets/onboarding/slide-1.webp';
import slide2Thumb from '../assets/onboarding/slide-2.webp';
import slide3Thumb from '../assets/onboarding/slide-3.webp';
import welcome1Thumb from '../assets/onboarding/welcome-1.webp';
import welcome2Thumb from '../assets/onboarding/welcome-2.webp';
import welcome3Thumb from '../assets/onboarding/welcome-3.webp';
import { AdminActivityView } from './AdminActivityView';
import { AdminProductManager } from './AdminProductManager';
import { AdminVehicleCatalogManager } from './AdminVehicleCatalogManager';
import { AdminVehicleModelEdit } from './AdminVehicleModelEdit';
import { CouponManagement } from './CouponManagement';
import { AdminReviewsView } from './AdminReviewsView';
import { InvoiceTemplate } from './InvoiceTemplate';
import { AdminOrderDetails } from './AdminOrderDetails';
import { PickupVerification } from './PickupVerification';
import { BannersView, NotificationsView, ReportsView } from './AdminSections';
import { AdminAppUpdate } from './AdminAppUpdate';
import { AdminCategoriesManager } from './AdminCategoriesManager';
import { AdminCustomerProfile } from './AdminCustomerProfile';
import { AdminCustomerAvatar } from './AdminCustomerAvatar';
import { AdminSupportInbox } from './AdminSupportInbox';
import { IosToast } from './IosToast';
import {
  loadAdminOrderById,
  loadAdminOrders,
  completePickupOrderManually,
  getNextPickupOrderStatus,
  matchesAdminOrderSearch,
  resolveOrderItemProductImage,
  toCustomerOrderRecord,
  updatePickupOrderStatus,
  verifyPickupPayment,
  type AdminOrderRecord,
} from '../lib/supabaseAdminOrders';
import { loadAdminActivityUnreadCount, type AdminActivityEvent } from '../lib/supabaseAdminActivity';
import {
  loadAdminCustomerAvatar,
  loadAdminCustomers,
  loadAdminNotifications,
  loadAdminSettings,
  loadDashboardMetrics,
  markAdminNotificationRead,
  markAllAdminNotificationsRead,
  saveAdminSettings,
  type AdminCustomer,
  type AdminNotification,
} from '../lib/supabaseAdmin';
import { loadAdminProducts } from '../lib/supabaseProducts';
import { PRODUCTS } from '../data/products';
import type { Product } from '../types';
import { supabase } from '../lib/supabase';
import { getOrderStatusLabel, isOrderComplete } from '../lib/orderPresentation';
import { getAdminCouponIdFromPath, getAdminCustomerIdFromPath, getAdminOrderIdFromPath, getAdminProductIdFromPath, getAdminSectionFromPath, getAdminSupportRequestIdFromPath, getAdminVehicleModelIdFromPath, getPathForAdminCoupon, getPathForAdminCustomer, getPathForAdminOrder, getPathForAdminProduct, getPathForAdminSection, isAdminNotificationComposePath, type AdminSectionRoute } from '../lib/appRoutes';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';
import { subscribePullToRefresh } from '../lib/pullToRefresh';
import { signOutCurrentDevice } from '../lib/authLogout';
import { getAdminProductsBadge } from '../lib/productAvailability';

type AdminWorkspaceCache = {
  orders: AdminOrderRecord[];
  products: Product[];
  customers: AdminCustomer[];
  metrics: Record<string, number> | null;
  notifications: AdminNotification[];
  activityUnreadCount: number;
};

type AdminSection = AdminSectionRoute;
type OrderStatus = AdminOrderRecord['status'];

const navGroups = [
  {
    label: 'Workspace',
    items: [
      { id: 'overview' as AdminSection, label: 'Dashboard', icon: LayoutDashboard, iconBg: 'bg-[#007AFF]' },
      { id: 'orders' as AdminSection, label: 'Orders', icon: ClipboardList, iconBg: 'bg-[#FF9500]' },
      { id: 'products' as AdminSection, label: 'Products', icon: Package, iconBg: 'bg-[#5856D6]' },
      { id: 'vehicle' as AdminSection, label: 'Vehicle', icon: Bike, iconBg: 'bg-[#30B0C7]' },
      { id: 'categories' as AdminSection, label: 'Categories', icon: Tag, iconBg: 'bg-[#FF2D55]' },
      { id: 'customers' as AdminSection, label: 'Customers', icon: Users, iconBg: 'bg-[#34C759]' },
      { id: 'activity' as AdminSection, label: 'Notifications', icon: Activity, iconBg: 'bg-[#FF3B30]' },
      { id: 'support' as AdminSection, label: 'Support', icon: MessageSquareText, iconBg: 'bg-[#34C759]' },
    ],
  },
  {
    label: 'Store & engagement',
    items: [
      { id: 'reviews' as AdminSection, label: 'Reviews', icon: Star, iconBg: 'bg-[#FF9500]' },
      { id: 'marketing' as AdminSection, label: 'Coupons', icon: Tag, iconBg: 'bg-[#AF52DE]' },
      { id: 'banners' as AdminSection, label: 'Banners', icon: Image, iconBg: 'bg-[#FF9500]' },
      { id: 'notifications' as AdminSection, label: 'Campaigns', icon: Bell, iconBg: 'bg-[#5856D6]' },
    ],
  },
  {
    label: 'Insights',
    items: [
      { id: 'reports' as AdminSection, label: 'Reports', icon: BarChart3, iconBg: 'bg-[#34C759]' },
      { id: 'app-update' as AdminSection, label: 'App update', icon: Rocket, iconBg: 'bg-[#007AFF]' },
    ],
  },
];
const money = (value: number) => `₹${value.toLocaleString('en-IN')}`;
const dateLabel = (value: string | null) =>
  value
    ? new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
    : '—';
const csv = (rows: Array<Record<string, unknown>>) => {
  if (!rows.length) return '';
  const columns = Object.keys(rows[0]);
  const escape = (value: unknown) => {
    const raw = String(value ?? '');
    const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  return [
    columns.map(escape).join(','),
    ...rows.map((row) => columns.map((column) => escape(row[column])).join(',')),
  ].join('\n');
};
const downloadCsv = (filename: string, rows: Array<Record<string, unknown>>) => {
  const content = csv(rows);
  if (!content) return false;
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
};

function StatusPill({ status }: { status: string }) {
  const complete = isOrderComplete(status);
  const cancelled = status === 'CANCELLED';
  const ready = status === 'READY_FOR_PICKUP' || status === 'PICKED_UP';
  const toneClass = complete
    ? 'bg-[#34C759]/12 text-[#1E7E34] ring-[#34C759]/25'
    : cancelled
      ? 'bg-[#FF3B30]/12 text-[#D70015] ring-[#FF3B30]/25'
      : ready
        ? 'bg-[#007AFF]/12 text-[#007AFF] ring-[#007AFF]/25'
        : 'bg-[#FF9500]/14 text-[#B25E00] ring-[#FF9500]/25';
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-[-0.01em] ring-1 ${toneClass}`}>
      <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-current" />
      {getOrderStatusLabel(status)}
    </span>
  );
}
function MetricCard({
  label,
  value,
  sublabel,
  change,
  icon: Icon,
  tone,
  loading = false,
  onClick,
}: {
  label: string;
  value: string;
  sublabel?: string;
  change?: string;
  icon: React.ElementType;
  tone: string;
  loading?: boolean;
  onClick?: () => void;
}) {
  const positive = !change?.startsWith('-');
  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`group relative overflow-hidden rounded-2xl bg-white p-4 text-left ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all duration-200 ${onClick ? 'w-full cursor-pointer hover:bg-[#FAFAFC] active:scale-[0.99]' : ''}`}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className={`ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] ${tone}`}>
          <Icon className="h-[18px] w-[18px] stroke-[2]" />
        </div>
        {change ? (
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums ${positive ? 'bg-[#34C759]/12 text-[#1E7E34]' : 'bg-[#FF3B30]/12 text-[#D70015]'}`}
          >
            {positive ? (
              <ArrowUpRight className="h-3 w-3" />
            ) : (
              <ArrowDownRight className="h-3 w-3" />
            )}
            {change}
          </span>
        ) : onClick ? (
          <ChevronRight className="h-4 w-4 text-[#C7C7CC] transition-transform group-hover:translate-x-0.5 group-hover:text-[#007AFF]" />
        ) : null}
      </div>
      <p className="mt-3 text-[11px] font-medium uppercase tracking-[0.04em] text-[#6E6E73]">{label}</p>
      {loading ? (
        <div className="mt-1.5 h-6 w-24 rounded-lg bg-[#E5E5EA] animate-shimmer" aria-hidden="true" />
      ) : (
        <p className="mt-0.5 text-[22px] font-bold tracking-[-0.02em] text-[#1C1C1E] tabular-nums">{value}</p>
      )}
      {sublabel && (
        <p className="mt-1 truncate text-[12px] font-normal text-[#6E6E73]">{sublabel}</p>
      )}
    </Wrapper>
  );
}
function PageIntro({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-col justify-between gap-3 px-0.5 sm:flex-row sm:items-end">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#6E6E73]">
          {eyebrow}
        </p>
        <h2 className="mt-0.5 text-[26px] font-bold tracking-[-0.025em] leading-[1.15] text-[#1C1C1E] sm:text-[30px]">
          {title}
        </h2>
        <p className="mt-1 max-w-2xl text-[13.5px] font-normal leading-[1.45] text-[#6E6E73]">{description}</p>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export const AdminPanel: React.FC<{ onBackToStore?: () => void }> = ({ onBackToStore }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [section, setSection] = useState<AdminSection>(() => getAdminSectionFromPath(location.pathname) || 'overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');
  const [quickDockOpen, setQuickDockOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [query, setQuery] = useState('');
  const [orderFilter, setOrderFilter] = useState<'All' | OrderStatus>('All');
  const [orders, setOrders] = useState<AdminOrderRecord[]>([]);
  const [products, setProducts] = useState<Product[]>(supabase ? [] : PRODUCTS);
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [customersLoaded, setCustomersLoaded] = useState(false);
  const [metrics, setMetrics] = useState<Record<string, number> | null>(null);
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [activityUnreadCount, setActivityUnreadCount] = useState(0);
  const [adminUserId, setAdminUserId] = useState('');
  const [focusProductId, setFocusProductId] = useState<string | null>(null);
  const [focusCouponId, setFocusCouponId] = useState<string | null>(null);
  const [focusCampaignId, setFocusCampaignId] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    tone?: 'success' | 'error' | 'info' | 'warning';
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [error, setError] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<AdminOrderRecord | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<AdminOrderRecord | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(() => getAdminCustomerIdFromPath(location.pathname));
  const [customerAvatarUrl, setCustomerAvatarUrl] = useState<string | null>(null);
  const selectedCustomer = selectedCustomerId
    ? customers.find((customer) => customer.id === selectedCustomerId) || null
    : null;
  const vehicleEditModelId = getAdminVehicleModelIdFromPath(location.pathname);
  useEffect(() => () => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
  }, []);
  const notify = useCallback((message: string, tone?: 'success' | 'error' | 'info') => {
    setToast({ message, tone });
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2800);
  }, []);
  const refreshRequestIdRef = useRef(0);
  const refresh = useCallback(async () => {
    if (!supabase) {
      setError('Supabase is not configured.');
      return;
    }
    const requestId = ++refreshRequestIdRef.current;
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (requestId !== refreshRequestIdRef.current) return;
    if (authError || !authData.user) {
      setAdminUserId('');
      setError('Administrator session is missing or expired. Sign in again to load this workspace.');
      return;
    }
    setError('');
    const [orderResult, productResult, customerResult, metricResult, notificationResult, activityResult] =
      await Promise.all([
        loadAdminOrders(),
        loadAdminProducts()
          .then((data) => ({ data, error: null as { message: string } | null }))
          .catch((cause: unknown) => ({ data: null, error: { message: cause instanceof Error ? cause.message : 'Unexpected product catalog error.' } })),
        loadAdminCustomers(),
        loadDashboardMetrics(),
        loadAdminNotifications(),
        loadAdminActivityUnreadCount(),
      ]);
    if (requestId !== refreshRequestIdRef.current) return;
    const errors: string[] = [];
    const nextOrders = orderResult.error ? undefined : orderResult.data;
    const nextProducts = productResult.error ? undefined : (productResult.data ?? undefined);
    const nextCustomers = customerResult.error ? undefined : customerResult.data;
    const nextMetrics = metricResult.error ? undefined : (metricResult.data ?? undefined);
    const nextNotifications = notificationResult.error ? undefined : notificationResult.data;
    const nextActivityUnreadCount = activityResult.error ? undefined : activityResult.count;

    if (orderResult.error) errors.push(`Orders: ${orderResult.error.message}`);
    else setOrders(orderResult.data);
    if (productResult.error) errors.push(`Products: ${productResult.error.message}`);
    else if (productResult.data) setProducts(productResult.data);
    if (customerResult.error) errors.push(`Customers: ${customerResult.error.message}`);
    else {
      setCustomers(customerResult.data);
      setCustomersLoaded(true);
    }
    if (metricResult.error) errors.push(`Dashboard: ${metricResult.error.message}`);
    else if (metricResult.data) setMetrics(metricResult.data);
    if (notificationResult.error) errors.push(`Campaigns: ${notificationResult.error.message}`);
    else setNotifications(notificationResult.data);
    if (activityResult.error) errors.push(`Activity: ${activityResult.error.message}`);
    else setActivityUnreadCount(activityResult.count);
    const workspaceKey = `admin:${authData.user.id}:workspace`;
    const previousCache = readSwrCache<AdminWorkspaceCache>(workspaceKey);
    writeSwrCache<AdminWorkspaceCache>(workspaceKey, {
      orders: nextOrders ?? previousCache?.orders ?? [],
      products: nextProducts ?? previousCache?.products ?? (supabase ? [] : PRODUCTS),
      customers: nextCustomers ?? previousCache?.customers ?? [],
      metrics: nextMetrics ?? previousCache?.metrics ?? null,
      notifications: nextNotifications ?? previousCache?.notifications ?? [],
      activityUnreadCount: nextActivityUnreadCount ?? previousCache?.activityUnreadCount ?? 0,
    });
    setError(errors.join(' · '));
  }, []);
  useEffect(() => {
    if (!adminUserId) return;
    const cached = readSwrCache<AdminWorkspaceCache>(`admin:${adminUserId}:workspace`);
    if (cached) {
      setOrders(cached.orders);
      setProducts(cached.products);
      setCustomers(cached.customers);
      setCustomersLoaded(true);
      if (cached.metrics) setMetrics(cached.metrics);
      setNotifications(cached.notifications);
      setActivityUnreadCount(cached.activityUnreadCount);
    }
    void refresh();
    const refreshTimer = window.setInterval(() => void refresh(), 30_000);
    const unsubscribePtr = subscribePullToRefresh(() => refresh());
    return () => {
      window.clearInterval(refreshTimer);
      unsubscribePtr();
    };
  }, [adminUserId, refresh]);
  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let active = true;
    void client.auth.getUser().then(({ data }) => {
      if (active) setAdminUserId(data.user?.id || '');
    });
    const { data: authListener } = client.auth.onAuthStateChange((_event, session) => {
      if (active) setAdminUserId(session?.user.id || '');
    });
    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    if (!supabase || !adminUserId) return;
    const client = supabase;
    const channel = client
      .channel('admin-activity-unread-count')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'admin_activity_events' }, () => {
        void loadAdminActivityUnreadCount().then((result) => {
          if (!result.error) setActivityUnreadCount(result.count);
        });
      })
      .subscribe();
    return () => {
      void client.removeChannel(channel);
    };
  }, [adminUserId]);
  useEffect(() => {
    const customerId = getAdminCustomerIdFromPath(location.pathname);
    setSelectedCustomerId(customerId);
    const orderId = getAdminOrderIdFromPath(location.pathname);
    const productId = getAdminProductIdFromPath(location.pathname);
    const couponId = getAdminCouponIdFromPath(location.pathname);
    if (productId) setFocusProductId(productId);
    if (couponId) setFocusCouponId(couponId);
    const routeSection = getAdminSectionFromPath(location.pathname);
    if (!routeSection) return;
    setSection(routeSection);
    // Keep vehicle model edit deep links; the canonical path below would otherwise
    // bounce /admin/Vehicle/:modelId/edit straight back to the model list.
    const vehicleModelId = getAdminVehicleModelIdFromPath(location.pathname);
    if (customerId || orderId || productId || couponId || vehicleModelId || isAdminNotificationComposePath(location.pathname)) return;
    const requestId = getAdminSupportRequestIdFromPath(location.pathname);
    const canonicalPath = requestId
      ? `${getPathForAdminSection('support')}/${encodeURIComponent(requestId)}`
      : getPathForAdminSection(routeSection);
    if (location.pathname !== canonicalPath) navigate(canonicalPath, { replace: true });
  }, [location.pathname, navigate]);
  useEffect(() => {
    const orderId = getAdminOrderIdFromPath(location.pathname);
    if (!orderId) {
      setSelectedOrder(null);
      return;
    }
    const normalizedId = orderId.replace(/^#/, '').toLowerCase();
    const loadedOrder = orders.find((order) => order.orderNumber.toLowerCase() === normalizedId);
    if (loadedOrder) {
      setSelectedOrder(loadedOrder);
      return;
    }
    let active = true;
    void loadAdminOrderById(orderId).then(({ data, error: loadError }) => {
      if (!active) return;
      if (loadError || !data) {
        notify(loadError?.message || 'That order could not be loaded.');
        navigate(getPathForAdminSection('orders'), { replace: true });
        return;
      }
      setSelectedOrder(data);
    });
    return () => { active = false; };
  }, [location.pathname, navigate, notify, orders]);
  useEffect(() => {
    let active = true;
    if (!selectedCustomerId) {
      setCustomerAvatarUrl(null);
      return () => { active = false; };
    }
    const avatarCacheKey = `admin:customer-avatar:${selectedCustomerId}`;
    const cachedAvatar = readSwrCache<{ url: string | null }>(avatarCacheKey);
    setCustomerAvatarUrl(cachedAvatar ? cachedAvatar.url : null);
    void loadAdminCustomerAvatar(selectedCustomerId)
      .then(({ data, error: avatarError }) => {
        if (!active) return;
        const nextUrl = avatarError ? null : data;
        setCustomerAvatarUrl(nextUrl);
        if (!avatarError) writeSwrCache(avatarCacheKey, { url: nextUrl });
      })
      .catch(() => {
        if (active && !cachedAvatar) setCustomerAvatarUrl(null);
      });
    return () => { active = false; };
  }, [selectedCustomerId]);
  const filteredOrders = useMemo(
    () =>
      orders.filter(
        (order) =>
          (orderFilter === 'All' || order.status === orderFilter) &&
          matchesAdminOrderSearch(order, query),
      ),
    [orders, orderFilter, query],
  );
  const filteredCustomers = useMemo(
    () =>
      customers.filter((customer) =>
        `${customer.name} ${customer.email} ${customer.phone}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [customers, query],
  );
  const goTo = (next: AdminSection) => {
    setSection(next);
    setSidebarOpen(false);
    setQuery('');
    const path = getPathForAdminSection(next);
    if (location.pathname !== path) navigate(path);
  };
  const openOrder = (order: AdminOrderRecord) => {
    setSection('orders');
    setSidebarOpen(false);
    setQuery('');
    setSelectedOrder(order);
    navigate(getPathForAdminOrder(order.orderNumber));
  };
  const openActivityOrder = async (event: AdminActivityEvent) => {
    const orderNumber = String(event.details.order_number || '').replace(/^#/, '');
    let order = orders.find((item) => item.orderNumber === orderNumber) || null;
    if (!order) {
      const result = await loadAdminOrderById(event.entity_id);
      if (result.error || !result.data) {
        notify(result.error?.message || 'That order could not be loaded.');
        return;
      }
      order = result.data;
    }
    openOrder(order);
  };
  const openActivityReview = (event: AdminActivityEvent) => {
    goTo('reviews');
    setQuery(event.entity_id);
  };
  const openActivityCustomer = (event: AdminActivityEvent) => {
    setSelectedCustomerId(event.entity_id);
    setSidebarOpen(false);
    setQuery('');
    navigate(getPathForAdminCustomer(event.entity_id));
  };
  const openActivityProduct = (event: AdminActivityEvent) => {
    setSidebarOpen(false);
    // Deep links carry the product id; the URL shows the human-readable slug.
    const product = products.find((item) => item.id === event.entity_id);
    navigate(getPathForAdminProduct(product?.slug || event.entity_id));
  };
  const openActivityCoupon = (event: AdminActivityEvent) => {
    setSidebarOpen(false);
    navigate(getPathForAdminCoupon(event.entity_id));
  };
  const openActivityCampaign = (event: AdminActivityEvent) => {
    setFocusCampaignId(event.entity_id);
    goTo('notifications');
  };
  const title = (
    {
      overview: 'Dashboard',
      orders: 'Orders',
      products: 'Products',
      vehicle: 'Vehicle models',
      categories: 'Categories',
      customers: 'Customers',
      reviews: 'Reviews',
      marketing: 'Coupons',
      banners: 'Banners',
      notifications: 'Campaigns',
      activity: 'Notifications',
      support: 'Support',
      reports: 'Reports',
      'app-update': 'App update',
      settings: 'Settings',
    } as Record<AdminSection, string>
  )[section];
  const headerTitle = title;
  const exportOrders = () => {
    const ok = downloadCsv(
      `rofig-godi-center-orders-${new Date().toISOString().slice(0, 10)}.csv`,
      filteredOrders.map((order) => ({
        order_id: order.id,
        customer: order.customer,
        phone: order.phone,
        vehicle: order.vehicleModel,
        products: order.items
          .map((item) => `${item.product_name || ''} x${item.quantity || 1}`)
          .join('; '),
        quantity: order.items.reduce((sum, item) => sum + Number(item.quantity || 0), 0),
        total: order.amount,
        payment_status: order.paymentStatus,
        order_status: order.status,
        pickup_store: order.pickupStore,
        created_at: order.createdAt,
      })),
    );
    notify(ok ? 'Orders CSV downloaded' : 'No orders to export');
  };
  const exportCustomers = () => {
    const ok = downloadCsv(
      `rofig-godi-center-customers-${new Date().toISOString().slice(0, 10)}.csv`,
      filteredCustomers.map((customer) => ({
        customer_id: customer.id,
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
        total_orders: customer.orderCount,
        total_spending: customer.totalSpent,
        last_order: customer.lastOrder,
        created_at: customer.createdAt,
      })),
    );
    notify(ok ? 'Customers CSV downloaded' : 'No customers to export');
  };
  const exportReport = () => {
    const ok = downloadCsv(
      `rofig-godi-center-report-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        {
          date: new Date().toISOString(),
          orders: metrics?.total_orders || 0,
          completed_orders: metrics?.completed_orders || 0,
          pending_orders: metrics?.pending_orders || 0,
          cancelled_orders: metrics?.cancelled_orders || 0,
          revenue: metrics?.total_revenue || 0,
          verified_payments: metrics?.verified_payments || 0,
        },
      ],
    );
    notify(ok ? 'Report CSV downloaded' : 'Report unavailable');
  };
  const triggerManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refresh();
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen((prev) => !prev);
      } else if (event.key === 'Escape' && commandOpen) {
        setCommandOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commandOpen]);

  const activeOrderCount = useMemo(
    () =>
      orders.filter(
        (order) => !isOrderComplete(order.status) && order.status !== 'CANCELLED',
      ).length,
    [orders],
  );
  const getNavBadge = (id: AdminSection): { count: number | string; tone: string } | null => {
    if (id === 'orders' && activeOrderCount > 0) {
      return { count: activeOrderCount, tone: 'bg-[#FF9500]/15 text-[#B25E00]' };
    }
    if (id === 'products') {
      return getAdminProductsBadge(products);
    }
    if (id === 'customers' && customers.length > 0) {
      return { count: customers.length, tone: 'bg-[#F2F2F7] text-[#6E6E73]' };
    }
    if (id === 'activity' && activityUnreadCount > 0) {
      return {
        count: activityUnreadCount > 99 ? '99+' : activityUnreadCount,
        tone: 'bg-[#FF3B30] text-white',
      };
    }
    return null;
  };

  const allNavItems = useMemo(
    () => [
      ...navGroups.flatMap((group) =>
        group.items.map((item) => ({ ...item, groupLabel: group.label })),
      ),
      { id: 'settings' as AdminSection, label: 'Settings', icon: Settings, iconBg: 'bg-[#8E8E93]', groupLabel: 'System' },
    ],
    [],
  );

  const matchingCommandSections = useMemo(() => {
    const q = commandQuery.trim().toLowerCase();
    if (!q) return allNavItems;
    return allNavItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.groupLabel.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q),
    );
  }, [allNavItems, commandQuery]);

  const matchingCommandOrders = useMemo(() => {
    const q = commandQuery.trim().toLowerCase();
    if (!q) return orders.slice(0, 3);
    return orders.filter((order) => matchesAdminOrderSearch(order, q)).slice(0, 5);
  }, [orders, commandQuery]);

  return (
    <div className="min-h-dvh w-full max-w-full overflow-x-hidden bg-[#F2F2F7] font-sans text-[#1C1C1E] antialiased selection:bg-[#007AFF] selection:text-white">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/30 backdrop-blur-[2px] transition-opacity lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Apple iPadOS Settings Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[248px] max-w-[85vw] flex-col border-r border-black/[0.08] bg-[#F2F2F7] px-3 py-3.5 transition-transform duration-200 lg:translate-x-0 ${sidebarOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'}`}
      >
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="ios-icon-tile grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[#007AFF] text-[12px] font-bold text-white">
              RG
            </span>
            <div className="min-w-0">
              <p className="truncate text-[14px] font-bold tracking-[-0.015em] text-[#1C1C1E]">
                Rofik Godi
              </p>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#6E6E73]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#34C759]" />
                Admin Console
              </span>
            </div>
          </div>
          <button
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-black/[0.06] text-[#6E6E73] hover:bg-black/[0.1] hover:text-[#1C1C1E] lg:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* iOS Search / Quick Jump Field */}
        <button
          type="button"
          onClick={() => {
            setSidebarOpen(false);
            setCommandOpen(true);
          }}
          className="mt-3 flex w-full items-center justify-between rounded-[10px] bg-black/[0.06] px-2.5 py-2 text-left text-[13px] font-normal text-[#6E6E73] transition hover:bg-black/[0.09] hover:text-[#1C1C1E]"
        >
          <span className="flex items-center gap-1.5">
            <Search className="h-3.5 w-3.5 text-[#8E8E93]" />
            <span>Quick jump…</span>
          </span>
          <kbd className="rounded-[5px] bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#6E6E73] shadow-[0_1px_1px_rgba(0,0,0,0.06)]">
            ⌘K
          </kbd>
        </button>

        <div className="mt-4 flex-1 space-y-4 overflow-y-auto pr-0.5">
          {navGroups.map((group) => (
            <div key={group.label}>
              <p className="mb-1.5 px-3 text-[11px] font-medium uppercase tracking-[0.04em] text-[#6E6E73]">
                {group.label}
              </p>
              <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] divide-y divide-[#E5E5EA]">
                {group.items.map(({ id, label, icon: Icon, iconBg }) => {
                  const active = section === id;
                  const badge = getNavBadge(id);
                  return (
                    <button
                      key={id}
                      onClick={() => goTo(id)}
                      aria-current={active ? 'page' : undefined}
                      className={`group relative flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[13px] transition-colors ${
                        active
                          ? 'bg-[#007AFF]/12 font-semibold text-[#007AFF]'
                          : 'font-medium text-[#1C1C1E] hover:bg-[#F9F9FB]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-white ${iconBg}`}
                        >
                          <Icon className="h-[18px] w-[18px] stroke-[2]" />
                        </span>
                        <span className="truncate">{label}</span>
                      </span>
                      {badge && (
                        <span
                          className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${badge.tone}`}
                        >
                          {badge.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-3 overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] divide-y divide-[#E5E5EA]">
          <button
            onClick={() => goTo('settings')}
            aria-current={section === 'settings' ? 'page' : undefined}
            className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] transition-colors ${
              section === 'settings'
                ? 'bg-[#007AFF]/12 font-semibold text-[#007AFF]'
                : 'font-medium text-[#1C1C1E] hover:bg-[#F9F9FB]'
            }`}
          >
            <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#8E8E93] text-white">
              <Settings className="h-[18px] w-[18px] stroke-[2]" />
            </span>
            <span>Settings</span>
          </button>
          <button
            onClick={onBackToStore}
            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[13px] font-medium text-[#1C1C1E] transition-colors hover:bg-[#F9F9FB]"
          >
            <span className="flex items-center gap-2.5">
              <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#007AFF] text-white">
                <ShoppingBag className="h-[18px] w-[18px] stroke-[2]" />
              </span>
              <span>Back to storefront</span>
            </span>
            <ExternalLink className="h-3.5 w-3.5 text-[#C7C7CC]" />
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div
        className={
          section === 'support'
            ? 'flex h-[100dvh] min-w-0 flex-col overflow-hidden lg:pl-[248px]'
            : 'min-w-0 lg:pl-[248px]'
        }
      >
        <header className="sticky top-0 z-30 shrink-0 border-b border-black/[0.08] bg-[#F2F2F7]/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
          <div className="flex min-h-[54px] items-center justify-between gap-2 px-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-[#007AFF] ring-1 ring-black/[0.06] hover:bg-[#F9F9FB] active:scale-95 lg:hidden"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="h-4.5 w-4.5" />
            </button>
            <div className="min-w-0">
              <p className="hidden text-[10.5px] font-medium text-[#6E6E73] sm:block">
                Rofik Godi Workspace
              </p>
              <h1 className="truncate text-[17px] font-semibold tracking-[-0.015em] text-[#1C1C1E]">{headerTitle}</h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {/* Global Search Box */}
            <div className="hidden items-center gap-2 rounded-[10px] bg-black/[0.06] px-3 py-1.5 transition focus-within:bg-white focus-within:ring-2 focus-within:ring-[#007AFF]/35 md:flex">
              <Search className="h-3.5 w-3.5 text-[#8E8E93]" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search orders or customers..."
                className="w-44 bg-transparent text-[13px] font-normal text-[#1C1C1E] outline-none placeholder:text-[#8E8E93]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="rounded-full bg-black/[0.1] p-0.5 text-[#6E6E73] hover:text-[#1C1C1E]"
                  aria-label="Clear search"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            {/* Command Palette Button */}
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              title="Open Quick Command Palette (Ctrl+K)"
              aria-label="Open Quick Command Palette"
              className="inline-flex min-h-9 h-9 items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[12px] font-semibold text-[#1C1C1E] ring-1 ring-black/[0.06] transition hover:bg-[#FAFAFC] active:scale-95"
            >
              <Command className="h-3.5 w-3.5 text-[#007AFF]" />
              <span className="hidden sm:inline">Jump</span>
              <kbd className="hidden rounded bg-[#F2F2F7] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#6E6E73] lg:inline">
                ⌘K
              </kbd>
            </button>

            {/* Manual Workspace Sync Button */}
            <button
              type="button"
              onClick={() => void triggerManualRefresh()}
              disabled={isRefreshing}
              title="Refresh live workspace data"
              aria-label="Refresh workspace"
              className="grid h-9 w-9 place-items-center rounded-full bg-white text-[#007AFF] ring-1 ring-black/[0.06] transition hover:bg-[#FAFAFC] active:scale-95 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            </button>

            {/* Activity Notification Bell */}
            <div className="relative">
              <button
                onClick={() => goTo('activity')}
                aria-label={`Open activity notifications${activityUnreadCount ? `, ${activityUnreadCount} unread` : ''}`}
                className="relative grid h-9 w-9 place-items-center rounded-full bg-white text-[#1C1C1E] ring-1 ring-black/[0.06] transition hover:text-[#007AFF] active:scale-95"
              >
                <Bell className="h-4 w-4" />
                {activityUnreadCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full border-2 border-white bg-[#FF3B30] px-1 py-0.5 text-[9px] font-bold leading-none text-white tabular-nums">
                    {activityUnreadCount > 99 ? '99+' : activityUnreadCount}
                  </span>
                )}
              </button>
            </div>

            <button
              onClick={() => onBackToStore ? onBackToStore() : navigate('/home')}
              className="hidden min-h-9 items-center gap-1.5 rounded-full bg-[#007AFF] px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-[0_2px_8px_-2px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6] active:scale-95 sm:inline-flex"
            >
              <Store className="h-3.5 w-3.5" />
              Preview store
            </button>
          </div>
          </div>
        </header>

        <div className={section === 'support' ? 'relative flex min-h-0 flex-1 flex-col' : 'relative'}>
          <main
            className={
              section === 'support'
                ? 'relative z-10 flex min-h-0 w-full min-w-0 flex-1 flex-col p-0'
                : 'relative z-10 mx-auto w-full min-w-0 max-w-[1320px] p-3.5 pb-[max(5rem,calc(4.5rem+env(safe-area-inset-bottom)))] sm:p-5 md:p-6 md:pb-20'
            }
          >
          {error && (
            <div
              className={`${
                section === 'support' ? 'm-3' : 'mb-4'
              } flex flex-wrap items-center justify-between gap-2.5 rounded-2xl bg-white px-4 py-3 text-[13px] font-medium text-[#D70015] ring-1 ring-[#FF3B30]/25 shadow-[0_1px_2px_rgba(0,0,0,0.03)]`}
            >
              <span className="flex items-center gap-2.5">
                <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#FF3B30] text-white">
                  <AlertTriangle className="h-[18px] w-[18px] stroke-[2]" />
                </span>
                {error}
              </span>
              <button
                onClick={() => void triggerManualRefresh()}
                className="rounded-full bg-[#007AFF] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#0066D6]"
              >
                Retry
              </button>
            </div>
          )}
          {section === 'overview' && (
            <Overview
              metrics={metrics}
              orders={orders}
              products={products}
              onExport={exportReport}
              onNavigate={goTo}
              onOpenOrder={openOrder}
            />
          )}
          {section === 'orders' && (
            <OrdersView
              orders={filteredOrders}
              allOrders={orders}
              products={products}
              filter={orderFilter}
              setFilter={setOrderFilter}
              onExport={exportOrders}
              onRefresh={() => void triggerManualRefresh()}
              onSelect={openOrder}
              onOpenInvoice={setInvoiceOrder}
              notify={notify}
            />
          )}
          {section === 'products' && (
            <div className="space-y-5">
              <AdminProductManager
                initialProducts={products}
                onProductsChange={setProducts}
                notify={notify}
                customers={customers}
                focusProductId={focusProductId}
                onFocusHandled={() => setFocusProductId(null)}
              />
            </div>
          )}
          {section === 'vehicle' &&
            (vehicleEditModelId ? (
              <AdminVehicleModelEdit modelId={vehicleEditModelId} notify={notify} />
            ) : (
              <AdminVehicleCatalogManager notify={notify} />
            ))}
          {section === 'categories' && (
            <AdminCategoriesManager products={products} notify={notify} />
          )}
          {section === 'activity' && (
            <AdminActivityView
              onViewOrder={openActivityOrder}
              onViewReview={openActivityReview}
              onViewCustomer={openActivityCustomer}
              onViewProduct={openActivityProduct}
              onViewCoupon={openActivityCoupon}
              onViewCampaign={openActivityCampaign}
              adminUserId={adminUserId}
              notify={notify}
            />
          )}
          {section === 'support' && (
            <AdminSupportInbox
              adminUserId={adminUserId}
              customers={customers}
              orders={orders}
              initialSupportRequestId={getAdminSupportRequestIdFromPath(location.pathname)}
              onSelectRequest={(requestId) => {
                const nextPath = requestId
                  ? `${getPathForAdminSection('support')}/${encodeURIComponent(requestId)}`
                  : getPathForAdminSection('support');
                if (location.pathname !== nextPath) navigate(nextPath);
              }}
              onOpenCustomer={(customerId) => {
                setSelectedCustomerId(customerId);
                navigate(getPathForAdminCustomer(customerId));
              }}
              onOpenOrder={(orderNumber) => {
                const normalized = orderNumber.replace(/^#/, '').toLowerCase();
                const found = orders.find((item) => item.orderNumber.toLowerCase() === normalized);
                if (found) openOrder(found);
                else navigate(getPathForAdminOrder(orderNumber));
              }}
              notify={notify}
            />
          )}
          {section === 'customers' &&
            (selectedCustomerId ? (
              <AdminCustomerProfile
                customer={selectedCustomer}
                customerId={selectedCustomerId}
                avatarUrl={customerAvatarUrl}
                orders={orders}
                products={products}
                isLoading={!customersLoaded}
                onBack={() => navigate(getPathForAdminSection('customers'))}
                onOpenOrder={openOrder}
              />
            ) : (
              <CustomersView
                customers={filteredCustomers}
                isLoading={!customersLoaded}
                onExport={exportCustomers}
                onSelect={(customer) => {
                  setSelectedCustomerId(customer.id);
                  navigate(getPathForAdminCustomer(customer.id));
                }}
              />
            ))}
          {section === 'reviews' && <AdminReviewsView notify={notify} query={query} />}
          {section === 'marketing' && (
            <CouponManagement
              notify={notify}
              focusCouponId={focusCouponId}
              onFocusHandled={() => setFocusCouponId(null)}
            />
          )}
          {section === 'banners' && <BannersView notify={notify} />}
          {section === 'notifications' && (
            <NotificationsView
              notifications={notifications}
              customers={customers}
              notify={notify}
              onCampaignDeleted={(campaignId) =>
                setNotifications((items) => items.filter((item) => item.campaign_id !== campaignId))
              }
              onRead={async (id) => {
                const result = await markAdminNotificationRead(id);
                if (result.error) notify(result.error.message);
                else
                  setNotifications((items) =>
                    items.map((item) =>
                      item.id === id ? { ...item, read_at: new Date().toISOString() } : item,
                    ),
                  );
              }}
              onReadAll={async () => {
                const result = await markAllAdminNotificationsRead();
                if (result.error) notify(result.error.message);
                else
                  setNotifications((items) =>
                    items.map((item) => ({
                      ...item,
                      read_at: item.read_at || new Date().toISOString(),
                    })),
                  );
              }}
              focusCampaignId={focusCampaignId}
              onFocusHandled={() => setFocusCampaignId(null)}
            />
          )}
          {section === 'reports' && (
            <ReportsView
              metrics={metrics}
              orders={orders}
              products={products}
              onExport={exportReport}
              onNavigate={goTo}
            />
          )}
          {section === 'app-update' && <AdminAppUpdate notify={notify} />}
          {section === 'settings' && (
            <SettingsAdmin
              notify={notify}
              productCount={products.length}
              onSignOut={async () => {
                const client = supabase;
                await signOutCurrentDevice(client ? (options) => client.auth.signOut(options) : null);
                onBackToStore?.();
              }}
            />
          )}
        </main>
        </div>
      </div>

      {/* Floating Apple iOS Quick-Action Menu */}
      {section !== 'support' && (
        <div className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-40 flex flex-col items-end gap-2 sm:right-5">
          {quickDockOpen && (
            <div className="mb-1 flex w-60 max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.08] shadow-[0_12px_36px_-8px_rgba(0,0,0,0.18)] divide-y divide-[#E5E5EA]">
              <p className="bg-[#F2F2F7] px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6E6E73]">
                Quick Actions
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuickDockOpen(false);
                  goTo('orders');
                }}
                className="flex min-h-10 items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-medium text-[#1C1C1E] transition hover:bg-[#F9F9FB]"
              >
                <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#FF9500] text-white">
                  <ClipboardList className="h-[18px] w-[18px] stroke-[2]" />
                </span>
                <span>Order Queue ({activeOrderCount} active)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuickDockOpen(false);
                  goTo('products');
                }}
                className="flex min-h-10 items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-medium text-[#1C1C1E] transition hover:bg-[#F9F9FB]"
              >
                <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#5856D6] text-white">
                  <Package className="h-[18px] w-[18px] stroke-[2]" />
                </span>
                <span>Manage Products ({products.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuickDockOpen(false);
                  goTo('marketing');
                }}
                className="flex min-h-10 items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-medium text-[#1C1C1E] transition hover:bg-[#F9F9FB]"
              >
                <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#AF52DE] text-white">
                  <Tag className="h-[18px] w-[18px] stroke-[2]" />
                </span>
                <span>Create / Edit Coupons</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuickDockOpen(false);
                  exportOrders();
                }}
                className="flex min-h-10 items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-medium text-[#1C1C1E] transition hover:bg-[#F9F9FB]"
              >
                <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#34C759] text-white">
                  <Download className="h-[18px] w-[18px] stroke-[2]" />
                </span>
                <span>Export Orders CSV</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuickDockOpen(false);
                  setCommandOpen(true);
                }}
                className="flex min-h-10 items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-semibold text-[#007AFF] transition hover:bg-[#007AFF]/5"
              >
                <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#007AFF] text-white">
                  <Command className="h-[18px] w-[18px] stroke-[2]" />
                </span>
                <span>Command Palette (⌘K)</span>
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => setQuickDockOpen((prev) => !prev)}
            aria-label="Toggle quick actions toolbar"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#007AFF] px-4 py-2 text-[13px] font-semibold text-white shadow-[0_6px_18px_-4px_rgba(0,122,255,0.5)] transition hover:bg-[#0066D6] active:scale-95"
          >
            {quickDockOpen ? <X className="h-4 w-4" /> : <Zap className="h-4 w-4" />}
            <span className="hidden sm:inline">{quickDockOpen ? 'Close' : 'Quick Actions'}</span>
          </button>
        </div>
      )}

      {/* Command Palette Modal (Ctrl+K / Cmd+K) */}
      {commandOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-hidden bg-black/35 p-3 pt-10 backdrop-blur-[2px] sm:p-4 sm:pt-14"
          onClick={() => setCommandOpen(false)}
        >
          <div
            className="flex max-h-[82dvh] w-full max-w-full flex-col overflow-hidden rounded-2xl bg-[#F2F2F7] ring-1 ring-black/[0.08] shadow-2xl sm:max-w-lg"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex shrink-0 items-center gap-2.5 border-b border-black/[0.08] bg-white px-4 py-3">
              <Search className="h-4 w-4 shrink-0 text-[#007AFF]" />
              <input
                autoFocus
                value={commandQuery}
                onChange={(event) => setCommandQuery(event.target.value)}
                placeholder="Jump to any section, search order #, customer name..."
                className="min-h-8 min-w-0 flex-1 bg-transparent text-[15px] font-normal text-[#1C1C1E] outline-none placeholder:text-[#8E8E93]"
              />
              <button
                type="button"
                onClick={() => setCommandOpen(false)}
                className="min-h-8 shrink-0 rounded-lg bg-[#F2F2F7] px-2.5 py-1 text-[11px] font-semibold text-[#6E6E73] hover:bg-[#E5E5EA]"
              >
                ESC
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden p-3.5">
              <div>
                <p className="px-2 pb-1.5 text-[11px] font-medium uppercase tracking-[0.04em] text-[#6E6E73]">
                  Admin Sections
                </p>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {matchingCommandSections.map(({ id, label, icon: Icon, iconBg, groupLabel }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setCommandOpen(false);
                        setCommandQuery('');
                        goTo(id);
                      }}
                      className={`flex min-h-10 min-w-0 items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[13px] transition ${
                        section === id
                          ? 'bg-[#007AFF]/12 font-semibold text-[#007AFF] ring-1 ring-[#007AFF]/20'
                          : 'bg-white font-medium text-[#1C1C1E] ring-1 ring-black/[0.04] hover:bg-[#FAFAFC]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span className={`ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-white ${iconBg}`}>
                          <Icon className="h-[18px] w-[18px] stroke-[2]" />
                        </span>
                        <span className="truncate">{label}</span>
                      </span>
                      <span className="shrink-0 text-[10.5px] font-normal text-[#8E8E93]">{groupLabel}</span>
                    </button>
                  ))}
                </div>
              </div>

              {matchingCommandOrders.length > 0 && (
                <div>
                  <p className="px-2 pb-1.5 text-[11px] font-medium uppercase tracking-[0.04em] text-[#6E6E73]">
                    Matching Orders
                  </p>
                  <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] divide-y divide-[#E5E5EA]">
                    {matchingCommandOrders.map((order) => (
                      <button
                        key={order.id}
                        type="button"
                        onClick={() => {
                          setCommandOpen(false);
                          setCommandQuery('');
                          openOrder(order);
                        }}
                        className="flex min-h-11 w-full min-w-0 flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-left text-[13px] transition hover:bg-[#F9F9FB]"
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-semibold text-[#1C1C1E]">{order.id}</span>
                          <span className="ml-2 font-medium text-[#6E6E73]">{order.customer}</span>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="font-semibold tabular-nums text-[#1C1C1E]">{money(order.amount)}</span>
                          <StatusPill status={order.status} />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {selectedOrder && (
        <OrderDetails
          order={selectedOrder}
          products={products}
          onClose={() => {
            setSelectedOrder(null);
            navigate(getPathForAdminSection('orders'));
          }}
          onChanged={() => {
            void refresh();
          }}
          notify={notify}
        />
      )}
      {invoiceOrder && (
        <div className="fixed inset-0 z-[60] overflow-y-auto overflow-x-hidden">
          <InvoiceTemplate
            order={toCustomerOrderRecord(invoiceOrder)}
            products={products}
            onClose={() => setInvoiceOrder(null)}
          />
        </div>
      )}
      <IosToast
        open={Boolean(toast)}
        message={toast?.message}
        tone={toast?.tone}
        variant="hud"
        placement="bottom"
        zIndexClass="z-50"
        onDismiss={() => {
          if (toastTimerRef.current !== null) {
            window.clearTimeout(toastTimerRef.current);
            toastTimerRef.current = null;
          }
          setToast(null);
        }}
        testId="admin-toast"
      />
    </div>
  );
};

function Overview({
  metrics,
  orders,
  products,
  onExport,
  onNavigate,
  onOpenOrder,
}: {
  metrics: Record<string, number> | null;
  orders: AdminOrderRecord[];
  products: Product[];
  onExport: () => void;
  onNavigate: (section: AdminSection) => void;
  onOpenOrder: (order: AdminOrderRecord) => void;
}) {
  const salesDays = Array.from({ length: 7 }, (_, index) => {
    const day = new Date();
    day.setHours(0, 0, 0, 0);
    day.setDate(day.getDate() - (6 - index));
    const key = day.toDateString();
    const amount = orders
      .filter((order) => new Date(order.createdAt).toDateString() === key)
      .filter(
        (order) =>
          order.status !== 'CANCELLED' &&
          (order.paymentStatus === 'PAID' || isOrderComplete(order.status)),
      )
      .reduce((total, order) => total + order.amount, 0);
    return { label: day.toLocaleDateString('en-IN', { weekday: 'short' }), amount };
  });
  const totalSevenDaySales = salesDays.reduce((sum, day) => sum + day.amount, 0);
  const maxSales = Math.max(1, ...salesDays.map((day) => day.amount));
  const productsById = new Map(products.map((product) => [product.id, product]));
  const productsByName = new Map(
    products.map((product) => [product.title.trim().toLowerCase(), product]),
  );
  const topProducts = new Map<
    string,
    { key: string; name: string; quantity: number; revenue: number; image: string | null }
  >();
  orders
    .filter((order) => order.status !== 'CANCELLED')
    .forEach((order) =>
      order.items.forEach((item) => {
        const rawName = (item.product_name || 'Product').trim() || 'Product';
        const normalizedName = rawName.toLowerCase();
        const matchedProduct =
          (item.product_id ? productsById.get(item.product_id) : undefined) ||
          productsByName.get(normalizedName);
        const key = matchedProduct?.id || normalizedName;
        const current = topProducts.get(key);
        const quantity = Math.max(0, Number(item.quantity ?? 1));
        const revenue = Number(item.unit_price || 0) * quantity;
      const resolvedImage = resolveOrderItemProductImage(item, productsById, productsByName);
      if (current) {
        current.quantity += quantity;
        current.revenue += revenue;
        if (!current.image && resolvedImage) current.image = resolvedImage;
      } else {
        topProducts.set(key, {
          key,
          name: matchedProduct?.title || rawName,
          quantity,
          revenue,
          image: resolvedImage,
        });
      }
    }),
  );
  const bestsellers = [...topProducts.values()]
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5);
  const maxBestsellerQty = Math.max(1, ...bestsellers.map((item) => item.quantity));

  const statuses: Array<{ key: OrderStatus; label: string; color: string }> = [
    { key: 'NEW', label: 'New', color: '#FF9500' },
    { key: 'CONFIRMED', label: 'Confirmed', color: '#007AFF' },
    { key: 'PREPARING', label: 'Preparing', color: '#5856D6' },
    { key: 'READY_FOR_PICKUP', label: 'Ready', color: '#30B0C7' },
    { key: 'PICKED_UP', label: 'Picked up', color: '#34C759' },
    { key: 'COMPLETED', label: 'Completed', color: '#248A3D' },
    { key: 'CANCELLED', label: 'Cancelled', color: '#FF3B30' },
  ];
  const statusTotal = orders.length || 1;
  let sweep = 0;
  const statusGradient = orders.length
    ? statuses
        .map(({ key, color }) => {
          const start = sweep;
          sweep += (orders.filter((order) => order.status === key).length / statusTotal) * 100;
          return `${color} ${start}% ${sweep}%`;
        })
        .join(', ')
    : '#E5E5EA 0% 100%';

  const activeQueueCount = orders.filter(
    (order) => !isOrderComplete(order.status) && order.status !== 'CANCELLED',
  ).length;
  const inStockCount = products.filter((product) => product.inStock).length;

  return (
    <>
      <PageIntro
        eyebrow="Rofik Godi Centre · Store operations"
        title="Dashboard"
        description="A live snapshot of orders, revenue and catalog activity."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[12px] font-semibold text-[#1C1C1E] ring-1 ring-black/[0.08] transition hover:bg-[#FAFAFC]"
            >
              <ClipboardList className="h-3.5 w-3.5 text-[#FF9500]" />
              Order Queue ({activeQueueCount})
            </button>
            <button
              onClick={onExport}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#007AFF] px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-[0_2px_8px_-2px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6]"
            >
              <Download className="h-3.5 w-3.5" />
              Export report
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Total orders"
          value={String(metrics?.total_orders ?? orders.length)}
          sublabel={`${activeQueueCount} active in pickup queue`}
          icon={ClipboardList}
          tone="bg-[#FF9500] text-white"
          onClick={() => onNavigate('orders')}
        />
        <MetricCard
          label="Total revenue"
          value={metrics ? money(metrics.total_revenue) : '—'}
          sublabel={metrics ? `${metrics.verified_payments ?? 0} verified payments` : 'Syncing revenue ledger'}
          icon={Wallet}
          tone="bg-[#34C759] text-white"
          onClick={() => onNavigate('reports')}
        />
        <MetricCard
          label="Total customers"
          value={String(metrics?.total_customers ?? '—')}
          sublabel="Registered store accounts"
          icon={Users}
          tone="bg-[#007AFF] text-white"
          onClick={() => onNavigate('customers')}
        />
        <MetricCard
          label="Total products"
          value={String(metrics?.total_products ?? products.length)}
          sublabel={`${inStockCount} published in storefront`}
          icon={Package}
          tone="bg-[#5856D6] text-white"
          onClick={() => onNavigate('products')}
        />
      </div>

      {(() => {
        const outOfStock = products.filter(
          (product) => !product.inStock || (product.stockQuantity != null && product.stockQuantity <= 0),
        );
        const lowStock = products.filter(
          (product) =>
            product.inStock &&
            product.stockQuantity != null &&
            product.stockQuantity > 0 &&
            product.stockQuantity <= (product.lowStockThreshold ?? 5),
        );
        if (!outOfStock.length && !lowStock.length) return null;
        return (
          <section className="mt-4 overflow-hidden rounded-2xl bg-white p-4 ring-1 ring-[#FF9500]/30 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="flex flex-wrap items-start justify-between gap-2.5">
              <div className="flex items-start gap-2.5">
                <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#FF9500] text-white">
                  <AlertTriangle className="h-[18px] w-[18px] stroke-[2]" />
                </span>
                <div>
                  <h3 className="text-[14px] font-semibold text-[#1C1C1E]">Inventory alerts</h3>
                  <p className="mt-0.5 text-[12px] font-normal text-[#6E6E73]">
                    {outOfStock.length + lowStock.length}{' '}
                    {outOfStock.length + lowStock.length === 1 ? 'product needs' : 'products need'}{' '}
                    attention — out of stock or running low.
                  </p>
                </div>
              </div>
              <button
                onClick={() => onNavigate('products')}
                className="shrink-0 rounded-full bg-[#007AFF] px-3.5 py-1.5 text-[12px] font-semibold text-white transition hover:bg-[#0066D6]"
              >
                Manage products
              </button>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {[...outOfStock, ...lowStock].slice(0, 6).map((product) => {
                const out = !product.inStock || (product.stockQuantity != null && product.stockQuantity <= 0);
                return (
                  <div
                    key={product.id}
                    className="flex min-w-0 items-center justify-between gap-2 rounded-xl bg-[#F2F2F7] px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      {product.image ? (
                        <img
                          src={product.image}
                          alt=""
                          className="h-7 w-7 shrink-0 rounded-lg object-cover bg-white"
                        />
                      ) : (
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-white text-[#8E8E93]">
                          <Package className="h-3.5 w-3.5" />
                        </span>
                      )}
                      <span className="min-w-0 truncate text-[12.5px] font-medium text-[#1C1C1E]">
                        {product.title}
                      </span>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums ${
                        out ? 'bg-[#FF3B30]/12 text-[#D70015]' : 'bg-[#FF9500]/15 text-[#B25E00]'
                      }`}
                    >
                      {out ? 'Out of stock' : `Only ${product.stockQuantity} left`}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })()}

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[1.5fr_1fr]">
        <section className="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#007AFF] text-white">
                  <TrendingUp className="h-[18px] w-[18px] stroke-[2]" />
                </span>
                <h3 className="text-[15px] font-semibold text-[#1C1C1E]">Sales overview</h3>
              </div>
              <p className="mt-1 text-[12px] font-normal text-[#6E6E73]">
                Paid or completed orders · last 7 days
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="rounded-full bg-[#34C759]/12 px-2.5 py-0.5 text-[12px] font-semibold text-[#1E7E34] tabular-nums">
                ₹ {totalSevenDaySales.toLocaleString('en-IN')}
              </span>
            </div>
          </div>
          <div
            className="mt-4 flex h-36 w-full min-w-0 items-end gap-1.5 overflow-x-auto rounded-xl bg-[#F2F2F7] p-2.5 sm:gap-2.5 sm:p-3"
            role="img"
            aria-label="Seven-day sales bar chart"
          >
            {salesDays.map((day) => {
              const barPct = Math.max(8, (day.amount / maxSales) * 100);
              return (
                <div
                  key={day.label}
                  className="group flex h-full min-w-[30px] flex-1 flex-col items-center justify-end gap-1.5"
                >
                  <span className="max-w-full truncate text-[10px] font-semibold text-[#6E6E73] tabular-nums transition-colors group-hover:text-[#007AFF]">
                    {day.amount ? money(day.amount) : '—'}
                  </span>
                  <div className="relative flex w-full flex-1 items-end justify-center">
                    <div
                      className={`w-full max-w-[36px] rounded-t-lg transition-colors duration-200 ${
                        day.amount > 0
                          ? 'bg-[#007AFF] group-hover:bg-[#0066D6]'
                          : 'bg-[#D1D1D6]'
                      }`}
                      style={{ height: `${barPct}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-semibold uppercase tracking-[0.04em] text-[#6E6E73]">
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="mt-2.5 text-[11px] font-normal text-[#8E8E93]">
            Sales chart uses the latest 100 order records available to this dashboard.
          </p>
        </section>

        <section className="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold text-[#1C1C1E]">Order status</h3>
              <p className="mt-0.5 text-[12px] font-normal text-[#6E6E73]">
                Latest {orders.length} orders
              </p>
            </div>
            <button
              onClick={() => onNavigate('orders')}
              className="min-h-8 shrink-0 rounded-full bg-[#007AFF]/10 px-3 py-1 text-[12px] font-semibold text-[#007AFF] transition hover:bg-[#007AFF]/18"
            >
              View all
            </button>
          </div>
          <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row">
            <div
              className="grid h-28 w-28 shrink-0 place-items-center rounded-full p-2.5"
              style={{ background: `conic-gradient(${statusGradient})` }}
            >
              <div className="grid h-18 w-18 place-items-center rounded-full bg-white text-center shadow-xs">
                <span>
                  <b className="block text-[18px] font-bold text-[#1C1C1E] tabular-nums">
                    {orders.length}
                  </b>
                  <small className="text-[10px] font-medium uppercase tracking-[0.04em] text-[#8E8E93]">
                    orders
                  </small>
                </span>
              </div>
            </div>
            <div className="grid w-full min-w-0 flex-1 grid-cols-1 gap-x-2.5 gap-y-1.5 sm:grid-cols-2">
              {statuses.map((status) => {
                const count = orders.filter((order) => order.status === status.key).length;
                return (
                  <div
                    key={status.key}
                    className="flex min-w-0 items-center gap-1.5 rounded-xl bg-[#F2F2F7] px-2.5 py-1.5 text-[11.5px] font-medium text-[#6E6E73]"
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: status.color }}
                    />
                    <span className="truncate">{status.label}</span>
                    <b className="ml-auto font-semibold text-[#1C1C1E] tabular-nums">{count}</b>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <section className="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold text-[#1C1C1E]">Recent orders</h3>
              <p className="mt-0.5 text-[12px] font-normal text-[#6E6E73]">
                Tap any order to inspect items or update status
              </p>
            </div>
            <button
              onClick={() => onNavigate('orders')}
              className="min-h-8 shrink-0 rounded-full bg-[#007AFF]/10 px-3 py-1 text-[12px] font-semibold text-[#007AFF] transition hover:bg-[#007AFF]/18"
            >
              See all
            </button>
          </div>
          <div className="mt-3 divide-y divide-[#E5E5EA]">
            {orders.slice(0, 5).map((order) => (
              <button
                key={order.id}
                onClick={() => onOpenOrder(order)}
                className="group flex w-full min-w-0 items-center justify-between gap-2.5 py-2.5 text-left transition hover:bg-[#F9F9FB]"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <AdminCustomerAvatar
                    name={order.customer}
                    initials={order.initials || 'RG'}
                    avatarUrl={order.customerAvatarUrl}
                    className="h-9 w-9 rounded-full bg-[#007AFF]/12 text-[#007AFF]"
                    textClassName="font-mono text-[11px] font-bold"
                  />
                  <span className="min-w-0">
                    <b className="block truncate text-[13px] font-semibold text-[#1C1C1E]">
                      <span className="font-mono">{order.id}</span> · {order.customer}
                    </b>
                    <small className="text-[11.5px] font-normal text-[#8E8E93]">
                      {dateLabel(order.createdAt)}
                    </small>
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2 text-right">
                  <span>
                    <b className="block text-[13px] font-semibold text-[#1C1C1E] tabular-nums">
                      {money(order.amount)}
                    </b>
                    <small className="text-[11px] font-medium text-[#6E6E73]">
                      {getOrderStatusLabel(order.status)}
                    </small>
                  </span>
                  <ChevronRight className="h-4 w-4 text-[#C7C7CC] transition-transform group-hover:translate-x-0.5 group-hover:text-[#007AFF]" />
                </span>
              </button>
            ))}
            {!orders.length && (
              <p className="py-8 text-center text-[13px] font-normal text-[#8E8E93]">No orders yet</p>
            )}
          </div>
        </section>

        <section className="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold text-[#1C1C1E]">Top products</h3>
              <p className="mt-0.5 text-[12px] font-normal text-[#6E6E73]">
                Highest velocity seat covers &amp; accessories
              </p>
            </div>
            <button
              onClick={() => onNavigate('products')}
              className="min-h-8 shrink-0 rounded-full bg-[#007AFF]/10 px-3 py-1 text-[12px] font-semibold text-[#007AFF] transition hover:bg-[#007AFF]/18"
            >
              Manage
            </button>
          </div>
          <div className="mt-3 divide-y divide-[#E5E5EA]">
            {bestsellers.map((product, index) => {
              const pct = Math.max(12, Math.round((product.quantity / maxBestsellerQty) * 100));
              return (
                <div key={product.key} className="py-2.5">
                  <div className="flex items-center gap-2.5">
                    <div className="relative shrink-0">
                      <div className="grid h-10 w-10 place-items-center overflow-hidden rounded-xl bg-[#F2F2F7] ring-1 ring-black/[0.05]">
                        {product.image ? (
                          <img
                            src={product.image}
                            alt={product.name}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Package className="h-4 w-4 text-[#8E8E93]" />
                        )}
                      </div>
                      <span className="absolute -left-1.5 -top-1.5 grid h-4.5 w-4.5 place-items-center rounded-md bg-[#007AFF] font-mono text-[9.5px] font-bold text-white ring-2 ring-white">
                        0{index + 1}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                        <span className="min-w-0 truncate text-[13px] font-semibold text-[#1C1C1E]">
                          {product.name}
                        </span>
                        <span className="shrink-0 text-right">
                          <b className="text-[12.5px] font-semibold text-[#1C1C1E] tabular-nums">
                            {product.quantity} sold
                          </b>
                          <span className="mx-1 text-[#C7C7CC]">·</span>
                          <small className="text-[12px] font-semibold text-[#34C759] tabular-nums">
                            {money(product.revenue)}
                          </small>
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E5EA]">
                        <div
                          className="h-full rounded-full bg-[#007AFF]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
            {!bestsellers.length && (
              <p className="py-8 text-center text-[13px] font-normal text-[#8E8E93]">
                Product sales will appear after orders are placed.
              </p>
            )}
          </div>
        </section>
      </div>

      <section className="mt-4">
        <p className="mb-2 px-4 text-[12px] font-medium uppercase tracking-[0.04em] text-[#6E6E73]">
          Quick Actions
        </p>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              label: 'Add a product',
              detail: 'Update your catalog',
              section: 'products' as AdminSection,
              icon: Package,
              tone: 'bg-[#5856D6] text-white',
            },
            {
              label: 'Review new orders',
              detail: 'Check order queue',
              section: 'orders' as AdminSection,
              icon: ClipboardList,
              tone: 'bg-[#FF9500] text-white',
            },
            {
              label: 'Create a coupon',
              detail: 'Promote your store',
              section: 'marketing' as AdminSection,
              icon: Tag,
              tone: 'bg-[#AF52DE] text-white',
            },
            {
              label: 'View reports',
              detail: 'Export business data',
              section: 'reports' as AdminSection,
              icon: BarChart3,
              tone: 'bg-[#34C759] text-white',
            },
          ].map(({ label, detail, section: targetSection, icon: Icon, tone }) => (
            <button
              key={label}
              onClick={() => onNavigate(targetSection)}
              className="group flex items-center gap-3 rounded-2xl bg-white p-3.5 text-left ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition hover:bg-[#FAFAFC] active:scale-[0.99]"
            >
              <span className={`ios-icon-tile inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] ${tone}`}>
                <Icon className="h-[18px] w-[18px] stroke-[2]" />
              </span>
              <span className="min-w-0 flex-1">
                <b className="block truncate text-[13.5px] font-semibold text-[#1C1C1E] group-hover:text-[#007AFF]">
                  {label}
                </b>
                <small className="text-[12px] font-normal text-[#6E6E73]">{detail}</small>
              </span>
              <ChevronRight className="h-4 w-4 text-[#C7C7CC] transition-transform group-hover:translate-x-0.5 group-hover:text-[#007AFF]" />
            </button>
          ))}
        </div>
      </section>
    </>
  );
}

function OrdersView({
  orders,
  allOrders,
  products,
  filter,
  setFilter,
  onExport,
  onRefresh,
  onSelect,
  onOpenInvoice,
  notify,
}: {
  orders: AdminOrderRecord[];
  allOrders: AdminOrderRecord[];
  products: Product[];
  filter: 'All' | OrderStatus;
  setFilter: (value: 'All' | OrderStatus) => void;
  onExport: () => void;
  onRefresh: () => void;
  onSelect: (order: AdminOrderRecord) => void;
  onOpenInvoice: (order: AdminOrderRecord) => void;
  notify: (message: string) => void;
}) {
  const [orderSearch, setOrderSearch] = useState('');
  const visibleOrders = orders.filter((order) => matchesAdminOrderSearch(order, orderSearch));
  const productsById = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products],
  );
  const productsByName = useMemo(
    () => new Map(products.map((product) => [product.title.trim().toLowerCase(), product])),
    [products],
  );

  const countByStatus = useMemo(() => {
    const map: Record<string, number> = { All: allOrders.length };
    allOrders.forEach((order) => {
      map[order.status] = (map[order.status] || 0) + 1;
    });
    return map;
  }, [allOrders]);

  const paidRevenue = useMemo(
    () =>
      allOrders
        .filter(
          (order) =>
            order.status !== 'CANCELLED' &&
            (order.paymentStatus === 'PAID' || isOrderComplete(order.status)),
        )
        .reduce((sum, order) => sum + order.amount, 0),
    [allOrders],
  );

  return (
    <>
      <PageIntro
        eyebrow="Store operations"
        title="Orders"
        description="Live orders from Supabase, auto-refreshed every 30 seconds. Fulfillment follows the store-pickup workflow."
        action={
          <div className="flex flex-wrap gap-2">
            <PickupVerification onVerified={onRefresh} />
            <button
              onClick={onExport}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[12px] font-semibold text-[#1C1C1E] ring-1 ring-black/[0.08] transition hover:bg-[#FAFAFC]"
            >
              <Download className="h-3.5 w-3.5 text-[#007AFF]" />
              Export
            </button>
            <button
              onClick={onRefresh}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#007AFF] px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-[0_2px_8px_-2px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>
        }
      />

      {/* Order Queue Summary Strip */}
      <div className="mb-4 grid grid-cols-1 gap-2.5 min-[360px]:grid-cols-2 sm:grid-cols-4">
        <div className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#6E6E73]">
            Total Orders
          </p>
          <p className="mt-0.5 text-[20px] font-bold text-[#1C1C1E] tabular-nums">
            {allOrders.length}
          </p>
        </div>
        <div className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#FF9500]">
            Awaiting Action
          </p>
          <p className="mt-0.5 text-[20px] font-bold text-[#1C1C1E] tabular-nums">
            {(countByStatus.NEW || 0) + (countByStatus.CONFIRMED || 0) + (countByStatus.PREPARING || 0)}
          </p>
        </div>
        <div className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#007AFF]">
            Ready for Pickup
          </p>
          <p className="mt-0.5 text-[20px] font-bold text-[#1C1C1E] tabular-nums">
            {countByStatus.READY_FOR_PICKUP || 0}
          </p>
        </div>
        <div className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#34C759]">
            Verified Value
          </p>
          <p className="mt-0.5 text-[20px] font-bold text-[#1C1C1E] tabular-nums">
            {money(paidRevenue)}
          </p>
        </div>
      </div>

      {/* Status Filter Pills with Live Counts */}
      <div className="mb-3 flex flex-wrap items-center gap-1.5 rounded-2xl bg-white p-2 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <span className="inline-flex items-center gap-1 px-2 text-[11px] font-semibold text-[#6E6E73]">
          <Filter className="h-3 w-3" />
          Status
        </span>
        {(
          [
            'All',
            'NEW',
            'CONFIRMED',
            'PREPARING',
            'READY_FOR_PICKUP',
            'PICKED_UP',
            'COMPLETED',
            'CANCELLED',
          ] as const
        ).map((value) => {
          const active = filter === value;
          const count = countByStatus[value] || 0;
          return (
            <button
              key={value}
              onClick={() => setFilter(value)}
              className={`inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold transition ${
                active
                  ? 'bg-[#007AFF] text-white'
                  : 'bg-[#F2F2F7] text-[#1C1C1E] hover:bg-[#E5E5EA]'
              }`}
            >
              <span>{value === 'All' ? value : getOrderStatusLabel(value)}</span>
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] font-semibold tabular-nums ${
                  active ? 'bg-white/25 text-white' : 'bg-white text-[#6E6E73]'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-xl bg-white px-3.5 ring-1 ring-black/[0.06] focus-within:ring-2 focus-within:ring-[#007AFF]/40 sm:max-w-lg">
          <Search className="h-4 w-4 shrink-0 text-[#8E8E93]" />
          <input
            value={orderSearch}
            onChange={(event) => setOrderSearch(event.target.value)}
            placeholder="Search order ID, customer, phone, vehicle or product"
            aria-label="Search orders"
            className="min-w-0 flex-1 bg-transparent text-base font-normal text-[#1C1C1E] outline-none placeholder:text-[#8E8E93] sm:text-[13.5px]"
          />
          {orderSearch && (
            <button
              type="button"
              onClick={() => setOrderSearch('')}
              aria-label="Clear order search"
              className="text-[11px] font-semibold text-[#007AFF] hover:underline"
            >
              Clear
            </button>
          )}
        </label>
        <p className="text-[12px] font-medium text-[#6E6E73] tabular-nums">
          {visibleOrders.length} of {orders.length} shown
        </p>
      </div>

      <div className="space-y-3">
        {visibleOrders.map((order) => {
          const seenProducts = new Set<string>();
          const previews = order.items.filter((item, index) => {
            const key = item.product_id || item.product_name || String(index);
            if (seenProducts.has(key)) return false;
            seenProducts.add(key);
            return true;
          });
          const isPaid = order.paymentStatus.toUpperCase() === 'PAID';
          return (
            <article
              key={order.id}
              className="group rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition hover:ring-black/[0.1]"
            >
              <div className="flex flex-wrap items-start justify-between gap-2.5">
                <div className="flex min-w-0 items-start gap-3">
                  <AdminCustomerAvatar
                    name={order.customer}
                    initials={order.initials || 'RG'}
                    avatarUrl={order.customerAvatarUrl}
                    className="h-10 w-10 rounded-full bg-[#007AFF]/12 text-[#007AFF]"
                    textClassName="font-mono text-[11px] font-bold"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <b className="font-mono text-[13px] font-bold text-[#1C1C1E]">{order.id}</b>
                      <StatusPill status={order.status} />
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          isPaid
                            ? 'bg-[#34C759]/12 text-[#1E7E34]'
                            : 'bg-[#FF9500]/14 text-[#B25E00]'
                        }`}
                      >
                        {order.paymentStatus}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-[13.5px] font-semibold text-[#1C1C1E]">
                      {order.customer}{' '}
                      <span className="font-normal text-[#6E6E73]">
                        · {order.phone || 'No phone'}
                      </span>
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] font-normal text-[#6E6E73]">
                      <span>{dateLabel(order.createdAt)}</span>
                      {order.vehicleModel && (
                        <>
                          <span className="text-[#C7C7CC]">·</span>
                          <span className="inline-flex items-center gap-1 font-medium text-[#1C1C1E]">
                            <Bike className="h-3.5 w-3.5 text-[#007AFF]" />
                            {order.vehicleCompany ? `${order.vehicleCompany} ` : ''}
                            {order.vehicleModel}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-[17px] font-bold text-[#1C1C1E] tabular-nums">
                    {money(order.amount)}
                  </p>
                  <p className="text-[10.5px] font-medium uppercase tracking-[0.04em] text-[#8E8E93]">
                    {order.paymentMethod.replaceAll('_', ' ')}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex items-center gap-2.5 rounded-xl bg-[#F2F2F7] p-2.5">
                <div className="flex shrink-0 items-center">
                  {previews.slice(0, 3).map((item, index) => {
                    const image = resolveOrderItemProductImage(item, productsById, productsByName);
                    return (
                      <div
                        key={`${item.product_id || item.product_name}-${index}`}
                        className={`grid h-9 w-9 place-items-center overflow-hidden rounded-lg bg-white ring-1 ring-black/[0.06] ${
                          index ? '-ml-2 ring-2 ring-[#F2F2F7]' : ''
                        }`}
                      >
                        {image ? (
                          <img
                            src={image}
                            alt={item.product_name || 'Product'}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Package className="h-3.5 w-3.5 text-[#8E8E93]" />
                        )}
                      </div>
                    );
                  })}
                  {previews.length > 3 && (
                    <span className="-ml-2 grid h-9 w-9 place-items-center rounded-lg border-2 border-[#F2F2F7] bg-[#E5E5EA] text-[10px] font-bold text-[#6E6E73]">
                      +{previews.length - 3}
                    </span>
                  )}
                </div>
                <p className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-[#1C1C1E]">
                  {previews.length
                    ? `${previews[0]?.product_name || order.product}${
                        previews.length > 1 ? ` + ${previews.length - 1} more` : ''
                      }`
                    : 'No product details saved'}
                  {order.items.length > 0 && (
                    <span className="ml-1.5 font-normal text-[#6E6E73] tabular-nums">
                      · {order.items.reduce((sum, item) => sum + Number(item.quantity || 0), 0)} units
                    </span>
                  )}
                </p>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E5EA] pt-3">
                <div className="flex min-w-0 flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onSelect(order)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#007AFF]/10 px-3.5 text-[12px] font-semibold text-[#007AFF] transition hover:bg-[#007AFF]/18"
                  >
                    <Eye className="h-3.5 w-3.5" /> Details
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenInvoice(order)}
                    disabled={!isOrderComplete(order.status)}
                    title={
                      isOrderComplete(order.status)
                        ? 'Open order invoice'
                        : 'Invoice available after pickup'
                    }
                    className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                      isOrderComplete(order.status)
                        ? 'bg-[#34C759]/12 text-[#1E7E34] hover:bg-[#34C759]/20'
                        : 'bg-[#F2F2F7] text-[#8E8E93]'
                    }`}
                  >
                    <Printer className="h-3.5 w-3.5" /> Invoice
                  </button>
                </div>
                <OrderActionMenu order={order} onRefresh={onRefresh} notify={notify} />
              </div>
            </article>
          );
        })}
        {!visibleOrders.length && (
          <div className="rounded-2xl bg-white p-10 text-center text-[13px] font-normal text-[#8E8E93] ring-1 ring-black/[0.05]">
            {orderSearch ? 'No orders match your search' : 'No orders found'}
          </div>
        )}
      </div>
    </>
  );
}

function OrderActionMenu({
  order,
  onRefresh,
  notify,
}: {
  order: AdminOrderRecord;
  onRefresh: () => void;
  notify: (message: string) => void;
}) {
  const nextStatus = getNextPickupOrderStatus(order.status);
  const canCompleteWithoutQr = order.status === 'READY_FOR_PICKUP' || order.status === 'PICKED_UP';
  const [busyAction, setBusyAction] = useState(false);
  const closeMenu = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.closest('details')?.removeAttribute('open');
  };

  const applyStatus = async (event: React.MouseEvent<HTMLButtonElement>) => {
    closeMenu(event);
    if (!nextStatus || busyAction) return;
    setBusyAction(true);
    try {
      const result = await updatePickupOrderStatus(order.orderNumber, nextStatus);
      if (result.error) notify(result.error.message || 'Order status could not be updated.');
      else {
        notify(`Order moved to ${getOrderStatusLabel(nextStatus)}.`);
        onRefresh();
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Order status could not be updated.');
    } finally {
      setBusyAction(false);
    }
  };

  const completeWithoutQr = async (event: React.MouseEvent<HTMLButtonElement>) => {
    closeMenu(event);
    if (!canCompleteWithoutQr || busyAction) return;
    setBusyAction(true);
    try {
      const result = await completePickupOrderManually(order.orderNumber, order.status);
      if (result.error) {
        notify(
          result.partial
            ? `Pickup is recorded, but completion failed: ${result.error.message}`
            : result.error.message || 'Order could not be completed.',
        );
        if (result.partial) onRefresh();
      } else {
        notify('Order completed without a QR scan.');
        onRefresh();
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Order could not be completed.');
      onRefresh();
    } finally {
      setBusyAction(false);
    }
  };

  const verifyPayment = async (event: React.MouseEvent<HTMLButtonElement>) => {
    closeMenu(event);
    if (busyAction) return;
    const isOnlinePayment = order.paymentMethod.toUpperCase() === 'PAY_ONLINE';
    const reference = isOnlinePayment
      ? window.prompt('Enter the UPI transaction reference / UTR after checking your payment statement:')
      : '';
    if (isOnlinePayment && reference === null) return;
    const providerReference = reference?.trim().toUpperCase() || '';
    if (isOnlinePayment && !/^[A-Z0-9/-]{6,64}$/.test(providerReference)) {
      notify('Enter a valid UPI transaction reference (6–64 letters, digits, / or -).');
      return;
    }
    setBusyAction(true);
    try {
      const result = await verifyPickupPayment(order.orderNumber, providerReference);
      if (result.error) notify(result.error.message || 'Payment could not be verified.');
      else {
        notify('Payment verified.');
        onRefresh();
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Payment could not be verified.');
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <details className="relative">
      <summary
        aria-label={`Actions for order ${order.orderNumber}`}
        className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1.5 rounded-full bg-[#F2F2F7] px-3.5 py-1.5 text-[12px] font-semibold text-[#1C1C1E] transition hover:bg-[#E5E5EA] [&::-webkit-details-marker]:hidden"
      >
        <MoreHorizontal className="h-3.5 w-3.5 text-[#007AFF]" /> Actions
      </summary>
      <div className="absolute right-0 top-full z-30 mt-1.5 w-56 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl bg-white p-1 ring-1 ring-black/[0.08] shadow-xl">
        {nextStatus && (
          <button
            type="button"
            onClick={(event) => void applyStatus(event)}
            disabled={busyAction}
            className="flex min-h-10 w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-[12px] font-medium text-[#1C1C1E] hover:bg-[#F2F2F7] disabled:opacity-50"
          >
            <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#007AFF] text-white">
              <Package className="h-[18px] w-[18px] stroke-[2]" />
            </span>
            <span>Mark {getOrderStatusLabel(nextStatus)}</span>
          </button>
        )}
        {canCompleteWithoutQr && (
          <button
            type="button"
            onClick={(event) => void completeWithoutQr(event)}
            disabled={busyAction}
            className="flex min-h-10 w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-[12px] font-medium text-[#1C1C1E] hover:bg-[#F2F2F7] disabled:opacity-50"
          >
            <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#34C759] text-white">
              <Check className="h-[18px] w-[18px] stroke-[2]" />
            </span>
            <span>Complete without QR</span>
          </button>
        )}
        {order.paymentStatus.toUpperCase() === 'PENDING' && order.status !== 'CANCELLED' && (
          <button
            type="button"
            onClick={(event) => void verifyPayment(event)}
            disabled={busyAction}
            className="flex min-h-10 w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-[12px] font-medium text-[#1C1C1E] hover:bg-[#F2F2F7] disabled:opacity-50"
          >
            <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#34C759] text-white">
              <Check className="h-[18px] w-[18px] stroke-[2]" />
            </span>
            <span>Verify payment</span>
          </button>
        )}
      </div>
    </details>
  );
}

function OrderDetails({
  order,
  products,
  onClose,
  onChanged,
  notify,
}: {
  order: AdminOrderRecord;
  products: Product[];
  onClose: () => void;
  onChanged: () => void;
  notify: (message: string) => void;
}) {
  return (
    <AdminOrderDetails
      order={order}
      products={products}
      onClose={onClose}
      onChanged={onChanged}
      notify={notify}
    />
  );
}

const CUSTOMER_SORTS = [
  { id: 'newest', label: 'Newest first' },
  { id: 'oldest', label: 'Oldest first' },
  { id: 'top-spend', label: 'Top spend' },
  { id: 'low-spend', label: 'Low spend' },
  { id: 'most-orders', label: 'Most orders' },
] as const;

type CustomerSortId = (typeof CUSTOMER_SORTS)[number]['id'];

function CustomersView({
  customers,
  isLoading,
  onExport,
  onSelect,
}: {
  customers: AdminCustomer[];
  isLoading?: boolean;
  onExport: () => void;
  onSelect: (customer: AdminCustomer) => void;
}) {
  const totalLifetimeSpend = customers.reduce((sum, item) => sum + Number(item.totalSpent || 0), 0);
  const returningCount = customers.filter((item) => item.orderCount > 1).length;

  const [customerSort, setCustomerSort] = useState<CustomerSortId>('newest');
  const sortedCustomers = useMemo(() => {
    const list = [...customers];
    switch (customerSort) {
      case 'oldest':
        return list.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
      case 'top-spend':
        return list.sort((a, b) => Number(b.totalSpent || 0) - Number(a.totalSpent || 0));
      case 'low-spend':
        return list.sort((a, b) => Number(a.totalSpent || 0) - Number(b.totalSpent || 0));
      case 'most-orders':
        return list.sort((a, b) => Number(b.orderCount || 0) - Number(a.orderCount || 0));
      case 'newest':
      default:
        return list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    }
  }, [customers, customerSort]);

  return (
    <>
      <PageIntro
        eyebrow="Relationships"
        title="Customers"
        description="Customer accounts and order totals from Supabase."
        action={
          <button
            onClick={onExport}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#007AFF] px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-[0_2px_8px_-2px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6]"
          >
            <Download className="h-3.5 w-3.5" />
            Export customers
          </button>
        }
      />

      <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#6E6E73]">
            Total Customers
          </p>
          <p className="mt-0.5 text-[20px] font-bold text-[#1C1C1E] tabular-nums">
            {customers.length}
          </p>
        </div>
        <div className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#5856D6]">
            Repeat Buyers
          </p>
          <p className="mt-0.5 text-[20px] font-bold text-[#1C1C1E] tabular-nums">
            {returningCount}
          </p>
        </div>
        <div className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#34C759]">
            Total Customer Spend
          </p>
          <p className="mt-0.5 text-[20px] font-bold text-[#1C1C1E] tabular-nums">
            {money(totalLifetimeSpend)}
          </p>
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Sort customers">
        <span className="mr-1 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6E6E73]">Sort</span>
        {CUSTOMER_SORTS.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => setCustomerSort(option.id)}
            aria-pressed={customerSort === option.id}
            className={`inline-flex min-h-8 items-center rounded-full px-3 py-1 text-[12px] font-semibold transition active:scale-95 ${
              customerSort === option.id
                ? 'bg-[#007AFF] text-white shadow-[0_2px_8px_-2px_rgba(0,122,255,0.45)]'
                : 'bg-white text-[#6E6E73] ring-1 ring-black/[0.06] hover:text-[#1C1C1E]'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] text-left text-[13px]">
            <thead className="border-b border-[#E5E5EA] bg-[#F9F9FB] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6E6E73]">
              <tr>
                <th className="px-4 py-3">Customer</th>
                <th className="py-3">Phone/email</th>
                <th className="py-3">Orders</th>
                <th className="py-3">Spent</th>
                <th className="py-3">Joined</th>
                <th className="py-3">Last order</th>
                <th className="py-3 pr-4 text-right">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5EA]">
              {isLoading && !customers.length
                ? Array.from({ length: 4 }).map((_, index) => (
                    <tr key={index}>
                      <td className="px-4 py-3">
                        <div className="h-4 w-32 rounded-lg bg-[#E5E5EA] animate-shimmer" />
                      </td>
                      <td className="py-3">
                        <div className="h-4 w-40 rounded-lg bg-[#E5E5EA] animate-shimmer" />
                      </td>
                      <td className="py-3">
                        <div className="h-4 w-10 rounded-lg bg-[#F2F2F7] animate-shimmer" />
                      </td>
                      <td className="py-3">
                        <div className="h-4 w-16 rounded-lg bg-[#E5E5EA] animate-shimmer" />
                      </td>
                      <td className="py-3">
                        <div className="h-4 w-24 rounded-lg bg-[#F2F2F7] animate-shimmer" />
                      </td>
                      <td className="py-3">
                        <div className="h-4 w-20 rounded-lg bg-[#F2F2F7] animate-shimmer" />
                      </td>
                      <td className="py-3 pr-4 text-right">
                        <div className="ml-auto h-7 w-12 rounded-full bg-[#F2F2F7] animate-shimmer" />
                      </td>
                    </tr>
                  ))
                : sortedCustomers.map((customer) => {
                    const initials = customer.name
                      .split(/\s+/)
                      .map((part) => part[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase();
                    return (
                      <tr
                        key={customer.id}
                        className="group transition-colors hover:bg-[#F9F9FB]"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <AdminCustomerAvatar
                              name={customer.name}
                              initials={initials || 'CU'}
                              avatarUrl={customer.avatarUrl}
                              className="h-8 w-8 shrink-0 rounded-full bg-[#007AFF]/12"
                              textClassName="font-mono text-[11px] font-bold text-[#007AFF]"
                            />
                            <div>
                              <p className="text-[13px] font-semibold text-[#1C1C1E]">{customer.name}</p>
                              <span className="inline-block text-[11px] font-normal text-[#8E8E93]">
                                {customer.status}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 text-[12.5px] font-normal text-[#6E6E73]">
                          {customer.email || customer.phone || '—'}
                        </td>
                        <td className="py-3 font-semibold text-[#1C1C1E] tabular-nums">
                          {customer.orderCount}
                        </td>
                        <td className="py-3 font-semibold text-[#1C1C1E] tabular-nums">
                          {money(customer.totalSpent)}
                        </td>
                        <td className="py-3 text-[12px] font-normal text-[#6E6E73]">
                          {dateLabel(customer.createdAt)}
                        </td>
                        <td className="py-3 text-[12px] font-normal text-[#6E6E73]">
                          {dateLabel(customer.lastOrder)}
                        </td>
                        <td className="py-3 pr-4 text-right">
                          <button
                            type="button"
                            onClick={() => onSelect(customer)}
                            aria-label={`View ${customer.name} profile`}
                            title={`View ${customer.name} profile`}
                            className="inline-flex items-center gap-1 rounded-full bg-[#007AFF]/10 px-3 py-1 text-[12px] font-semibold text-[#007AFF] transition hover:bg-[#007AFF]/18"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>View</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
            </tbody>
          </table>
        </div>
        {!isLoading && !customers.length && (
          <p className="p-10 text-center text-[13px] font-normal text-[#8E8E93]">No customers found</p>
        )}
      </div>
    </>
  );
}

function SettingsAdmin({
  notify,
  productCount,
  onSignOut,
}: {
  notify: (message: string) => void;
  productCount: number;
  onSignOut: () => void;
}) {
  const [settings, setSettings] = useState({
    alerts: true,
    lowStock: true,
    whatsapp: true,
    maintenance: false,
  });
  const [saving, setSaving] = useState(false);
  const [adminEmail, setAdminEmail] = useState('');
  const [onboardingCfg, setOnboardingCfg] = useState<OnboardingConfig>({
    enabled: true,
    slides: [null, null, null],
    welcome: { slides: [null, null, null] },
  });
  const [onboardingBusy, setOnboardingBusy] = useState<string | null>(null);
  const [onboardingUpload, setOnboardingUpload] = useState<{ key: string; percent: number } | null>(null);
  const [onboardingSaving, setOnboardingSaving] = useState(false);
  const [onboardingLoadError, setOnboardingLoadError] = useState<string | null>(null);
  const onboardingCfgRef = useRef(onboardingCfg);
  onboardingCfgRef.current = onboardingCfg;
  useEffect(() => {
    let active = true;
    const syncAdminSettings = () =>
      Promise.all([
        loadAdminSettings().then((result) => {
          if (active && result.data) setSettings((current) => ({ ...current, ...result.data }));
        }),
        supabase?.auth.getUser().then(({ data }) => {
          if (active) setAdminEmail(data.user?.email || '');
        }) ?? Promise.resolve(),
        loadOnboardingConfigResult().then(({ config: value, error }) => {
          if (!active) return;
          if (error) {
            setOnboardingLoadError(error.message);
            return;
          }
          setOnboardingLoadError(null);
          setOnboardingCfg({
            enabled: value.enabled,
            slides: [0, 1, 2].map((k) => value.slides[k] ?? null),
            welcome: {
              slides: [0, 1, 2].map((k) => value.welcome?.slides[k] ?? null),
              enabled: value.welcome?.enabled !== false,
            },
          });
        }),
      ]);
    void syncAdminSettings();
    const unsubscribe = subscribePullToRefresh(syncAdminSettings);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);
  const save = async () => {
    setSaving(true);
    const result = await saveAdminSettings(settings);
    setSaving(false);
    notify(result.error ? result.error.message : 'Settings saved to Supabase');
  };
  // Toggles persist immediately — waiting for a separate Save button made
  // changes easy to lose (e.g. flipping Maintenance mode off and leaving).
  const toggleSetting = async (key: keyof typeof settings) => {
    const previous = settings;
    const next = { ...settings, [key]: !settings[key] };
    setSettings(next);
    setSaving(true);
    const result = await saveAdminSettings(next);
    setSaving(false);
    if (result.error) {
      setSettings(previous);
      notify(result.error.message);
      return;
    }
    notify(
      key === 'maintenance'
        ? next.maintenance
          ? 'Maintenance mode is ON — storefront is closed'
          : 'Maintenance mode is OFF — storefront is open'
        : 'Settings saved to Supabase',
    );
  };
  const persistOnboarding = async (next: OnboardingConfig, message: string) => {
    if (onboardingLoadError) {
      notify('Reload onboarding settings before saving so existing slides are not overwritten.');
      return false;
    }
    setOnboardingSaving(true);
    const result = await saveOnboardingConfig(next);
    setOnboardingSaving(false);
    notify(result.error ? result.error.message : message);
    if (!result.error) setOnboardingCfg(next);
    return !result.error;
  };
  const toggleOnboarding = async () => {
    const previous = onboardingCfgRef.current;
    const next = { ...previous, enabled: !previous.enabled };
    setOnboardingCfg(next);
    const ok = await persistOnboarding(next, next.enabled ? 'Onboarding enabled' : 'Onboarding disabled');
    if (!ok) setOnboardingCfg(previous);
  };
  const toggleWelcomeOnboarding = async () => {
    const previous = onboardingCfgRef.current;
    const next = {
      ...previous,
      welcome: {
        slides: previous.welcome?.slides ?? [null, null, null],
        enabled: !(previous.welcome?.enabled !== false),
      },
    };
    setOnboardingCfg(next);
    const ok = await persistOnboarding(next, next.welcome.enabled ? 'Welcome onboarding enabled' : 'Welcome onboarding disabled');
    if (!ok) setOnboardingCfg(previous);
  };
  const changeSlideImage = async (flow: 'main' | 'welcome', index: number, file?: File) => {
    if (!file || onboardingLoadError) return;
    const uploadKey = `${flow}-${index}`;
    setOnboardingBusy(uploadKey);
    setOnboardingUpload({ key: uploadKey, percent: 0 });
    const { url, error } = await uploadOnboardingSlideImage(
      file,
      index,
      flow === 'welcome' ? 'welcome-onboarding' : 'onboarding',
      (percent) => setOnboardingUpload({ key: uploadKey, percent }),
    );
    setOnboardingUpload(null);
    if (error || !url) {
      notify(error?.message || 'Image upload failed');
      setOnboardingBusy(null);
      return;
    }
    const latest = onboardingCfgRef.current;
    const next: OnboardingConfig =
      flow === 'welcome'
        ? {
            ...latest,
            welcome: {
              enabled: latest.welcome?.enabled !== false,
              slides: (latest.welcome?.slides ?? [null, null, null]).map((s, k) =>
                k === index ? { ...s, image_url: url } : s,
              ),
            },
          }
        : {
            ...latest,
            slides: latest.slides.map((s, k) => (k === index ? { ...s, image_url: url } : s)),
          };
    await persistOnboarding(next, `Slide ${index + 1} image updated`);
    setOnboardingBusy(null);
  };
  const updateSlideText = (
    flow: 'main' | 'welcome',
    index: number,
    field: 'title' | 'accent' | 'text' | 'cta',
    value: string,
  ) => {
    setOnboardingCfg((current) => {
      if (flow === 'welcome') {
        return {
          ...current,
          welcome: {
            enabled: current.welcome?.enabled !== false,
            slides: (current.welcome?.slides ?? [null, null, null]).map((s, k) =>
              k === index ? { ...s, [field]: value } : s,
            ),
          },
        };
      }
      return {
        ...current,
        slides: current.slides.map((s, k) => (k === index ? { ...s, [field]: value } : s)),
      };
    });
  };
  // Mirrors the bundled slide copy, shown as input placeholders so admins see
  // what they are replacing. An empty field keeps the bundled default.
  const MAIN_SLIDE_DEFAULTS = [
    { title: 'Find the Perfect Seat Cover', text: 'Explore premium seat covers for bikes and totos with ease.', cta: 'Get Started' },
    { title: 'View Different Designs', text: 'Check various seat cover designs, colors and materials.', cta: 'Next' },
    { title: 'Reliable Quality & Service', text: 'Get durable seat covers with the best quality and support.', cta: 'Start Now' },
  ];
  const WELCOME_SLIDE_DEFAULTS = [
    { title: 'Welcome', accent: 'Back!', text: 'Sign in to continue to Rofik Godi Centre.', cta: 'Get Started' },
    { title: 'Create Your', accent: 'Account', text: 'Sign up to explore amazing features and offers.', cta: 'Next' },
    { title: 'You’re', accent: 'All Set!', text: 'Let’s continue and enjoy your personalised experience.', cta: 'Start Now' },
  ];
  return (
    <>
      <PageIntro
        eyebrow="Workspace"
        title="Settings"
        description="Persisted admin settings."
        action={
          <button
            disabled={saving}
            onClick={() => void save()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#007AFF] px-4 py-2 text-[13px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6] active:scale-[0.98] disabled:opacity-50"
          >
            {saving ? (
              <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Check className="h-4 w-4" aria-hidden="true" />
            )}
            {saving ? 'Saving...' : 'Save changes'}
          </button>
        }
      />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <section className="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
          <div className="flex items-center gap-3">
            <span className="ios-icon-tile inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#007AFF] text-white">
              <Store className="h-[18px] w-[18px] stroke-[2]" />
            </span>
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold text-[#1C1C1E]">Store information</h3>
              <p className="mt-0.5 text-[12px] font-normal text-[#6E6E73]">
                Store identity and catalog context for this workspace.
              </p>
            </div>
          </div>
          <div className="mt-4 divide-y divide-[#E5E5EA] text-[13.5px]">
            <p className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <span className="font-normal text-[#6E6E73]">Store name</span>
              <b className="font-semibold text-[#1C1C1E]">Rofik Godi Centre</b>
            </p>
            <p className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <span className="font-normal text-[#6E6E73]">Currency</span>
              <b className="font-semibold text-[#1C1C1E]">INR · ₹</b>
            </p>
            <p className="flex flex-wrap items-center justify-between gap-2 pt-2.5">
              <span className="font-normal text-[#6E6E73]">Active products</span>
              <b className="font-semibold text-[#1C1C1E] tabular-nums">{productCount}</b>
            </p>
          </div>
        </section>

        <section className="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
          <div className="flex items-center gap-3">
            <span className="ios-icon-tile inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#34C759] text-white">
              <Wallet className="h-[18px] w-[18px] stroke-[2]" />
            </span>
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold text-[#1C1C1E]">Payment settings</h3>
              <p className="mt-0.5 text-[12px] font-normal text-[#6E6E73]">
                Payment provider credentials remain in secure environment configuration.
              </p>
            </div>
          </div>
          <div className="mt-4 rounded-xl bg-[#F2F2F7] p-3.5 text-[13px]">
            <b className="font-semibold text-[#1C1C1E]">Current checkout</b>
            <p className="mt-1 leading-relaxed text-[#6E6E73]">
              Payment status and verification are managed on each order. This admin panel never
              stores or displays secret payment keys.
            </p>
          </div>
        </section>

        <section className="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
          <div className="flex items-center gap-3">
            <span className="ios-icon-tile inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#5856D6] text-white">
              <ShoppingBag className="h-[18px] w-[18px] stroke-[2]" />
            </span>
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold text-[#1C1C1E]">Delivery settings</h3>
              <p className="mt-0.5 text-[12px] font-normal text-[#6E6E73]">
                Fulfillment choices currently supported by the database.
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl bg-[#007AFF]/8 p-3.5 text-[13px]">
            <span className="min-w-0">
              <b className="block font-semibold text-[#1C1C1E]">Store pickup</b>
              <small className="mt-0.5 block text-[12px] font-normal text-[#007AFF]">
                Pickup-only orders are enabled.
              </small>
            </span>
            <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#34C759] ring-1 ring-black/[0.05]">
              Active
            </span>
          </div>
          <p className="mt-2.5 text-[11.5px] leading-relaxed text-[#8E8E93]">
            Shipping address and courier delivery are not part of the current order schema.
          </p>
        </section>

        <section className="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
          <div className="flex items-center gap-3">
            <span className="ios-icon-tile inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#FF3B30] text-white">
              <Bell className="h-[18px] w-[18px] stroke-[2]" />
            </span>
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold text-[#1C1C1E]">Notifications</h3>
              <p className="mt-0.5 text-[12px] font-normal text-[#6E6E73]">
                Configure real-time alerts and storefront operational toggles.
              </p>
            </div>
          </div>
          <div className="mt-3 divide-y divide-[#E5E5EA]">
            {Object.entries(settings).map(([key, value]) => (
              <label
                key={key}
                className="flex min-h-11 cursor-pointer items-center justify-between gap-4 py-2 text-[13.5px] font-medium text-[#1C1C1E]"
              >
                <span>
                  {key === 'lowStock'
                    ? 'Low stock warnings'
                    : key === 'whatsapp'
                      ? 'WhatsApp order updates'
                      : key === 'maintenance'
                        ? 'Maintenance mode'
                        : 'New order alerts'}
                </span>
                <input
                  type="checkbox"
                  checked={value}
                  onChange={() => void toggleSetting(key as keyof typeof settings)}
                  className="h-4 w-4 shrink-0 rounded accent-[#007AFF]"
                />
              </label>
            ))}
          </div>
        </section>

        <section className="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
          <div className="flex items-center gap-3">
            <span className="ios-icon-tile inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#FF9500] text-white">
              <Image className="h-[18px] w-[18px] stroke-[2]" />
            </span>
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold text-[#1C1C1E]">Onboarding screen</h3>
              <p className="mt-0.5 text-[12px] font-normal text-[#6E6E73]">
                Welcome slides shown to new visitors before they sign in.
              </p>
            </div>
          </div>
          <div className="mt-3 divide-y divide-[#E5E5EA]">
            <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 py-2 text-[13.5px] font-medium text-[#1C1C1E]">
              <span>Show onboarding to new visitors</span>
              <input
                type="checkbox"
                checked={onboardingCfg.enabled}
                onChange={toggleOnboarding}
                className="h-4 w-4 shrink-0 rounded accent-[#007AFF]"
              />
            </label>
            {[0, 1, 2].map((index) => {
              const slide = onboardingCfg.slides[index] ?? null;
              return (
                <div key={index} className="py-2.5">
                  <div className="flex items-center gap-3">
                    <img
                      src={slide?.image_url || [slide1Thumb, slide2Thumb, slide3Thumb][index]}
                      alt={`Onboarding slide ${index + 1}`}
                      className="h-12 w-20 shrink-0 rounded-lg object-cover ring-1 ring-black/[0.06]"
                      loading="lazy"
                      decoding="async"
                    />
                    <div className="min-w-0 flex-1">
                      <b className="block text-[13.5px] font-semibold text-[#1C1C1E]">Slide {index + 1}</b>
                      <small className="text-[11.5px] font-normal text-[#8E8E93]">
                        {slide?.image_url ? 'Custom image' : 'Default image'}
                      </small>
                    </div>
                    <label className="relative inline-flex min-h-9 shrink-0 cursor-pointer items-center rounded-full bg-[#F2F2F7] px-3.5 py-1.5 text-[12px] font-semibold text-[#007AFF] transition hover:bg-[#007AFF]/10">
                      {onboardingBusy === `main-${index}` ? (
                        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        'Change image'
                      )}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={onboardingBusy !== null || onboardingSaving || Boolean(onboardingLoadError)}
                        className="sr-only"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = '';
                          void changeSlideImage('main', index, file);
                        }}
                      />
                    </label>
                  </div>
                  {onboardingUpload?.key === `main-${index}` && (
                    <div
                      className="mt-2 flex items-center gap-2"
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={onboardingUpload.percent}
                      aria-label={`Slide ${index + 1} image upload progress`}
                    >
                      <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[#E5E5EA]">
                        <div
                          className="h-full rounded-full bg-[#007AFF] transition-[width] duration-200"
                          style={{ width: `${Math.max(4, onboardingUpload.percent)}%` }}
                        />
                      </div>
                      <span className="w-9 shrink-0 text-right text-[11px] font-semibold tabular-nums text-[#007AFF]">
                        {onboardingUpload.percent}%
                      </span>
                    </div>
                  )}
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <label className="block">
                      <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.04em] text-[#8E8E93]">Title</span>
                      <input
                        value={slide?.title ?? ''}
                        onChange={(event) => updateSlideText('main', index, 'title', event.target.value)}
                        placeholder={MAIN_SLIDE_DEFAULTS[index].title}
                        aria-label={`Slide ${index + 1} title`}
                        className="w-full rounded-xl bg-[#F2F2F7] px-3 py-2 text-[13px] text-[#1C1C1E] outline-none placeholder:text-[#8E8E93] focus:ring-2 focus:ring-[#007AFF]/30"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.04em] text-[#8E8E93]">Description</span>
                      <input
                        value={slide?.text ?? ''}
                        onChange={(event) => updateSlideText('main', index, 'text', event.target.value)}
                        placeholder={MAIN_SLIDE_DEFAULTS[index].text}
                        aria-label={`Slide ${index + 1} subtitle`}
                        className="w-full rounded-xl bg-[#F2F2F7] px-3 py-2 text-[13px] text-[#1C1C1E] outline-none placeholder:text-[#8E8E93] focus:ring-2 focus:ring-[#007AFF]/30"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.04em] text-[#8E8E93]">Button</span>
                      <input
                        value={slide?.cta ?? ''}
                        onChange={(event) => updateSlideText('main', index, 'cta', event.target.value)}
                        placeholder={MAIN_SLIDE_DEFAULTS[index].cta}
                        aria-label={`Slide ${index + 1} button label`}
                        className="w-full rounded-xl bg-[#F2F2F7] px-3 py-2 text-[13px] text-[#1C1C1E] outline-none placeholder:text-[#8E8E93] focus:ring-2 focus:ring-[#007AFF]/30"
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
          <button
            disabled={onboardingSaving || onboardingBusy !== null || Boolean(onboardingLoadError)}
            onClick={() => void persistOnboarding(onboardingCfg, 'Onboarding texts updated')}
            className="mt-3 inline-flex min-h-9 items-center rounded-full bg-[#007AFF] px-4 py-1.5 text-[12px] font-semibold text-white transition hover:bg-[#0066D6] active:scale-[0.98] disabled:opacity-50"
          >
            {onboardingSaving ? 'Saving...' : 'Save text changes'}
          </button>
        </section>

        <section className="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
          <div className="flex items-center gap-3">
            <span className="ios-icon-tile inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#34C759] text-white">
              <Image className="h-[18px] w-[18px] stroke-[2]" />
            </span>
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold text-[#1C1C1E]">Welcome (sign-up) onboarding</h3>
              <p className="mt-0.5 text-[12px] font-normal text-[#6E6E73]">
                Slides shown right before the sign-in / sign-up screen.
              </p>
            </div>
          </div>
          <div className="mt-3 divide-y divide-[#E5E5EA]">
            <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 py-2 text-[13.5px] font-medium text-[#1C1C1E]">
              <span>Show welcome onboarding at sign-up</span>
              <input
                type="checkbox"
                checked={onboardingCfg.welcome?.enabled !== false}
                onChange={toggleWelcomeOnboarding}
                className="h-4 w-4 shrink-0 rounded accent-[#007AFF]"
              />
            </label>
            {[0, 1, 2].map((index) => {
              const slide = onboardingCfg.welcome?.slides[index] ?? null;
              return (
                <div key={index} className="py-2.5">
                  <div className="flex items-center gap-3">
                    <img
                      src={slide?.image_url || [welcome1Thumb, welcome2Thumb, welcome3Thumb][index]}
                      alt={`Welcome slide ${index + 1}`}
                      className="h-12 w-20 shrink-0 rounded-lg object-cover ring-1 ring-black/[0.06]"
                      loading="lazy"
                      decoding="async"
                    />
                    <div className="min-w-0 flex-1">
                      <b className="block text-[13.5px] font-semibold text-[#1C1C1E]">Slide {index + 1}</b>
                      <small className="text-[11.5px] font-normal text-[#8E8E93]">
                        {slide?.image_url ? 'Custom image' : 'Default image'}
                      </small>
                    </div>
                    <label className="relative inline-flex min-h-9 shrink-0 cursor-pointer items-center rounded-full bg-[#F2F2F7] px-3.5 py-1.5 text-[12px] font-semibold text-[#007AFF] transition hover:bg-[#007AFF]/10">
                      {onboardingBusy === `welcome-${index}` ? (
                        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        'Change image'
                      )}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={onboardingBusy !== null || onboardingSaving || Boolean(onboardingLoadError)}
                        className="sr-only"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = '';
                          void changeSlideImage('welcome', index, file);
                        }}
                      />
                    </label>
                  </div>
                  {onboardingUpload?.key === `welcome-${index}` && (
                    <div
                      className="mt-2 flex items-center gap-2"
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={onboardingUpload.percent}
                      aria-label={`Welcome slide ${index + 1} image upload progress`}
                    >
                      <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[#E5E5EA]">
                        <div
                          className="h-full rounded-full bg-[#007AFF] transition-[width] duration-200"
                          style={{ width: `${Math.max(4, onboardingUpload.percent)}%` }}
                        />
                      </div>
                      <span className="w-9 shrink-0 text-right text-[11px] font-semibold tabular-nums text-[#007AFF]">
                        {onboardingUpload.percent}%
                      </span>
                    </div>
                  )}
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <label className="block">
                      <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.04em] text-[#8E8E93]">Title</span>
                      <input
                        value={slide?.title ?? ''}
                        onChange={(event) => updateSlideText('welcome', index, 'title', event.target.value)}
                        placeholder={WELCOME_SLIDE_DEFAULTS[index].title}
                        aria-label={`Welcome slide ${index + 1} title`}
                        className="w-full rounded-xl bg-[#F2F2F7] px-3 py-2 text-[13px] text-[#1C1C1E] outline-none placeholder:text-[#8E8E93] focus:ring-2 focus:ring-[#007AFF]/30"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.04em] text-[#8E8E93]">Accent word</span>
                      <input
                        value={slide?.accent ?? ''}
                        onChange={(event) => updateSlideText('welcome', index, 'accent', event.target.value)}
                        placeholder={WELCOME_SLIDE_DEFAULTS[index].accent}
                        aria-label={`Welcome slide ${index + 1} accent word`}
                        className="w-full rounded-xl bg-[#F2F2F7] px-3 py-2 text-[13px] text-[#1C1C1E] outline-none placeholder:text-[#8E8E93] focus:ring-2 focus:ring-[#007AFF]/30"
                      />
                    </label>
                    <label className="block sm:col-span-2">
                      <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.04em] text-[#8E8E93]">Description</span>
                      <input
                        value={slide?.text ?? ''}
                        onChange={(event) => updateSlideText('welcome', index, 'text', event.target.value)}
                        placeholder={WELCOME_SLIDE_DEFAULTS[index].text}
                        aria-label={`Welcome slide ${index + 1} subtitle`}
                        className="w-full rounded-xl bg-[#F2F2F7] px-3 py-2 text-[13px] text-[#1C1C1E] outline-none placeholder:text-[#8E8E93] focus:ring-2 focus:ring-[#007AFF]/30"
                      />
                    </label>
                    <label className="block sm:col-span-2">
                      <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.04em] text-[#8E8E93]">Button</span>
                      <input
                        value={slide?.cta ?? ''}
                        onChange={(event) => updateSlideText('welcome', index, 'cta', event.target.value)}
                        placeholder={WELCOME_SLIDE_DEFAULTS[index].cta}
                        aria-label={`Welcome slide ${index + 1} button label`}
                        className="w-full rounded-xl bg-[#F2F2F7] px-3 py-2 text-[13px] text-[#1C1C1E] outline-none placeholder:text-[#8E8E93] focus:ring-2 focus:ring-[#007AFF]/30"
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
          <button
            disabled={onboardingSaving || onboardingBusy !== null || Boolean(onboardingLoadError)}
            onClick={() => void persistOnboarding(onboardingCfg, 'Welcome onboarding texts updated')}
            className="mt-3 inline-flex min-h-9 items-center rounded-full bg-[#007AFF] px-4 py-1.5 text-[12px] font-semibold text-white transition hover:bg-[#0066D6] active:scale-[0.98] disabled:opacity-50"
          >
            {onboardingSaving ? 'Saving...' : 'Save text changes'}
          </button>
        </section>

        <section className="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
          <h3 className="text-[15px] font-semibold text-[#1C1C1E]">Admin profile</h3>
          <p className="mt-0.5 text-[12px] font-normal text-[#6E6E73]">
            Signed-in Supabase administrator.
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F2F2F7] p-3.5">
            <div className="min-w-0 flex-1">
              <b className="block break-all text-[13.5px] font-semibold text-[#1C1C1E]">
                {adminEmail || 'Loading account…'}
              </b>
              <small className="mt-0.5 block text-[11.5px] font-normal text-[#8E8E93]">
                Access is verified through the admin_users role.
              </small>
            </div>
            <button
              onClick={onSignOut}
              className="min-h-9 shrink-0 rounded-full bg-white px-3.5 py-1.5 text-[12px] font-semibold text-[#FF3B30] ring-1 ring-black/[0.08] transition hover:bg-[#FF3B30]/8"
            >
              Logout
            </button>
          </div>
        </section>

        <section className="rounded-2xl bg-white p-4 ring-1 ring-[#FF9500]/30 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
          <div className="flex items-center gap-2.5">
            <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#FF9500] text-white">
              <ShieldCheck className="h-[18px] w-[18px] stroke-[2]" />
            </span>
            <h3 className="text-[15px] font-semibold text-[#1C1C1E]">Security</h3>
          </div>
          <p className="mt-2.5 text-[13px] font-normal leading-relaxed text-[#6E6E73]">
            Use a unique admin email, keep email confirmation enabled, and require MFA for
            administrator accounts in Supabase Auth settings. Never place a Supabase secret key in
            browser code.
          </p>
        </section>
      </div>
    </>
  );
}
