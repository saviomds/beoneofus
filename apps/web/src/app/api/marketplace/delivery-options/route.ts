import { NextRequest, NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabaseAdmin } from '../../../../lib/supabaseAdmin.js';
import { attachGuestCookie, getCommerceAccess } from '../../../../marketplace/services/commerceAccess.server';

const admin = supabaseAdmin as unknown as SupabaseClient;

export async function GET(request: NextRequest) {
  if (process.env.NODE_ENV === 'production' || process.env.MARKETPLACE_CHECKOUT_TEST_MODE !== 'true') {
    return NextResponse.json({ methods: [], error: 'Checkout test mode is disabled.' }, { status: 503 });
  }
  const access = await getCommerceAccess(request);
  if (access.ok === false) return NextResponse.json({ error: access.message }, { status: access.status });
  const district = request.nextUrl.searchParams.get('district')?.trim().slice(0, 80) ?? '';
  const province = request.nextUrl.searchParams.get('province')?.trim().slice(0, 80) ?? '';
  if (!district || !province) return attachGuestCookie(NextResponse.json({ methods: [] }), access.owner);
  try {
    const result = await admin.from('mkt_delivery_methods').select(
      'id,code,name_en,name_fr,price_minor,free_over_minor,estimated_days_min,estimated_days_max,zone:mkt_delivery_zones!inner(code,name_en,name_fr,active,regions)',
    ).eq('active', true).eq('zone.active', true).eq('currency', 'RWF');
    if (result.error) throw result.error;
    const wanted = new Set([district, province].map(value => value.toLocaleLowerCase('en')));
    const methods = (result.data ?? []).filter((row: any) =>
      (row.zone.regions as string[]).some(region => wanted.has(region.trim().toLocaleLowerCase('en'))),
    ).map((row: any) => ({
      id: row.id, code: row.code, name: { en: row.name_en, fr: row.name_fr },
      zoneCode: row.zone.code, zoneName: { en: row.zone.name_en, fr: row.zone.name_fr },
      feeMinor: Number(row.price_minor), freeOverMinor: row.free_over_minor == null ? null : Number(row.free_over_minor),
      minDays: row.estimated_days_min, maxDays: row.estimated_days_max,
    }));
    return attachGuestCookie(NextResponse.json({ methods }), access.owner);
  } catch {
    return attachGuestCookie(NextResponse.json({ error: 'Delivery options are unavailable.' }, { status: 503 }), access.owner);
  }
}
