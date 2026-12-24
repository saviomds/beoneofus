import { NextRequest, NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabaseAdmin } from '../../../../lib/supabaseAdmin.js';
import { attachGuestCookie, getCommerceAccess, isSameOriginMutation, type MarketplaceOwner } from '../../../../marketplace/services/commerceAccess.server';
import { groupCartItemsBySeller } from '../../../../marketplace/services/pricing';
import type { Cart, CartItem } from '../../../../marketplace/types';

const MAX_CART_LINES = 100;
const MAX_QUANTITY = 25;
const admin = supabaseAdmin as unknown as SupabaseClient;

function ownerFilter(owner: MarketplaceOwner) {
  return owner.userId
    ? { column: 'user_id', value: owner.userId }
    : { column: 'guest_token_hash', value: owner.guestTokenHash };
}

async function ensureCart(owner: MarketplaceOwner) {
  const filter = ownerFilter(owner);
  const found = await admin.from('mkt_carts').select('id,currency,updated_at,expires_at')
    .eq(filter.column, filter.value).maybeSingle();
  if (found.error) throw found.error;
  if (found.data && (!found.data.expires_at || new Date(found.data.expires_at).getTime() > Date.now())) return found.data;
  const created = await admin.rpc('mkt_save_cart', {
    p_user_id: owner.userId,
    p_guest_hash: owner.guestTokenHash,
    p_lines: [],
  });
  if (created.error) throw created.error;
  const cart = await admin.from('mkt_carts').select('id,currency,updated_at,expires_at')
    .eq('id', created.data).single();
  if (cart.error) throw cart.error;
  return cart.data;
}

async function loadCart(owner: MarketplaceOwner): Promise<Cart> {
  const row = await ensureCart(owner);
  const result = await admin.from('mkt_cart_items').select(
    'id,variant_id,quantity,observed_price_minor,variant:mkt_product_variants!inner(id,sku,label_en,label_fr,price_minor,compare_at_price_minor,status,attributes,inventory:mkt_inventory(on_hand,reserved),product:mkt_products!inner(id,slug,name_en,name_fr,tax_category,status,seller:mkt_sellers!inner(id,slug,display_name,status),images:mkt_product_images(storage_path,alt_en,alt_fr,sort_order)))',
  ).eq('cart_id', row.id);
  if (result.error) throw result.error;

  const items: CartItem[] = (result.data ?? []).flatMap((entry: any) => {
    const variant = entry.variant;
    const product = variant?.product;
    const seller = product?.seller;
    if (!product || !seller) return [];
    const inventory = Array.isArray(variant.inventory) ? variant.inventory[0] : variant.inventory;
    const available = Math.max(0, Number(inventory?.on_hand ?? 0) - Number(inventory?.reserved ?? 0));
    const firstImage = [...(product.images ?? [])].sort((a: any, b: any) => a.sort_order - b.sort_order)[0];
    const unitPrice = { amountMinor: Number(variant.price_minor), currency: 'RWF' as const };
    const observedPriceMinor = Number(entry.observed_price_minor);
    const priceChanged = observedPriceMinor !== unitPrice.amountMinor;
    return [{
      id: entry.id,
      productId: product.id,
      variantId: variant.id,
      sellerId: seller.id,
      sellerSlug: seller.slug,
      sellerName: seller.display_name,
      slug: product.slug,
      name: { en: product.name_en, fr: product.name_fr },
      variantLabel: { en: variant.label_en, fr: variant.label_fr },
      sku: variant.sku ?? '',
      imageUrl: firstImage?.storage_path ?? '',
      unitPrice,
      priceChanged,
      previousUnitPrice: priceChanged ? { amountMinor: observedPriceMinor, currency: 'RWF' as const } : undefined,
      compareAtPrice: variant.compare_at_price_minor == null
        ? undefined
        : { amountMinor: Number(variant.compare_at_price_minor), currency: 'RWF' as const },
      quantity: entry.quantity,
      maxStock: available,
      taxCategory: product.tax_category,
      stockWarning: variant.status !== 'active' || product.status !== 'active' || seller.status !== 'active' ? 'unavailable' : available < 1 ? 'out_of_stock' : entry.quantity > available ? 'quantity_exceeds_stock' : undefined,
    }];
  });

  return {
    id: row.id,
    customerType: owner.userId ? 'registered' : 'guest',
    userId: owner.userId ?? undefined,
    guestSessionId: owner.userId ? undefined : 'guest-session',
    currency: 'RWF',
    items,
    sellerGroups: groupCartItemsBySeller(items, 'RWF'),
    updatedAt: row.updated_at ?? new Date().toISOString(),
  };
}

function accessFailure(status: number, message: string) {
  return NextResponse.json({ error: message }, { status });
}

export async function GET(request: NextRequest) {
  const access = await getCommerceAccess(request);
  if (access.ok === false) return accessFailure(access.status, access.message);
  try {
    return attachGuestCookie(NextResponse.json({ cart: await loadCart(access.owner) }), access.owner);
  } catch {
    return accessFailure(503, 'Cart storage is unavailable.');
  }
}

export async function PUT(request: NextRequest) {
  if (!isSameOriginMutation(request)) return accessFailure(403, 'Request origin is not allowed.');
  const access = await getCommerceAccess(request);
  if (access.ok === false) return accessFailure(access.status, access.message);
  let payload: unknown;
  try { payload = await request.json(); } catch { return accessFailure(400, 'Invalid request body.'); }
  if (!payload || typeof payload !== 'object' || !Array.isArray((payload as { items?: unknown }).items)) {
    return accessFailure(400, 'Cart items are required.');
  }
  const input = (payload as { items: unknown[] }).items;
  if (input.length > MAX_CART_LINES || input.some((item) => {
    if (!item || typeof item !== 'object') return true;
    const line = item as { variantId?: unknown; quantity?: unknown };
    return typeof line.variantId !== 'string' || !/^[0-9a-f-]{36}$/i.test(line.variantId)
      || !Number.isInteger(line.quantity) || Number(line.quantity) < 1 || Number(line.quantity) > MAX_QUANTITY;
  })) return accessFailure(400, 'Cart contains an invalid item or quantity.');

  try {
    const lines = input.map((item) => {
      const line = item as { variantId: string; quantity: number };
      return { variant_id: line.variantId, quantity: line.quantity };
    });
    const saved = await admin.rpc('mkt_save_cart', {
      p_user_id: access.owner.userId,
      p_guest_hash: access.owner.guestTokenHash,
      p_lines: lines,
    });
    if (saved.error) return accessFailure(409, 'One or more catalogue options are unavailable.');
    return attachGuestCookie(NextResponse.json({ cart: await loadCart(access.owner) }), access.owner);
  } catch {
    return accessFailure(503, 'Cart storage is unavailable.');
  }
}
