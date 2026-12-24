import { NextRequest, NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabaseAdmin } from '../../../../lib/supabaseAdmin.js';
import { attachGuestCookie, getCommerceAccess } from '../../../../marketplace/services/commerceAccess.server';

const admin = supabaseAdmin as unknown as SupabaseClient;

export async function GET(request: NextRequest) {
  const access = await getCommerceAccess(request);
  if (access.ok === false) return NextResponse.json({ error: access.message }, { status: access.status });
  try {
    let query = admin.from('mkt_orders').select('id,order_number,status,payment_status,currency,total_minor,created_at,delivery_snapshot')
      .order('created_at', { ascending: false }).limit(50);
    if (access.owner.userId) query = query.eq('user_id', access.owner.userId);
    else query = query.eq('guest_order_token_hash', access.owner.guestTokenHash);
    const result = await query;
    if (result.error) throw result.error;
    return attachGuestCookie(NextResponse.json({ orders: result.data ?? [] }), access.owner);
  } catch {
    return NextResponse.json({ error: 'Order history is unavailable.' }, { status: 503 });
  }
}
