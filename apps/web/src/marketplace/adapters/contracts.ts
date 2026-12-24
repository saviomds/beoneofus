import type {
  Cart,
  Category,
  Collection,
  CountryCode,
  CurrencyCode,
  DeliveryMethod,
  DeliveryZone,
  DeliveryZoneCode,
  EditorialBanner,
  Order,
  PaginatedResult,
  PaymentCapabilities,
  PaymentIntentRequest,
  PaymentIntentResponse,
  PaymentMethod,
  PaymentProviderId,
  PaymentVerificationResult,
  Product,
  Review,
  SearchFilterParams,
  SellerStorefront,
  ServiceResult,
  TaxRule,
  WishlistItem,
} from '../types';

export interface CatalogAdapter {
  listCategories(): Promise<Category[]>;
  getCategoryBySlug(slugParts: string[]): Promise<Category | null>;
  listCollections(): Promise<Collection[]>;
  listEditorialBanners(): Promise<EditorialBanner[]>;
  searchProducts(params: SearchFilterParams): Promise<PaginatedResult<Product>>;
  getProductBySlug(slug: string): Promise<Product | null>;
  getRelatedProducts(productId: string, limit?: number): Promise<Product[]>;
}

export interface SellerAdapter {
  getSellerBySlug(slug: string): Promise<SellerStorefront | null>;
  listSellerProducts(sellerId: string, params?: SearchFilterParams): Promise<PaginatedResult<Product>>;
}

export interface WishlistAdapter {
  getWishlist(identity: { userId?: string; guestSessionId?: string }): Promise<WishlistItem[]>;
  addItem(identity: { userId?: string; guestSessionId?: string }, productId: string, variantId?: string): Promise<ServiceResult<WishlistItem[]>>;
  removeItem(identity: { userId?: string; guestSessionId?: string }, productId: string, variantId?: string): Promise<ServiceResult<WishlistItem[]>>;
  mergeGuestWishlist(guestSessionId: string, userId: string): Promise<ServiceResult<WishlistItem[]>>;
}

export interface CartAdapter {
  getCart(identity: { userId?: string; guestSessionId?: string }): Promise<Cart>;
  saveCart(cart: Cart): Promise<ServiceResult<Cart>>;
  mergeGuestCart(guestSessionId: string, userId: string): Promise<ServiceResult<Cart>>;
}

export interface DeliveryAdapter {
  listZones(countryCode?: CountryCode): Promise<DeliveryZone[]>;
  getZone(zoneCode: DeliveryZoneCode): Promise<DeliveryZone | null>;
  listMethodsForZone(zoneCode: DeliveryZoneCode): Promise<DeliveryMethod[]>;
  getMethodById(methodId: string): Promise<DeliveryMethod | null>;
}

export interface TaxAdapter {
  getTaxRules(countryCode: CountryCode, zoneCode?: DeliveryZoneCode): Promise<TaxRule[]>;
}

export interface PaymentAdapter {
  readonly providerId: PaymentProviderId;
  verifyCapabilities(currency: CurrencyCode, method?: PaymentMethod): Promise<PaymentCapabilities>;
  createPaymentIntent(req: PaymentIntentRequest): Promise<PaymentIntentResponse>;
  verifyPayment(reference: string): Promise<PaymentVerificationResult>;
}

/** Future provider contract. Implementations remain unselected and disabled until merchant approval. */
export interface TransactionProviderAdapter extends PaymentAdapter {
  verifyWebhook(input: { rawBody: Uint8Array; headers: Headers }): Promise<{
    verified: boolean;
    eventId?: string;
    eventType?: string;
    paymentReference?: string;
  }>;
  createRefund(input: { reference: string; amount: number; currency: CurrencyCode; idempotencyKey: string }): Promise<{
    accepted: boolean;
    providerReference?: string;
    status: 'pending' | 'succeeded' | 'failed';
  }>;
}

export interface OrderAdapter {
  getOrderById(orderId: string, auth: { userId?: string; guestToken?: string }): Promise<Order | null>;
  listUserOrders(userId: string): Promise<Order[]>;
}

export interface ReviewAdapter {
  listReviewsForProduct(productId: string): Promise<Review[]>;
}
