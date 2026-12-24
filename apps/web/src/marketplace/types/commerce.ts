import type { CountryCode, CurrencyCode, LocalizedText, Money } from './common';
import type { TaxCategoryCode } from './catalog';

export type CustomerType = 'guest' | 'registered';

export interface CustomerIdentity {
  type: CustomerType;
  userId?: string;
  guestSessionId?: string;
  email: string;
  fullName: string;
  phone: string;
}

export interface Address {
  id?: string;
  label?: string;
  recipientName: string;
  phone: string;
  countryCode: CountryCode;
  provinceOrState: string;
  districtOrCity: string;
  sectorOrStreet: string;
  addressLine2?: string;
  postalCode?: string;
  deliveryNotes?: string;
}

export interface WishlistItem {
  id: string;
  userId?: string;
  guestSessionId?: string;
  productId: string;
  variantId?: string;
  addedAt: string;
}

export interface CartItem {
  id: string;
  productId: string;
  variantId?: string;
  sellerId: string;
  sellerSlug: string;
  sellerName: string;
  slug: string;
  name: LocalizedText;
  variantLabel?: LocalizedText;
  sku: string;
  imageUrl: string;
  unitPrice: Money;
  compareAtPrice?: Money;
  quantity: number;
  maxStock: number;
  taxCategory: TaxCategoryCode;
  weightGrams?: number;
  priceChanged?: boolean;
  previousUnitPrice?: Money;
  stockWarning?: string;
}

export interface CartSellerGroup {
  sellerId: string;
  sellerSlug: string;
  sellerName: string;
  items: CartItem[];
  subtotal: Money;
  selectedDeliveryMethodId?: string;
  deliveryFee?: Money;
}

export interface Cart {
  id: string;
  customerType: CustomerType;
  userId?: string;
  guestSessionId?: string;
  currency: CurrencyCode;
  items: CartItem[];
  sellerGroups: CartSellerGroup[];
  appliedDiscountCode?: string;
  updatedAt: string;
}

export type DeliveryZoneCode =
  | 'rw_kigali'
  | 'rw_provinces'
  | 'east_africa'
  | 'international'
  | string;

export type DeliveryMethodType = 'standard' | 'express' | 'pickup';

export interface DeliveryMethod {
  id: string;
  code: DeliveryMethodType;
  zoneCode: DeliveryZoneCode;
  name: LocalizedText;
  description: LocalizedText;
  fee: Money;
  freeOverSubtotal?: Money;
  minDays: number;
  maxDays: number;
  carrierName: string;
  isActive: boolean;
}

export interface DeliveryZone {
  code: DeliveryZoneCode;
  countryCodes: CountryCode[];
  name: LocalizedText;
  regions: string[];
  isActive: boolean;
  methods: DeliveryMethod[];
}

export type TaxMode = 'exclusive' | 'inclusive';

export interface TaxRule {
  id: string;
  countryCode: CountryCode;
  zoneCode?: DeliveryZoneCode;
  categoryCode: TaxCategoryCode;
  name: LocalizedText;
  /** Basis points: 1800 = 18.00% */
  rateBps: number;
  mode: TaxMode;
  isActive: boolean;
}

export interface DiscountCode {
  code: string;
  type: 'percent' | 'fixed_minor';
  /** Percentage (0-100) or fixed minor units depending on type */
  value: number;
  currency?: CurrencyCode;
  minSubtotalMinor?: number;
  maxDiscountMinor?: number;
  isActive: boolean;
  expiresAt?: string;
}

export interface TaxLine {
  name: LocalizedText;
  rateBps: number;
  amount: Money;
}

export interface CheckoutPricingBreakdown {
  currency: CurrencyCode;
  subtotal: Money;
  discount: Money;
  deliveryTotal: Money;
  taxTotal: Money;
  taxMode: TaxMode;
  grandTotal: Money;
  appliedDiscountCode?: string;
  taxLines: TaxLine[];
}
