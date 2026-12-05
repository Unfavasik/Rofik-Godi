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
 * Expands multi-colour products into one listing per colour so each colour
 * shows as its own card (own photo, own subtitle). Single-colour products
 * pass through untouched.
 *
 * Admin control: a colour with `showOnHome === false` gets no card of its
 * own. When every colour of a product is hidden, the product still appears
 * once as its regular card so it never disappears from the storefront.
 */
export function expandProductColorVariants(products: Product[]): Product[] {
  return products.flatMap((product): Product[] => {
    const colors = (product.colors || []).filter((color) => color.name);
    if (colors.length <= 1) return [product];
    const visibleColors = colors.filter((color) => color.showOnHome !== false);
    const expandedColors = visibleColors.length ? visibleColors : [];
    if (!expandedColors.length) return [product];
    return expandedColors.map((color) => ({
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

/** The explicit home position an admin pinned this entry to, if any. */
export function getExplicitHomeOrder(product: Product): number | null {
  const color = getColorVariant(product);
  if (color) return color.homeOrder ?? null;
  return product.homeOrder ?? null;
}

/** FNV-1a hash so the home mix is stable until the catalog itself changes. */
const hashSeed = (value: string): number => {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
};

/** Deterministic PRNG (mulberry32) — same seed, same "random" order. */
const createRng = (seed: number): (() => number) => {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const seededShuffle = (entries: Product[], rng: () => number): Product[] => {
  const result = [...entries];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(rng() * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
};

/**
 * Reorders entries so cards of the same product never sit next to each
 * other. Greedy "largest remaining group first" (ties broken randomly)
 * guarantees separation whenever the group sizes allow it.
 */
const spreadSameProductEntries = (entries: Product[], rng: () => number): Product[] => {
  const groups = new Map<string, Product[]>();
  for (const entry of entries) {
    const group = groups.get(entry.id);
    if (group) group.push(entry);
    else groups.set(entry.id, [entry]);
  }
  const result: Product[] = [];
  let previousId: string | null = null;
  while (result.length < entries.length) {
    let bestId: string | null = null;
    let bestCount = 0;
    for (const [id, group] of groups) {
      if (id === previousId || group.length === 0) continue;
      // Strictly greater keeps the earliest (shuffled) group on ties.
      if (group.length > bestCount) {
        bestCount = group.length;
        bestId = id;
      }
    }
    if (bestId === null) {
      // Only the previous product's colours remain; adjacency is unavoidable.
      for (const group of groups.values()) result.push(...group);
      break;
    }
    const group = groups.get(bestId)!;
    result.push(group.shift()!);
    previousId = bestId;
  }
  return result;
};

/**
 * Home page arrangement:
 * - Every admin-visible colour becomes its own card.
 * - Entries the admin pinned from "Arrange storefront order" keep their
 *   exact position.
 * - Everything else is mixed with a stable seeded shuffle so the page feels
 *   fresh but does not reshuffle on every visit, and cards of the same
 *   product are spread apart instead of clumping together.
 */
/**
 * Produces a fresh random home arrangement for the admin "Shuffle" button:
 * a live Fisher–Yates shuffle followed by the same-product spread, so every
 * tap gives a new order where colours of one product never clump together.
 */
export function createShuffledHomeOrder(
  entries: Product[],
  random: () => number = Math.random,
): Product[] {
  if (entries.length <= 1) return [...entries];
  return spreadSameProductEntries(seededShuffle(entries, random), random);
}

export function arrangeHomeProducts(products: Product[]): Product[] {
  const entries = expandProductColorVariants(products);
  if (entries.length <= 1) return entries;
  const rng = createRng(hashSeed(entries.map(colorVariantKey).join('|')));
  const pinned = entries
    .filter((entry) => getExplicitHomeOrder(entry) !== null)
    .sort((a, b) => (getExplicitHomeOrder(a) as number) - (getExplicitHomeOrder(b) as number));
  const free = entries.filter((entry) => getExplicitHomeOrder(entry) === null);
  const mixed = spreadSameProductEntries(seededShuffle(free, rng), rng);
  const result = [...mixed];
  for (const entry of pinned) {
    result.splice(Math.min(getExplicitHomeOrder(entry) as number, result.length), 0, entry);
  }
  return result;
}
