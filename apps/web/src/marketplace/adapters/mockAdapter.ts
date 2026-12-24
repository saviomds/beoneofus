import { getDevMockDataset } from '../mocks';
import type {
  Category,
  Collection,
  EditorialBanner,
  PaginatedResult,
  Product,
  Review,
  SearchFilterParams,
  SellerStorefront,
} from '../types';
import type { CatalogAdapter, ReviewAdapter, SellerAdapter } from './contracts';
import { scoreProductMatch } from '../services/searchUtils';

export class DevMockMarketplaceAdapter
  implements CatalogAdapter, SellerAdapter, ReviewAdapter
{
  async listCategories(): Promise<Category[]> {
    return getDevMockDataset().categories;
  }

  async getCategoryBySlug(slugParts: string[]): Promise<Category | null> {
    const target = slugParts[slugParts.length - 1];
    return getDevMockDataset().categories.find((c) => c.slug === target) ?? null;
  }

  async listCollections(): Promise<Collection[]> {
    return getDevMockDataset().collections;
  }

  async listEditorialBanners(): Promise<EditorialBanner[]> {
    return getDevMockDataset().banners;
  }

  async searchProducts(params: SearchFilterParams): Promise<PaginatedResult<Product>> {
    const all = getDevMockDataset().products;
    const q = params.q?.trim().toLowerCase() ?? '';
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.max(1, Math.min(48, params.pageSize ?? 24));

    let filtered = all.filter((p) => {
      if (params.category && p.categorySlug !== params.category) return false;
      if (params.subcategory && p.subcategorySlug !== params.subcategory) return false;
      if (params.sellerId && p.sellerId !== params.sellerId) return false;
      if (params.minPriceMinor !== undefined && p.price.amountMinor < params.minPriceMinor) return false;
      if (params.maxPriceMinor !== undefined && p.price.amountMinor > params.maxPriceMinor) return false;
      if (params.brands?.length && !params.brands.some((b) => b.toLowerCase() === p.brand.toLowerCase())) return false;
      if (params.availability?.length && !params.availability.includes(p.availability)) return false;
      if (params.attributes && !Object.entries(params.attributes).every(([key, values]) => p.attributes.some((a) => a.key === key && values.some((v) => String(a.value).toLowerCase() === v.toLowerCase())))) return false;
      return !q || scoreProductMatch(p, q) > 0;
    });

    if (params.sort === 'relevance' && q) {
      filtered = [...filtered].sort((a, b) => scoreProductMatch(b, q) - scoreProductMatch(a, q));
    } else if (params.sort === 'price_asc') {
      filtered = [...filtered].sort((a, b) => a.price.amountMinor - b.price.amountMinor);
    } else if (params.sort === 'price_desc') {
      filtered = [...filtered].sort((a, b) => b.price.amountMinor - a.price.amountMinor);
    } else if (params.sort === 'popular') {
      filtered = [...filtered].sort((a, b) => b.purchaseCount - a.purchaseCount);
    } else if (params.sort === 'newest') {
      filtered = [...filtered].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const start = (page - 1) * pageSize;

    return {
      items: filtered.slice(start, start + pageSize),
      total,
      page,
      pageSize,
      totalPages,
    };
  }

  async getProductBySlug(slug: string): Promise<Product | null> {
    return getDevMockDataset().products.find((p) => p.slug === slug) ?? null;
  }

  async getRelatedProducts(productId: string, limit = 4): Promise<Product[]> {
    return getDevMockDataset().products.filter((p) => p.id !== productId).slice(0, limit);
  }

  async getSellerBySlug(slug: string): Promise<SellerStorefront | null> {
    return getDevMockDataset().sellers.find((s) => s.slug === slug) ?? null;
  }

  async listSellerProducts(
    sellerId: string,
    params: SearchFilterParams = {},
  ): Promise<PaginatedResult<Product>> {
    return this.searchProducts({ ...params, sellerId });
  }

  async listReviewsForProduct(productId: string): Promise<Review[]> {
    void productId;
    // Sample review rows are not customer testimony and must never be rendered as reviews.
    return [];
  }
}
