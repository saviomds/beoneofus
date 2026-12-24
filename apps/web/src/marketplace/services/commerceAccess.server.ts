import type { NextRequest } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabaseAdmin } from '../../lib/supabaseAdmin.js';
import { isMarketplaceEnabledServer } from './featureFlag.server';
import { createGuestToken, hashGuestToken as hashGuestSessionToken } from './guestIdentity';

const admin = supabaseAdmin as unknown as SupabaseClient;

export type MarketplaceOwner =
  | { userId: string; guestTokenHash: null; newGuestToken?: never }
  | { userId: null; guestTokenHash: string; newGuestToken?: string };

export type CommerceAccess =
  | { ok: true; owner: MarketplaceOwner }
  | { ok: false; status: number; message: string };

/** Check all server-only gates before parsing or storing customer request data. */
export async function getCommerceAccess(request: NextRequest): Promise<CommerceAccess> {
  if (!(await isMarketplaceEnabledServer())) {
    return { ok: false, status: 404, message: 'Marketplace is unavailable.' };
  }
  if (process.env.MARKETPLACE_SCHEMA_READY !== 'true') {
    return { ok: false, status: 503, message: 'Marketplace services are not ready.' };
  }
  if (process.env.MARKETPLACE_DATA_PROCESSING_APPROVED !== 'true') {
    return { ok: false, status: 503, message: 'Marketplace data processing is not enabled.' };
  }

  const auth = request.headers.get('authorization') ?? '';
  const bearer = auth.match(/^Bearer\s+(.+)$/i)?.[1];
  if (bearer) {
    const { data, error } = await admin.auth.getUser(bearer);
    if (error || !data.user) return { ok: false, status: 401, message: 'Sign in again to continue.' };
    return { ok: true, owner: { userId: data.user.id, guestTokenHash: null } };
  }

  const secret = process.env.MARKETPLACE_GUEST_TOKEN_PEPPER;
  if (!secret || secret.length < 32) {
    return { ok: false, status: 503, message: 'Guest sessions are not configured.' };
  }
  const existing = request.cookies.get('mkt_guest')?.value;
  const token = existing && /^[A-Za-z0-9_-]{40,100}$/.test(existing)
    ? existing
    : createGuestToken();
  const guestTokenHashValue = hashGuestSessionToken(token, secret);
  if (!guestTokenHashValue) return { ok: false, status: 503, message: 'Guest sessions are not configured.' };
  return {
    ok: true,
    owner: { userId: null, guestTokenHash: guestTokenHashValue, ...(existing ? {} : { newGuestToken: token }) },
  };
}

export function attachGuestCookie(response: Response, owner: MarketplaceOwner): Response {
  if (owner.userId || !owner.newGuestToken) return response;
  const cookie = [
    `mkt_guest=${owner.newGuestToken}`,
    'Path=/api/marketplace',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=7776000',
    ...(process.env.NODE_ENV === 'production' ? ['Secure'] : []),
  ].join('; ');
  response.headers.append('Set-Cookie', cookie);
  return response;
}

export function hashGuestToken(token: string | undefined): string | null {
  return hashGuestSessionToken(token, process.env.MARKETPLACE_GUEST_TOKEN_PEPPER);
}

export function isSameOriginMutation(request: NextRequest): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}
