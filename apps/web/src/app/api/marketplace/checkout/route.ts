import { NextRequest, NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabaseAdmin } from '../../../../lib/supabaseAdmin.js';
import { attachGuestCookie, getCommerceAccess, isSameOriginMutation } from '../../../../marketplace/services/commerceAccess.server';
import { isMarketplaceEnabledServer } from '../../../../marketplace/services/featureFlag.server';
import { calculateOrderLineTaxes, loadCheckoutSnapshot } from '../../../../marketplace/services/checkoutSnapshot.server';
import { createOrderAtomically, createOrderNumber, getOrderCreationGateStatus } from '../../../../marketplace/services/orderCreation.server';
import { isValidIdempotencyKey } from '../../../../marketplace/services/orderPolicy';

const admin = supabaseAdmin as unknown as SupabaseClient;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type AddressInput = {
  recipientName: string;
  phone: string;
  countryCode: 'RW';
  provinceOrState: string;
  districtOrCity: string;
  sectorOrStreet: string;
  addressLine2?: string;
  deliveryNotes?: string;
};

function fail(status: number, code: string, message: string, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ error: message, code, ...extra }, { status });
}

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.trim().replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ');
  return cleaned && cleaned.length <= max ? cleaned : null;
}

function validateAddress(value: unknown): AddressInput | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const recipientName = cleanText(raw.recipientName, 120);
  const phone = cleanText(raw.phone, 32);
  const provinceOrState = cleanText(raw.provinceOrState, 80);
  const districtOrCity = cleanText(raw.districtOrCity, 80);
  const sectorOrStreet = cleanText(raw.sectorOrStreet, 180);
  const addressLine2 = raw.addressLine2 == null || raw.addressLine2 === '' ? undefined : cleanText(raw.addressLine2, 120);
  const deliveryNotes = raw.deliveryNotes == null || raw.deliveryNotes === '' ? undefined : cleanText(raw.deliveryNotes, 300);
  const digits = phone?.replace(/\D/g, '') ?? '';
  if (!recipientName || !phone || digits.length < 9 || digits.length > 15 || !provinceOrState || !districtOrCity || !sectorOrStreet
    || (raw.addressLine2 != null && raw.addressLine2 !== '' && !addressLine2)
    || (raw.deliveryNotes != null && raw.deliveryNotes !== '' && !deliveryNotes)
    || raw.countryCode !== 'RW') return null;
  return { recipientName, phone, countryCode: 'RW', provinceOrState, districtOrCity, sectorOrStreet, addressLine2, deliveryNotes };
}

async function validateCartOwner(owner: { userId: string | null; guestTokenHash: string | null }, lines: Array<{ variantId: string; quantity: number }>) {
  let cartQuery = admin.from('mkt_carts').select('id,expires_at,currency');
  cartQuery = owner.userId ? cartQuery.eq('user_id', owner.userId) : cartQuery.eq('guest_token_hash', owner.guestTokenHash);
  const cart = await cartQuery.maybeSingle();
  if (cart.error) throw cart.error;
  if (!cart.data || (cart.data.expires_at && Date.parse(cart.data.expires_at) <= Date.now())) return false;
  const itemResult = await admin.from('mkt_cart_items').select('variant_id,quantity,observed_price_minor').eq('cart_id', cart.data.id);
  if (itemResult.error) throw itemResult.error;
  const owned = new Map((itemResult.data ?? []).map((line: any) => [line.variant_id, Number(line.quantity)]));
  if (owned.size !== lines.length) return false;
  return lines.every(line => owned.get(line.variantId) === line.quantity);
}

export async function POST(request: NextRequest) {
  if (!isSameOriginMutation(request)) return fail(403, 'ORIGIN_REJECTED', 'Request origin is not allowed.');

  // Check every processing gate before parsing the request body or its PII.
  if (!(await isMarketplaceEnabledServer())) return fail(404, 'MARKETPLACE_DISABLED', 'Marketplace is unavailable.');
  const gate = getOrderCreationGateStatus();
  if (gate === 'production_forbidden') return fail(503, 'PRODUCTION_CHECKOUT_FORBIDDEN', 'Marketplace checkout is disabled in production.');
  if (gate === 'test_mode_disabled') return fail(503, 'CHECKOUT_TEST_MODE_DISABLED', 'Isolated checkout test mode is not enabled.');
  if (gate === 'schema_not_ready') return fail(503, 'SCHEMA_NOT_READY', 'Marketplace services are not ready.');
  if (gate === 'order_creation_disabled') return fail(503, 'ORDER_CREATION_DISABLED', 'Order creation is disabled.');
  if (gate === 'data_processing_not_approved') return fail(503, 'DATA_PROCESSING_NOT_APPROVED', 'Marketplace data processing is not enabled.');

  const access = await getCommerceAccess(request);
  if (access.ok === false) return fail(access.status, 'ACCESS_DENIED', access.message);
  const idempotencyKey = request.headers.get('idempotency-key');
  if (!isValidIdempotencyKey(idempotencyKey)) return attachGuestCookie(fail(400, 'IDEMPOTENCY_KEY_REQUIRED', 'A valid Idempotency-Key header is required.'), access.owner);

  let payload: unknown;
  try { payload = await request.json(); } catch { return attachGuestCookie(fail(400, 'INVALID_BODY', 'Invalid request body.'), access.owner); }
  if (!payload || typeof payload !== 'object') return attachGuestCookie(fail(400, 'INVALID_BODY', 'Checkout information is required.'), access.owner);
  const body = payload as Record<string, unknown>;
  if (!Array.isArray(body.lines) || body.lines.length < 1 || body.lines.length > 100) {
    return attachGuestCookie(fail(400, 'INVALID_CART', 'Your cart is empty or contains too many items.'), access.owner);
  }
  const lines = body.lines.map((raw): { variantId: string; quantity: number } | null => {
    if (!raw || typeof raw !== 'object') return null;
    const line = raw as Record<string, unknown>;
    return typeof line.variantId === 'string' && UUID.test(line.variantId) && Number.isInteger(line.quantity)
      && Number(line.quantity) >= 1 && Number(line.quantity) <= 25
      ? { variantId: line.variantId, quantity: Number(line.quantity) } : null;
  });
  if (lines.some(line => line === null)) return attachGuestCookie(fail(400, 'INVALID_CART', 'Cart contains an invalid product option or quantity.'), access.owner);
  const validLines = lines as Array<{ variantId: string; quantity: number }>;
  if (new Set(validLines.map(line => line.variantId)).size !== validLines.length) {
    return attachGuestCookie(fail(400, 'DUPLICATE_CART_LINE', 'Each product option must appear only once.'), access.owner);
  }
  const address = validateAddress(body.shippingAddress);
  if (!address) return attachGuestCookie(fail(400, 'INVALID_ADDRESS', 'Enter a valid Rwanda delivery address.'), access.owner);
  if (typeof body.deliveryMethodId !== 'string' || !UUID.test(body.deliveryMethodId)) {
    return attachGuestCookie(fail(400, 'INVALID_DELIVERY_METHOD', 'Choose a valid delivery option.'), access.owner);
  }
  const discountCode = body.discountCode == null || body.discountCode === '' ? undefined : cleanText(body.discountCode, 64);
  if (body.discountCode != null && body.discountCode !== '' && !discountCode) {
    return attachGuestCookie(fail(400, 'INVALID_DISCOUNT', 'Discount code is invalid.'), access.owner);
  }

  let email: string | null = null;
  if (access.owner.userId) {
    const bearer = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!bearer) return attachGuestCookie(fail(401, 'AUTH_REQUIRED', 'Sign in again to continue.'), access.owner);
    const verified = await admin.auth.getUser(bearer);
    if (verified.error || verified.data.user?.id !== access.owner.userId) return fail(401, 'AUTH_REQUIRED', 'Sign in again to continue.');
    email = verified.data.user.email?.trim().toLowerCase() ?? null;
  } else {
    const candidate = cleanText(body.email, 254);
    email = candidate && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidate) ? candidate.toLowerCase() : null;
  }
  if (!email) return attachGuestCookie(fail(400, 'INVALID_EMAIL', 'Enter a valid contact email.'), access.owner);

  try {
    const cartOwned = await validateCartOwner(access.owner, validLines);
    if (!cartOwned) return attachGuestCookie(fail(409, 'CART_CHANGED', 'Your cart changed or expired. Review it and try again.'), access.owner);
    const snapshot = await loadCheckoutSnapshot(admin, {
      lines: validLines, deliveryMethodId: body.deliveryMethodId, address, discountCode,
    });

    const observed = await admin.from('mkt_carts').select('id').match(access.owner.userId
      ? { user_id: access.owner.userId } : { guest_token_hash: access.owner.guestTokenHash }).maybeSingle();
    if (observed.error || !observed.data) throw observed.error ?? new Error('Cart unavailable.');
    const cartRows = await admin.from('mkt_cart_items').select('variant_id,observed_price_minor').eq('cart_id', observed.data.id);
    if (cartRows.error) throw cartRows.error;
    const observedPrices = new Map((cartRows.data ?? []).map((row: any) => [row.variant_id, Number(row.observed_price_minor)]));
    const changed = snapshot.quote.items.some(item => observedPrices.get(item.variantId) !== item.unitPrice.amountMinor);
    if (changed) return attachGuestCookie(fail(409, 'PRICE_CHANGED', 'A product price changed. Review the current server quote before placing the order.', { quote: snapshot.quote }), access.owner);

    const lineTaxesMinor = calculateOrderLineTaxes(snapshot.quote, snapshot.taxRules);
    const taxInclusive = snapshot.quote.pricing.taxMode === 'inclusive';
    const draft = {
      orderNumber: createOrderNumber(), customerEmail: email, userId: access.owner.userId,
      guestTokenHash: access.owner.guestTokenHash, shippingAddress: address, billingAddress: null,
      deliveryMethodId: snapshot.deliveryMethod.id, deliveryZoneId: snapshot.methodRow.zone_id,
      deliverySnapshot: {
        zoneCode: snapshot.methodRow.zone.code,
        methodCode: snapshot.methodRow.code,
        name: { en: snapshot.methodRow.name_en, fr: snapshot.methodRow.name_fr },
        estimateDaysMin: snapshot.methodRow.estimated_days_min,
        estimateDaysMax: snapshot.methodRow.estimated_days_max,
      },
      discountId: snapshot.discountRow?.id ?? null, items: snapshot.quote.items,
      pricing: snapshot.quote.pricing, taxInclusive, lineTaxesMinor,
    };
    const created = await createOrderAtomically(admin, draft, idempotencyKey);
    if (created.ok === false) return attachGuestCookie(fail(created.status, 'ORDER_NOT_CREATED', created.message), access.owner);
    return attachGuestCookie(NextResponse.json({ orderId: created.orderId, status: 'pending_payment', paymentStatus: 'pending' }, { status: 200 }), access.owner);
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    const conflict = /unavailable|quantity|stock|price|delivery|discount|tax|changed|option/i.test(message);
    return attachGuestCookie(fail(conflict ? 409 : 503, conflict ? 'CHECKOUT_REVIEW_REQUIRED' : 'CHECKOUT_UNAVAILABLE', conflict
      ? 'Your cart, stock, delivery or pricing changed. Review the latest details and try again.'
      : 'Verified checkout services are temporarily unavailable.'), access.owner);
  }
}
