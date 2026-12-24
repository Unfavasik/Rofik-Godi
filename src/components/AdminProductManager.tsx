import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  Eye,
  GripVertical,
  ImagePlus,
  Loader2,
  Package,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Shuffle,
  Star,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Product, VehicleCategory } from '../types';
import { getPathForAdminProduct, getPathForProduct } from '../lib/appRoutes';
import { isSupabaseConfigured } from '../lib/supabase';
import { getProductAvailability, isProductLowOrOutOfStock } from '../lib/productAvailability';
import {
  cleanupSupabaseProductImages,
  deleteSupabaseProduct,
  loadAdminProducts,
  uploadProductImage,
  upsertSupabaseProduct,
} from '../lib/supabaseProducts';
import {
  arrangeHomeProducts,
  colorVariantKey,
  createShuffledHomeOrder,
  getColorVariant,
} from '../lib/productColorVariants';
import { ConfirmDialog } from './ConfirmDialog';
import { CompatibilityVehiclePicker } from './CompatibilityVehiclePicker';
import { sendAdminNotification, type AdminCustomer } from '../lib/supabaseAdmin';
import {
  NotificationAudiencePicker,
  type NotificationAudience,
} from './NotificationAudiencePicker';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';
import { subscribePullToRefresh } from '../lib/pullToRefresh';
import { AdminProductColorEditor } from './AdminProductColorEditor';
import {
  DEFAULT_INSTALLATION,
  DEFAULT_PACKAGE_INCLUDES,
  getColorBgClass,
  getColorNameFromHex,
  isValidProductColorValue,
} from '../lib/productColors';
import { convertImageToWebP } from '../lib/imagePipeline';
import { deriveProductImages, seedLegacyColorImages } from '../lib/productImages';
import { notifyCatalogChanged } from '../lib/localCache';
import { autofillProductDetailsFromImage } from '../lib/productImageAutofill';
import { BottomSheet } from './BottomSheet';
import { GuaranteeYearMonthPicker } from './GuaranteeYearMonthPicker';
import {
  addMonthsToIsoDate,
  formatGuaranteeDateLabel,
  normalizeGuaranteeDate,
} from '../lib/productGuarantee';
const clearCatalogCache = () => {
  localStorage.removeItem('rofik-godi:public-catalog:v2');
  notifyCatalogChanged();
};
const ADMIN_DRAFT_KEY = 'rofik-godi:admin-product-draft:v1';
const stripTransientImages = (value: unknown): unknown => {
  if (typeof value === 'string') return /^(data:|blob:)/i.test(value) ? '' : value;
  if (Array.isArray(value)) return value.map(stripTransientImages);
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, stripTransientImages(item)]),
    );
  return value;
};
const clearAdminDraft = () => {
  try {
    localStorage.removeItem(ADMIN_DRAFT_KEY);
  } catch {
    /* optional persistence */
  }
};

type ProductDraft = Omit<Product, 'id' | 'rating' | 'reviewCount'> & {
  id?: string;
  rating: number;
  reviewCount: number;
};

const categories: VehicleCategory[] = ['bike', 'scooter', 'toto', 'cushion', 'accessory'];

// One-tap stitch pattern choices for the details sheet; admins can still type
// their own patterns in the textarea.
const STITCH_PATTERN_PRESETS = [
  'Contrast edge stitching',
  'Diamond quilt stitching',
  'Quilted diamond pattern',
  'Hexagonal quilted pattern',
  'Hexagonal honeycomb quilting',
  'Diamond quilting',
  'Red contrast stitching',
];
const categoryLabels: Record<VehicleCategory, string> = {
  bike: 'Bike',
  scooter: 'Scooter',
  toto: 'Toto / E-rickshaw',
  cushion: 'Cushion',
  accessory: 'Accessory',
};
const blankDraft = (): ProductDraft => ({
  title: '',
  subtitle: '',
  slug: '',
  category: 'bike',
  categoryLabel: 'Bike Covers',
  price: 0,
  originalPrice: 0,
  image: '',
  additionalImages: [],
  description: '',
  features: [],
  isBestseller: false,
  isNew: true,
  isPopularPick: false,
  isWaterproof: false,
  isCustomizable: false,
  inStock: true,
  materials: [],
  colors: [{ name: 'Black', hex: '#111827', bgClass: 'bg-[#111827]', images: [] }],
  stitchPatterns: [],
  compatibility: [],
  packageIncludes: [...DEFAULT_PACKAGE_INCLUDES],
  installation: DEFAULT_INSTALLATION,
  thicknessOptions: [{ label: 'Standard', extraPrice: 0, description: '' }],
  rating: 0,
  reviewCount: 0,
});

const slugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
const money = (value: number) => `₹${value.toLocaleString('en-IN')}`;

const Field: React.FC<{
  label: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}> = ({ label, hint, children, className = '' }) => (
  <label className={`block ${className}`}>
    <span className="mb-1 block text-[11px] font-semibold text-[#6E6E73]">{label}</span>
    {children}
    {hint && <span className="mt-1 block text-[10.5px] text-[#8E8E93]">{hint}</span>}
  </label>
);
const Input = (props: React.InputHTMLAttributes<HTMLInputElement>) => (
  <input
    {...props}
    className={`min-h-10 w-full rounded-xl bg-[#F2F2F7] px-3.5 py-2 text-base font-medium text-[#1C1C1E] outline-none ring-1 ring-black/[0.05] transition focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-[13px] ${props.className || ''}`}
  />
);
const Textarea = (props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea
    {...props}
    className={`w-full resize-y rounded-xl bg-[#F2F2F7] px-3.5 py-2.5 text-base font-medium text-[#1C1C1E] outline-none ring-1 ring-black/[0.05] transition focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-[13px] ${props.className || ''}`}
  />
);

export const AdminProductManager: React.FC<{
  initialProducts?: Product[];
  onProductsChange?: (products: Product[]) => void;
  notify: (message: string) => void;
  customers?: AdminCustomer[];
  focusProductId?: string | null;
  onFocusHandled?: () => void;
}> = ({
  initialProducts,
  onProductsChange,
  notify,
  customers = [],
  focusProductId,
  onFocusHandled,
}) => {
  const cachedAdminProducts = readSwrCache<Product[]>('admin:products');
  const [products, setProducts] = useState<Product[]>(() => initialProducts ?? cachedAdminProducts ?? []);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>(() =>
    initialProducts !== undefined || cachedAdminProducts !== undefined ? 'ready' : 'loading',
  );
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | VehicleCategory>('all');
  const [popularOnly, setPopularOnly] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<ProductDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [savingOrder, setSavingOrder] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const restoredDraftRef = useRef(false);
  const loadRequestRef = useRef(0);

  const loadProducts = useCallback(async (silent = false) => {
    const requestId = ++loadRequestRef.current;
    if (!silent) setLoadState('loading');
    try {
      const remote = await loadAdminProducts();
      if (requestId !== loadRequestRef.current) return;

      setProducts(remote);
      writeSwrCache('admin:products', remote);
      setLoadState('ready');
    } catch (cause) {
      if (requestId !== loadRequestRef.current) return;
      if (!silent) {
        setProducts([]);
        setLoadState('error');
        notify(
          `Could not load products: ${cause instanceof Error ? cause.message : 'Unexpected network error'}`,
        );
      }
    }
  }, [notify]);
  useEffect(() => {
    const hasWarmData = initialProducts !== undefined || readSwrCache('admin:products') !== undefined;
    void loadProducts(hasWarmData);
    const unsubscribePtr = subscribePullToRefresh(() => loadProducts(true));
    return () => {
      loadRequestRef.current += 1;
      unsubscribePtr();
    };
  }, [initialProducts, loadProducts]);
  useEffect(() => {
    onProductsChange?.(products);
    if (loadState === 'ready') {
      writeSwrCache('admin:products', products);
    }
  }, [products, loadState, onProductsChange]);
  useEffect(() => {
    try {
      sessionStorage.setItem(
        'rofik-godi:admin-product-filters:v1',
        JSON.stringify({ query, category }),
      );
    } catch {
      /* optional persistence */
    }
  }, [query, category]);
  useEffect(() => {
    if (loadState !== 'ready' || restoredDraftRef.current) return;
    restoredDraftRef.current = true;
    try {
      const saved = JSON.parse(localStorage.getItem(ADMIN_DRAFT_KEY) || 'null') as {
        draft?: ProductDraft;
        editorOpen?: boolean;
        savedAt?: number;
      } | null;
      if (
        saved?.draft &&
        saved.editorOpen &&
        saved.savedAt &&
        Date.now() - saved.savedAt < 48 * 60 * 60 * 1000
      ) {
        setEditing({
          ...saved.draft,
          colors: seedLegacyColorImages(
            saved.draft.colors?.length ? saved.draft.colors : blankDraft().colors,
            saved.draft.image,
            saved.draft.additionalImages || [],
          ),
        });
        setEditorOpen(true);
        notify('Draft restored');
      }
    } catch {
      /* malformed draft is ignored */
    }
  }, [loadState, notify]);
  const popularPickCount = useMemo(
    () => products.filter((product) => Boolean(product.isPopularPick)).length,
    [products],
  );
  const filtered = useMemo(
    () =>
      products.filter(
        (product) =>
          (category === 'all' || product.category === category) &&
          (!popularOnly || Boolean(product.isPopularPick)) &&
          `${product.title} ${product.categoryLabel} ${product.slug}`
            .toLowerCase()
            .includes(query.toLowerCase()),
      ),
    [products, category, popularOnly, query],
  );
  /**
   * Pins one home listing entry (a product or a single colour of it) to the
   * position of the entry it was dropped on. Unpinned entries keep being
   * mixed by the home arrangement algorithm.
   */
  const moveEntry = async (sourceKey: string, targetKey: string) => {
    if (savingOrder || sourceKey === targetKey) return;
    const arranged = arrangeHomeProducts(products);
    const targetIndex = arranged.findIndex((entry) => colorVariantKey(entry) === targetKey);
    const source = arranged.find((entry) => colorVariantKey(entry) === sourceKey);
    if (!source || targetIndex < 0) return;
    const variantColor = getColorVariant(source);
    const previous = products;
    const savedProduct = products.find((product) => product.id === source.id);
    if (!savedProduct) return;
    const next = products.map((product) => {
      if (product.id !== savedProduct.id) return product;
      if (variantColor) {
        return {
          ...product,
          colors: product.colors.map((color) =>
            color.name === variantColor.name ? { ...color, homeOrder: targetIndex } : color,
          ),
        };
      }
      return { ...product, homeOrder: targetIndex, displayOrder: targetIndex };
    });
    setProducts(next);
    setSavingOrder(true);
    let orderError: { message: string } | null;
    try {
      const result = await upsertSupabaseProduct(
        next.find((product) => product.id === savedProduct.id)!,
      );
      orderError = result.error
        ? { message: result.error instanceof Error ? result.error.message : String(result.error) }
        : null;
    } catch (cause) {
      orderError = { message: cause instanceof Error ? cause.message : 'Unexpected network error' };
    } finally {
      setSavingOrder(false);
    }
    if (orderError) {
      setProducts(previous);
      notify(`Product order was not saved: ${orderError.message}`);
      clearCatalogCache();
      return;
    }
    clearCatalogCache();
    notify('Home position saved');
  };
  /**
   * Shuffles every home listing entry into a fresh random arrangement with
   * the same spread algorithm the home mix uses, then pins the new order so
   * customers see it until the next shuffle or manual drag.
   */
  const shuffleEntries = async () => {
    if (savingOrder) return;
    const arranged = arrangeHomeProducts(products);
    if (arranged.length < 2) return;
    const shuffled = createShuffledHomeOrder(arranged);
    const orderByKey = new Map<string, number>();
    shuffled.forEach((entry, index) => orderByKey.set(colorVariantKey(entry), index));
    const previous = products;
    const next = products.map((product) => {
      const namedColors = (product.colors || []).filter((color) => color.name);
      const visibleColors = namedColors.filter((color) => color.showOnHome !== false);
      if (namedColors.length > 1 && visibleColors.length) {
        // Per-colour entries: pin each visible colour, drop any stale
        // product-level pin so it cannot resurface later.
        return {
          ...product,
          homeOrder: null,
          colors: product.colors.map((color) => {
            if (!color.name) return color;
            const order = orderByKey.get(`${product.id}:${color.name}`);
            return order === undefined
              ? { ...color, homeOrder: null }
              : { ...color, homeOrder: order };
          }),
        };
      }
      const order = orderByKey.get(product.id);
      if (order === undefined) return product;
      return {
        ...product,
        homeOrder: order,
        displayOrder: order,
        colors: product.colors.map((color) => ({ ...color, homeOrder: null })),
      };
    });
    if (next.every((product, index) => product === previous[index])) return;
    setProducts(next);
    setSavingOrder(true);
    let shuffleError: string | null = null;
    try {
      const results = await Promise.all(
        next
          .filter((product, index) => product !== previous[index])
          .map((product) => upsertSupabaseProduct(product)),
      );
      const failed = results.find((result) => result.error);
      if (failed?.error) {
        shuffleError =
          failed.error instanceof Error ? failed.error.message : String(failed.error);
      }
    } catch (cause) {
      shuffleError = cause instanceof Error ? cause.message : 'Unexpected network error';
    } finally {
      setSavingOrder(false);
    }
    if (shuffleError) {
      setProducts(previous);
      notify(`Shuffle was not saved: ${shuffleError}`);
      clearCatalogCache();
      return;
    }
    clearCatalogCache();
    notify('Home order shuffled');
  };
  const openNew = () => {
    setEditing(blankDraft());
    setEditorOpen(true);
  };
  const closeEditor = () => {
    clearAdminDraft();
    setEditorOpen(false);
    setEditing(null);
    // Allow the same product to be focused again after the editor reopens.
    handledFocusId.current = null;
    // Leave the slug URL behind once the editor is done.
    if (location.pathname.toLowerCase() !== '/admin/products') {
      navigate('/admin/products', { replace: true });
    }
  };
  const openEdit = useCallback((product: Product) => {
    setEditing({
      ...product,
      additionalImages: product.additionalImages || [],
      features: product.features || [],
      materials: product.materials || [],
      compatibility: product.compatibility || [],
      stitchPatterns: product.stitchPatterns || [],
      packageIncludes: product.packageIncludes?.length
        ? product.packageIncludes
        : [...DEFAULT_PACKAGE_INCLUDES],
      installation: product.installation || DEFAULT_INSTALLATION,
      colors: seedLegacyColorImages(
        product.colors?.length ? product.colors : blankDraft().colors,
        product.image,
        product.additionalImages || [],
      ),
    });
    setEditorOpen(true);
    // Reflect the edited product in the URL as /admin/products/<slug>.
    const targetPath = getPathForAdminProduct(product.slug);
    if (location.pathname.toLowerCase() !== targetPath.toLowerCase()) {
      navigate(targetPath);
    }
  }, [location.pathname, navigate]);
  const handledFocusId = useRef<string | null>(null);
  useEffect(() => {
    if (!focusProductId || handledFocusId.current === focusProductId) return;
    // The URL segment may be a product slug (new links) or a legacy id.
    const product = products.find(
      (item) => item.id === focusProductId || item.slug === focusProductId,
    );
    if (!product) return;
    handledFocusId.current = focusProductId;
    setCategory('all');
    setQuery(product.title);
    openEdit(product);
    window.setTimeout(
      () =>
        document
          .getElementById(`admin-product-${product.id}`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
      60,
    );
    onFocusHandled?.();
  }, [focusProductId, products, onFocusHandled, openEdit]);
  const save = async (
    draft: ProductDraft,
    announcement: { audience: NotificationAudience; userIds: string[] },
  ) => {
    let image = draft.image;
    let uploadedAsWebP = false;
    if (isSupabaseConfigured && image.startsWith('data:')) {
      try {
        const response = await fetch(image);
        const blob = await response.blob();
        const uploaded = await uploadProductImage(
          new File([blob], `${slugify(draft.title) || 'product'}.jpg`, {
            type: blob.type || 'image/jpeg',
          }),
        );
        image = uploaded.url;
        uploadedAsWebP = uploaded.format === 'webp';
      } catch (error) {
        notify(
          error instanceof Error
            ? error.message
            : 'Image upload failed; sign in as an admin to upload to Storage',
        );
        return;
      }
    }
    if (!image.trim()) {
      notify('Add at least one colour image first');
      return;
    }
    const colorsWithImages = (draft.colors || []).map((color) => {
      const baseColor = { ...color } as typeof color & { nameTouched?: boolean };
      delete baseColor.nameTouched;
      const hex = color.hex.trim();
      const images = (color.images || []).map((item) => item.trim()).filter(Boolean);
      return {
        ...baseColor,
        name: color.name.trim() || getColorNameFromHex(hex),
        hex,
        bgClass: getColorBgClass(hex),
        ...(images.length ? { images } : {}),
      };
    });
    const normalized: Product = {
      ...draft,
      image,
      id: draft.id || `rg-prod-${Date.now()}`,
      displayOrder: draft.id
        ? (draft.displayOrder ?? 0)
        : products.reduce((max, product) => Math.max(max, product.displayOrder ?? -1), -1) + 1,
      slug: slugify(draft.slug || draft.title),
      categoryLabel: draft.categoryLabel || categoryLabels[draft.category],
      colors: colorsWithImages,
      additionalImages: (draft.additionalImages || [])
        .filter(Boolean)
        .filter((url, index, items) => url !== image && items.indexOf(url) === index),
    };
    const synced = await upsertSupabaseProduct(normalized);
    if (synced.error) {
      notify(`Product was not saved: ${synced.error.message}`);
      return;
    }
    const previousProduct = draft.id ? products.find((item) => item.id === draft.id) : undefined;
    const imageCleanup = previousProduct
      ? await cleanupSupabaseProductImages(previousProduct, synced.product)
      : { error: null };
    setProducts((current) =>
      draft.id
        ? current.map((item) => (item.id === draft.id ? synced.product : item))
        : [synced.product, ...current],
    );
    setLoadState('ready');
    closeEditor();
    const savedMessage = uploadedAsWebP
      ? 'Converted to WebP and saved to Supabase Storage'
      : draft.id
        ? 'Product updated in Supabase'
        : 'Product added to Supabase';
    if (!draft.id && announcement.audience !== 'NONE') {
      try {
        const response = await sendAdminNotification({
          title: `New arrival: ${synced.product.title}`,
          body:
            synced.product.subtitle ||
            `${synced.product.title} is now available at Rofik Godi Centre. Explore it in the shop.`,
          kind: 'product',
          actionUrl: getPathForProduct(synced.product.id),
          imageUrl: synced.product.image || null,
          userIds: announcement.audience === 'ALL' ? null : announcement.userIds,
        });
        notify(
          response.error
            ? `${savedMessage}. Product saved, but the announcement failed: ${response.error.message}`
            : `${savedMessage}. New-product notification sent to ${response.count} customer${response.count === 1 ? '' : 's'}.`,
        );
      } catch (error) {
        notify(
          `${savedMessage}. Product saved, but the announcement failed: ${error instanceof Error ? error.message : 'Please try again from Notifications.'}`,
        );
      }
      clearCatalogCache();
      return;
    }
    clearCatalogCache();
    notify(
      imageCleanup.error
        ? `${savedMessage}, but an old Storage image could not be removed: ${imageCleanup.error.message}`
        : savedMessage,
    );
  };
  const remove = (id: string) => setPendingDeleteId(id);
  const confirmRemove = async () => {
    const id = pendingDeleteId;
    setPendingDeleteId(null);
    if (!id) return;
    const product = products.find((item) => item.id === id);
    if (!product) return;
    const result = await deleteSupabaseProduct(product);
    if (result.error) {
      notify(`Product was not deleted: ${result.error.message}`);
      return;
    }
    setProducts((current) => current.filter((item) => item.id !== id));
    clearCatalogCache();
    notify(
      result.storageError
        ? `Product deleted, but some Storage images could not be removed: ${result.storageError.message}`
        : 'Product and its Supabase Storage images deleted',
    );
  };
  const busyProductIdsRef = useRef<Set<string>>(new Set());
  const duplicate = async (product: Product) => {
    if (busyProductIdsRef.current.has(product.id)) return;
    busyProductIdsRef.current.add(product.id);
    try {
      const copy = {
        ...product,
        id: `rg-prod-${Date.now()}`,
        title: `${product.title} Copy`,
        slug: `${product.slug}-copy-${Date.now()}`,
      };
      const result = await upsertSupabaseProduct(copy);
      if (result.error) {
        notify(`Product was not duplicated: ${result.error.message}`);
        return;
      }
      setProducts((current) => [result.product, ...current]);
      clearCatalogCache();
      notify('Product duplicated');
    } finally {
      busyProductIdsRef.current.delete(product.id);
    }
  };
  const toggleStock = async (id: string) => {
    if (busyProductIdsRef.current.has(id)) return;
    const product = products.find((item) => item.id === id);
    if (!product) return;
    busyProductIdsRef.current.add(id);
    const previousInStock = product.inStock;
    const next = { ...product, inStock: !previousInStock };
    setProducts((current) => current.map((item) => (item.id === id ? next : item)));
    try {
      const result = await upsertSupabaseProduct(next);
      if (result.error) {
        setProducts((current) =>
          current.map((item) => (item.id === id ? { ...item, inStock: previousInStock } : item)),
        );
        notify(`Inventory visibility was not saved: ${result.error.message}`);
        return;
      }
      setProducts((current) => current.map((item) => (item.id === id ? result.product : item)));
      clearCatalogCache();
      notify('Inventory visibility updated');
    } finally {
      busyProductIdsRef.current.delete(id);
    }
  };
  const togglePopularPick = async (id: string) => {
    if (busyProductIdsRef.current.has(id)) return;
    const product = products.find((item) => item.id === id);
    if (!product) return;
    busyProductIdsRef.current.add(id);
    const previousPopular = product.isPopularPick;
    const nextPopular = !previousPopular;
    const next = { ...product, isPopularPick: nextPopular };
    setProducts((current) => current.map((item) => (item.id === id ? next : item)));
    try {
      const result = await upsertSupabaseProduct(next);
      if (result.error) {
        setProducts((current) =>
          current.map((item) => (item.id === id ? { ...item, isPopularPick: previousPopular } : item)),
        );
        notify(`Popular picks update was not saved: ${result.error.message}`);
        return;
      }
      setProducts((current) => current.map((item) => (item.id === id ? result.product : item)));
      clearCatalogCache();
      notify(nextPopular ? 'Added to Popular picks' : 'Removed from Popular picks');
    } finally {
      busyProductIdsRef.current.delete(id);
    }
  };

  return (
    <section className="max-w-full overflow-x-hidden">
      <div className="mb-4 flex flex-col justify-between gap-3 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:flex-row sm:items-center sm:p-5">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#6E6E73]">
            Catalog control
          </p>
          <h2 className="mt-0.5 text-[24px] font-bold tracking-[-0.025em] text-[#1C1C1E] sm:text-[28px]">
            Products
          </h2>
          <p className="mt-1 text-[13px] leading-relaxed text-[#6E6E73]">
            Manage product details, image galleries, price, stock and storefront visibility.
          </p>
        </div>
        <button
          onClick={openNew}
          className="group/cta inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-[14px] bg-[#007AFF] px-4 py-2 text-[14px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6] active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" />
          Add product
        </button>
      </div>
      {loadState === 'ready' && products.length > 1 && (
        <ProductOrderList
        products={filtered}
        saving={savingOrder}
        onMove={moveEntry}
        onShuffle={shuffleEntries}
      />
      )}
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Summary
          icon={<Package className="h-[18px] w-[18px] stroke-[2]" />}
          iconBg="bg-[#007AFF]"
          label="Total products"
          value={products.length.toString()}
          tone="text-[#1C1C1E]"
          loading={loadState === 'loading'}
        />
        <Summary
          icon={<Eye className="h-[18px] w-[18px] stroke-[2]" />}
          iconBg="bg-[#34C759]"
          label="Visible in store"
          value={products.filter((product) => product.inStock).length.toString()}
          tone="text-[#34C759]"
          loading={loadState === 'loading'}
        />
        <Summary
          icon={<AlertTriangle className="h-[18px] w-[18px] stroke-[2]" />}
          iconBg="bg-[#FF9500]"
          label="Low / out of stock"
          value={products.filter(isProductLowOrOutOfStock).length.toString()}
          tone="text-[#FF3B30]"
          loading={loadState === 'loading'}
        />
      </div>
      <div className="mb-3.5 flex flex-col gap-2.5 rounded-2xl bg-white p-3 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:flex-row">
        <div className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-xl bg-[#F2F2F7] px-3 py-1.5 focus-within:bg-white focus-within:ring-2 focus-within:ring-[#007AFF]/35">
          <Search className="h-4 w-4 shrink-0 text-[#8E8E93]" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by product name, category or slug..."
            className="min-w-0 w-full bg-transparent text-base font-medium text-[#1C1C1E] outline-none placeholder:text-[#8E8E93] sm:text-[13px]"
          />
        </div>
        <select
          value={category}
          onChange={(event) => setCategory(event.target.value as 'all' | VehicleCategory)}
          className="min-h-10 max-w-full rounded-xl bg-[#F2F2F7] px-3.5 py-1.5 text-base font-semibold text-[#1C1C1E] outline-none ring-1 ring-black/[0.05] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-[13px]"
        >
          <option value="all">All categories</option>
          {categories.map((item) => (
            <option key={item} value={item}>
              {categoryLabels[item]}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-pressed={popularOnly}
          onClick={() => setPopularOnly((current) => !current)}
          className={`inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 py-1.5 text-[13px] font-semibold transition cursor-pointer ${
            popularOnly
              ? 'bg-[#FF9500]/16 text-[#B25E00] ring-1 ring-[#FF9500]/35'
              : 'bg-[#F2F2F7] text-[#1C1C1E] ring-1 ring-black/[0.05] hover:bg-[#E5E5EA]'
          }`}
        >
          <Star className={`h-3.5 w-3.5 ${popularOnly ? 'fill-[#FF9500] text-[#FF9500]' : 'text-[#FF9500]'}`} />
          <span>Popular picks ({popularPickCount})</span>
        </button>
      </div>
      {loadState === 'loading' && (
        <p
          role="status"
          className="mb-3 inline-flex w-full items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-[13px] font-medium text-[#6E6E73] ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
        >
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#007AFF]" aria-hidden="true" />
          Loading products…
        </p>
      )}
      {loadState === 'error' && (
        <div
          role="alert"
          className="mb-3 flex flex-col gap-2 rounded-2xl bg-[#FF9500]/10 px-4 py-3 text-[13px] font-medium text-[#9A5B00] ring-1 ring-[#FF9500]/25 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>Could not load products from the server. Showing no data.</span>
          <button
            type="button"
            onClick={() => void loadProducts()}
            className="self-start rounded-full bg-white px-3.5 py-1.5 text-[12px] font-semibold text-[#1C1C1E] ring-1 ring-black/[0.08] hover:bg-[#F2F2F7] sm:self-auto"
          >
            Retry
          </button>
        </div>
      )}
      <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left">
            <thead>
              <tr className="border-b border-[#E5E5EA] bg-[#F2F2F7]/65 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6E6E73]">
                <th className="px-4 py-2.5">Product</th>
                <th className="py-2.5">Category</th>
                <th className="py-2.5">Price</th>
                <th className="py-2.5">Stock</th>
                <th className="py-2.5">Guarantee</th>
                <th className="py-2.5">Popular picks</th>
                <th className="py-2.5">Status</th>
                <th className="py-2.5 pr-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5EA]">
              {loadState === 'loading' && filtered.length === 0
                ? [0, 1, 2, 3].map((row) => (
                    <tr key={row}>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <div className="skeleton-shimmer h-9 w-9 rounded-lg bg-black/[0.08]" />
                          <div className="space-y-1.5">
                            <div className="skeleton-shimmer h-3.5 w-36 rounded-full bg-black/[0.08]" />
                            <div className="skeleton-shimmer h-2.5 w-24 rounded-full bg-[#F2F2F7]" />
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5"><div className="skeleton-shimmer h-3 w-20 rounded-full bg-black/[0.08]" /></td>
                      <td className="py-2.5"><div className="skeleton-shimmer h-3.5 w-14 rounded-full bg-black/[0.08]" /></td>
                      <td className="py-2.5"><div className="skeleton-shimmer h-3 w-14 rounded-full bg-[#F2F2F7]" /></td>
                      <td className="py-2.5"><div className="skeleton-shimmer h-5 w-20 rounded-full bg-[#F2F2F7]" /></td>
                      <td className="py-2.5"><div className="skeleton-shimmer h-5 w-16 rounded-full bg-[#F2F2F7]" /></td>
                      <td className="py-2.5"><div className="skeleton-shimmer h-5 w-16 rounded-full bg-black/[0.08]" /></td>
                      <td className="py-2.5 pr-4"><div className="skeleton-shimmer ml-auto h-6 w-20 rounded-lg bg-[#F2F2F7]" /></td>
                    </tr>
                  ))
                : filtered.map((product) => (
                <tr
                  id={`admin-product-${product.id}`}
                  key={product.id}
                  className="text-xs transition hover:bg-[#F2F2F7]/50"
                >
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="h-9 w-9 overflow-hidden rounded-lg bg-[#F2F2F7] ring-1 ring-black/[0.06]">
                        <img
                          src={product.image}
                          alt=""
                          className="h-full w-full object-cover"
                          onError={(event) => {
                            event.currentTarget.style.display = 'none';
                          }}
                        />
                      </div>
                      <div>
                        <p className="max-w-[230px] truncate font-semibold text-[#1C1C1E]">
                          {product.title}
                        </p>
                        <p className="mt-0.5 max-w-[240px] truncate font-mono text-[10px] text-[#8E8E93]">
                          /{product.slug}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 font-medium text-[#6E6E73]">{product.categoryLabel}</td>
                  <td className="py-2.5 tabular-nums">
                    <p className="font-semibold text-[#1C1C1E]">{money(product.price)}</p>
                    <p className="text-[10px] text-[#8E8E93] line-through">
                      {money(product.originalPrice)}
                    </p>
                  </td>
                  <td className="py-2.5 font-medium text-[#6E6E73]">
                    {(() => {
                      const availability = getProductAvailability(product);
                      if (!product.inStock) return 'Hidden';
                      if (availability.state === 'out-of-stock') {
                        return <span className="font-semibold text-[#D70015]">Out of stock</span>;
                      }
                      if (availability.state === 'low-stock') {
                        return <span className="font-semibold text-[#B25E00]">{availability.label}</span>;
                      }
                      return product.stockQuantity != null ? `${product.stockQuantity} in stock` : 'Available';
                    })()}
                  </td>
                  <td className="py-2.5">
                    {normalizeGuaranteeDate(product.guaranteeValidUntil) ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#34C759]/12 px-2.5 py-0.5 text-[10px] font-semibold text-[#248A3D] tabular-nums">
                        <ShieldCheck className="h-3 w-3 shrink-0" />
                        Until {formatGuaranteeDateLabel(normalizeGuaranteeDate(product.guaranteeValidUntil)!)}
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-[#8E8E93]">Not set</span>
                    )}
                  </td>
                  <td className="py-2.5">
                    <button
                      type="button"
                      aria-pressed={Boolean(product.isPopularPick)}
                      aria-label={`${product.isPopularPick ? 'Remove' : 'Add'} ${product.title} ${product.isPopularPick ? 'from' : 'to'} Popular picks`}
                      onClick={() => togglePopularPick(product.id)}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition cursor-pointer ${
                        product.isPopularPick
                          ? 'bg-[#FF9500]/16 text-[#B25E00] ring-1 ring-[#FF9500]/30 hover:bg-[#FF9500]/22'
                          : 'bg-[#F2F2F7] text-[#6E6E73] hover:bg-[#E5E5EA] hover:text-[#1C1C1E]'
                      }`}
                    >
                      <Star className={`h-3 w-3 shrink-0 ${product.isPopularPick ? 'fill-[#FF9500] text-[#FF9500]' : ''}`} />
                      {product.isPopularPick ? 'Popular' : 'Set'}
                    </button>
                  </td>
                  <td className="py-2.5">
                    <button
                      onClick={() => toggleStock(product.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${product.inStock ? 'bg-[#34C759]/12 text-[#248A3D] hover:bg-[#34C759]/20' : 'bg-[#FF3B30]/10 text-[#D70015] hover:bg-[#FF3B30]/15'}`}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-current" />
                      {product.inStock ? 'Published' : 'Unpublished'}
                    </button>
                  </td>
                  <td className="py-2.5 pr-4">
                    <div className="flex justify-end gap-1">
                      <button
                        title="Edit product"
                        onClick={() => openEdit(product)}
                        className="grid h-8 w-8 place-items-center rounded-lg text-[#007AFF] transition hover:bg-[#007AFF]/10"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        title="Duplicate product"
                        onClick={() => duplicate(product)}
                        className="grid h-8 w-8 place-items-center rounded-lg text-[#6E6E73] transition hover:bg-[#F2F2F7] hover:text-[#1C1C1E]"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        title="Delete product"
                        onClick={() => remove(product.id)}
                        className="grid h-8 w-8 place-items-center rounded-lg text-[#FF3B30] transition hover:bg-[#FF3B30]/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {loadState !== 'loading' && filtered.length === 0 && (
          <div className="py-10 text-center text-xs font-semibold text-[#8E8E93]">
            No products match your filters.
          </div>
        )}
      </div>
      <ConfirmDialog
        open={Boolean(pendingDeleteId)}
        title="Delete product?"
        message="This permanently removes the product from the catalog and database, then deletes its primary, gallery, and colour images from Supabase Storage."
        confirmLabel="Delete product"
        onCancel={() => setPendingDeleteId(null)}
        onConfirm={() => void confirmRemove()}
      />
      {editorOpen && editing && (
        <ProductEditor
          draft={editing}
          saving={saving}
          setSaving={setSaving}
          onClose={closeEditor}
          onSave={save}
          customers={customers}
          notify={notify}
        />
      )}
    </section>
  );
};

const ProductOrderList: React.FC<{
  products: Product[];
  saving: boolean;
  onMove: (sourceKey: string, targetKey: string) => Promise<void>;
  onShuffle: () => Promise<void>;
}> = ({ products, saving, onMove, onShuffle }) => {
  const draggedKey = useRef<string | null>(null);
  // The list mirrors what customers see on Home: one entry per visible
  // colour, mixed by the home arrangement algorithm.
  const entries = useMemo(() => arrangeHomeProducts(products), [products]);
  const entryLabel = (entry: Product) =>
    entry.variantColorName ? `${entry.title} (${entry.variantColorName})` : entry.title;
  if (!entries.length) return null;
  return (
    <details open className="mb-4 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div className="flex items-center justify-between gap-3">
        <summary className="min-w-0 cursor-pointer list-none flex-1">
          <span className="text-[13px] font-bold text-[#1C1C1E]">Arrange storefront order</span>
          <span className="ml-2 rounded-full bg-[#F2F2F7] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-[#6E6E73]">
            {entries.length} cards on Home
          </span>
          <span className="mt-0.5 block text-[11px] font-medium text-[#8E8E93]">
            Drag products or use the arrows
          </span>
        </summary>
        <button
          type="button"
          onClick={() => void onShuffle()}
          disabled={saving || entries.length < 2}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#007AFF] px-3.5 py-2 text-[11px] font-semibold text-white shadow-[0_1px_3px_rgba(0,122,255,0.35)] transition hover:bg-[#007AFF]/85 active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          Shuffle
        </button>
      </div>
      <p className="mt-2 text-[12px] text-[#6E6E73]">
        Each colour of a product is its own entry, named “Product (Colour)”. Drag an entry to pin
        it to that exact spot on Home, or tap Shuffle to mix every card into a fresh random order —
        colours of the same product always stay spread out. Shop and Search keep the product order.
        {saving && (
          <span role="status" className="ml-2 inline-flex items-center gap-1 font-semibold text-[#007AFF]">
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
            Saving…
          </span>
        )}
      </p>
      <div
        role="list"
        aria-label="Storefront product order"
        className="mt-2.5 max-h-80 divide-y divide-[#E5E5EA] overflow-y-auto rounded-xl bg-[#F2F2F7]/50 ring-1 ring-black/[0.05]"
      >
        {entries.map((entry, index) => {
          const entryKey = colorVariantKey(entry);
          return (
            <div
              key={entryKey}
              role="listitem"
              draggable={!saving}
              onDragStart={(event) => {
                draggedKey.current = entryKey;
                event.dataTransfer.setData('text/plain', entryKey);
                event.dataTransfer.effectAllowed = 'move';
              }}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
              }}
              onDrop={(event) => {
                event.preventDefault();
                const sourceKey = draggedKey.current || event.dataTransfer.getData('text/plain');
                draggedKey.current = null;
                if (sourceKey) void onMove(sourceKey, entryKey);
              }}
              onDragEnd={() => {
                draggedKey.current = null;
              }}
              className="flex min-w-0 items-center gap-2.5 bg-white px-3 py-2 text-xs transition hover:bg-[#007AFF]/[0.04]"
            >
              <GripVertical
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0 cursor-grab text-[#C7C7CC]"
              />
              <span className="w-5 shrink-0 text-center font-semibold tabular-nums text-[#8E8E93]">{index + 1}</span>
              <img
                src={entry.image}
                alt=""
                loading="lazy"
                className="h-9 w-9 shrink-0 rounded-lg bg-[#F2F2F7] object-cover ring-1 ring-black/[0.06]"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-[#1C1C1E]">{entryLabel(entry)}</span>
                <span className="block truncate text-[10px] font-medium text-[#8E8E93]">{entry.categoryLabel}</span>
              </span>
              <button
                type="button"
                aria-label={`Move ${entryLabel(entry)} up`}
                title="Move up"
                disabled={saving || index === 0}
                onClick={() => void onMove(entryKey, colorVariantKey(entries[index - 1]))}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[#007AFF] hover:bg-[#007AFF]/10 disabled:opacity-30"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label={`Move ${entryLabel(entry)} down`}
                title="Move down"
                disabled={saving || index === entries.length - 1}
                onClick={() => void onMove(entryKey, colorVariantKey(entries[index + 1]))}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[#007AFF] hover:bg-[#007AFF]/10 disabled:opacity-30"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </details>
  );
};

const Summary: React.FC<{
  icon: React.ReactNode;
  iconBg: string;
  label: string;
  value: string;
  tone: string;
  loading?: boolean;
}> = ({
  icon,
  iconBg,
  label,
  value,
  tone,
  loading,
}) => (
  <div className="flex items-center gap-3 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
    <span className={`ios-icon-tile inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] text-white ${iconBg}`}>
      {icon}
    </span>
    <div className="min-w-0">
      <p className="text-[12px] font-medium text-[#6E6E73]">{label}</p>
      {loading ? (
        <div className="skeleton-shimmer mt-1.5 h-6 w-14 rounded-lg bg-black/[0.08]" />
      ) : (
        <p className={`mt-0.5 text-[22px] font-bold tracking-[-0.02em] tabular-nums ${tone}`}>{value}</p>
      )}
    </div>
  </div>
);

const ProductEditor: React.FC<{
  draft: ProductDraft;
  saving: boolean;
  setSaving: (value: boolean) => void;
  onClose: () => void;
  onSave: (
    draft: ProductDraft,
    announcement: { audience: NotificationAudience; userIds: string[] },
  ) => void | Promise<void>;
  customers: AdminCustomer[];
  notify: (message: string) => void;
}> = ({ draft, saving, setSaving, onClose, onSave, customers, notify }) => {
  const [form, setForm] = useState<ProductDraft>(draft);
  const derived = useMemo(() => deriveProductImages(form.colors || []), [form.colors]);
  const [validationError, setValidationError] = useState('');
  const [announcementAudience, setAnnouncementAudience] = useState<NotificationAudience>('NONE');
  const [announcementUserIds, setAnnouncementUserIds] = useState<string[]>([]);
  const [badgeSheetOpen, setBadgeSheetOpen] = useState(false);
  const [compatibilityPickerOpen, setCompatibilityPickerOpen] = useState(false);
  const [guaranteeEditorOpen, setGuaranteeEditorOpen] = useState(false);
  const [badgeDraft, setBadgeDraft] = useState({
    label: draft.badge || '',
    color: (draft.badgeColor || 'red') as NonNullable<ProductDraft['badgeColor']>,
  });
  const [detailsSheetOpen, setDetailsSheetOpen] = useState(false);
  const [detailsDraft, setDetailsDraft] = useState({
    subtitle: draft.subtitle || '',
    features: [...(draft.features || [])],
    materials: [...(draft.materials || [])],
    stitchPatterns: [...(draft.stitchPatterns || [])],
    packageIncludes: [...(draft.packageIncludes || [])],
    installation: draft.installation || '',
  });
  const [imageAssistBusy, setImageAssistBusy] = useState(false);
  const [imageAssistMessage, setImageAssistMessage] = useState('');
  const [imageAssistError, setImageAssistError] = useState(false);
  const persistDraft = useCallback(() => {
    try {
      localStorage.setItem(
        ADMIN_DRAFT_KEY,
        JSON.stringify({
          draft: stripTransientImages(form),
          editorOpen: true,
          savedAt: Date.now(),
        }),
      );
    } catch {
      /* optional persistence */
    }
  }, [form]);
  useEffect(() => {
    const timer = window.setTimeout(persistDraft, 500);
    return () => window.clearTimeout(timer);
  }, [persistDraft]);
  useEffect(() => {
    const save = () => persistDraft();
    const hidden = () => {
      if (document.visibilityState === 'hidden') save();
    };
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('pagehide', save);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [persistDraft]);
  const set = <K extends keyof ProductDraft>(key: K, value: ProductDraft[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  const autoFillDetailsFromImage = async () => {
    if (!derived.image) {
      const message = 'Upload a product photo in a colour first.';
      setImageAssistError(true);
      setImageAssistMessage(message);
      notify(message);
      return;
    }
    setImageAssistBusy(true);
    setImageAssistError(false);
    setImageAssistMessage('');
    try {
      const suggestions = await autofillProductDetailsFromImage(derived.image);
      setForm((current) => ({ ...current, description: suggestions.description }));
      setDetailsDraft({
        subtitle: suggestions.subtitle,
        features: suggestions.features,
        materials: suggestions.materials,
        stitchPatterns: suggestions.stitch_patterns,
        packageIncludes: [...DEFAULT_PACKAGE_INCLUDES],
        installation: DEFAULT_INSTALLATION,
      });
      setImageAssistMessage(
        'Gemini suggestions are ready. Review and edit every field before saving.',
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Could not analyze this photo. Try again.';
      setImageAssistError(true);
      setImageAssistMessage(message);
      notify(`Gemini auto-fill failed: ${message}`);
    } finally {
      setImageAssistBusy(false);
    }
  };
  const [mainAutoFill, setMainAutoFill] = useState({ busy: false, done: 0, total: 0 });
  // "Main autofill": runs the image AI once per colour and fills every
  // colour's own details separately, then writes the product-level
  // description from the first successful result.
  const runMainAutofill = async () => {
    if (mainAutoFill.busy) return;
    const entries = (form.colors || [])
      .map((color, index) => ({ color, index }))
      .filter((entry) => Boolean(entry.color.images?.[0]));
    if (!entries.length) {
      notify('Upload a photo in at least one colour first.');
      return;
    }
    setMainAutoFill({ busy: true, done: 0, total: entries.length });
    let description = '';
    let filled = 0;
    let failed = 0;
    for (const entry of entries) {
      const imageUrl = entry.color.images?.[0];
      if (!imageUrl) {
        failed += 1;
        continue;
      }
      try {
        const suggestions = await autofillProductDetailsFromImage(imageUrl);
        setForm((current) => ({
          ...current,
          colors: (current.colors || []).map((item, itemIndex) =>
            itemIndex === entry.index
              ? {
                  ...item,
                  subtitle: suggestions.subtitle,
                  features: suggestions.features,
                  materials: suggestions.materials,
                  stitchPatterns: suggestions.stitch_patterns,
                  packageIncludes: [...DEFAULT_PACKAGE_INCLUDES],
                  installation: DEFAULT_INSTALLATION,
                }
              : item,
          ),
        }));
        if (!description) description = suggestions.description;
        filled += 1;
      } catch {
        failed += 1;
      } finally {
        setMainAutoFill((current) => ({ ...current, done: current.done + 1 }));
      }
    }
    if (description) set('description', description);
    setMainAutoFill({ busy: false, done: 0, total: 0 });
    notify(
      failed
        ? `Main autofill: ${filled} colour${filled === 1 ? '' : 's'} filled, ${failed} failed. Check those colours' photos and try again.`
        : `Main autofill complete: ${filled} colour${filled === 1 ? '' : 's'} and the main description were filled. Review before saving.`,
    );
  };
  const uploadEditorImage = async (file: File) =>
    isSupabaseConfigured
      ? uploadProductImage(file)
      : { url: URL.createObjectURL(await convertImageToWebP(file)) };
  const uploadColorFiles = async (files: File[]) => {
    const invalid = files.find(
      (file) =>
        !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
        file.size > 5 * 1024 * 1024,
    );
    if (invalid) throw new Error(`${invalid.name}: choose a JPG, PNG or WEBP image up to 5MB.`);
    try {
      setValidationError('');
      setSaving(true);
      const uploaded = isSupabaseConfigured
        ? await Promise.all(files.map((file) => uploadEditorImage(file)))
        : await Promise.all(files.map((file) => uploadEditorImage(file)));
      return uploaded.map((item) => item.url);
    } catch (error) {
      setValidationError(
        error instanceof Error
          ? error.message
          : 'Color image upload failed. Check your admin session and try again.',
      );
      throw error;
    } finally {
      setSaving(false);
    }
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const colorOptions = form.colors || [];
    if (!form.title.trim()) {
      setValidationError('Enter a product name.');
      return;
    }
    if (!Number.isFinite(form.price) || form.price <= 0) {
      setValidationError('Enter a selling price greater than 0.');
      return;
    }
    if (!derived.image) {
      setValidationError(
        'Add at least one image to a colour. The first one becomes the product cover.',
      );
      return;
    }
    if (
      !colorOptions.length ||
      colorOptions.some((color) => !color.name.trim() || !isValidProductColorValue(color.hex))
    ) {
      setValidationError('Every colour needs a name and a valid hex code or CSS color name.');
      return;
    }
    if (!form.id && announcementAudience === 'SELECTED' && announcementUserIds.length === 0) {
      setValidationError('Select at least one customer for the product announcement.');
      return;
    }
    setValidationError('');
    setSaving(true);
    try {
      await onSave(
        {
          ...form,
          image: derived.image,
          additionalImages: derived.additionalImages,
          title: form.title.trim(),
          slug: slugify(form.slug || form.title),
          originalPrice: Math.max(form.originalPrice || form.price, form.price),
          categoryLabel: categoryLabels[form.category],
        },
        { audience: announcementAudience, userIds: announcementUserIds },
      );
    } finally {
      setSaving(false);
    }
  };
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-editor-title"
      className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-white"
    >
      <form onSubmit={submit} className="flex h-full min-h-0 flex-col bg-[#F2F2F7]">
        <div className="z-10 flex shrink-0 items-center justify-between gap-3 border-b border-[#E5E5EA] bg-white/90 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2.5 backdrop-blur-xl sm:px-6 sm:py-3">
          <div className="min-w-0">
            <h3 id="product-editor-title" className="truncate text-[17px] font-bold tracking-[-0.015em] text-[#1C1C1E]">
              {form.id ? 'Edit product' : 'Add product'}
            </h3>
            <p className="mt-0.5 text-[11px] text-[#6E6E73]">
              All fields marked with * are required for publishing.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#F2F2F7] text-[#6E6E73] hover:bg-[#E5E5EA]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
          {validationError && (
            <p
              role="alert"
              className="border-b border-[#FF3B30]/20 bg-[#FF3B30]/10 px-5 py-2.5 text-xs font-semibold text-[#D70015]"
            >
              {validationError}
            </p>
          )}
          <div className="mx-auto grid w-full max-w-[1160px] grid-cols-1 gap-4 p-3.5 sm:p-5 lg:grid-cols-[1.25fr_.85fr]">
            <div className="min-w-0 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Product name *" className="sm:col-span-2">
                  <Input
                    required
                    value={form.title}
                    onChange={(event) => {
                      set('title', event.target.value);
                      if (!form.id) set('slug', slugify(event.target.value));
                    }}
                    placeholder="Premium Bike Seat Cover"
                  />
                </Field>
                <Field label="URL slug">
                  <Input
                    value={form.slug}
                    onChange={(event) => set('slug', slugify(event.target.value))}
                    placeholder="premium-bike-seat-cover"
                  />
                </Field>
                <Field label="Category *">
                  <select
                    value={form.category}
                    onChange={(event) => set('category', event.target.value as VehicleCategory)}
                    className="min-h-10 w-full rounded-xl bg-[#F2F2F7] px-3.5 py-2 text-base font-medium text-[#1C1C1E] outline-none ring-1 ring-black/[0.05] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-[13px]"
                  >
                    {categories.map((item) => (
                      <option key={item} value={item}>
                        {categoryLabels[item]}
                      </option>
                    ))}
                  </select>
                </Field>
              <Field label="Selling price (₹) *">
                <Input
                  required
                  type="number"
                  min="1"
                  value={form.price || ''}
                  onChange={(event) => set('price', Number(event.target.value))}
                />
              </Field>
              <Field label="Original / MRP (₹)">
                <Input
                  type="number"
                  min="0"
                  value={form.originalPrice || ''}
                  onChange={(event) => set('originalPrice', Number(event.target.value))}
                />
              </Field>
              <Field label="Stock quantity">
                <Input
                  type="number"
                  min="0"
                  placeholder="Not tracked"
                  value={form.stockQuantity ?? ''}
                  onChange={(event) =>
                    set(
                      'stockQuantity',
                      event.target.value === '' ? null : Math.max(0, Number(event.target.value)),
                    )
                  }
                />
              </Field>
              <Field label="Low stock alert at">
                <Input
                  type="number"
                  min="0"
                  placeholder="5"
                  value={form.lowStockThreshold ?? ''}
                  onChange={(event) =>
                    set(
                      'lowStockThreshold',
                      event.target.value === '' ? null : Math.max(0, Number(event.target.value)),
                    )
                  }
                />
              </Field>
              <Field
                label="Product guarantee expiry date (optional)"
                hint="Set a date to display Guarantee & Terms on this product page. Leave blank to hide guarantee."
                className="sm:col-span-2"
              >
                <div className="space-y-2">
                  <button
                    type="button"
                    aria-expanded={guaranteeEditorOpen}
                    onClick={() => setGuaranteeEditorOpen((open) => !open)}
                    className="flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border border-black/[0.06] bg-[#F2F2F7]/75 px-3.5 text-left transition hover:bg-[#F2F2F7]"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-[#34C759]/15 text-[#248A3D]">
                        <ShieldCheck className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-semibold text-[#1C1C1E]">
                          {normalizeGuaranteeDate(form.guaranteeValidUntil)
                            ? `Guarantee until ${formatGuaranteeDateLabel(normalizeGuaranteeDate(form.guaranteeValidUntil)!)}`
                            : 'Set product guarantee'}
                        </span>
                        <span className="mt-0.5 block text-[11px] font-medium text-[#6E6E73]">
                          {guaranteeEditorOpen ? 'Tap to hide full date controls' : 'Tap to open full guarantee controls'}
                        </span>
                      </span>
                    </span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-[#6E6E73] transition-transform ${guaranteeEditorOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {guaranteeEditorOpen && (
                    <div className="space-y-2 rounded-2xl border border-black/[0.06] bg-white/70 p-3">
                      <GuaranteeYearMonthPicker
                        value={form.guaranteeValidUntil || null}
                        onChange={(isoDate) => set('guaranteeValidUntil', isoDate)}
                      />
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[
                          { label: '+6M', months: 6 },
                          { label: '+1Y', months: 12 },
                          { label: '+2Y', months: 24 },
                        ].map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() =>
                              set('guaranteeValidUntil', addMonthsToIsoDate(new Date(), preset.months))
                            }
                            className="min-h-8 rounded-xl bg-[#F2F2F7] px-2.5 text-[11px] font-semibold text-[#1C1C1E] ring-1 ring-black/[0.06] transition hover:bg-[#34C759]/12 hover:text-[#248A3D]"
                          >
                            {preset.label}
                          </button>
                        ))}
                        {form.guaranteeValidUntil && (
                          <button
                            type="button"
                            onClick={() => set('guaranteeValidUntil', null)}
                            className="min-h-8 rounded-xl bg-[#FF3B30]/10 px-2.5 text-[11px] font-semibold text-[#FF3B30] transition hover:bg-[#FF3B30]/15"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      {normalizeGuaranteeDate(form.guaranteeValidUntil) ? (
                        <p className="inline-flex items-center gap-1.5 rounded-lg bg-[#34C759]/12 px-2.5 py-1 text-[11px] font-semibold text-[#248A3D]">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Active guarantee preview: Valid until{' '}
                          {formatGuaranteeDateLabel(normalizeGuaranteeDate(form.guaranteeValidUntil)!)}
                        </p>
                      ) : (
                        <p className="text-[11px] font-medium text-[#8E8E93]">
                          No guarantee will be shown on this product page.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </Field>
              <div className="block min-w-0">
                <span className="mb-1 block text-[11px] font-bold text-[#6E6E73]">Badge</span>
                <button
                  type="button"
                  onClick={() => {
                    setBadgeDraft({
                      label: form.badge || '',
                      color: (form.badgeColor || 'red') as NonNullable<ProductDraft['badgeColor']>,
                    });
                    setBadgeSheetOpen(true);
                  }}
                  className="flex min-h-10 w-full items-center justify-between gap-2 rounded-xl bg-[#F2F2F7] px-3 py-1.5 text-left text-xs font-semibold text-[#1C1C1E] ring-1 ring-black/[0.05] hover:bg-white hover:ring-[#007AFF]/40"
                >
                  <span className="flex min-w-0 items-center gap-2 truncate">
                    {form.badge ? (
                      <>
                        <span
                          aria-hidden="true"
                          className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                            form.badgeColor === 'green'
                              ? 'bg-[#34C759]'
                              : form.badgeColor === 'blue'
                                ? 'bg-[#007AFF]'
                                : form.badgeColor === 'orange'
                                  ? 'bg-[#FF9500]'
                                  : 'bg-[#FF3B30]'
                          }`}
                        />
                        <span className="truncate">{form.badge}</span>
                      </>
                    ) : (
                      'No badge'
                    )}
                  </span>
                  <span className="shrink-0 text-[11px] font-semibold text-[#007AFF]">Edit in sheet</span>
                </button>
              </div>
              <div className="block min-w-0">
                <span className="mb-1 block text-[11px] font-bold text-[#6E6E73]">
                  Compatible vehicles
                </span>
                <button
                  type="button"
                  onClick={() => setCompatibilityPickerOpen(true)}
                  className="flex min-h-10 w-full items-center justify-between gap-2 rounded-xl bg-[#F2F2F7] px-3 py-1.5 text-left text-xs font-semibold text-[#1C1C1E] ring-1 ring-black/[0.05] hover:bg-white hover:ring-[#007AFF]/40"
                >
                  <span className="min-w-0 truncate">
                    {(form.compatibility || []).length > 0
                      ? `${form.compatibility.length} vehicle ${form.compatibility.length === 1 ? 'model' : 'models'} selected`
                      : 'Choose the bikes this seat cover fits'}
                  </span>
                  <span className="shrink-0 text-[11px] font-semibold text-[#007AFF]">
                    {(form.compatibility || []).length > 0 ? 'Edit list' : 'Pick vehicles'}
                  </span>
                </button>
              </div>
              <div className="block min-w-0">
                <span className="mb-1 block text-[11px] font-bold text-[#6E6E73]">
                  Product details
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setDetailsDraft({
                      subtitle: form.subtitle || '',
                      features: [...(form.features || [])],
                      materials: [...(form.materials || [])],
                      stitchPatterns: [...(form.stitchPatterns || [])],
                      packageIncludes: [...(form.packageIncludes || [])],
                      installation: form.installation || '',
                    });
                    setDetailsSheetOpen(true);
                  }}
                  className="flex min-h-10 w-full items-center justify-between gap-2 rounded-xl bg-[#F2F2F7] px-3 py-1.5 text-left text-xs font-semibold text-[#1C1C1E] ring-1 ring-black/[0.05] hover:bg-white hover:ring-[#007AFF]/40"
                >
                  <span className="min-w-0 truncate">{form.subtitle || 'Subtitle, features & fit details'}</span>
                  <span className="shrink-0 text-[11px] font-semibold text-[#007AFF]">Edit in sheet</span>
                </button>
              </div>
              <div className="rounded-2xl bg-[#F2F2F7] p-3.5 ring-1 ring-black/[0.05]">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-[#1C1C1E]">
                      Foam thickness &amp; cushioning
                    </p>
                    <p className="mt-0.5 text-[10.5px] leading-relaxed text-[#8E8E93]">
                      Selectable options on the product page. The first option is the default base.
                      Describe what material or build each option uses. Remove every option to hide
                      Foam Thickness &amp; Cushioning from the product page.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      set('thicknessOptions', [
                        ...(form.thicknessOptions || []),
                        { label: `Option ${(form.thicknessOptions || []).length + 1}`, extraPrice: 0, description: '' },
                      ])
                    }
                    className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-[#007AFF] ring-1 ring-black/[0.06] transition hover:bg-[#E5E5EA]/60"
                  >
                    <Plus className="h-3 w-3" />
                    Add
                  </button>
                </div>
                <div className="mt-2.5 space-y-2">
                  {(form.thicknessOptions || []).map((option, index) => (
                    <div
                      key={index}
                      className="space-y-1.5 rounded-xl bg-white p-2.5 ring-1 ring-black/[0.05]"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          value={option.label}
                          onChange={(event) =>
                            set(
                              'thicknessOptions',
                              (form.thicknessOptions || []).map((item, itemIndex) =>
                                itemIndex === index
                                  ? { ...item, label: event.target.value }
                                  : item,
                              ),
                            )
                          }
                          placeholder="Option name, e.g. Standard Base"
                          aria-label={`Thickness option ${index + 1} name`}
                          className="min-h-9 min-w-0 flex-1 rounded-xl bg-[#F2F2F7] px-3 py-1.5 text-base font-medium text-[#1C1C1E] ring-1 ring-black/[0.05] outline-none focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-xs"
                        />
                        <input
                          type="number"
                          min="0"
                          value={option.extraPrice || 0}
                          onChange={(event) =>
                            set(
                              'thicknessOptions',
                              (form.thicknessOptions || []).map((item, itemIndex) =>
                                itemIndex === index
                                  ? { ...item, extraPrice: Math.max(0, Number(event.target.value) || 0) }
                                  : item,
                              ),
                            )
                          }
                          placeholder="0"
                          aria-label={`Thickness option ${index + 1} extra price`}
                          className="min-h-9 w-20 shrink-0 rounded-xl bg-[#F2F2F7] px-2.5 py-1.5 text-base font-medium text-[#1C1C1E] ring-1 ring-black/[0.05] outline-none focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            set(
                              'thicknessOptions',
                              (form.thicknessOptions || []).filter(
                                (_, itemIndex) => itemIndex !== index,
                              ),
                            )
                          }
                          aria-label={`Remove thickness option ${index + 1}`}
                          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-[#8E8E93] transition hover:bg-[#FF3B30]/10 hover:text-[#FF3B30] disabled:opacity-30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <input
                        value={option.description || ''}
                        onChange={(event) =>
                          set(
                            'thicknessOptions',
                            (form.thicknessOptions || []).map((item, itemIndex) =>
                              itemIndex === index
                                ? { ...item, description: event.target.value }
                                : item,
                            ),
                          )
                        }
                        placeholder="What it uses, e.g. 8mm high-density foam with quilted velvet layer"
                        aria-label={`Thickness option ${index + 1} description`}
                        className="min-h-9 w-full rounded-xl bg-[#F2F2F7] px-3 py-1.5 text-base font-medium text-[#1C1C1E] ring-1 ring-black/[0.05] outline-none focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-xs"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <Field label="Description">
              <Textarea
                rows={3}
                value={form.description}
                onChange={(event) => set('description', event.target.value)}
                placeholder="Explain the product, fit, materials and benefits..."
              />
            </Field>
            <div className="rounded-2xl bg-[#5856D6]/[0.06] p-3.5 ring-1 ring-[#5856D6]/20">
              <div className="flex flex-wrap items-start justify-between gap-2.5">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[#1C1C1E]">Main autofill</p>
                  <p className="mt-0.5 max-w-xl text-[10.5px] leading-relaxed text-[#8E8E93]">
                    Fills every colour's details separately from its own photo, then writes the
                    main description. Review everything before saving.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void runMainAutofill()}
                  disabled={mainAutoFill.busy}
                  className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#5856D6] px-3.5 py-1.5 text-[12px] font-semibold text-white transition hover:bg-[#4646C6] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {mainAutoFill.busy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="h-3.5 w-3.5" />
                  )}
                  {mainAutoFill.busy
                    ? `Filling ${mainAutoFill.done}/${mainAutoFill.total}…`
                    : 'Main autofill'}
                </button>
              </div>
            </div>
            <AdminProductColorEditor
              colors={form.colors || []}
              onChange={(colors) => set('colors', colors)}
              onUploadFiles={uploadColorFiles}
              notify={notify}
              productDefaults={{
                subtitle: form.subtitle || '',
                features: form.features || [],
                compatibility: form.compatibility || [],
                materials: form.materials || [],
                stitchPatterns: form.stitchPatterns || [],
                packageIncludes: form.packageIncludes || [],
                installation: form.installation || '',
              }}
            />
            <div className="flex flex-wrap gap-x-5 gap-y-3 rounded-2xl bg-[#F2F2F7] p-4">
              {[
                ['isPopularPick', 'Popular picks'],
                ['isBestseller', 'Bestseller'],
                ['isNew', 'New arrival'],
                ['isWaterproof', 'Waterproof'],
                ['isCustomizable', 'Customizable'],
                ['inStock', 'Visible in store'],
              ].map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center gap-2 text-[12px] font-semibold text-[#1C1C1E]"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(form[key as keyof ProductDraft])}
                    onChange={(event) =>
                      set(key as keyof ProductDraft, event.target.checked as never)
                    }
                    className="h-4 w-4 accent-[#007AFF]"
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>
          <div className="min-w-0 space-y-4">
            <div className="rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <div>
                  <p className="text-[12px] font-bold text-[#1C1C1E]">Storefront cover</p>
                  <p className="mt-0.5 text-[11px] text-[#6E6E73]">
                    Automatically derived from colour photos
                  </p>
                </div>
                <span className="rounded-full bg-[#34C759]/12 px-2.5 py-1 text-[10px] font-semibold text-[#248A3D]">
                  Auto from colours
                </span>
              </div>
              {derived.image ? (
                <div className="overflow-hidden rounded-2xl bg-[#F2F2F7] ring-1 ring-black/[0.05]">
                  <div className="relative aspect-square">
                    <img
                      src={derived.image}
                      alt="Storefront cover preview"
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute left-2.5 top-2.5 rounded-full bg-black/70 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur-sm">
                      From {derived.coverColorName}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="grid aspect-square place-items-center rounded-2xl bg-[#F2F2F7] p-6 text-center ring-1 ring-black/[0.04]">
                  <div>
                    <span className="ios-icon-tile mx-auto inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#007AFF] text-white">
                      <ImagePlus className="h-[18px] w-[18px] stroke-[2]" />
                    </span>
                    <p className="mt-2.5 text-xs font-semibold text-[#6E6E73]">
                      Upload at least one image inside a colour above.
                    </p>
                  </div>
                </div>
              )}
              <p className="mt-2 text-[11px] text-[#6E6E73]">
                {derived.additionalImages.length} additional image
                {derived.additionalImages.length === 1 ? '' : 's'} in the derived storefront
                gallery.
              </p>
            </div>
            <div className="rounded-2xl bg-[#FF9500]/10 p-4 text-[11px] leading-relaxed text-[#9A5B00] ring-1 ring-[#FF9500]/25">
              <p className="font-bold">Product rating</p>
              <p className="mt-1">
                Average rating and review count are calculated from published customer reviews and
                cannot be edited here.
              </p>
            </div>
            <div className="rounded-2xl bg-[#007AFF]/10 p-4 text-[11px] leading-relaxed text-[#0055B3] ring-1 ring-[#007AFF]/20">
              <p className="font-bold">Image storage note</p>
              <p className="mt-1">
                Every uploaded file is resized and converted to WebP in the browser, then saved to
                the Supabase product-images bucket. Image URLs remain external URLs and are not
                re-encoded.
              </p>
            </div>
          </div>
          <div className="min-w-0 lg:col-span-2">
            {!form.id && (
              <div className="rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <div className="mb-3">
                  <p className="text-[13px] font-bold text-[#1C1C1E]">New product announcement</p>
                  <p className="mt-1 text-[11px] text-[#6E6E73]">
                    Optional: after the product saves, send its image and shop link to your chosen
                    audience.
                  </p>
                </div>
                <NotificationAudiencePicker
                  customers={customers}
                  audience={announcementAudience}
                  selectedUserIds={announcementUserIds}
                  onAudienceChange={setAnnouncementAudience}
                  onSelectedUserIdsChange={setAnnouncementUserIds}
                  allowNone
                  disabled={saving}
                />
              </div>
            )}
          </div>
        </div>
        </div>
        <div className="z-20 flex shrink-0 justify-end gap-2 border-t border-black/[0.08] bg-[#F2F2F7]/90 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-xl sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="min-h-10 rounded-[12px] bg-white px-4 py-2 text-[13px] font-semibold text-[#1C1C1E] ring-1 ring-black/[0.08] hover:bg-[#F2F2F7]"
          >
            Cancel
          </button>
          <button
            disabled={saving}
            type="submit"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-[12px] bg-[#007AFF] px-4 py-2 text-[13px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6] active:scale-[0.98] disabled:opacity-60"
          >
            {saving ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Saving...
              </>
            ) : (
              <>
                <Check className="h-3.5 w-3.5" />
                Save product
              </>
            )}
          </button>
        </div>
        <BottomSheet
          open={detailsSheetOpen}
          title="Product details"
          onClose={() => setDetailsSheetOpen(false)}
        >
          <div className="space-y-3">
            <p className="text-xs leading-relaxed text-[#6E6E73]">
              Set default product details here. A colour can override each value from its own Edit
              details sheet. Compatible vehicles are picked with the dedicated vehicle picker.
            </p>
            <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05]">
              <div className="flex items-start gap-2.5 p-3.5 pb-2.5">
                <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#5856D6] text-white">
                  <Wand2 className="h-[18px] w-[18px] stroke-[2]" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-bold text-[#1C1C1E] sm:text-sm">Gemini AI autofill</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#6E6E73]">
                    Create product details from the primary colour photo.
                  </p>
                </div>
              </div>
              <div className="px-3.5 pb-3.5">
                <button
                  type="button"
                  onClick={() => void autoFillDetailsFromImage()}
                  disabled={imageAssistBusy || !derived.image}
                  className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-[12px] bg-[#007AFF] px-3.5 py-2 text-[13px] font-semibold text-white transition hover:bg-[#0066D6] disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {imageAssistBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Wand2 className="h-4 w-4" />
                  )}
                  {imageAssistBusy ? 'Analyzing with Gemini…' : 'Generate details with Gemini'}
                </button>
                <p
                  aria-live="polite"
                  className={`mt-2.5 text-[11px] leading-relaxed ${imageAssistError ? 'text-[#FF3B30]' : 'text-[#1C1C1E]'}`}
                >
                  {imageAssistMessage ||
                    (derived.image
                      ? 'AI-generated—please check before saving. The suggestions replace the detail fields, and you can edit them anytime.'
                      : 'Upload a product image first to generate suggestions.')}
                </p>
                <p className="mt-1 text-[10.5px] leading-relaxed text-[#8E8E93]">
                  Only visible details are suggested. Package includes and installation will use the
                  standard defaults: 1 Seat Cover · Easy (DIY).
                </p>
              </div>
            </div>
            <label className="block text-xs font-semibold text-[#6E6E73]">
              Short subtitle
              <Input
                autoFocus
                value={detailsDraft.subtitle}
                onChange={(event) =>
                  setDetailsDraft((current) => ({ ...current, subtitle: event.target.value }))
                }
                placeholder="Soft, durable and comfortable"
              />
            </label>
            {(
              [
                ['Features', 'features'],
                ['Materials', 'materials'],
                ['Stitch patterns', 'stitchPatterns'],
                ['Package Includes', 'packageIncludes'],
              ] as const
            ).map(([label, key]) => (
              <label key={key} className="block text-xs font-semibold text-[#6E6E73]">
                {label}
                <textarea
                  rows={3}
                  value={detailsDraft[key].join('\n')}
                  onChange={(event) =>
                    setDetailsDraft((current) => ({
                      ...current,
                      [key]: event.target.value
                        .split('\n')
                        .map((item) => item.trim())
                        .filter(Boolean),
                    }))
                  }
                  placeholder="One item per line"
                  className="mt-1 w-full resize-y rounded-xl bg-[#F2F2F7] px-3 py-2 text-base font-medium text-[#1C1C1E] ring-1 ring-black/[0.05] outline-none focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-xs"
                />
              </label>
            ))}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-[#6E6E73]">
                Quick add stitch patterns:
              </span>
              {STITCH_PATTERN_PRESETS.map((preset) => {
                const added = detailsDraft.stitchPatterns.includes(preset);
                return (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={added}
                    onClick={() =>
                      setDetailsDraft((current) => ({
                        ...current,
                        stitchPatterns: added
                          ? current.stitchPatterns.filter((item) => item !== preset)
                          : [...current.stitchPatterns, preset],
                      }))
                    }
                    className={`inline-flex min-h-7 items-center rounded-full px-2.5 text-[11px] font-semibold transition ${
                      added
                        ? 'bg-[#007AFF] text-white'
                        : 'bg-white text-[#1C1C1E] ring-1 ring-black/[0.08] hover:ring-[#007AFF]/40'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
            <label className="block text-xs font-semibold text-[#6E6E73]">
              Installation
              <Input
                value={detailsDraft.installation}
                onChange={(event) =>
                  setDetailsDraft((current) => ({ ...current, installation: event.target.value }))
                }
                placeholder={DEFAULT_INSTALLATION}
              />
            </label>
            <div className="flex justify-end gap-2 pt-1.5">
              <button
                type="button"
                onClick={() => setDetailsSheetOpen(false)}
                className="min-h-10 rounded-[12px] bg-white px-4 py-1.5 text-xs font-semibold text-[#1C1C1E] ring-1 ring-black/[0.08]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setForm((current) => ({ ...current, ...detailsDraft }));
                  setDetailsSheetOpen(false);
                }}
                className="min-h-10 rounded-[12px] bg-[#007AFF] px-4 py-2 text-[13px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6] active:scale-[0.98]"
              >
                Save details
              </button>
            </div>
          </div>
        </BottomSheet>
        <BottomSheet
          open={badgeSheetOpen}
          title="Product badge"
          onClose={() => setBadgeSheetOpen(false)}
        >
          <div className="space-y-4">
            <p className="text-[13px] leading-relaxed text-[#6E6E73]">
              Choose an optional badge shown on the product card. Leave the label empty to remove it.
            </p>

            <label className="block space-y-1.5">
              <span className="block text-[13px] font-semibold text-[#1C1C1E]">Badge label</span>
              <Input
                value={badgeDraft.label}
                onChange={(event) =>
                  setBadgeDraft((current) => ({ ...current, label: event.target.value }))
                }
                placeholder="New, Hot, Bestseller"
                className="min-h-11 bg-white text-[15px] font-semibold text-[#1C1C1E] placeholder:text-[#8E8E93]"
              />
            </label>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span id="badge-colour-label" className="text-[13px] font-semibold text-[#1C1C1E]">
                  Badge colour
                </span>
                {badgeDraft.label.trim() ? (
                  <span
                    data-testid="badge-colour-preview"
                    className={`inline-flex items-center rounded-md px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white shadow-xs ${
                      badgeDraft.color === 'green'
                        ? 'bg-[#34C759]'
                        : badgeDraft.color === 'blue'
                          ? 'bg-[#007AFF]'
                          : badgeDraft.color === 'orange'
                            ? 'bg-[#FF9500]'
                            : 'bg-[#FF3B30]'
                    }`}
                  >
                    {badgeDraft.label.trim()}
                  </span>
                ) : (
                  <span className="text-[12px] font-medium text-[#8E8E93]">No badge active</span>
                )}
              </div>
              <div
                role="radiogroup"
                aria-labelledby="badge-colour-label"
                className="grid grid-cols-2 gap-2.5 sm:grid-cols-4"
              >
                {(
                  [
                    {
                      value: 'red',
                      label: 'Red',
                      dotClass: 'bg-[#FF3B30]',
                      activeClass: 'border-[#FF3B30] bg-[#FF3B30]/10 text-[#D70015] ring-1 ring-[#FF3B30]/20',
                    },
                    {
                      value: 'green',
                      label: 'Green',
                      dotClass: 'bg-[#34C759]',
                      activeClass: 'border-[#34C759] bg-[#34C759]/10 text-[#248A3D] ring-1 ring-[#34C759]/20',
                    },
                    {
                      value: 'blue',
                      label: 'Blue',
                      dotClass: 'bg-[#007AFF]',
                      activeClass: 'border-[#007AFF] bg-[#007AFF]/10 text-[#0055B3] ring-1 ring-[#007AFF]/20',
                    },
                    {
                      value: 'orange',
                      label: 'Orange',
                      dotClass: 'bg-[#FF9500]',
                      activeClass: 'border-[#FF9500] bg-[#FF9500]/10 text-[#9A5B00] ring-1 ring-[#FF9500]/20',
                    },
                  ] as const
                ).map((option) => {
                  const selected = badgeDraft.color === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      data-testid={`badge-color-option-${option.value}`}
                      onClick={() =>
                        setBadgeDraft((current) => ({ ...current, color: option.value }))
                      }
                      className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border px-3 py-2 text-[13px] font-semibold transition active:scale-[0.97] ${
                        selected
                          ? `${option.activeClass} shadow-xs`
                          : 'border-[#E5E5EA] bg-white text-[#1C1C1E] hover:bg-[#F2F2F7]'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`h-3 w-3 shrink-0 rounded-full ring-2 ring-white shadow-xs ${option.dotClass}`}
                      />
                      <span>{option.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-[12px] font-semibold text-[#6E6E73]">Quick badges</p>
              <div className="flex flex-wrap gap-2">
                {[
                  'New',
                  'Hot',
                  'Bestseller',
                  'Waterproof',
                  'Scratch Proof',
                  'Anti-Slip',
                  'Premium Quality',
                  'Long Lasting',
                  'Easy Install',
                  'Custom Fit',
                ].map((label) => {
                  const isActiveLabel = badgeDraft.label.trim().toLowerCase() === label.toLowerCase();
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setBadgeDraft((current) => ({ ...current, label }))}
                      className={`min-h-9 rounded-xl px-3 py-1.5 text-[12.5px] font-semibold ring-1 transition active:scale-[0.97] ${
                        isActiveLabel
                          ? 'bg-[#007AFF] text-white ring-[#007AFF]'
                          : 'bg-white text-[#1C1C1E] ring-black/[0.08] hover:bg-[#F2F2F7]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-[#E5E5EA] pt-3.5">
              <button
                type="button"
                onClick={() => setBadgeSheetOpen(false)}
                className="min-h-11 flex-1 rounded-[12px] bg-white px-4 py-2.5 text-[13.5px] font-semibold text-[#1C1C1E] ring-1 ring-black/[0.08] transition hover:bg-[#F2F2F7] active:scale-[0.98] sm:flex-none"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="save-badge-button"
                onClick={() => {
                  set('badge', badgeDraft.label.trim() || undefined);
                  set('badgeColor', badgeDraft.label.trim() ? badgeDraft.color : undefined);
                  setBadgeSheetOpen(false);
                }}
                className="min-h-11 flex-1 rounded-[12px] bg-[#007AFF] px-5 py-2.5 text-[13.5px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6] active:scale-[0.98] sm:flex-none"
              >
                Save badge
              </button>
            </div>
          </div>
        </BottomSheet>
      </form>
      <CompatibilityVehiclePicker
        open={compatibilityPickerOpen}
        selected={form.compatibility || []}
        onApply={(models) => {
          set('compatibility', models);
          setCompatibilityPickerOpen(false);
        }}
        onClose={() => setCompatibilityPickerOpen(false)}
      />
    </div>
  );
};
