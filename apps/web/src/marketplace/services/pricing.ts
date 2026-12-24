import type {
  CartItem,
  CartSellerGroup,
  CheckoutPricingBreakdown,
  CurrencyCode,
  DeliveryMethod,
  DiscountCode,
  Money,
  TaxLine,
  TaxMode,
  TaxRule,
} from '../types';
import {
  addMoney,
  applyBps,
  extractInclusiveTaxBps,
  multiplyMoney,
  zeroMoney,
} from './money';

export function groupCartItemsBySeller(items: CartItem[], currency: CurrencyCode): CartSellerGroup[] {
  const groups = new Map<string, CartSellerGroup>();

  for (const item of items) {
    const lineTotal = multiplyMoney(item.unitPrice, item.quantity);
    const existing = groups.get(item.sellerId);
    if (existing) {
      existing.items.push(item);
      existing.subtotal = addMoney(existing.subtotal, lineTotal);
    } else {
      groups.set(item.sellerId, {
        sellerId: item.sellerId,
        sellerSlug: item.sellerSlug,
        sellerName: item.sellerName,
        items: [item],
        subtotal: lineTotal,
      });
    }
  }

  return Array.from(groups.values());
}

export function computeDiscountMinor(
  subtotal: Money,
  discountCode: DiscountCode | null | undefined,
  nowMs: number = Date.now(),
): Money {
  if (!discountCode || !discountCode.isActive) return zeroMoney(subtotal.currency);
  if (discountCode.expiresAt && new Date(discountCode.expiresAt).getTime() < nowMs) {
    return zeroMoney(subtotal.currency);
  }
  if (discountCode.minSubtotalMinor && subtotal.amountMinor < discountCode.minSubtotalMinor) {
    return zeroMoney(subtotal.currency);
  }

  let discountMinor = 0;
  if (discountCode.type === 'percent') {
    const pct = Math.max(0, Math.min(100, discountCode.value));
    discountMinor = Math.round((subtotal.amountMinor * pct) / 100);
  } else if (discountCode.type === 'fixed_minor') {
    if (discountCode.currency && discountCode.currency !== subtotal.currency) {
      return zeroMoney(subtotal.currency);
    }
    discountMinor = Math.max(0, Math.round(discountCode.value));
  }

  if (discountCode.maxDiscountMinor !== undefined) {
    discountMinor = Math.min(discountMinor, discountCode.maxDiscountMinor);
  }

  discountMinor = Math.min(discountMinor, subtotal.amountMinor);
  return { amountMinor: discountMinor, currency: subtotal.currency };
}

export function computeDeliveryFee(
  subtotalAfterDiscount: Money,
  method: DeliveryMethod | null | undefined,
): Money {
  if (!method) return zeroMoney(subtotalAfterDiscount.currency);
  if (method.fee.currency !== subtotalAfterDiscount.currency) {
    throw new Error(
      `Delivery fee currency (${method.fee.currency}) does not match cart currency (${subtotalAfterDiscount.currency})`,
    );
  }

  if (
    method.freeOverSubtotal &&
    method.freeOverSubtotal.currency === subtotalAfterDiscount.currency &&
    subtotalAfterDiscount.amountMinor >= method.freeOverSubtotal.amountMinor
  ) {
    return zeroMoney(subtotalAfterDiscount.currency);
  }

  return method.fee;
}

export function computeCheckoutPricing(params: {
  items: CartItem[];
  currency: CurrencyCode;
  deliveryMethod?: DeliveryMethod | null;
  taxRules: TaxRule[];
  discountCode?: DiscountCode | null;
  nowMs?: number;
}): CheckoutPricingBreakdown {
  const { items, currency, deliveryMethod, taxRules, discountCode, nowMs } = params;

  let subtotal = zeroMoney(currency);
  for (const item of items) {
    if (item.unitPrice.currency !== currency) {
      throw new Error(`Item ${item.sku} currency (${item.unitPrice.currency}) != ${currency}`);
    }
    subtotal = addMoney(subtotal, multiplyMoney(item.unitPrice, item.quantity));
  }

  const discount = computeDiscountMinor(subtotal, discountCode, nowMs);
  const netMerchandiseMinor = Math.max(0, subtotal.amountMinor - discount.amountMinor);
  const netMerchandise: Money = { amountMinor: netMerchandiseMinor, currency };

  const deliveryTotal = computeDeliveryFee(netMerchandise, deliveryMethod);

  // Every product category must have an explicit active rule. Never infer a
  // zero-rated or exempt item's treatment from the standard category.
  const activeRules = new Map(taxRules.filter((rule) => rule.isActive).map((rule) => [rule.categoryCode, rule]));
  const primaryRule = activeRules.get('standard');
  if (!primaryRule) throw new Error('Tax configuration is unavailable.');
  const taxMode: TaxMode = primaryRule.mode;

  // Proportionally allocate discount across items to compute accurate tax lines
  const taxByRuleId = new Map<string, TaxLine>();
  let taxTotalMinor = 0;

  let allocatedDiscountMinor = 0;
  for (const [index, item] of items.entries()) {
    const grossLine = multiplyMoney(item.unitPrice, item.quantity);
    const shareOfDiscount = index === items.length - 1
      ? discount.amountMinor - allocatedDiscountMinor
      : subtotal.amountMinor > 0
        ? Number((BigInt(grossLine.amountMinor) * BigInt(discount.amountMinor)) / BigInt(subtotal.amountMinor))
        : 0;
    allocatedDiscountMinor += shareOfDiscount;
    const taxableLine: Money = {
      amountMinor: Math.max(0, grossLine.amountMinor - shareOfDiscount),
      currency,
    };

    const rule = activeRules.get(item.taxCategory);
    if (!rule) throw new Error(`Tax configuration is unavailable for ${item.taxCategory}.`);
    if (rule.mode !== taxMode) throw new Error('Mixed tax modes are not supported.');
    if (rule.rateBps <= 0) continue;

    const taxMoney =
      rule.mode === 'inclusive'
        ? extractInclusiveTaxBps(taxableLine, rule.rateBps)
        : applyBps(taxableLine, rule.rateBps);

    taxTotalMinor += taxMoney.amountMinor;

    const existing = taxByRuleId.get(rule.id);
    if (existing) {
      existing.amount = addMoney(existing.amount, taxMoney);
    } else {
      taxByRuleId.set(rule.id, {
        name: rule.name,
        rateBps: rule.rateBps,
        amount: taxMoney,
      });
    }
  }

  const taxTotal: Money = { amountMinor: taxTotalMinor, currency };
  const grandTotalMinor =
    taxMode === 'inclusive'
      ? netMerchandise.amountMinor + deliveryTotal.amountMinor
      : netMerchandise.amountMinor + deliveryTotal.amountMinor + taxTotal.amountMinor;

  return {
    currency,
    subtotal,
    discount,
    deliveryTotal,
    taxTotal,
    taxMode,
    grandTotal: { amountMinor: grandTotalMinor, currency },
    appliedDiscountCode: discount.amountMinor > 0 ? discountCode?.code : undefined,
    taxLines: Array.from(taxByRuleId.values()),
  };
}
