import type { OrderStatus, PaymentStatus } from '../types/orders';

export interface OrderTransitionSnapshot {
  status: OrderStatus;
  paymentStatus: PaymentStatus;
}

/** Customer cancellation is intentionally conservative until a reviewed policy is configured. */
export function mayRequestCancellation(order: OrderTransitionSnapshot): boolean {
  return order.status === 'pending_payment'
    && ['failed', 'cancelled', 'expired'].includes(order.paymentStatus);
}

/** Returns stay disabled until the proposed commercial policy receives approval. */
export function mayRequestReturn(input: {
  order: OrderTransitionSnapshot;
  deliveredAt: string | null;
  now?: Date;
  approvedWindowDays: number | null;
}): boolean {
  if (input.order.status !== 'delivered' || input.order.paymentStatus !== 'succeeded'
    || !input.deliveredAt || !input.approvedWindowDays || input.approvedWindowDays < 1) return false;
  const delivered = Date.parse(input.deliveredAt);
  const now = (input.now ?? new Date()).getTime();
  return Number.isFinite(delivered) && now >= delivered
    && now <= delivered + input.approvedWindowDays * 24 * 60 * 60 * 1000;
}

export function isValidIdempotencyKey(key: unknown): key is string {
  return typeof key === 'string' && /^[A-Za-z0-9_-]{16,128}$/.test(key);
}
