import type { Product } from '../types';

/**
 * A listing entry that represents one colour of a multi-colour product.
 * The variant carries the base product plus the colour it stands for, so
 * cards, deep links and quick-add all resolve to that exact colour.
 */
export type ProductColorVariant = Product & { variantColorName: string };

/** Returns the colour this listing entry stands for, when it is a colour variant. */
export function getColorVariant(product: Product): Product['colors'][number] | undefined {
  if (!product.variantColorName) return undefined;
  return product.colors.find((color) => color.name === product.variantColorName);
}

/**
 * Expands every multi-colour product into one listing per colour so each
 * colour shows as its own card (own photo, own subtitle). Single-colour
 * products pass through untouched.
 */
export function expandProductColorVariants(products: Product[]): Product[] {
  return products.flatMap((product): Product[] => {
    const colors = (product.colors || []).filter((color) => color.name);
    if (colors.length <= 1) return [product];
    return colors.map((color) => ({
      ...product,
      variantColorName: color.name,
      image: color.images?.[0] || product.image,
      subtitle: color.subtitle || product.subtitle,
    }));
  });
}

/** Stable React key: colour variants of one product must not collide. */
export function colorVariantKey(product: Product): string {
  return product.variantColorName ? `${product.id}:${product.variantColorName}` : product.id;
}
