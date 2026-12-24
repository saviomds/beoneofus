import { ConfigurableDeliveryAdapter } from './deliveryAdapter';
import { DevMockMarketplaceAdapter } from './mockAdapter';
import { browserIntentAdapter } from './browserIntentAdapter';
import { ConfigurableTaxAdapter } from './taxAdapter';
import { isMarketplaceMockMode } from '../services/featureFlag';
import type { Category, Collection, EditorialBanner, PaginatedResult, Product, Review, SearchFilterParams, SellerStorefront } from '../types';
import type {
  CatalogAdapter,
  CartAdapter,
  DeliveryAdapter,
  ReviewAdapter,
  SellerAdapter,
  TaxAdapter,
  WishlistAdapter,
} from './contracts';

const mockAdapter = new DevMockMarketplaceAdapter();
const emptyAdapter = {
  async listCategories(): Promise<Category[]> { return []; },
  async getCategoryBySlug(): Promise<Category | null> { return null; },
  async listCollections(): Promise<Collection[]> { return []; },
  async listEditorialBanners(): Promise<EditorialBanner[]> { return []; },
  async searchProducts(params: SearchFilterParams): Promise<PaginatedResult<Product>> {
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.max(1, params.pageSize ?? 12);
    return { items: [], total: 0, page, pageSize, totalPages: 0 };
  },
  async getProductBySlug(): Promise<Product | null> { return null; },
  async getRelatedProducts(): Promise<Product[]> { return []; },
  async getSellerBySlug(): Promise<SellerStorefront | null> { return null; },
  async listSellerProducts(_sellerId: string, params?: SearchFilterParams): Promise<PaginatedResult<Product>> {
    const page = Math.max(1, params?.page ?? 1);
    const pageSize = Math.max(1, params?.pageSize ?? 12);
    return { items: [], total: 0, page, pageSize, totalPages: 0 };
  },
  async listReviewsForProduct(): Promise<Review[]> { return []; },
};
const deliveryAdapter = new ConfigurableDeliveryAdapter();
const taxAdapter = new ConfigurableTaxAdapter();

export function getCatalogAdapter(): CatalogAdapter {
  return isMarketplaceMockMode() ? mockAdapter : emptyAdapter;
}

export function getSellerAdapter(): SellerAdapter {
  return isMarketplaceMockMode() ? mockAdapter : emptyAdapter;
}

export function getReviewAdapter(): ReviewAdapter {
  return isMarketplaceMockMode() ? mockAdapter : emptyAdapter;
}

export function getCartAdapter(): CartAdapter {
  return browserIntentAdapter;
}

export function getWishlistAdapter(): WishlistAdapter {
  return browserIntentAdapter;
}

export function getDeliveryAdapter(): DeliveryAdapter {
  return deliveryAdapter;
}

export function getTaxAdapter(): TaxAdapter {
  return taxAdapter;
}
