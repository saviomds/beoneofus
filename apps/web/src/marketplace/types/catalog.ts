import type { AuditTimestamps, CountryCode, LocalizedText, Money } from './common';

export const LAUNCH_CATEGORY_SLUGS = [
  'fashion-accessories',
  'electronics-technology',
  'beauty-personal-care',
  'home-furniture',
  'sports-fitness',
  'health-wellness',
  'books-education',
  'automotive',
  'travel-lifestyle',
  'food-beverages',
  'office-business',
  'other',
] as const;

export type LaunchCategorySlug = (typeof LAUNCH_CATEGORY_SLUGS)[number];

export type ProductStatus = 'draft' | 'active' | 'archived' | 'restricted';

export type ProductRestrictionLevel =
  | 'none'
  | 'regulated_review'
  | 'age_restricted'
  | 'prohibited';

export type ProductAvailability =
  | 'in_stock'
  | 'low_stock'
  | 'out_of_stock'
  | 'preorder';

export type SellerVerificationStatus =
  | 'official_store'
  | 'verified'
  | 'pending'
  | 'suspended';

export interface CategoryAttributeDefinition {
  key: string;
  label: LocalizedText;
  type: 'select' | 'text' | 'number' | 'boolean';
  options?: string[];
  filterable: boolean;
}

export interface Category extends AuditTimestamps {
  id: string;
  slug: string;
  parentId: string | null;
  name: LocalizedText;
  description: LocalizedText;
  imageUrl: string | null;
  iconName: string;
  productCount: number;
  sortOrder: number;
  isActive: boolean;
  isRestricted: boolean;
  restrictionNote?: LocalizedText;
  attributesSchema: CategoryAttributeDefinition[];
}

export interface ProductImage {
  id: string;
  url: string;
  alt: LocalizedText;
  width?: number;
  height?: number;
  sortOrder: number;
  isPrimary: boolean;
}

export interface ProductSpecification {
  key: string;
  label: LocalizedText;
  value: LocalizedText;
  group?: string;
}

export interface ProductAttribute {
  key: string;
  label: LocalizedText;
  value: string | number | boolean;
  filterable: boolean;
}

export interface ProductVariant {
  id: string;
  sku: string;
  title: LocalizedText;
  options: Record<string, string>;
  price: Money;
  compareAtPrice?: Money;
  images: ProductImage[];
  stockQuantity: number;
  reservedQuantity: number;
  isActive: boolean;
  weightGrams?: number;
}

export interface SellerSummary {
  id: string;
  slug: string;
  displayName: string;
  logoUrl?: string;
  verificationStatus: SellerVerificationStatus;
  countryCode: CountryCode;
  ratingAverage: number;
  ratingCount: number;
  isOfficialStore: boolean;
}

export interface SellerStorefront extends SellerSummary, AuditTimestamps {
  bannerUrl?: string;
  description: LocalizedText;
  returnPolicySummary: LocalizedText;
  fulfillmentOrigin: string;
  supportedZoneCodes: string[];
  productCount: number;
  isActive: boolean;
}

export type TaxCategoryCode = 'standard' | 'zero_rated' | 'exempt';

export interface Product extends AuditTimestamps {
  id: string;
  slug: string;
  sku: string;
  name: LocalizedText;
  shortDescription: LocalizedText;
  description: LocalizedText;
  features: LocalizedText[];
  brand: string;
  sellerId: string;
  seller: SellerSummary;
  categoryId: string;
  categorySlug: string;
  subcategorySlug?: string;
  images: ProductImage[];
  price: Money;
  compareAtPrice?: Money;
  variants: ProductVariant[];
  specifications: ProductSpecification[];
  attributes: ProductAttribute[];
  tags: string[];
  ratingAverage: number;
  ratingCount: number;
  stockQuantity: number;
  reservedQuantity: number;
  availability: ProductAvailability;
  status: ProductStatus;
  restrictionLevel: ProductRestrictionLevel;
  taxCategory: TaxCategoryCode;
  hasSizeGuide: boolean;
  sizeGuideContent?: LocalizedText;
  deliveryZones: string[];
  isFeatured: boolean;
  isTrending: boolean;
  isNew: boolean;
  purchaseCount: number;
  viewCount: number;
}

export type CollectionRule =
  | 'curated'
  | 'trending'
  | 'new_arrivals'
  | 'popular'
  | 'recommended';

export interface Collection {
  id: string;
  slug: string;
  title: LocalizedText;
  subtitle: LocalizedText;
  description: LocalizedText;
  coverImageUrl: string;
  rule: CollectionRule;
  productIds: string[];
  sortOrder: number;
  isActive: boolean;
}

export interface EditorialBanner {
  id: string;
  slug: string;
  eyebrow: LocalizedText;
  title: LocalizedText;
  subtitle: LocalizedText;
  ctaLabel: LocalizedText;
  ctaHref: string;
  imageUrl: string;
  placement: 'hero' | 'mid_page' | 'category_spotlight';
  isActive: boolean;
}

export type ProductSortOption =
  | 'relevance'
  | 'newest'
  | 'popular'
  | 'price_asc'
  | 'price_desc';

export interface SearchFilterParams {
  q?: string;
  category?: string;
  subcategory?: string;
  minPriceMinor?: number;
  maxPriceMinor?: number;
  brands?: string[];
  sellerId?: string;
  availability?: ProductAvailability[];
  minRating?: number;
  attributes?: Record<string, string[]>;
  sort?: ProductSortOption;
  page?: number;
  pageSize?: number;
}
