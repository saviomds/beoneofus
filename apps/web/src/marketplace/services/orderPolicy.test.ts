import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidIdempotencyKey, mayRequestCancellation, mayRequestReturn } from './orderPolicy';
import { createOrderAtomically, getOrderCreationGateStatus } from './orderCreation.server';

test('cancellation is unavailable while payment status is uncertain or successful', () => {
  assert.equal(mayRequestCancellation({ status: 'pending_payment', paymentStatus: 'pending' }), false);
  assert.equal(mayRequestCancellation({ status: 'pending_payment', paymentStatus: 'succeeded' }), false);
  assert.equal(mayRequestCancellation({ status: 'pending_payment', paymentStatus: 'failed' }), true);
});

test('returns remain disabled until an approved window is configured', () => {
  const order = { status: 'delivered' as const, paymentStatus: 'succeeded' as const };
  assert.equal(mayRequestReturn({ order, deliveredAt: '2026-12-01T00:00:00Z', approvedWindowDays: null, now: new Date('2026-12-05T00:00:00Z') }), false);
  assert.equal(mayRequestReturn({ order, deliveredAt: '2026-12-01T00:00:00Z', approvedWindowDays: 14, now: new Date('2026-12-05T00:00:00Z') }), true);
  assert.equal(mayRequestReturn({ order, deliveredAt: '2026-11-01T00:00:00Z', approvedWindowDays: 14, now: new Date('2026-12-05T00:00:00Z') }), false);
});

test('idempotency keys have bounded, URL-safe syntax', () => {
  assert.equal(isValidIdempotencyKey('01ARZ3NDEKTSV4RRFFQ69G5FAV'), true);
  assert.equal(isValidIdempotencyKey('short'), false);
  assert.equal(isValidIdempotencyKey('x'.repeat(129)), false);
});

test('order creation fails closed without the dedicated default-off gate', async () => {
  const previous = process.env.MARKETPLACE_ORDER_CREATION_ENABLED;
  delete process.env.MARKETPLACE_ORDER_CREATION_ENABLED;
  let invoked = false;
  const admin = { rpc: async () => { invoked = true; return { data: 'order-id', error: null }; } } as never;
  const result = await createOrderAtomically(admin, {} as never, '01ARZ3NDEKTSV4RRFFQ69G5FAV');
  if (previous !== undefined) process.env.MARKETPLACE_ORDER_CREATION_ENABLED = previous;
  assert.equal(result.ok, false);
  assert.equal(invoked, false);
});

test('checkout route gates fail closed until schema, order creation, and data processing are all approved', () => {
  assert.equal(getOrderCreationGateStatus({ NODE_ENV: 'production', MARKETPLACE_CHECKOUT_TEST_MODE: 'true', MARKETPLACE_SCHEMA_READY: 'true', MARKETPLACE_ORDER_CREATION_ENABLED: 'true', MARKETPLACE_DATA_PROCESSING_APPROVED: 'true' }), 'production_forbidden');
  const testMode = { NODE_ENV: 'test', MARKETPLACE_CHECKOUT_TEST_MODE: 'true', NEXT_PUBLIC_MARKETPLACE_CHECKOUT_TEST_MODE: 'true' };
  assert.equal(getOrderCreationGateStatus({ NODE_ENV: 'test' }), 'test_mode_disabled');
  assert.equal(getOrderCreationGateStatus(testMode), 'schema_not_ready');
  assert.equal(getOrderCreationGateStatus({ ...testMode, MARKETPLACE_SCHEMA_READY: 'true' }), 'order_creation_disabled');
  assert.equal(getOrderCreationGateStatus({ ...testMode, MARKETPLACE_SCHEMA_READY: 'true', MARKETPLACE_ORDER_CREATION_ENABLED: 'true' }), 'data_processing_not_approved');
  assert.equal(getOrderCreationGateStatus({ ...testMode, MARKETPLACE_SCHEMA_READY: 'true', MARKETPLACE_ORDER_CREATION_ENABLED: 'true', MARKETPLACE_DATA_PROCESSING_APPROVED: 'true' }), 'open');
});
