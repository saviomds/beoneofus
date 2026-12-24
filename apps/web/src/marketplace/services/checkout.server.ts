import { MARKETPLACE_CONFIG } from '../config/marketplaceConfig';
import { computeCheckoutPricing } from './pricing';
import type { CartItem, CheckoutPricingBreakdown, DeliveryMethod, DiscountCode, TaxRule } from '../types';

export interface CheckoutLineRequest {
  variantId: string;
  quantity: number;
}

/** Values in this record must be loaded from the live server catalogue. */
export interface AuthoritativeCheckoutVariant {
  variantId: string;
  productId: string;
  sellerId: string;
  sellerSlug: string;
  sellerName: string;
  productSlug: string;
  productName: { en: string; fr: string };
  variantName: { en: string; fr: string };
  sku: string;
  imageUrl: string;
  priceMinor: number;
  compareAtPriceMinor?: number;
  onHand: number;
  reserved: number;
  taxCategory: CartItem['taxCategory'];
  active: boolean;
}

export interface SecureQuote {
  items: CartItem[];
  pricing: CheckoutPricingBreakdown;
  deliveryMethodId: string;
  quoteExpiresAt: string;
  requestHashInput: string;
}

/** Ignores any price supplied by a browser and rebuilds all line data from server rows. */
export function createSecureCheckoutQuote(input: {
  lines: CheckoutLineRequest[];
  catalogue: AuthoritativeCheckoutVariant[];
  deliveryMethod: DeliveryMethod | null;
  taxRules: TaxRule[];
  discountCode?: DiscountCode | null;
  now?: Date;
}): SecureQuote {
  if (!input.lines.length || input.lines.length > 100) throw new Error('Invalid cart line count.');
  if (!input.deliveryMethod?.isActive) throw new Error('Delivery method is not currently available.');
  const taxRules = input.taxRules.filter((rule) => rule.isActive && rule.countryCode === 'RW');
  if (!taxRules.some((rule) => rule.categoryCode === 'standard')) throw new Error('Tax configuration is unavailable.');

  const rows = new Map(input.catalogue.map((item) => [item.variantId, item]));
  const seen = new Set<string>();
  const now = input.now ?? new Date();
  const items = input.lines.map((line): CartItem => {
    if (!line.variantId || seen.has(line.variantId) || !Number.isInteger(line.quantity)
      || line.quantity < 1 || line.quantity > MARKETPLACE_CONFIG.maxCartItemQuantity) {
      throw new Error('Invalid product option or quantity.');
    }
    seen.add(line.variantId);
    const current = rows.get(line.variantId);
    if (!current || !current.active || !Number.isSafeInteger(current.priceMinor) || current.priceMinor < 0) {
      throw new Error('Product option is unavailable.');
    }
    if (!Number.isInteger(current.onHand) || !Number.isInteger(current.reserved)
      || current.onHand - current.reserved < line.quantity) {
      throw new Error('Requested quantity is no longer available.');
    }
    return {
      id: `quote:${current.variantId}`,
      productId: current.productId,
      variantId: current.variantId,
      sellerId: current.sellerId,
      sellerSlug: current.sellerSlug,
      sellerName: current.sellerName,
      slug: current.productSlug,
      name: current.productName,
      variantLabel: current.variantName,
      sku: current.sku,
      imageUrl: current.imageUrl,
      unitPrice: { amountMinor: current.priceMinor, currency: 'RWF' },
      compareAtPrice: current.compareAtPriceMinor === undefined
        ? undefined
        : { amountMinor: current.compareAtPriceMinor, currency: 'RWF' },
      quantity: line.quantity,
      maxStock: Math.max(0, current.onHand - current.reserved),
      taxCategory: current.taxCategory,
    };
  });
  const pricing = computeCheckoutPricing({
    items,
    currency: 'RWF',
    deliveryMethod: input.deliveryMethod,
    taxRules,
    discountCode: input.discountCode,
    nowMs: now.getTime(),
  });
  const quoteExpiresAt = new Date(now.getTime() + 2 * 60_000).toISOString();
  return {
    items,
    pricing,
    deliveryMethodId: input.deliveryMethod.id,
    quoteExpiresAt,
    requestHashInput: JSON.stringify({
      lines: items.map((item) => [item.variantId, item.quantity, item.unitPrice.amountMinor]),
      deliveryMethodId: input.deliveryMethod.id,
      pricing,
    }),
  };
}

export function getReservationExpiresAt(now = new Date()): string {
  return new Date(now.getTime() + MARKETPLACE_CONFIG.stockReservationMinutes * 60_000).toISOString();
}

/** Expiry workers must reconcile uncertain provider states before releasing stock. */
export function mayReleaseExpiredReservation(input: {
  expiresAt: string;
  paymentStatus: 'not_started' | 'pending' | 'processing' | 'succeeded' | 'failed' | 'cancelled' | 'expired';
  providerStatusReconciled: boolean;
  now?: Date;
}): boolean {
  const now = input.now ?? new Date();
  if (!Number.isFinite(Date.parse(input.expiresAt)) || Date.parse(input.expiresAt) > now.getTime()) return false;
  if (input.paymentStatus === 'succeeded' || input.paymentStatus === 'processing') return false;
  if (input.paymentStatus === 'pending' && !input.providerStatusReconciled) return false;
  return input.paymentStatus === 'not_started' || input.paymentStatus === 'failed'
    || input.paymentStatus === 'cancelled' || input.paymentStatus === 'expired'
    || (input.paymentStatus === 'pending' && input.providerStatusReconciled);
}
