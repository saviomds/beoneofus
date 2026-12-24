import { createHmac, randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { CartItem, CheckoutPricingBreakdown } from '../types';
import { getReservationExpiresAt } from './checkout.server';
import { isValidIdempotencyKey } from './orderPolicy';

export interface CanonicalOrderDraft {
  orderNumber: string;
  customerEmail: string;
  userId: string | null;
  guestTokenHash: string | null;
  shippingAddress: Record<string, string>;
  billingAddress: Record<string, string> | null;
  deliveryMethodId: string;
  deliveryZoneId: string;
  deliverySnapshot: Record<string, unknown>;
  discountId: string | null;
  items: CartItem[];
  pricing: CheckoutPricingBreakdown;
  /** Only set after active database rules have been fetched and validated. */
  taxInclusive: boolean;
  lineTaxesMinor: number[];
}

export type OrderCreationResult = { ok: true; orderId: string } | { ok: false; status: number; message: string };

export type OrderCreationGate = 'open' | 'production_forbidden' | 'test_mode_disabled' | 'schema_not_ready' | 'order_creation_disabled' | 'data_processing_not_approved';

export function getOrderCreationGateStatus(env: Record<string, string | undefined> = process.env): OrderCreationGate {
  if (env.NODE_ENV === 'production') return 'production_forbidden';
  if (env.MARKETPLACE_CHECKOUT_TEST_MODE !== 'true' || env.NEXT_PUBLIC_MARKETPLACE_CHECKOUT_TEST_MODE !== 'true') return 'test_mode_disabled';
  if (env.MARKETPLACE_SCHEMA_READY !== 'true') return 'schema_not_ready';
  if (env.MARKETPLACE_ORDER_CREATION_ENABLED !== 'true') return 'order_creation_disabled';
  if (env.MARKETPLACE_DATA_PROCESSING_APPROVED !== 'true') return 'data_processing_not_approved';
  return 'open';
}

/** Calls the service-role-only atomic order + stock reservation RPC. No browser route invokes this directly. */
export async function createOrderAtomically(
  admin: SupabaseClient,
  draft: CanonicalOrderDraft,
  idempotencyKey: string,
): Promise<OrderCreationResult> {
  const gate = getOrderCreationGateStatus();
  if (gate !== 'open') return { ok: false, status: 503, message: 'Marketplace order creation is not enabled for this environment.' };
  if (!isValidIdempotencyKey(idempotencyKey) || !draft.items.length || draft.items.length !== draft.lineTaxesMinor.length
    || Number(Boolean(draft.userId)) + Number(Boolean(draft.guestTokenHash)) !== 1) {
    return { ok: false, status: 400, message: 'Invalid order request.' };
  }
  const pepper = process.env.MARKETPLACE_GUEST_TOKEN_PEPPER;
  if (!pepper || pepper.length < 32) return { ok: false, status: 503, message: 'Marketplace order services are not configured.' };
  // The Phase 4A RPC binds guest orders to the exact hashed guest cookie;
  // registered owners use a keyed hash so their UUID is not exposed in keys.
  const ownerHash = draft.userId
    ? createHmac('sha256', pepper).update(`user:${draft.userId}`).digest('hex')
    : draft.guestTokenHash!;
  const requestSnapshot = {
    ownerHash,
    customerEmail: draft.customerEmail.trim().toLowerCase(),
    shippingAddress: draft.shippingAddress,
    deliveryMethodId: draft.deliveryMethodId,
    items: draft.items.map(item => [item.variantId, item.quantity, item.unitPrice.amountMinor]),
    pricing: draft.pricing,
  };
  const requestHash = createHmac('sha256', pepper).update(JSON.stringify(requestSnapshot)).digest('hex');
  const lines = draft.items.map((item, index) => ({
    product_id: item.productId,
    variant_id: item.variantId,
    seller_name_snapshot: item.sellerName,
    product_name_snapshot: item.name.en,
    variant_snapshot: { label: item.variantLabel ?? {}, sku: item.sku },
    sku_snapshot: item.sku,
    quantity: item.quantity,
    unit_price_minor: item.unitPrice.amountMinor,
    line_total_minor: item.unitPrice.amountMinor * item.quantity,
    tax_minor: draft.lineTaxesMinor[index],
  }));
  const pOrder = {
    order_number: draft.orderNumber,
    user_id: draft.userId,
    guest_email: draft.userId ? null : draft.customerEmail.trim().toLowerCase(),
    guest_order_token_hash: draft.guestTokenHash,
    subtotal_minor: draft.pricing.subtotal.amountMinor,
    discount_minor: draft.pricing.discount.amountMinor,
    tax_minor: draft.pricing.taxTotal.amountMinor,
    delivery_minor: draft.pricing.deliveryTotal.amountMinor,
    total_minor: draft.pricing.grandTotal.amountMinor,
    tax_inclusive: draft.taxInclusive,
    discount_id: draft.discountId,
    delivery_method_id: draft.deliveryMethodId,
    delivery_zone_id: draft.deliveryZoneId,
    shipping_address_snapshot: draft.shippingAddress,
    billing_address_snapshot: draft.billingAddress,
    delivery_snapshot: draft.deliverySnapshot,
    pricing_snapshot: draft.pricing as unknown as Record<string, unknown>,
  };
  const { data, error } = await admin.rpc('mkt_create_order', {
    p_order: pOrder,
    p_lines: lines,
    p_owner_user_id: draft.userId,
    p_owner_hash: ownerHash,
    p_idempotency_key: idempotencyKey,
    p_request_hash: requestHash,
    p_reservation_expires_at: getReservationExpiresAt(),
  });
  if (error || typeof data !== 'string') return { ok: false, status: 409, message: 'Order could not be validated or reserved. Refresh your cart and try again.' };
  return { ok: true, orderId: data };
}

export function createOrderNumber(now = new Date()): string {
  const date = now.toISOString().slice(0, 10).replaceAll('-', '');
  return `BOU-${date}-${randomUUID().slice(0, 8).toUpperCase()}`;
}
