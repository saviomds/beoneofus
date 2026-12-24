import { NextRequest, NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabaseAdmin } from '../../../../lib/supabaseAdmin.js';
import { attachGuestCookie, getCommerceAccess, isSameOriginMutation } from '../../../../marketplace/services/commerceAccess.server';
import { createSecureCheckoutQuote } from '../../../../marketplace/services/checkout.server';
import type { DeliveryMethod, DiscountCode, TaxRule } from '../../../../marketplace/types';

const admin = supabaseAdmin as unknown as SupabaseClient;

function fail(status: number, message: string) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: NextRequest) {
  if (!isSameOriginMutation(request)) return fail(403, 'Request origin is not allowed.');
  const access = await getCommerceAccess(request);
  if (access.ok === false) return fail(access.status, access.message);
  let body: unknown;
  try { body = await request.json(); } catch { return fail(400, 'Invalid request body.'); }
  if (!body || typeof body !== 'object') return fail(400, 'Cart and delivery method are required.');
  const input = body as {
    lines?: unknown;
    deliveryMethodId?: unknown;
    discountCode?: unknown;
    address?: { countryCode?: unknown; districtOrCity?: unknown; provinceOrState?: unknown };
  };
  if (!Array.isArray(input.lines) || input.lines.length < 1 || input.lines.length > 100
    || typeof input.deliveryMethodId !== 'string' || !input.address || input.address.countryCode !== 'RW'
    || typeof input.address.districtOrCity !== 'string' || typeof input.address.provinceOrState !== 'string') {
    return fail(400, 'Cart, Rwanda delivery area and delivery method are required.');
  }
  const lines = input.lines.map((line) => {
    if (!line || typeof line !== 'object') return null;
    const entry = line as { variantId?: unknown; quantity?: unknown };
    return typeof entry.variantId === 'string' && /^[0-9a-f-]{36}$/i.test(entry.variantId)
      && Number.isInteger(entry.quantity) ? { variantId: entry.variantId, quantity: Number(entry.quantity) } : null;
  });
  if (lines.some((line) => line === null)) return fail(400, 'Cart contains an invalid item or quantity.');

  try {
    const methodResult = await admin.from('mkt_delivery_methods').select(
      'id,zone_id,code,name_en,name_fr,price_minor,free_over_minor,estimated_days_min,estimated_days_max,active,zone:mkt_delivery_zones!inner(code,active,regions)',
    ).eq('id', input.deliveryMethodId).eq('active', true).maybeSingle();
    if (methodResult.error) throw methodResult.error;
    if (!methodResult.data) return fail(409, 'No verified delivery option is available for this address.');
    const methodRow = methodResult.data as any;
    const requestedRegions = [input.address.districtOrCity, input.address.provinceOrState]
      .map((value) => value.trim().toLocaleLowerCase('en'));
    const configuredRegions = (methodRow.zone.regions as string[]).map((value) => value.trim().toLocaleLowerCase('en'));
    if (!methodRow.zone.active || !requestedRegions.some((region) => configuredRegions.includes(region))) {
      return fail(409, 'The selected delivery method does not serve this address.');
    }
    const deliveryMethod: DeliveryMethod = {
      id: methodRow.id,
      code: methodRow.code,
      zoneCode: methodRow.zone.code,
      name: { en: methodRow.name_en, fr: methodRow.name_fr },
      description: { en: '', fr: '' },
      fee: { amountMinor: Number(methodRow.price_minor), currency: 'RWF' },
      freeOverSubtotal: methodRow.free_over_minor == null
        ? undefined : { amountMinor: Number(methodRow.free_over_minor), currency: 'RWF' },
      minDays: methodRow.estimated_days_min,
      maxDays: methodRow.estimated_days_max,
      carrierName: '',
      isActive: methodRow.active && methodRow.zone.active,
    };

    const variantIds = lines.map((line) => line!.variantId);
    const catalogueResult = await admin.from('mkt_product_variants').select(
      'id,sku,label_en,label_fr,price_minor,compare_at_price_minor,attributes,status,inventory:mkt_inventory!inner(on_hand,reserved),product:mkt_products!inner(id,slug,name_en,name_fr,tax_category,status,seller:mkt_sellers!inner(id,slug,display_name,status),images:mkt_product_images(storage_path,sort_order))',
    ).in('id', variantIds).eq('status', 'active').eq('product.status', 'active').eq('product.seller.status', 'active');
    if (catalogueResult.error) throw catalogueResult.error;
    const catalogue = (catalogueResult.data ?? []).map((row: any) => {
      const product = row.product;
      const seller = product.seller;
      const inventory = Array.isArray(row.inventory) ? row.inventory[0] : row.inventory;
      const image = [...(product.images ?? [])].sort((a: any, b: any) => a.sort_order - b.sort_order)[0];
      return {
        variantId: row.id,
        productId: product.id,
        sellerId: seller.id,
        sellerSlug: seller.slug,
        sellerName: seller.display_name,
        productSlug: product.slug,
        productName: { en: product.name_en, fr: product.name_fr },
        variantName: { en: row.label_en, fr: row.label_fr },
        sku: row.sku ?? '',
        imageUrl: image?.storage_path ?? '',
        priceMinor: Number(row.price_minor),
        compareAtPriceMinor: row.compare_at_price_minor == null ? undefined : Number(row.compare_at_price_minor),
        onHand: Number(inventory.on_hand),
        reserved: Number(inventory.reserved),
        taxCategory: product.tax_category,
        active: row.status === 'active' && product.status === 'active' && seller.status === 'active',
      };
    });

    const taxResult = await admin.from('mkt_tax_rules').select(
      'id,code,category_code,rate_basis_points,inclusive,active,valid_from,valid_until,zone_id',
    ).eq('active', true).lte('valid_from', new Date().toISOString());
    if (taxResult.error) throw taxResult.error;
    const taxRules: TaxRule[] = (taxResult.data ?? []).filter((rule: any) =>
      (!rule.valid_until || new Date(rule.valid_until).getTime() > Date.now())
      && (!rule.zone_id || rule.zone_id === methodRow.zone_id),
    ).map((rule: any) => ({
      id: rule.id,
      countryCode: 'RW',
      categoryCode: rule.category_code,
      name: { en: rule.code, fr: rule.code },
      rateBps: rule.rate_basis_points,
      mode: rule.inclusive ? 'inclusive' : 'exclusive',
      isActive: rule.active,
    }));

    let discountCode: DiscountCode | null = null;
    if (typeof input.discountCode === 'string' && input.discountCode.trim()) {
      const discountResult = await admin.from('mkt_discounts').select(
        'code,kind,amount,currency,minimum_subtotal_minor,maximum_discount_minor,max_redemptions,redeemed_count,starts_at,ends_at,active',
      ).eq('code', input.discountCode.trim().toUpperCase()).eq('active', true).maybeSingle();
      if (discountResult.error) throw discountResult.error;
      const row = discountResult.data as any;
      if (row && (!row.starts_at || new Date(row.starts_at).getTime() <= Date.now())
        && (!row.ends_at || new Date(row.ends_at).getTime() > Date.now())
        && (row.max_redemptions == null || row.redeemed_count < row.max_redemptions)) {
        discountCode = {
          code: row.code,
          type: row.kind === 'percentage' ? 'percent' : 'fixed_minor',
          value: Number(row.amount),
          currency: row.currency ?? 'RWF',
          minSubtotalMinor: row.minimum_subtotal_minor == null ? undefined : Number(row.minimum_subtotal_minor),
          maxDiscountMinor: row.maximum_discount_minor == null ? undefined : Number(row.maximum_discount_minor),
          isActive: row.active,
          expiresAt: row.ends_at ?? undefined,
        };
      } else return fail(409, 'Discount code is unavailable.');
    }

    const quote = createSecureCheckoutQuote({
      lines: lines as Array<{ variantId: string; quantity: number }>,
      catalogue,
      deliveryMethod,
      taxRules,
      discountCode,
    });
    return attachGuestCookie(NextResponse.json({ quote, currency: 'RWF' }), access.owner);
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    const status = /unavailable|quantity/i.test(message) ? 409 : 503;
    return fail(status, status === 409 ? message : 'Verified pricing is not available.');
  }
}
