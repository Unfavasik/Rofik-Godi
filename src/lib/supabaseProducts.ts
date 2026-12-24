import type { Product, VehicleCategory } from '../types';
import { PRODUCTS } from '../data/products';
import { supabase } from './supabase';
import { convertImageToWebP } from './imagePipeline';
import { DEFAULT_LOW_STOCK_THRESHOLD } from './productAvailability';
import {
  getLocalProductGuaranteeDate,
  normalizeGuaranteeDate,
  saveLocalProductGuaranteeDate,
} from './productGuarantee';
import { readSwrCache, writeSwrCache } from './swrCache';

const categoryLabels: Record<VehicleCategory, string> = {
  bike: 'Bike Covers',
  scooter: 'Scooter Covers',
  toto: 'Toto Covers',
  cushion: 'Cushions',
  accessory: 'Accessories',
};
const categoryKeys: Record<string, VehicleCategory> = {
  'Bike Covers': 'bike',
  'Scooter Covers': 'scooter',
  'Toto Covers': 'toto',
  Cushions: 'cushion',
  Accessories: 'accessory',
};

type ProductRow = Record<string, unknown>;

const asStrings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
const asColors = (value: unknown, legacy: unknown): Product['colors'] => {
  if (Array.isArray(value) && value.length)
    return value.flatMap((item): Product['colors'] => {
      if (!item || typeof item !== 'object') return [];
      const color = item as Record<string, unknown>;
      const name = typeof color.name === 'string' ? color.name.trim() : '';
      const hex = typeof color.hex === 'string' ? color.hex.trim() : '';
      const bgClass = typeof color.bgClass === 'string' ? color.bgClass.trim() : 'bg-slate-900';
      const images = asStrings(color.images)
        .map((image) => image.trim())
        .filter(Boolean);
      const list = (key: string) =>
        Object.prototype.hasOwnProperty.call(color, key) ? asStrings(color[key]) : undefined;
      return name || hex
        ? [
            {
              name,
              hex,
              bgClass,
              ...(images.length ? { images } : {}),
              ...(typeof color.subtitle === 'string' ? { subtitle: color.subtitle } : {}),
              ...(list('features') !== undefined ? { features: list('features') } : {}),
              ...(list('compatibility') !== undefined
                ? { compatibility: list('compatibility') }
                : {}),
              ...(list('materials') !== undefined ? { materials: list('materials') } : {}),
              ...(list('stitchPatterns') !== undefined
                ? { stitchPatterns: list('stitchPatterns') }
                : {}),
              ...(list('packageIncludes') !== undefined
                ? { packageIncludes: list('packageIncludes') }
                : {}),
              ...(typeof color.installation === 'string' ? { installation: color.installation } : {}),
              ...(color.stock === undefined || color.stock === null
                ? {}
                : Number.isFinite(Number(color.stock))
                  ? { stock: Number(color.stock) }
                  : {}),
              ...(typeof color.showOnHome === 'boolean' ? { showOnHome: color.showOnHome } : {}),
              ...(color.homeOrder === undefined || color.homeOrder === null
                ? {}
                : Number.isFinite(Number(color.homeOrder))
                  ? { homeOrder: Number(color.homeOrder) }
                  : {}),
            },
          ]
        : [];
    });
  return asStrings(legacy).map((name, index) => ({
    name: name.trim(),
    hex: ['#111827', '#D9232D', '#8C5A3C', '#2563EB'][index % 4],
    bgClass: 'bg-slate-900',
  }));
};

export const mapSupabaseProduct = (row: ProductRow): Product => {
  const bundled = PRODUCTS.find((item) => item.slug === String(row.slug || ''));
  const useBundledFallback = !supabase;
  const value = (key: string, fallback: unknown) => {
    const candidate = row[key];
    if (!useBundledFallback)
      return candidate === null || candidate === undefined
        ? fallback === undefined
          ? candidate
          : Array.isArray(fallback)
            ? []
            : ''
        : candidate;
    if (
      candidate === null ||
      candidate === undefined ||
      candidate === '' ||
      (Array.isArray(candidate) && candidate.length === 0)
    )
      return fallback;
    return candidate;
  };
  const category =
    (row.category_key as VehicleCategory | null) ||
    categoryKeys[String(row.category || '')] ||
    bundled?.category ||
    'accessory';
  const name = String(value('name', bundled?.title || 'Untitled product'));
  const slug = String(value('slug', bundled?.slug || name.toLowerCase().replace(/\s+/g, '-')));
  return {
    id: String(row.id || bundled?.id || `rg-prod-${slug}`),
    title: name,
    subtitle: String(value('subtitle', bundled?.subtitle || '')),
    slug,
    displayOrder: Number(row.display_order ?? bundled?.displayOrder ?? 0),
    category,
    categoryLabel: String(value('category', bundled?.categoryLabel || categoryLabels[category])),
    // When Supabase is configured, price fields must come from the server row.
    // Bundled values are demo/offline-only fallbacks and must never become a
    // production catalog price source.
    price: Number(row.price ?? (useBundledFallback ? bundled?.price : 0) ?? 0),
    originalPrice: Number(row.original_price ?? (useBundledFallback ? bundled?.originalPrice : row.price) ?? 0),
    rating: Number(row.rating ?? bundled?.rating ?? 0),
    reviewCount: Number(row.review_count ?? bundled?.reviewCount ?? 0),
    image: String(value('image_url', bundled?.image || '')),
    additionalImages: asStrings(value('additional_images', bundled?.additionalImages || [])),
    description: String(value('description', bundled?.description || '')),
    features: asStrings(value('features', bundled?.features || [])),
    isBestseller:
      row.is_bestseller === undefined ? Boolean(bundled?.isBestseller) : Boolean(row.is_bestseller),
    isNew: row.is_new === undefined ? Boolean(bundled?.isNew) : Boolean(row.is_new),
    isPopularPick:
      row.is_featured === undefined ? Boolean(bundled?.isPopularPick) : Boolean(row.is_featured),
    isWaterproof:
      row.is_waterproof === undefined ? Boolean(bundled?.isWaterproof) : Boolean(row.is_waterproof),
    isCustomizable:
      row.is_customizable === undefined
        ? Boolean(bundled?.isCustomizable)
        : Boolean(row.is_customizable),
    inStock: row.in_stock === undefined ? (bundled?.inStock ?? true) : Boolean(row.in_stock),
    stockQuantity:
      row.stock_quantity === null || row.stock_quantity === undefined ? null : Number(row.stock_quantity),
    lowStockThreshold:
      row.low_stock_threshold === null || row.low_stock_threshold === undefined
        ? null
        : Number(row.low_stock_threshold),
    materials: asStrings(value('materials', bundled?.materials || [])),
    colors: asColors(
      value('colors_json', bundled?.colors || []),
      value('colors', bundled?.colors?.map((color) => color.name) || []),
    ),
    stitchPatterns: asStrings(value('stitch_patterns', bundled?.stitchPatterns || [])),
    packageIncludes: asStrings(value('package_includes', [])),
    installation: String(value('installation', '')),
    compatibility: asStrings(value('compatibility_list', bundled?.compatibility || [])).length
      ? asStrings(value('compatibility_list', bundled?.compatibility || []))
      : String(value('compatibility', bundled?.compatibility?.join(', ') || ''))
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
    // An explicitly empty thickness_options array means the admin turned the
    // Foam Thickness & Cushioning section off — keep it empty instead of
    // resurrecting a default "Standard" option. Older rows that predate the
    // column still receive the legacy Standard option.
    thicknessOptions: (() => {
      if (Object.prototype.hasOwnProperty.call(row, 'thickness_options')) {
        return Array.isArray(row.thickness_options)
          ? (row.thickness_options as Product['thicknessOptions'])
          : [{ label: 'Standard', extraPrice: 0 }];
      }
      return useBundledFallback
        ? (bundled?.thicknessOptions?.length ? bundled.thicknessOptions : [{ label: 'Standard', extraPrice: 0 }])
        : [];
    })(),
    badge: row.badge ? String(row.badge) : bundled?.badge,
    badgeColor: (row.badge_color || bundled?.badgeColor) as Product['badgeColor'] | undefined,
    guaranteeValidUntil: (() => {
      const id = String(row.id || bundled?.id || `rg-prod-${slug}`);
      const fromRow = normalizeGuaranteeDate(row.guarantee_valid_until);
      if (fromRow) return fromRow;
      const fromLocal = getLocalProductGuaranteeDate(id, slug);
      if (fromLocal !== undefined) return fromLocal;
      return normalizeGuaranteeDate(bundled?.guaranteeValidUntil) ?? null;
    })(),
  };
};
type RatingSummaryRow = {
  product_id: string;
  average_rating: number;
  review_count: number;
};

const applyReviewSummaries = (rows: ProductRow[], summaryRows: RatingSummaryRow[]): Product[] => {
  const summaries = new Map(summaryRows.map((summary) => [summary.product_id, summary]));
  return rows.map((row) => {
    const summary = summaries.get(String(row.id));
    return mapSupabaseProduct({
      ...row,
      rating: Number(summary?.average_rating || 0),
      review_count: Number(summary?.review_count || 0),
    });
  });
};

const RATING_SUMMARY_SWR_KEY = 'public:product-rating-summaries';

const mapProductsWithReviewSummaries = async (rows: ProductRow[]): Promise<Product[]> => {
  if (!supabase || !rows.length) return rows.map(mapSupabaseProduct);
  const cachedSummaries = readSwrCache<RatingSummaryRow[]>(RATING_SUMMARY_SWR_KEY) || [];
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return applyReviewSummaries(rows, cachedSummaries);
  }
  const ids = rows.map((row) => String(row.id)).filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  if (!ids.length) return rows.map(mapSupabaseProduct);

  const summaryPromise = Promise.resolve(
    supabase
      .from('product_rating_summary')
      .select('product_id,average_rating,review_count')
      .in('product_id', ids),
  )
    .then(({ data }) => {
      if (Array.isArray(data)) {
        return writeSwrCache(RATING_SUMMARY_SWR_KEY, data as RatingSummaryRow[]);
      }
      return cachedSummaries;
    })
    .catch(() => cachedSummaries);

  const timeoutPromise = new Promise<RatingSummaryRow[]>((resolve) => {
    setTimeout(() => resolve(cachedSummaries), 1500);
  });

  const summaryRows = await Promise.race([summaryPromise, timeoutPromise]);
  return applyReviewSummaries(rows, summaryRows);
};

export const loadPublicProducts = async (): Promise<Product[]> => {
  if (!supabase) return PRODUCTS;
  const { data, error } = await supabase
    .from('products')
    .select('*')
    .eq('is_active', true)
    .order('display_order', { ascending: true })
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return mapProductsWithReviewSummaries((data || []) as ProductRow[]);
};

export const loadAdminProducts = async (): Promise<Product[]> => {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('products')
    .select('*')
    .order('display_order', { ascending: true })
    .order('updated_at', { ascending: false });
  if (error) throw error;
  if (!data) throw new Error('No product data was returned.');
  return mapProductsWithReviewSummaries(data as ProductRow[]);
};

const toRow = (product: Product) => {
  const colors = product.colors || [];
  const unique = (
    key: 'features' | 'compatibility' | 'materials' | 'stitchPatterns' | 'packageIncludes',
    fallback: string[],
  ) => [
    ...new Set(colors.flatMap((color) => (color[key] === undefined ? fallback : color[key] || []))),
  ];
  const derived = {
    subtitle: colors[0]?.subtitle ?? product.subtitle ?? '',
    features: unique('features', product.features || []),
    compatibility: unique('compatibility', product.compatibility || []),
    materials: unique('materials', product.materials || []),
    stitchPatterns: unique('stitchPatterns', product.stitchPatterns || []),
    packageIncludes: unique('packageIncludes', product.packageIncludes || []),
    installation: colors.find((color) => color.installation)?.installation ?? product.installation ?? '',
  };
  return {
    ...(product.id.match(/^[0-9a-f-]{36}$/i) ? { id: product.id } : {}),
    slug: product.slug,
    name: product.title,
    subtitle: derived.subtitle,
    // The database constraint is authoritative; never let a stale display label
    // such as "Bike" or "Bike Cover" reach the products.category column.
    category: categoryLabels[product.category],
    category_key: product.category,
    price: product.price,
    original_price: product.originalPrice,
    image_url: product.image,
    additional_images: product.additionalImages || [],
    description: product.description,
    features: derived.features,
    materials: derived.materials,
    stitch_patterns: derived.stitchPatterns,
    package_includes: derived.packageIncludes,
    installation: derived.installation,
    thickness_options: (product.thicknessOptions || []).map((option) => ({
      label: option.label,
      extraPrice: option.extraPrice,
      ...(option.description ? { description: option.description } : {}),
    })),
    colors_json: colors.map((color) => ({
      ...color,
      name: color.name.trim(),
      hex: color.hex.trim(),
      bgClass: color.bgClass.trim(),
      images: (color.images || []).map((image) => image.trim()).filter(Boolean),
    })),
    colors: colors.map((color) => color.name),
    compatibility_list: derived.compatibility,
    compatibility: derived.compatibility.join(', '),
    badge: product.badge || null,
    badge_color: product.badgeColor || null,
    updated_at: new Date().toISOString(),
    is_bestseller: Boolean(product.isBestseller),
    is_new: Boolean(product.isNew),
    is_featured: Boolean(product.isPopularPick),
    is_waterproof: Boolean(product.isWaterproof),
    is_customizable: Boolean(product.isCustomizable),
    in_stock: Boolean(product.inStock),
    stock_quantity: product.stockQuantity ?? null,
    low_stock_threshold: product.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD,
    guarantee_valid_until: product.guaranteeValidUntil || null,
    is_active: true,
    display_order: product.displayOrder ?? 0,
  };
};

export const reorderSupabaseProducts = async (productIds: string[]) => {
  if (!supabase) return { error: new Error('Supabase is not configured') };
  if (productIds.some((id) => !/^[0-9a-f-]{36}$/i.test(id))) {
    return { error: new Error('Save or reload all products before changing their order') };
  }
  const { error } = await supabase.rpc('reorder_products', { p_product_ids: productIds });
  return { error };
};

// Columns added by later migrations; older databases without them are
// detected via the 42703 "undefined column" error and retried without them.
const SPEC_COLUMNS = ['package_includes', 'installation', 'guarantee_valid_until'] as const;

export const upsertSupabaseProduct = async (product: Product) => {
  const normalizedGuarantee = normalizeGuaranteeDate(product.guaranteeValidUntil);
  saveLocalProductGuaranteeDate(
    { id: product.id, slug: product.slug },
    normalizedGuarantee,
  );
  if (!supabase) {
    return {
      product: { ...product, guaranteeValidUntil: normalizedGuarantee },
      synced: false,
      error: null,
    };
  }
  const payload = toRow({ ...product, guaranteeValidUntil: normalizedGuarantee });
  let { data, error } = await supabase
    .from('products')
    .upsert(payload, { onConflict: 'slug' })
    .select('*')
    .single();
  if (error && (error as { code?: string }).code === '42703') {
    const legacyPayload = Object.fromEntries(
      Object.entries(payload).filter(([key]) => !(SPEC_COLUMNS as readonly string[]).includes(key)),
    );
    ({ data, error } = await supabase
      .from('products')
      .upsert(legacyPayload, { onConflict: 'slug' })
      .select('*')
      .single());
  }
  if (error) return { product, synced: false, error };
  const savedProduct = {
    ...mapSupabaseProduct(data),
    guaranteeValidUntil:
      normalizeGuaranteeDate((data as Record<string, unknown>)?.guarantee_valid_until) ??
      normalizedGuarantee,
  };
  saveLocalProductGuaranteeDate(
    { id: savedProduct.id, slug: savedProduct.slug },
    savedProduct.guaranteeValidUntil,
  );
  const gallery = [savedProduct.image, ...(savedProduct.additionalImages || [])]
    .filter(Boolean)
    .filter((url, index, items) => items.indexOf(url) === index);
  const galleryResult = await syncProductGallery(savedProduct.id, gallery);
  return { product: savedProduct, synced: !galleryResult.error, error: galleryResult.error };
};

export const syncProductGallery = async (productId: string, urls: string[]) => {
  if (!supabase || !productId.match(/^[0-9a-f-]{36}$/i)) return { error: null };
  const { error } = await supabase.rpc('sync_product_gallery', {
    p_product_id: productId,
    p_urls: urls,
  });
  return { error };
};

const PRODUCT_IMAGE_PUBLIC_PREFIX = '/storage/v1/object/public/product-images/';

const productImagePaths = (product: Product): string[] => {
  const urls = [
    product.image,
    ...(product.additionalImages || []),
    ...(product.colors || []).flatMap((color) => color.images || []),
  ];
  return urls
    .map((url) => {
      try {
        const parsed = new URL(url);
        const marker = parsed.pathname.indexOf(PRODUCT_IMAGE_PUBLIC_PREFIX);
        if (marker < 0) return '';
        return decodeURIComponent(
          parsed.pathname.slice(marker + PRODUCT_IMAGE_PUBLIC_PREFIX.length),
        );
      } catch {
        return '';
      }
    })
    .filter(Boolean)
    .filter((path, index, paths) => paths.indexOf(path) === index);
};

const productImageUrls = (product: Product): string[] => [
  product.image,
  ...(product.additionalImages || []),
  ...(product.colors || []).flatMap((color) => color.images || []),
].filter((url, index, urls): url is string => Boolean(url) && urls.indexOf(url) === index);

/**
 * Remove old product-images objects after a product is saved or deleted.
 * The reference check protects images that are still used by another product,
 * banner, or notification.
 */
export const cleanupSupabaseProductImages = async (
  previousProduct: Product,
  currentProduct?: Product,
) => {
  if (!supabase) return { error: null as { message: string } | null };
  const currentUrls = new Set(currentProduct ? productImageUrls(currentProduct) : []);
  const candidatePaths = productImagePaths(previousProduct).filter((path) => {
    const publicUrl = supabase!.storage.from('product-images').getPublicUrl(path).data.publicUrl;
    return !currentUrls.has(publicUrl);
  });
  if (!candidatePaths.length) return { error: null as { message: string } | null };

  const [productsResult, settingsResult, notificationsResult] = await Promise.all([
    supabase.from('products').select('image_url,additional_images,colors_json').limit(10000),
    supabase.from('app_settings').select('value').eq('key', 'store_banners').maybeSingle(),
    supabase.from('notifications').select('image_url').limit(10000),
  ]);
  const readError = productsResult.error || settingsResult.error || notificationsResult.error;
  if (readError) return { error: readError };

  const references = new Set<string>();
  for (const row of productsResult.data || []) {
    if (typeof row.image_url === 'string') references.add(row.image_url);
    if (Array.isArray(row.additional_images)) {
      for (const url of row.additional_images) if (typeof url === 'string') references.add(url);
    }
    if (Array.isArray(row.colors_json)) {
      for (const color of row.colors_json) {
        if (!color || typeof color !== 'object') continue;
        const images = (color as Record<string, unknown>).images;
        if (Array.isArray(images)) {
          for (const url of images) if (typeof url === 'string') references.add(url);
        }
      }
    }
  }
  const banners = settingsResult.data?.value;
  if (Array.isArray(banners)) {
    for (const banner of banners) {
      if (banner && typeof banner === 'object') {
        const imageUrl = (banner as Record<string, unknown>).imageUrl;
        if (typeof imageUrl === 'string') references.add(imageUrl);
      }
    }
  }
  for (const row of notificationsResult.data || []) {
    if (typeof row.image_url === 'string') references.add(row.image_url);
  }

  const removablePaths = candidatePaths.filter((path) => {
    const publicUrl = supabase!.storage.from('product-images').getPublicUrl(path).data.publicUrl;
    return !references.has(publicUrl);
  });
  if (!removablePaths.length) return { error: null as { message: string } | null };
  const { error } = await supabase.storage.from('product-images').remove(removablePaths);
  return { error };
};

export const deleteSupabaseProduct = async (product: Product) => {
  if (!supabase || !product.id.match(/^[0-9a-f-]{36}$/i)) {
    return { synced: false, error: null, storageError: null };
  }

  const { error } = await supabase.from('products').delete().eq('id', product.id);
  if (error) return { synced: false, error, storageError: null };

  const result = await cleanupSupabaseProductImages(product);
  const storageError = result.error;
  return { synced: true, error: null, storageError };
};

export const uploadProductImage = async (file: File) => {
  if (!supabase) throw new Error('Supabase is not configured');
  if (!file.type || !['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'].includes(file.type.toLowerCase())) {
    throw new Error('Choose a JPG, PNG, WebP, GIF, or AVIF image file.');
  }
  if (file.size <= 0 || file.size > 15 * 1024 * 1024) {
    throw new Error('Image must be between 1 byte and 15 MB.');
  }
  // Product photos are always stored as an 800x800 square WebP, regardless of
  // the uploaded size or shape — the storefront displays them in square frames.
  const webp = await convertImageToWebP(file, { squareSize: 800 });
  const path = `products/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.webp`;
  const { error } = await supabase.storage
    .from('product-images')
    .upload(path, webp, { cacheControl: '31536000', upsert: false, contentType: 'image/webp' });
  if (error) throw error;
  const { data } = supabase.storage.from('product-images').getPublicUrl(path);
  return { path, url: data.publicUrl, bytes: webp.size, format: 'webp' as const };
};
