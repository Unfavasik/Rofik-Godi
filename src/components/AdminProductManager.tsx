import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  GripVertical,
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Product, VehicleCategory } from '../types';
import { getPathForAdminProduct, getPathForProduct } from '../lib/appRoutes';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  cleanupSupabaseProductImages,
  deleteSupabaseProduct,
  loadAdminProducts,
  reorderSupabaseProducts,
  uploadProductImage,
  upsertSupabaseProduct,
} from '../lib/supabaseProducts';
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
  isWaterproof: false,
  isCustomizable: false,
  inStock: true,
  materials: [],
  colors: [{ name: 'Black', hex: '#111827', bgClass: 'bg-[#111827]', images: [] }],
  stitchPatterns: [],
  compatibility: [],
  packageIncludes: [...DEFAULT_PACKAGE_INCLUDES],
  installation: DEFAULT_INSTALLATION,
  thicknessOptions: [{ label: 'Standard', extraPrice: 0 }],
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
    <span className="mb-1 block text-[11px] font-bold text-slate-600">{label}</span>
    {children}
    {hint && <span className="mt-1 block text-[10px] text-slate-400">{hint}</span>}
  </label>
);
const Input = (props: React.InputHTMLAttributes<HTMLInputElement>) => (
  <input
    {...props}
    className={`min-h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-base font-semibold outline-none transition focus:border-[#D9232D] focus:bg-white sm:text-xs ${props.className || ''}`}
  />
);
const Textarea = (props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea
    {...props}
    className={`w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-base font-semibold outline-none transition focus:border-[#D9232D] focus:bg-white sm:text-xs ${props.className || ''}`}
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
  const filtered = useMemo(
    () =>
      products.filter(
        (product) =>
          (category === 'all' || product.category === category) &&
          `${product.title} ${product.categoryLabel} ${product.slug}`
            .toLowerCase()
            .includes(query.toLowerCase()),
      ),
    [products, category, query],
  );
  const moveProduct = async (sourceId: string, targetId: string) => {
    if (savingOrder || sourceId === targetId) return;
    const fromIndex = products.findIndex((product) => product.id === sourceId);
    const toIndex = products.findIndex((product) => product.id === targetId);
    if (fromIndex < 0 || toIndex < 0) return;
    const previous = products;
    const reordered = [...products];
    const [moved] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, moved);
    const next = reordered.map((product, index) => ({ ...product, displayOrder: index }));
    setProducts(next);
    setSavingOrder(true);
    let orderError: { message: string } | null;
    try {
      const result = await reorderSupabaseProducts(next.map((product) => product.id));
      orderError = result.error;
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
    notify('Storefront product order saved');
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
  const duplicate = async (product: Product) => {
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
  };
  const toggleStock = async (id: string) => {
    const previous = products;
    const product = previous.find((item) => item.id === id);
    if (!product) return;
    const next = { ...product, inStock: !product.inStock };
    setProducts((current) => current.map((item) => (item.id === id ? next : item)));
    const result = await upsertSupabaseProduct(next);
    if (result.error) {
      setProducts(previous);
      notify(`Inventory visibility was not saved: ${result.error.message}`);
      return;
    }
    setProducts((current) => current.map((item) => (item.id === id ? result.product : item)));
    clearCatalogCache();
    notify('Inventory visibility updated');
  };

  return (
    <section className="max-w-full overflow-x-hidden">
      <div className="mb-4 flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/90 p-3.5 shadow-[0_8px_24px_-16px_rgba(15,23,42,0.06)] backdrop-blur-md sm:flex-row sm:items-center sm:p-4">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50/90 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-[0.14em] text-[#D9232D] ring-1 ring-inset ring-red-100">
            <span className="h-1.5 w-1.5 rounded-full bg-[#D9232D]" />
            Catalog control
          </span>
          <h2 className="mt-1.5 text-lg font-black tracking-tight text-slate-900 md:text-xl">
            Products
          </h2>
          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
            Manage product details, image galleries, price, stock and storefront visibility.
          </p>
        </div>
        <button
          onClick={openNew}
          className="banner-cta-shine group/cta inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D9232D] to-[#b91822] px-3.5 py-1.5 text-xs font-black text-white shadow-sm shadow-red-600/20 transition hover:brightness-105 active:scale-[0.98]"
        >
          <Plus className="h-3.5 w-3.5 transition-transform duration-200 group-hover/cta:scale-110" />
          Add product
        </button>
      </div>
      <AdminConnectionPanel notify={notify} />
      {loadState === 'ready' && products.length > 1 && (
        <ProductOrderList products={filtered} saving={savingOrder} onMove={moveProduct} />
      )}
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Summary label="Total products" value={products.length.toString()} tone="text-slate-900" loading={loadState === 'loading'} />
        <Summary
          label="Visible in store"
          value={products.filter((product) => product.inStock).length.toString()}
          tone="text-emerald-600"
          loading={loadState === 'loading'}
        />
        <Summary
          label="Low / out of stock"
          value={products.filter((product) => !product.inStock).length.toString()}
          tone="text-red-600"
          loading={loadState === 'loading'}
        />
      </div>
      <div className="mb-3.5 flex flex-col gap-2.5 rounded-2xl border border-slate-200/80 bg-white/95 p-2.5 shadow-[0_8px_24px_-14px_rgba(15,23,42,0.06)] backdrop-blur-md sm:flex-row">
        <div className="flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/90 px-3 py-1.5 focus-within:border-red-200 focus-within:bg-white focus-within:ring-2 focus-within:ring-red-100">
          <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by product name, category or slug..."
            className="min-w-0 w-full bg-transparent text-base font-semibold outline-none sm:text-xs"
          />
        </div>
        <select
          value={category}
          onChange={(event) => setCategory(event.target.value as 'all' | VehicleCategory)}
          className="min-h-9 max-w-full rounded-xl border border-slate-200/80 bg-white px-3 py-1.5 text-base font-bold text-slate-600 outline-none focus:border-[#D9232D] sm:text-xs"
        >
          <option value="all">All categories</option>
          {categories.map((item) => (
            <option key={item} value={item}>
              {categoryLabels[item]}
            </option>
          ))}
        </select>
      </div>
      {loadState === 'loading' && (
        <p
          role="status"
          className="mb-3 inline-flex w-full items-center gap-2 rounded-xl border border-slate-200/80 bg-white/90 px-3.5 py-2 text-xs font-semibold text-slate-600 shadow-sm"
        >
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#D9232D]" aria-hidden="true" />
          Loading products…
        </p>
      )}
      {loadState === 'error' && (
        <div
          role="alert"
          className="mb-3 flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>Could not load products from the server. Showing no data.</span>
          <button
            type="button"
            onClick={() => void loadProducts()}
            className="self-start rounded-lg border border-amber-300 bg-white px-3 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100 sm:self-auto"
          >
            Retry
          </button>
        </div>
      )}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-[0_10px_28px_-16px_rgba(15,23,42,0.06)] backdrop-blur-md">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80 text-[10px] font-black uppercase tracking-wider text-slate-400">
                <th className="px-4 py-2.5">Product</th>
                <th className="py-2.5">Category</th>
                <th className="py-2.5">Price</th>
                <th className="py-2.5">Stock</th>
                <th className="py-2.5">Guarantee</th>
                <th className="py-2.5">Status</th>
                <th className="py-2.5 pr-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadState === 'loading' && filtered.length === 0
                ? [0, 1, 2, 3].map((row) => (
                    <tr key={row}>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <div className="skeleton-shimmer h-9 w-9 rounded-lg bg-slate-200/75" />
                          <div className="space-y-1.5">
                            <div className="skeleton-shimmer h-3.5 w-36 rounded-full bg-slate-200/85" />
                            <div className="skeleton-shimmer h-2.5 w-24 rounded-full bg-slate-200/60" />
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5"><div className="skeleton-shimmer h-3 w-20 rounded-full bg-slate-200/75" /></td>
                      <td className="py-2.5"><div className="skeleton-shimmer h-3.5 w-14 rounded-full bg-slate-200/85" /></td>
                      <td className="py-2.5"><div className="skeleton-shimmer h-3 w-14 rounded-full bg-slate-200/65" /></td>
                      <td className="py-2.5"><div className="skeleton-shimmer h-5 w-20 rounded-full bg-slate-200/65" /></td>
                      <td className="py-2.5"><div className="skeleton-shimmer h-5 w-16 rounded-full bg-slate-200/75" /></td>
                      <td className="py-2.5 pr-4"><div className="skeleton-shimmer ml-auto h-6 w-20 rounded-lg bg-slate-200/65" /></td>
                    </tr>
                  ))
                : filtered.map((product) => (
                <tr
                  id={`admin-product-${product.id}`}
                  key={product.id}
                  className="text-xs transition hover:bg-red-50/25"
                >
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="h-9 w-9 overflow-hidden rounded-lg border border-slate-200/70 bg-slate-100 shadow-xs">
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
                        <p className="max-w-[230px] truncate font-black text-slate-900">
                          {product.title}
                        </p>
                        <p className="mt-0.5 max-w-[240px] truncate font-mono text-[10px] text-slate-400">
                          /{product.slug}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 font-semibold text-slate-600">{product.categoryLabel}</td>
                  <td className="py-2.5 tabular-nums">
                    <p className="font-black text-slate-900">{money(product.price)}</p>
                    <p className="text-[10px] text-slate-400 line-through">
                      {money(product.originalPrice)}
                    </p>
                  </td>
                  <td className="py-2.5 font-semibold text-slate-600">
                    {product.inStock ? 'Available' : 'Hidden'}
                  </td>
                  <td className="py-2.5">
                    {normalizeGuaranteeDate(product.guaranteeValidUntil) ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200/80 tabular-nums">
                        <ShieldCheck className="h-3 w-3 shrink-0" />
                        Until {formatGuaranteeDateLabel(normalizeGuaranteeDate(product.guaranteeValidUntil)!)}
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-slate-400">Not set</span>
                    )}
                  </td>
                  <td className="py-2.5">
                    <button
                      onClick={() => toggleStock(product.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-black ring-1 ring-inset transition ${product.inStock ? 'bg-emerald-50 text-emerald-700 ring-emerald-200/80 hover:bg-emerald-100/70' : 'bg-red-50 text-red-700 ring-red-200/80 hover:bg-red-100/70'}`}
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
                        className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-red-50 hover:text-[#D9232D]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        title="Duplicate product"
                        onClick={() => duplicate(product)}
                        className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-800"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        title="Delete product"
                        onClick={() => remove(product.id)}
                        className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-red-50 hover:text-red-600"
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
          <div className="py-10 text-center text-xs font-semibold text-slate-400">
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
  onMove: (sourceId: string, targetId: string) => Promise<void>;
}> = ({ products, saving, onMove }) => {
  const draggedProductId = useRef<string | null>(null);
  if (!products.length) return null;
  return (
    <details open className="mb-4 rounded-2xl border border-slate-200/80 bg-white/95 p-3 shadow-[0_6px_20px_-14px_rgba(15,23,42,0.06)] backdrop-blur-md">
      <summary className="cursor-pointer list-none text-xs font-black text-slate-900">
        Arrange storefront order{' '}
        <span className="ml-2 text-[10px] font-semibold text-slate-400">
          Drag products or use the arrows
        </span>
      </summary>
      <p className="mt-1 text-[11px] text-slate-500">
        This sequence is the default order customers see in Home, Shop and Search.
        {saving && (
          <span role="status" className="ml-2 inline-flex items-center gap-1 font-bold text-[#D9232D]">
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
            Saving…
          </span>
        )}
      </p>
      <div
        role="list"
        aria-label="Storefront product order"
        className="mt-2.5 max-h-60 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-100 bg-white"
      >
        {products.map((product, index) => (
          <div
            key={product.id}
            role="listitem"
            draggable={!saving}
            onDragStart={(event) => {
              draggedProductId.current = product.id;
              event.dataTransfer.setData('text/plain', product.id);
              event.dataTransfer.effectAllowed = 'move';
            }}
            onDragOver={(event) => {
              event.preventDefault();
              event.dataTransfer.dropEffect = 'move';
            }}
            onDrop={(event) => {
              event.preventDefault();
              const sourceId = draggedProductId.current || event.dataTransfer.getData('text/plain');
              draggedProductId.current = null;
              if (sourceId) void onMove(sourceId, product.id);
            }}
            onDragEnd={() => {
              draggedProductId.current = null;
            }}
            className="flex min-w-0 items-center gap-2 px-3 py-1.5 text-xs transition hover:bg-red-50/30"
          >
            <GripVertical
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 cursor-grab text-slate-300"
            />
            <span className="w-5 shrink-0 text-center font-black tabular-nums text-slate-400">{index + 1}</span>
            <span className="min-w-0 flex-1 truncate font-bold text-slate-800">
              {product.title}
              <span className="ml-2 font-medium text-slate-400">{product.categoryLabel}</span>
            </span>
            <button
              type="button"
              aria-label={`Move ${product.title} up`}
              title="Move up"
              disabled={saving || index === 0}
              onClick={() => void onMove(product.id, products[index - 1].id)}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-[#D9232D] disabled:opacity-30"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label={`Move ${product.title} down`}
              title="Move down"
              disabled={saving || index === products.length - 1}
              onClick={() => void onMove(product.id, products[index + 1].id)}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-[#D9232D] disabled:opacity-30"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </details>
  );
};

const Summary: React.FC<{ label: string; value: string; tone: string; loading?: boolean }> = ({
  label,
  value,
  tone,
  loading,
}) => (
  <div className="group relative overflow-hidden rounded-xl border border-slate-200/80 bg-white/95 p-3.5 shadow-[0_6px_20px_-14px_rgba(15,23,42,0.06)] backdrop-blur-md transition duration-200 hover:-translate-y-0.5 hover:border-red-100">
    <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#D9232D]/80 via-rose-400/50 to-transparent opacity-80" />
    <p className="text-[10.5px] font-bold text-slate-500">{label}</p>
    {loading ? (
      <div className="skeleton-shimmer mt-1.5 h-6 w-14 rounded-lg bg-slate-200/80" />
    ) : (
      <p className={`mt-0.5 text-xl font-black tracking-tight tabular-nums ${tone}`}>{value}</p>
    )}
  </div>
);

const AdminConnectionPanel: React.FC<{ notify: (message: string) => void }> = ({ notify }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!supabase) return;
    supabase.auth
      .getSession()
      .then(({ data }) => setSessionEmail(data.session?.user.email || null));
    const { data } = supabase.auth.onAuthStateChange((_event, next) =>
      setSessionEmail(next?.user.email || null),
    );
    return () => data.subscription.unsubscribe();
  }, []);
  const client = supabase;
  if (!isSupabaseConfigured || !client) return null;
  const signIn = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const { error } = await client.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) notify(error.message);
    else {
      setPassword('');
      notify('Supabase session connected');
    }
  };
  if (sessionEmail)
    return (
      <div className="mb-5 flex flex-col justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:flex-row sm:items-center">
        <p className="min-w-0 break-words font-bold text-emerald-800">
          Supabase connected as <span className="break-all">{sessionEmail}</span>
          <span className="ml-2 block text-[10px] font-semibold text-emerald-600 sm:inline">
            RLS admin access depends on the admin_users row
          </span>
        </p>
        <button
          onClick={() => client.auth.signOut()}
          className="min-h-11 shrink-0 self-start rounded-lg border border-emerald-200 bg-white px-3.5 py-2 text-[11px] font-bold text-emerald-700 sm:self-auto"
        >
          Sign out
        </button>
      </div>
    );
  return (
    <form onSubmit={signIn} className="mb-5 rounded-2xl border border-blue-100 bg-blue-50 p-4">
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end">
        <div className="min-w-0">
          <p className="text-xs font-black text-blue-900">Connect admin account for shared sync</p>
          <p className="mt-1 text-[10px] leading-relaxed text-blue-700">
            Sign in with a Supabase Auth user that has a matching row in{' '}
            <code>public.admin_users</code>. Without it, the UI stays in local fallback mode.
          </p>
        </div>
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
          <Input
            required
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="admin@email.com"
            className="bg-white"
          />
          <Input
            required
            minLength={8}
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Password"
            className="bg-white"
          />
          <button
            disabled={busy}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-[11px] font-bold text-white disabled:opacity-60"
          >
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            {busy ? 'Connecting...' : 'Sign in'}
          </button>
        </div>
      </div>
    </form>
  );
};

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
    const colorOptions = form.colors || [];
    if (!form.title.trim() || !derived.image || form.price <= 0) {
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
    setSaving(false);
  };
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-editor-title"
      className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-white"
    >
      <form onSubmit={submit} className="flex h-full min-h-0 flex-col bg-white">
        <div className="z-10 flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 bg-white px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2.5 sm:px-6 sm:py-3">
          <div className="min-w-0">
            <h3 id="product-editor-title" className="truncate text-base font-black">
              {form.id ? 'Edit product' : 'Add product'}
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-400">
              All fields marked with * are required for publishing.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
          {validationError && (
            <p
              role="alert"
              className="border-b border-red-100 bg-red-50 px-5 py-2.5 text-xs font-semibold text-red-700"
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
                    className="min-h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-base font-semibold outline-none focus:border-[#D9232D] sm:text-xs"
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
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      type="date"
                      value={form.guaranteeValidUntil || ''}
                      onChange={(event) => set('guaranteeValidUntil', event.target.value || null)}
                      className="min-w-[180px] flex-1"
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
                          className="min-h-8 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-bold text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800"
                        >
                          {preset.label}
                        </button>
                      ))}
                      {form.guaranteeValidUntil && (
                        <button
                          type="button"
                          onClick={() => set('guaranteeValidUntil', null)}
                          className="min-h-8 rounded-xl border border-rose-200 bg-rose-50 px-2.5 text-[11px] font-bold text-[#D9232D] transition hover:bg-rose-100"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                  {normalizeGuaranteeDate(form.guaranteeValidUntil) ? (
                    <p className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Active guarantee preview: Valid until{' '}
                      {formatGuaranteeDateLabel(normalizeGuaranteeDate(form.guaranteeValidUntil)!)}
                    </p>
                  ) : (
                    <p className="text-[11px] font-medium text-slate-400">
                      No guarantee will be shown on this product page.
                    </p>
                  )}
                </div>
              </Field>
              <div className="block min-w-0">
                <span className="mb-1 block text-[11px] font-bold text-slate-600">Badge</span>
                <button
                  type="button"
                  onClick={() => {
                    setBadgeDraft({
                      label: form.badge || '',
                      color: (form.badgeColor || 'red') as NonNullable<ProductDraft['badgeColor']>,
                    });
                    setBadgeSheetOpen(true);
                  }}
                  className="flex min-h-9 w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-left text-xs font-semibold hover:border-[#D9232D] hover:bg-white"
                >
                  <span className="flex min-w-0 items-center gap-2 truncate">
                    {form.badge ? (
                      <>
                        <span
                          aria-hidden="true"
                          className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                            form.badgeColor === 'green'
                              ? 'bg-emerald-500'
                              : form.badgeColor === 'blue'
                                ? 'bg-blue-500'
                                : form.badgeColor === 'orange'
                                  ? 'bg-orange-500'
                                  : 'bg-[#D9232D]'
                          }`}
                        />
                        <span className="truncate">{form.badge}</span>
                      </>
                    ) : (
                      'No badge'
                    )}
                  </span>
                  <span className="shrink-0 text-[10px] font-bold text-[#D9232D]">Edit in sheet</span>
                </button>
              </div>
              <div className="block min-w-0">
                <span className="mb-1 block text-[11px] font-bold text-slate-600">
                  Compatible vehicles
                </span>
                <button
                  type="button"
                  onClick={() => setCompatibilityPickerOpen(true)}
                  className="flex min-h-9 w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-left text-xs font-semibold hover:border-[#D9232D] hover:bg-white"
                >
                  <span className="min-w-0 truncate">
                    {(form.compatibility || []).length > 0
                      ? `${form.compatibility.length} vehicle ${form.compatibility.length === 1 ? 'model' : 'models'} selected`
                      : 'Choose the bikes this seat cover fits'}
                  </span>
                  <span className="shrink-0 text-[10px] font-bold text-[#D9232D]">
                    {(form.compatibility || []).length > 0 ? 'Edit list' : 'Pick vehicles'}
                  </span>
                </button>
              </div>
              <div className="block min-w-0">
                <span className="mb-1 block text-[11px] font-bold text-slate-600">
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
                  className="flex min-h-9 w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-left text-xs font-semibold hover:border-[#D9232D] hover:bg-white"
                >
                  <span className="min-w-0 truncate">{detailsDraft.subtitle || 'Subtitle, features & fit details'}</span>
                  <span className="shrink-0 text-[10px] font-bold text-[#D9232D]">Edit in sheet</span>
                </button>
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
            <div className="flex flex-wrap gap-x-5 gap-y-3 rounded-xl bg-slate-50 p-4">
              {[
                ['isBestseller', 'Bestseller'],
                ['isNew', 'New arrival'],
                ['isWaterproof', 'Waterproof'],
                ['isCustomizable', 'Customizable'],
                ['inStock', 'Visible in store'],
              ].map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center gap-2 text-[11px] font-bold text-slate-600"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(form[key as keyof ProductDraft])}
                    onChange={(event) =>
                      set(key as keyof ProductDraft, event.target.checked as never)
                    }
                    className="h-4 w-4 accent-[#D9232D]"
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>
          <div className="min-w-0 space-y-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-black text-slate-800">Storefront cover</p>
                  <p className="mt-0.5 text-[10px] text-slate-500">
                    Automatically derived from colour photos
                  </p>
                </div>
                <span className="rounded-full bg-emerald-50 px-2 py-1 text-[9px] font-black text-emerald-700">
                  Auto from colours
                </span>
              </div>
              {derived.image ? (
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
                  <div className="relative aspect-square">
                    <img
                      src={derived.image}
                      alt="Storefront cover preview"
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute left-2 top-2 rounded-full bg-slate-900/80 px-2 py-1 text-[9px] font-bold text-white">
                      From {derived.coverColorName}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="grid aspect-square place-items-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
                  <div>
                    <ImagePlus className="mx-auto h-8 w-8 text-slate-300" />
                    <p className="mt-2 text-xs font-bold text-slate-500">
                      Upload at least one image inside a colour above.
                    </p>
                  </div>
                </div>
              )}
              <p className="mt-2 text-[10px] text-slate-500">
                {derived.additionalImages.length} additional image
                {derived.additionalImages.length === 1 ? '' : 's'} in the derived storefront
                gallery.
              </p>
            </div>
            <div className="rounded-2xl border border-amber-100 bg-amber-50 p-4 text-[11px] leading-relaxed text-amber-800">
              <p className="font-black">Product rating</p>
              <p className="mt-1">
                Average rating and review count are calculated from published customer reviews and
                cannot be edited here.
              </p>
            </div>
            <div className="rounded-2xl border border-blue-100 bg-blue-50 p-4 text-[11px] leading-relaxed text-blue-800">
              <p className="font-black">Image storage note</p>
              <p className="mt-1">
                Every uploaded file is resized and converted to WebP in the browser, then saved to
                the Supabase product-images bucket. Image URLs remain external URLs and are not
                re-encoded.
              </p>
            </div>
          </div>
          <div className="min-w-0 lg:col-span-2">
            {!form.id && (
              <div className="rounded-2xl border border-rose-100 bg-rose-50/50 p-4">
                <div className="mb-3">
                  <p className="text-xs font-black text-slate-800">New product announcement</p>
                  <p className="mt-1 text-[10px] text-slate-500">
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
        <div className="z-20 flex shrink-0 justify-end gap-2 border-t border-slate-200 bg-white/95 px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] shadow-[0_-8px_25px_rgba(15,23,42,0.08)] backdrop-blur sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="min-h-9 rounded-xl border border-slate-200 px-3.5 py-1.5 text-xs font-bold text-slate-600"
          >
            Cancel
          </button>
          <button
            disabled={saving}
            type="submit"
            className="banner-cta-shine inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-[#D9232D] px-4 py-1.5 text-xs font-bold text-white shadow-sm shadow-red-600/20 transition hover:bg-[#b91822] hover:shadow-md active:scale-[0.98] disabled:opacity-60"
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
            <p className="text-xs leading-relaxed text-slate-500">
              Set default product details here. A colour can override each value from its own Edit
              details sheet. Compatible vehicles are picked with the dedicated vehicle picker.
            </p>
            <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-slate-50/90">
              <div className="flex items-start gap-2.5 p-3.5 pb-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
                  <Wand2 className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-slate-900 sm:text-sm">Gemini AI autofill</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
                    Create product details from the primary colour photo.
                  </p>
                </div>
              </div>
              <div className="px-3.5 pb-3.5">
                <button
                  type="button"
                  onClick={() => void autoFillDetailsFromImage()}
                  disabled={imageAssistBusy || !derived.image}
                  className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 px-3.5 py-2 text-xs font-bold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-55"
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
                  className={`mt-2.5 text-[11px] leading-relaxed ${imageAssistError ? 'text-rose-700' : 'text-slate-700'}`}
                >
                  {imageAssistMessage ||
                    (derived.image
                      ? 'AI-generated—please check before saving. The suggestions replace the detail fields, and you can edit them anytime.'
                      : 'Upload a product image first to generate suggestions.')}
                </p>
                <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
                  Only visible details are suggested. Package includes and installation will use the
                  standard defaults: 1 Seat Cover · Easy (DIY).
                </p>
              </div>
            </div>
            <label className="block text-xs font-bold text-slate-700">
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
              <label key={key} className="block text-xs font-bold text-slate-700">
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
                  className="mt-1 w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-base font-semibold sm:text-xs"
                />
              </label>
            ))}
            <label className="block text-xs font-bold text-slate-700">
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
                className="min-h-9 rounded-xl border border-slate-200 px-3.5 py-1.5 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setForm((current) => ({ ...current, ...detailsDraft }));
                  setDetailsSheetOpen(false);
                }}
                className="banner-cta-shine min-h-9 rounded-xl bg-[#D9232D] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#b91822] active:scale-[0.98]"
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
            <p className="text-[13px] leading-relaxed text-slate-600">
              Choose an optional badge shown on the product card. Leave the label empty to remove it.
            </p>

            <label className="block space-y-1.5">
              <span className="block text-[13px] font-bold text-slate-800">Badge label</span>
              <Input
                value={badgeDraft.label}
                onChange={(event) =>
                  setBadgeDraft((current) => ({ ...current, label: event.target.value }))
                }
                placeholder="New, Hot, Bestseller"
                className="min-h-11 bg-white text-[15px] font-semibold text-slate-900 placeholder:text-slate-400"
              />
            </label>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span id="badge-colour-label" className="text-[13px] font-bold text-slate-800">
                  Badge colour
                </span>
                {badgeDraft.label.trim() ? (
                  <span
                    data-testid="badge-colour-preview"
                    className={`inline-flex items-center rounded-md px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-white shadow-xs ${
                      badgeDraft.color === 'green'
                        ? 'bg-gradient-to-r from-emerald-600 via-emerald-500 to-emerald-700'
                        : badgeDraft.color === 'blue'
                          ? 'bg-gradient-to-r from-blue-600 via-blue-500 to-indigo-600'
                          : badgeDraft.color === 'orange'
                            ? 'bg-gradient-to-r from-amber-600 via-amber-500 to-orange-600'
                            : 'bg-gradient-to-r from-[#B91822] via-[#D9232D] to-[#E11D48]'
                    }`}
                  >
                    {badgeDraft.label.trim()}
                  </span>
                ) : (
                  <span className="text-[12px] font-medium text-slate-500">No badge active</span>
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
                      dotClass: 'bg-[#D9232D]',
                      activeClass: 'border-[#D9232D] bg-rose-50 text-[#9F1239] ring-1 ring-[#D9232D]/20',
                    },
                    {
                      value: 'green',
                      label: 'Green',
                      dotClass: 'bg-emerald-600',
                      activeClass: 'border-emerald-600 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-600/20',
                    },
                    {
                      value: 'blue',
                      label: 'Blue',
                      dotClass: 'bg-blue-600',
                      activeClass: 'border-blue-600 bg-blue-50 text-blue-900 ring-1 ring-blue-600/20',
                    },
                    {
                      value: 'orange',
                      label: 'Orange',
                      dotClass: 'bg-orange-500',
                      activeClass: 'border-orange-500 bg-orange-50 text-orange-900 ring-1 ring-orange-500/20',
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
                      className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border px-3 py-2 text-[13px] font-bold transition active:scale-[0.97] ${
                        selected
                          ? `${option.activeClass} shadow-xs`
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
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
              <p className="text-[12px] font-bold text-slate-600">Quick badges</p>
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
                      className={`min-h-9 rounded-xl border px-3 py-1.5 text-[12.5px] font-semibold transition active:scale-[0.97] ${
                        isActiveLabel
                          ? 'border-[#D9232D] bg-rose-50 text-[#B91822] shadow-2xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-slate-200/80 pt-3.5">
              <button
                type="button"
                onClick={() => setBadgeSheetOpen(false)}
                className="min-h-11 flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-[13.5px] font-bold text-slate-700 transition hover:bg-slate-50 active:scale-[0.98] sm:flex-none"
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
                className="banner-cta-shine min-h-11 flex-1 rounded-xl bg-[#D9232D] px-5 py-2.5 text-[13.5px] font-extrabold text-white shadow-sm transition hover:bg-[#b91822] active:scale-[0.98] sm:flex-none"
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
