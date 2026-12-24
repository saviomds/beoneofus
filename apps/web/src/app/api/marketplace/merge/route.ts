import { NextRequest, NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabaseAdmin } from '../../../../lib/supabaseAdmin.js';
import { getCommerceAccess, hashGuestToken, isSameOriginMutation } from '../../../../marketplace/services/commerceAccess.server';

const admin = supabaseAdmin as unknown as SupabaseClient;

export async function POST(request: NextRequest) {
  if (!isSameOriginMutation(request)) return NextResponse.json({ error: 'Request origin is not allowed.' }, { status: 403 });
  const access = await getCommerceAccess(request);
  if (access.ok === false) return NextResponse.json({ error: access.message }, { status: access.status });
  if (!access.owner.userId) return NextResponse.json({ error: 'Sign in to merge your saved items.' }, { status: 401 });

  // The guest token is an HttpOnly cookie; its hash is derived server-side.
  // A newly-created empty guest token has nothing to merge.
  const guestHash = hashGuestToken(request.cookies.get('mkt_guest')?.value);
  if (!guestHash) return NextResponse.json({ merged: true });
  const result = await admin.rpc('mkt_merge_guest_owner', {
    p_user_id: access.owner.userId,
    p_guest_hash: guestHash,
  });
  if (result.error) return NextResponse.json({ error: 'Saved items could not be merged.' }, { status: 503 });
  const response = NextResponse.json({ merged: true });
  response.cookies.set('mkt_guest', '', { path: '/api/marketplace', maxAge: 0, httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
  return response;
}
