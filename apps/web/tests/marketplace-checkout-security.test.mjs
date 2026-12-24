import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const route = readFileSync(fileURLToPath(new URL('../src/app/api/marketplace/checkout/route.ts', import.meta.url)), 'utf8');
const deliveryRoute = readFileSync(fileURLToPath(new URL('../src/app/api/marketplace/delivery-options/route.ts', import.meta.url)), 'utf8');
const adapter = readFileSync(fileURLToPath(new URL('../src/marketplace/services/orderCreation.server.ts', import.meta.url)), 'utf8');
const access = readFileSync(fileURLToPath(new URL('../src/marketplace/services/commerceAccess.server.ts', import.meta.url)), 'utf8');

test('checkout gates run before identity lookup and request body parsing', () => {
  const flag = route.indexOf('isMarketplaceEnabledServer()');
  const schema = route.indexOf("gate === 'schema_not_ready'");
  const orderGate = route.indexOf("gate === 'order_creation_disabled'");
  const dataGate = route.indexOf("gate === 'data_processing_not_approved'");
  const identity = route.indexOf('getCommerceAccess(request)');
  const body = route.indexOf('request.json()');
  assert.ok(flag >= 0 && flag < identity && identity < body);
  assert.ok(schema < identity && orderGate < identity && dataGate < identity);
  assert.match(adapter, /env\.NODE_ENV === 'production'/);
  assert.match(adapter, /MARKETPLACE_CHECKOUT_TEST_MODE/);
  assert.ok(deliveryRoute.indexOf("process.env.NODE_ENV === 'production'") < deliveryRoute.indexOf('request.nextUrl.searchParams'));
  assert.match(deliveryRoute, /MARKETPLACE_CHECKOUT_TEST_MODE !== 'true'/);
});

test('checkout payload accepts only variant identity and quantity, never client prices or owner IDs', () => {
  assert.match(route, /line\.variantId/);
  assert.match(route, /line\.quantity/);
  assert.doesNotMatch(route, /line\.unitPrice|line\.priceMinor|body\.userId|body\.guestTokenHash/);
  assert.match(route, /createOrderAtomically\(admin, draft, idempotencyKey\)/);
});

test('owner is derived from verified bearer identity or the HttpOnly guest cookie hash', () => {
  assert.match(access, /admin\.auth\.getUser\(bearer\)/);
  assert.match(access, /request\.cookies\.get\('mkt_guest'\)/);
  assert.match(route, /\.eq\('user_id', owner\.userId\)/);
  assert.match(route, /\.eq\('guest_token_hash', owner\.guestTokenHash\)/);
});
