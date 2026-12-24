import { NextRequest, NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabaseAdmin } from '../../../../../lib/supabaseAdmin.js';
import { attachGuestCookie, getCommerceAccess } from '../../../../../marketplace/services/commerceAccess.server';

const admin = supabaseAdmin as unknown as SupabaseClient;

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await getCommerceAccess(request);
  if (access.ok === false) return NextResponse.json({ error: access.message }, { status: access.status });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
  try {
    let query = admin.from('mkt_orders').select('id,order_number,status,payment_status,currency,subtotal_minor,discount_minor,tax_minor,delivery_minor,total_minor,created_at,updated_at,delivery_snapshot,pricing_snapshot,shipping_address_snapshot,mkt_order_items(id,product_name_snapshot,variant_snapshot,sku_snapshot,quantity,unit_price_minor,line_total_minor,tax_minor),mkt_order_events(event_type,details,created_at),mkt_shipments(status,carrier,tracking_reference,shipped_at,delivered_at)')
      .eq('id', id);
    if (access.owner.userId) query = query.eq('user_id', access.owner.userId);
    else query = query.eq('guest_order_token_hash', access.owner.guestTokenHash);
    const result = await query.maybeSingle();
    if (result.error) throw result.error;
    if (!result.data) return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
    return attachGuestCookie(NextResponse.json({ order: result.data }), access.owner);
  } catch {
    return NextResponse.json({ error: 'Order detail is unavailable.' }, { status: 503 });
  }
}
