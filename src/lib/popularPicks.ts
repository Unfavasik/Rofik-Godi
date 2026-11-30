import type { Product } from '../types';

/**
 * Returns only visible products explicitly marked by an admin as Popular picks.
 * Never falls back to showing all catalog items when none are selected.
 */
export function getPopularPickProducts(products: Product[]): Product[] {
  return products.filter((product) => Boolean(product.isPopularPick) && product.inStock !== false);
}
