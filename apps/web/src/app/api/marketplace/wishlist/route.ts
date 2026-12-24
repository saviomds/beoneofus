import { NextRequest, NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabaseAdmin } from '../../../../lib/supabaseAdmin.js';
import { attachGuestCookie, getCommerceAccess, isSameOriginMutation, type MarketplaceOwner } from '../../../../marketplace/services/commerceAccess.server';

const admin = supabaseAdmin as unknown as SupabaseClient;

async function getWishlist(owner: MarketplaceOwner) {
  const filter = owner.userId
    ? { column: 'user_id', value: owner.userId }
    : { column: 'guest_token_hash', value: owner.guestTokenHash };
  const list = await admin.from('mkt_wishlists').select('id')
    .eq(filter.column, filter.value).maybeSingle();
  if (list.error) throw list.error;
  if (!list.data) return [];
  const items = await admin.from('mkt_wishlist_items')
    .select('id,product_id,variant_id,created_at').eq('wishlist_id', list.data.id)
    .order('created_at', { ascending: false });
  if (items.error) throw items.error;
  return (items.data ?? []).map((item) => ({
    id: item.id,
    userId: owner.userId ?? undefined,
    guestSessionId: owner.userId ? undefined : 'guest-session',
    productId: item.product_id,
    variantId: item.variant_id ?? undefined,
    addedAt: item.created_at,
  }));
}

function fail(status: number, message: string) {
  return NextResponse.json({ error: message }, { status });
}

export async function GET(request: NextRequest) {
  const access = await getCommerceAccess(request);
  if (access.ok === false) return fail(access.status, access.message);
  try {
    return attachGuestCookie(NextResponse.json({ items: await getWishlist(access.owner) }), access.owner);
  } catch {
    return fail(503, 'Wishlist storage is unavailable.');
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOriginMutation(request)) return fail(403, 'Request origin is not allowed.');
  const access = await getCommerceAccess(request);
  if (access.ok === false) return fail(access.status, access.message);
  let body: unknown;
  try { body = await request.json(); } catch { return fail(400, 'Invalid request body.'); }
  if (!body || typeof body !== 'object') return fail(400, 'Wishlist action is required.');
  const input = body as { action?: unknown; productId?: unknown; variantId?: unknown };
  if (!['add', 'remove'].includes(String(input.action)) || typeof input.productId !== 'string'
    || !/^[0-9a-f-]{36}$/i.test(input.productId)
    || (input.variantId !== undefined && (typeof input.variantId !== 'string' || !/^[0-9a-f-]{36}$/i.test(input.variantId)))) {
    return fail(400, 'Invalid wishlist item.');
  }
  try {
    const result = await admin.rpc('mkt_set_wishlist_item', {
      p_user_id: access.owner.userId,
      p_guest_hash: access.owner.guestTokenHash,
      p_product_id: input.productId,
      p_variant_id: input.variantId ?? null,
      p_present: input.action === 'add',
    });
    if (result.error) return fail(409, 'Product is not available in the current catalogue.');
    return attachGuestCookie(NextResponse.json({ items: await getWishlist(access.owner) }), access.owner);
  } catch {
    return fail(503, 'Wishlist storage is unavailable.');
  }
}
