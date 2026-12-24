import type { SupabaseClient } from '@supabase/supabase-js';
import { createSecureCheckoutQuote, type CheckoutLineRequest } from './checkout.server';
import type { DeliveryMethod, DiscountCode, TaxRule } from '../types';

type AddressArea = { districtOrCity: string; provinceOrState: string };
const safeMinor = (value: unknown): number => {
  const result = Number(value);
  if (!Number.isSafeInteger(result) || result < 0) throw new Error('Verified pricing is unavailable.');
  return result;
};

export async function loadCheckoutSnapshot(admin: SupabaseClient, input: {
  lines: CheckoutLineRequest[];
  deliveryMethodId: string;
  address: AddressArea;
  discountCode?: string;
}) {
  const methodResult = await admin.from('mkt_delivery_methods').select(
    'id,zone_id,code,name_en,name_fr,price_minor,free_over_minor,estimated_days_min,estimated_days_max,active,zone:mkt_delivery_zones!inner(code,name_en,name_fr,active,regions)',
  ).eq('id', input.deliveryMethodId).eq('active', true).maybeSingle();
  if (methodResult.error) throw methodResult.error;
  if (!methodResult.data) throw new Error('No verified delivery option is available for this address.');
  const methodRow = methodResult.data as any;
  const requestedRegions = [input.address.districtOrCity, input.address.provinceOrState].map(value => value.trim().toLocaleLowerCase('en'));
  const configuredRegions = (methodRow.zone.regions as string[]).map((value: string) => value.trim().toLocaleLowerCase('en'));
  if (!methodRow.zone.active || !requestedRegions.some(region => configuredRegions.includes(region))) {
    throw new Error('The selected delivery method does not serve this address.');
  }
  const deliveryMethod: DeliveryMethod = {
    id: methodRow.id, code: methodRow.code, zoneCode: methodRow.zone.code,
    name: { en: methodRow.name_en, fr: methodRow.name_fr }, description: { en: '', fr: '' },
    fee: { amountMinor: safeMinor(methodRow.price_minor), currency: 'RWF' },
    freeOverSubtotal: methodRow.free_over_minor == null ? undefined : { amountMinor: safeMinor(methodRow.free_over_minor), currency: 'RWF' },
    minDays: methodRow.estimated_days_min, maxDays: methodRow.estimated_days_max, carrierName: '', isActive: true,
  };

  const ids = input.lines.map(line => line.variantId);
  const catalogueResult = await admin.from('mkt_product_variants').select(
    'id,sku,label_en,label_fr,price_minor,compare_at_price_minor,status,inventory:mkt_inventory!inner(on_hand,reserved),product:mkt_products!inner(id,slug,name_en,name_fr,tax_category,status,seller:mkt_sellers!inner(id,slug,display_name,status),images:mkt_product_images(storage_path,sort_order))',
  ).in('id', ids).eq('status', 'active').eq('product.status', 'active').eq('product.seller.status', 'active');
  if (catalogueResult.error) throw catalogueResult.error;
  const catalogue = (catalogueResult.data ?? []).map((row: any) => {
    const product = row.product;
    const seller = product.seller;
    const inventory = Array.isArray(row.inventory) ? row.inventory[0] : row.inventory;
    const image = [...(product.images ?? [])].sort((a: any, b: any) => a.sort_order - b.sort_order)[0];
    return {
      variantId: row.id, productId: product.id, sellerId: seller.id, sellerSlug: seller.slug,
      sellerName: seller.display_name, productSlug: product.slug,
      productName: { en: product.name_en, fr: product.name_fr }, variantName: { en: row.label_en, fr: row.label_fr },
      sku: row.sku ?? '', imageUrl: image?.storage_path ?? '', priceMinor: safeMinor(row.price_minor),
      compareAtPriceMinor: row.compare_at_price_minor == null ? undefined : safeMinor(row.compare_at_price_minor),
      onHand: Number(inventory?.on_hand), reserved: Number(inventory?.reserved), taxCategory: product.tax_category,
      active: row.status === 'active' && product.status === 'active' && seller.status === 'active',
    };
  });

  const taxResult = await admin.from('mkt_tax_rules').select('id,code,category_code,rate_basis_points,inclusive,active,valid_from,valid_until,zone_id')
    .eq('active', true).lte('valid_from', new Date().toISOString());
  if (taxResult.error) throw taxResult.error;
  const currentTaxRows = (taxResult.data ?? []).filter((rule: any) =>
    (!rule.valid_until || Date.parse(rule.valid_until) > Date.now()) && (!rule.zone_id || rule.zone_id === methodRow.zone_id))
    .sort((a: any, b: any) => Number(Boolean(a.zone_id)) - Number(Boolean(b.zone_id)));
  const taxRules: TaxRule[] = currentTaxRows.map((rule: any) => ({
    id: rule.id, countryCode: 'RW', categoryCode: rule.category_code,
    name: { en: rule.code, fr: rule.code }, rateBps: rule.rate_basis_points,
    mode: rule.inclusive ? 'inclusive' : 'exclusive', isActive: true,
  }));

  let discountCode: DiscountCode | null = null;
  let discountRow: any = null;
  if (input.discountCode) {
    const result = await admin.from('mkt_discounts').select('id,code,kind,amount,currency,minimum_subtotal_minor,maximum_discount_minor,max_redemptions,redeemed_count,starts_at,ends_at,active')
      .eq('code', input.discountCode.trim().toUpperCase()).eq('active', true).maybeSingle();
    if (result.error) throw result.error;
    discountRow = result.data;
    if (!discountRow || (discountRow.starts_at && Date.parse(discountRow.starts_at) > Date.now())
      || (discountRow.ends_at && Date.parse(discountRow.ends_at) <= Date.now())
      || (discountRow.max_redemptions != null && discountRow.redeemed_count >= discountRow.max_redemptions)) {
      throw new Error('Discount code is unavailable.');
    }
    discountCode = {
      code: discountRow.code, type: discountRow.kind === 'percentage' ? 'percent' : 'fixed_minor',
      value: safeMinor(discountRow.amount), currency: discountRow.currency ?? 'RWF',
      minSubtotalMinor: discountRow.minimum_subtotal_minor == null ? undefined : safeMinor(discountRow.minimum_subtotal_minor),
      maxDiscountMinor: discountRow.maximum_discount_minor == null ? undefined : safeMinor(discountRow.maximum_discount_minor),
      isActive: true, expiresAt: discountRow.ends_at ?? undefined,
    };
  }

  const quote = createSecureCheckoutQuote({ lines: input.lines, catalogue, deliveryMethod, taxRules, discountCode });
  return { quote, methodRow, deliveryMethod, taxRules, currentTaxRows, discountRow };
}

/** Mirrors the Phase 4A RPC's proportional discount allocation and line-tax rounding. */
export function calculateOrderLineTaxes(quote: Awaited<ReturnType<typeof loadCheckoutSnapshot>>['quote'], taxRules: TaxRule[]): number[] {
  const totalSubtotal = BigInt(quote.pricing.subtotal.amountMinor);
  const discount = BigInt(quote.pricing.discount.amountMinor);
  let allocated = BigInt(0);
  const mode = quote.pricing.taxMode;
  const amounts = quote.items.map((item, index) => {
    const gross = BigInt(item.unitPrice.amountMinor) * BigInt(item.quantity);
    const share = index === quote.items.length - 1
      ? discount - allocated
      : totalSubtotal > BigInt(0) ? (gross * discount) / totalSubtotal : BigInt(0);
    allocated += share;
    const base = gross > share ? gross - share : BigInt(0);
    const rule = taxRules.find(candidate => candidate.categoryCode === item.taxCategory && candidate.isActive);
    if (!rule || rule.mode !== mode) throw new Error('Tax configuration changed.');
    if (rule.rateBps <= 0) return 0;
    const divisor = BigInt(mode === 'inclusive' ? 10000 + rule.rateBps : 10000);
    const numerator = base * BigInt(rule.rateBps);
    // PostgreSQL numeric round() is half-up for these non-negative values.
    return Number((numerator * BigInt(2) + divisor) / (divisor * BigInt(2)));
  });
  if (amounts.reduce((sum, amount) => sum + amount, 0) !== quote.pricing.taxTotal.amountMinor) {
    throw new Error('Tax configuration changed.');
  }
  return amounts;
}
