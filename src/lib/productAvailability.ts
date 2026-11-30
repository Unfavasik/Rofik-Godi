import type { Product } from '../types';

export type ProductAvailabilityState = 'in-stock' | 'low-stock' | 'out-of-stock';

export const DEFAULT_LOW_STOCK_THRESHOLD = 5;

export function getProductAvailability(
  product: Pick<Product, 'inStock' | 'stockQuantity' | 'lowStockThreshold'>,
): {
  state: ProductAvailabilityState;
  label: string;
} {
  if (!product.inStock) return { state: 'out-of-stock', label: 'Out of stock' };
  const stock = product.stockQuantity;
  if (stock != null) {
    if (stock <= 0) return { state: 'out-of-stock', label: 'Out of stock' };
    if (stock <= (product.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD)) {
      return { state: 'low-stock', label: `Only ${stock} left` };
    }
  }
  return { state: 'in-stock', label: 'In stock' };
}

export function isProductLowOrOutOfStock(
  product: Pick<Product, 'inStock' | 'stockQuantity' | 'lowStockThreshold'>,
): boolean {
  return getProductAvailability(product).state !== 'in-stock';
}

export function getAdminProductsBadge(
  products: ReadonlyArray<Pick<Product, 'inStock' | 'stockQuantity' | 'lowStockThreshold'>>,
): { count: number | string; tone: string } {
  const lowOrOutOfStockCount = products.filter(isProductLowOrOutOfStock).length;
  if (lowOrOutOfStockCount > 0) {
    return { count: `${products.length} · !`, tone: 'bg-[#FF3B30]/12 text-[#FF3B30]' };
  }
  return { count: products.length, tone: 'bg-[#F2F2F7] text-[#6E6E73]' };
}

// A product can only be ordered while it is published and its tracked stock
// (when tracked at all) has not run out.
export function isProductSellable(product: Pick<Product, 'inStock' | 'stockQuantity'>): boolean {
  return product.inStock && (product.stockQuantity == null || product.stockQuantity > 0);
}
