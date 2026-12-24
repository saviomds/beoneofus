import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addMoney,
  createMoney,
  formatMoney,
  multiplyMoney,
} from '../src/marketplace/services/money';
import {
  computeCheckoutPricing,
  groupCartItemsBySeller,
} from '../src/marketplace/services/pricing';
import { evaluatePaystackCapabilities } from '../src/marketplace/adapters/paystackCapabilities';
import { ConfigurableDeliveryAdapter } from '../src/marketplace/adapters/deliveryAdapter';
import { ConfigurableTaxAdapter } from '../src/marketplace/adapters/taxAdapter';
import { DevMockMarketplaceAdapter } from '../src/marketplace/adapters/mockAdapter';
import { getDevMockDataset } from '../src/marketplace/mocks';
import { LAUNCH_CATEGORY_SLUGS } from '../src/marketplace/types';
import { parseSearchFilterParams } from '../src/marketplace/services/searchUtils';
import { isMarketplaceMockMode } from '../src/marketplace/services/featureFlag';
import { BrowserIntentAdapter } from '../src/marketplace/adapters/browserIntentAdapter';
import type { CartItem } from '../src/marketplace/types';
import { DEFAULT_DELIVERY_ZONES, DEFAULT_TAX_RULES, MARKETPLACE_CONFIG, CURRENCIES, SUPPORTED_COUNTRIES } from '../src/marketplace/config/marketplaceConfig';
import { createSecureCheckoutQuote, getReservationExpiresAt, mayReleaseExpiredReservation } from '../src/marketplace/services/checkout.server';
import { hashGuestToken, isValidOwner } from '../src/marketplace/services/guestIdentity';
import { getCatalogAdapter } from '../src/marketplace/adapters/registry';

test('money: enforces integer minor units and formats RWF with 0 decimals', () => {
  assert.throws(() => createMoney(12.5, 'RWF'), /integer/i);

  const a = createMoney(15000, 'RWF');
  const b = createMoney(5000, 'RWF');
  assert.deepEqual(addMoney(a, b), { amountMinor: 20000, currency: 'RWF' });
  assert.deepEqual(multiplyMoney(a, 3), { amountMinor: 45000, currency: 'RWF' });
  assert.throws(() => addMoney(a, createMoney(100, 'USD')), /Currency mismatch/);

  const formattedRwf = formatMoney(a, 'en');
  assert.match(formattedRwf, /15[,\s\u202f]?000/);
  assert.doesNotMatch(formattedRwf, /\.00/);
});

test('pricing: computes RWF checkout totals with inclusive VAT, discount, and free delivery threshold', async () => {
  const delivery = new ConfigurableDeliveryAdapter();
  const tax = new ConfigurableTaxAdapter();
  assert.equal(await delivery.getMethodById('rw_kigali_standard'), null);
  assert.deepEqual(await tax.getTaxRules('RW'), []);
  // Explicit unit fixtures exercise the calculator without activating the
  // unverified proposed rates in application configuration.
  const standardMethod = { ...DEFAULT_DELIVERY_ZONES[0].methods[0], isActive: true };
  const rwRules = DEFAULT_TAX_RULES.map((rule) => ({ ...rule, isActive: true }));

  assert.ok(standardMethod);
  assert.ok(rwRules.length > 0);

  const item1 = {
    id: 'ci-1',
    productId: 'prod-1',
    sellerId: 'beoneofus-official',
    sellerSlug: 'beoneofus-official',
    sellerName: 'BeOneOfUs Official Store',
    slug: 'kigali-tote',
    name: { en: 'Tote', fr: 'Cabas' },
    sku: 'SKU-1',
    imageUrl: '/logo.png',
    unitPrice: createMoney(50000, 'RWF'),
    quantity: 1,
    maxStock: 10,
    taxCategory: 'standard' as const,
  };

  // Below free shipping threshold (75,000 RWF) => 2,000 RWF delivery fee applies
  const underThreshold = computeCheckoutPricing({
    items: [item1],
    currency: 'RWF',
    deliveryMethod: standardMethod,
    taxRules: rwRules,
  });
  assert.equal(underThreshold.subtotal.amountMinor, 50000);
  assert.equal(underThreshold.deliveryTotal.amountMinor, 2000);
  assert.equal(underThreshold.grandTotal.amountMinor, 52000);
  // 18% inclusive VAT on 50,000 = round(50000 * 1800 / 11800) = 7627
  assert.equal(underThreshold.taxTotal.amountMinor, 7627);

  // Above threshold with 2 items (100,000 RWF) and 10% discount => 90,000 net => free delivery
  const overThreshold = computeCheckoutPricing({
    items: [{ ...item1, quantity: 2 }],
    currency: 'RWF',
    deliveryMethod: standardMethod,
    taxRules: rwRules,
    discountCode: {
      code: 'WELCOME10',
      type: 'percent',
      value: 10,
      isActive: true,
    },
  });
  assert.equal(overThreshold.subtotal.amountMinor, 100000);
  assert.equal(overThreshold.discount.amountMinor, 10000);
  assert.equal(overThreshold.deliveryTotal.amountMinor, 0);
  assert.equal(overThreshold.grandTotal.amountMinor, 90000);

  const rounding = computeCheckoutPricing({
    items: [
      { ...item1, id: 'round-a', unitPrice: createMoney(1, 'RWF') },
      { ...item1, id: 'round-b', unitPrice: createMoney(1, 'RWF') },
    ],
    currency: 'RWF',
    deliveryMethod: standardMethod,
    taxRules: [{ ...rwRules[0], rateBps: 10_000 }],
    discountCode: { code: 'ONE-RWF', type: 'fixed_minor', value: 1, isActive: true, currency: 'RWF' },
  });
  // Allocate the single RWF discount once, to the last line, so repeated
  // per-line rounding cannot allocate more than the discount itself.
  assert.equal(rounding.discount.amountMinor, 1);
  assert.equal(rounding.taxTotal.amountMinor, 1);

  const grouped = groupCartItemsBySeller([item1], 'RWF');
  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].subtotal.amountMinor, 50000);
});

test('Phase 4A: default market is RWF only and provisional tax/delivery values stay inactive', async () => {
  assert.equal(MARKETPLACE_CONFIG.stockReservationMinutes, 15);
  assert.equal(CURRENCIES.RWF.isActive, true);
  assert.equal(CURRENCIES.USD.isActive, false);
  assert.equal(CURRENCIES.KES.isActive, false);
  assert.equal(CURRENCIES.EUR.isActive, false);
  assert.deepEqual(SUPPORTED_COUNTRIES.filter((country) => country.isActive).map((country) => country.code), ['RW']);
  assert.ok(DEFAULT_DELIVERY_ZONES.every((zone) => !zone.isActive && zone.methods.every((method) => !method.isActive)));
  assert.ok(DEFAULT_TAX_RULES.every((rule) => !rule.isActive));
});

test('Phase 4A: server quote uses authoritative catalogue prices and validates stock', () => {
  const method = { ...DEFAULT_DELIVERY_ZONES[0].methods[0], isActive: true };
  const rules = DEFAULT_TAX_RULES.map((rule) => ({ ...rule, isActive: true }));
  const catalogue = [{
    variantId: 'variant-1', productId: 'product-1', sellerId: 'seller-1', sellerSlug: 'official',
    sellerName: 'BeOneOfUs Official Store', productSlug: 'product-1',
    productName: { en: 'Product', fr: 'Produit' }, variantName: { en: 'Blue', fr: 'Bleu' },
    sku: 'SKU-1', imageUrl: '', priceMinor: 12000, onHand: 5, reserved: 1,
    taxCategory: 'standard' as const, active: true,
  }];
  const malicious = [{ variantId: 'variant-1', quantity: 2, unitPrice: { amountMinor: 1, currency: 'RWF' } }];
  const quote = createSecureCheckoutQuote({
    lines: malicious as unknown as Array<{ variantId: string; quantity: number }>,
    catalogue,
    deliveryMethod: method,
    taxRules: rules,
    now: new Date('2026-12-14T00:00:00.000Z'),
  });
  assert.equal(quote.items[0].unitPrice.amountMinor, 12000);
  assert.equal(quote.pricing.subtotal.amountMinor, 24000);
  assert.equal(Date.parse(quote.quoteExpiresAt), Date.parse('2026-12-14T00:02:00.000Z'));
  assert.equal(Date.parse(getReservationExpiresAt(new Date('2026-12-14T00:00:00.000Z'))), Date.parse('2026-12-14T00:15:00.000Z'));
  assert.throws(() => createSecureCheckoutQuote({
    lines: [{ variantId: 'variant-1', quantity: 5 }], catalogue, deliveryMethod: method, taxRules: rules,
  }), /quantity.*available/i);
  assert.throws(() => createSecureCheckoutQuote({
    lines: [{ variantId: 'variant-1', quantity: 1 }], catalogue, deliveryMethod: method, taxRules: [],
  }), /tax configuration/i);
  assert.throws(() => createSecureCheckoutQuote({
    lines: [{ variantId: 'variant-1', quantity: 1 }],
    catalogue: [{ ...catalogue[0], taxCategory: 'exempt' }],
    deliveryMethod: method,
    taxRules: rules.filter((rule) => rule.categoryCode === 'standard'),
  }), /tax configuration.*exempt/i);
});

test('Phase 4A: guest session identity is hashed and has exactly one owner', () => {
  const token = 'a'.repeat(43);
  const hash = hashGuestToken(token, 'p'.repeat(48));
  assert.ok(hash);
  assert.equal(hash?.length, 64);
  assert.notEqual(hash, token);
  assert.notEqual(hash, hashGuestToken(token, 'q'.repeat(48)));
  assert.equal(hashGuestToken('short', 'p'.repeat(48)), null);
  assert.equal(hashGuestToken(token, 'short'), null);
  assert.equal(isValidOwner('user-id', null), true);
  assert.equal(isValidOwner(null, hash), true);
  assert.equal(isValidOwner(null, null), false);
  assert.equal(isValidOwner('user-id', hash), false);
});

test('Phase 4A: reservation expiry waits for provider reconciliation', () => {
  const now = new Date('2026-12-14T00:20:00.000Z');
  const expiresAt = '2026-12-14T00:15:00.000Z';
  assert.equal(mayReleaseExpiredReservation({ expiresAt, paymentStatus: 'pending', providerStatusReconciled: false, now }), false);
  assert.equal(mayReleaseExpiredReservation({ expiresAt, paymentStatus: 'pending', providerStatusReconciled: true, now }), true);
  assert.equal(mayReleaseExpiredReservation({ expiresAt, paymentStatus: 'processing', providerStatusReconciled: true, now }), false);
  assert.equal(mayReleaseExpiredReservation({ expiresAt, paymentStatus: 'succeeded', providerStatusReconciled: true, now }), false);
  assert.equal(mayReleaseExpiredReservation({ expiresAt: '2026-12-14T00:30:00.000Z', paymentStatus: 'failed', providerStatusReconciled: true, now }), false);
});

test('production catalogue adapter returns empty states instead of development mock products', async () => {
  const oldNodeEnv = process.env.NODE_ENV;
  try {
    (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
    const result = await getCatalogAdapter().searchProducts({ page: 1, pageSize: 12 });
    assert.equal(result.total, 0);
    assert.equal(result.items.length, 0);
    assert.equal(await getCatalogAdapter().getProductBySlug('studio-anc-wireless-headphones'), null);
  } finally {
    (process.env as Record<string, string | undefined>).NODE_ENV = oldNodeEnv;
  }
});

test('paystack capabilities: flags RWF as unsupported unless explicitly enabled', () => {
  const rwfCap = evaluatePaystackCapabilities({
    currency: 'RWF',
    method: 'card',
    isConfigured: true,
  });
  assert.equal(rwfCap.currencySupportedNatively, false);
  assert.equal(rwfCap.canTransactInRequestedCurrency, false);

  const kesCap = evaluatePaystackCapabilities({
    currency: 'KES',
    method: 'mobile_money',
    isConfigured: true,
  });
  assert.equal(kesCap.currencySupportedNatively, true);
  assert.equal(kesCap.canTransactInRequestedCurrency, true);

  const codCap = evaluatePaystackCapabilities({
    currency: 'KES',
    method: 'cash_on_delivery',
    isConfigured: true,
  });
  assert.equal(codCap.canTransactInRequestedCurrency, false);
});

test('mocks: includes all 12 launch categories in non-prod and blocks in production', () => {
  const prevEnv = process.env.NODE_ENV;
  try {
    (process.env as Record<string, string | undefined>).NODE_ENV = 'development';
    const devData = getDevMockDataset();
    assert.equal(devData.isMock, true);
    assert.equal(
      devData.categories.filter((category) => category.parentId === null).length,
      LAUNCH_CATEGORY_SLUGS.length,
    );
    for (const slug of LAUNCH_CATEGORY_SLUGS) {
      assert.ok(
        devData.categories.some((c) => c.slug === slug),
        `Missing launch category ${slug}`,
      );
    }

    (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
    const prodData = getDevMockDataset();
    assert.equal(prodData.isMock, false);
    assert.equal(isMarketplaceMockMode(), false);
    assert.equal(prodData.categories.length, 0);
    assert.equal(prodData.sellers.length, 0);
    assert.equal(prodData.products.length, 0);
    assert.equal(prodData.collections.length, 0);
    assert.equal(prodData.banners.length, 0);
    assert.equal(prodData.reviews.length, 0);
  } finally {
    (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
  }
});

test('catalogue discovery: filters, sorts, fuzzy-searches, and paginates development catalogue data', async () => {
  const prevEnv = process.env.NODE_ENV;
  try {
    (process.env as Record<string, string | undefined>).NODE_ENV = 'development';
    const catalog = new DevMockMarketplaceAdapter();

    const found = await catalog.searchProducts({ q: 'headphnes', page: 1, pageSize: 12 });
    assert.ok(found.items.some((product) => product.slug === 'studio-anc-wireless-headphones'));
    assert.deepEqual(await catalog.listReviewsForProduct('prod-kigali-tote'), []);

    const filtered = await catalog.searchProducts({
      category: 'electronics-technology',
      brands: ['NordicSound'],
      availability: ['in_stock'],
      minPriceMinor: 100000,
      sort: 'price_desc',
      page: 1,
      pageSize: 12,
    });
    assert.ok(filtered.items.length > 0);
    assert.ok(filtered.items.every((product) => product.brand === 'NordicSound'));

    const sorted = await catalog.searchProducts({
      category: 'fashion-accessories',
      sort: 'price_asc',
      page: 1,
      pageSize: 48,
    });
    assert.ok(sorted.items.length > 1);
    assert.ok(sorted.items.every((product, index, products) =>
      index === 0 || products[index - 1].price.amountMinor <= product.price.amountMinor,
    ));

    const firstPage = await catalog.searchProducts({ page: 1, pageSize: 2 });
    const secondPage = await catalog.searchProducts({ page: 2, pageSize: 2 });
    assert.equal(firstPage.totalPages, Math.ceil(firstPage.total / 2));
    assert.notEqual(firstPage.items[0]?.id, secondPage.items[0]?.id);

    const parsed = parseSearchFilterParams({
      q: 'coffee',
      minPrice: '5000',
      maxPrice: '25000',
      brand: 'Kivu Roasters',
      avail: 'in_stock',
      sort: 'price_asc',
      page: '2',
    });
    assert.equal(parsed.q, 'coffee');
    assert.equal(parsed.minPriceMinor, 5000);
    assert.deepEqual(parsed.brands, ['Kivu Roasters']);
    assert.deepEqual(parsed.availability, ['in_stock']);
    assert.equal(parsed.sort, 'price_asc');
    assert.equal(parsed.page, 2);
  } finally {
    (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
  }
});

test('shopping intent: persists guest wishlist and merges guest cart into an account without exceeding stock', async () => {
  const originalWindow = globalThis.window;
  const values = new Map<string, string>();
  const fakeWindow = {
    localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
      removeItem: (key: string) => { values.delete(key); },
    },
  } as unknown as Window;
  Object.defineProperty(globalThis, 'window', { configurable: true, value: fakeWindow });

  try {
    const adapter = new BrowserIntentAdapter();
    const guest = { guestSessionId: 'guest-test' };
    const wishlistWrite = await adapter.addItem(guest, 'product-1', 'variant-blue');
    assert.equal(wishlistWrite.ok, true);
    const wishlistMerge = await adapter.mergeGuestWishlist('guest-test', 'user-test');
    assert.equal(wishlistMerge.ok, true);
    assert.equal((await adapter.getWishlist({ userId: 'user-test' })).length, 1);
    assert.equal((await adapter.getWishlist(guest)).length, 0);

    const cartItem: CartItem = {
      id: 'ci-product-1-blue', productId: 'product-1', variantId: 'variant-blue',
      sellerId: 'seller-1', sellerSlug: 'official', sellerName: 'Official Store',
      slug: 'product-1', name: { en: 'Product', fr: 'Produit' }, sku: 'SKU-1', imageUrl: '',
      unitPrice: createMoney(1000, 'RWF'), quantity: 3, maxStock: 5, taxCategory: 'standard',
    };
    const guestCart = await adapter.getCart(guest);
    guestCart.items = [cartItem];
    await adapter.saveCart(guestCart);
    const userCart = await adapter.getCart({ userId: 'user-test' });
    userCart.items = [{ ...cartItem, quantity: 2 }];
    await adapter.saveCart(userCart);

    const merged = await adapter.mergeGuestCart('guest-test', 'user-test');
    assert.equal(merged.ok, true);
    if (merged.ok) {
      assert.equal(merged.data.customerType, 'registered');
      assert.equal(merged.data.items.length, 1);
      assert.equal(merged.data.items[0].quantity, 5);
      assert.equal(merged.data.sellerGroups.length, 1);
    }
    assert.equal((await adapter.getCart(guest)).items.length, 0);
  } finally {
    if (originalWindow) Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow });
    else Reflect.deleteProperty(globalThis, 'window');
  }
});
