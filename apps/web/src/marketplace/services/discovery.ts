import type { Category, Product } from '../types';

/**
 * Explicit data rules for each discovery feed.
 * Any section returning an empty array is hidden by the UI (never fabricated).
 */
export function selectTrendingProducts(products: Product[], limit = 8): Product[] {
  return products
    .filter((p) => p.status === 'active' && (p.isTrending || p.purchaseCount >= 30))
    .sort((a, b) => b.purchaseCount * 10 + b.viewCount - (a.purchaseCount * 10 + a.viewCount))
    .slice(0, limit);
}

export function selectNewArrivals(products: Product[], limit = 8): Product[] {
  return products
    .filter((p) => p.status === 'active' && p.isNew)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}

export function selectMostPopular(products: Product[], limit = 8): Product[] {
  return products
    .filter((p) => p.status === 'active' && p.purchaseCount > 0)
    .sort((a, b) => b.purchaseCount - a.purchaseCount || b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}

export function selectFeaturedCategories(categories: Category[]): Category[] {
  return categories
    .filter((c) => c.isActive && c.parentId === null)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export function selectMasonryFeed(products: Product[], limit = 12): Product[] {
  return products
    .filter((p) => p.status === 'active')
    .sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || b.viewCount - a.viewCount)
    .slice(0, limit);
}

export function selectRecommendedProducts(
  products: Product[],
  recentProductIds: string[],
  limit = 6,
): Product[] {
  const recentSet = new Set(recentProductIds);
  const recentCategories = new Set(
    products.filter((p) => recentSet.has(p.id)).map((p) => p.categorySlug),
  );

  if (recentCategories.size === 0) {
    return products
      .filter((p) => p.status === 'active' && p.isFeatured)
      .slice(0, limit);
  }

  return products
    .filter((p) => p.status === 'active' && !recentSet.has(p.id) && recentCategories.has(p.categorySlug))
    .sort((a, b) => b.ratingAverage - a.ratingAverage || b.purchaseCount - a.purchaseCount)
    .slice(0, limit);
}
