import { test, expect } from '@playwright/test';

const CHECKOUT = '/marketplace/checkout';

async function seedSyntheticCart(context) {
  await context.addInitScript(() => {
    localStorage.setItem('boo_marketplace_guest_session_v1', 'synthetic-verification');
    localStorage.setItem('boo_marketplace_cart_v1:guest:synthetic-verification', JSON.stringify({
      id: 'cart-synthetic',
      customerType: 'guest',
      guestSessionId: 'synthetic-verification',
      currency: 'RWF',
      items: [{
        id: 'synthetic-item',
        productId: 'synthetic-product',
        variantId: 'synthetic-variant',
        sellerId: 'beoneofus-official',
        sellerSlug: 'beoneofus-official',
        sellerName: 'Synthetic Store',
        slug: 'synthetic-product',
        name: { en: 'Synthetic unavailable item', fr: 'Article synthétique indisponible' },
        sku: 'SYNTH-001',
        imageUrl: '/logo.png',
        unitPrice: { amountMinor: 1000, currency: 'RWF' },
        quantity: 1,
        maxStock: 0,
        taxCategory: 'standard',
      }],
      sellerGroups: [],
      updatedAt: '2026-12-15T00:00:00.000Z',
    }));
  });
}

test('desktop English checkout remains empty and checkout API is gated', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => localStorage.setItem('beoneofus_lang', 'en'));
  const consoleErrors = [];
  page.on('console', message => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  await page.goto(CHECKOUT);

  await expect(page.getByRole('heading', { name: 'Checkout preparation' })).toBeVisible();
  await expect(page.getByText('Your cart is empty.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Browse catalogue' })).toBeVisible();
  await expect(page.getByText('Development Mock Data — Not Live Inventory')).toBeVisible();

  const apiResponse = await request.post('/api/marketplace/checkout', {
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost:3000',
      'idempotency-key': 'verification-000000000000000000000000000001',
    },
    data: {},
  });
  expect(apiResponse.status()).toBe(503);
  const body = await apiResponse.json();
  expect(body.code).toBe('CHECKOUT_TEST_MODE_DISABLED');
  expect(consoleErrors.some(message => message.includes('hydrated but some attributes'))).toBe(false);
  expect(consoleErrors.some(message => message.includes('va.vercel-scripts.com'))).toBe(false);
});

test('mobile French checkout renders synthetic unavailable-cart state', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await context.addInitScript(() => localStorage.setItem('beoneofus_lang', 'fr'));
  await seedSyntheticCart(context);
  await page.goto(CHECKOUT);

  await expect(page.getByRole('heading', { name: 'Préparation de commande' })).toBeVisible();
  await expect(page.getByText('Commande synthétique', { exact: false })).not.toBeVisible();
  await expect(page.getByText('No active delivery methods are configured for this area.', { exact: false })).not.toBeVisible();
  await expect(page.getByRole('button', { name: 'Valider le devis serveur' })).toBeDisabled();

  await page.screenshot({
    path: 'test-results/marketplace-checkout-mobile-fr-synthetic.png',
    fullPage: true,
  });
});

test('synthetic cart exposes native validation and unavailable delivery states', async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await context.addInitScript(() => localStorage.setItem('beoneofus_lang', 'en'));
  await seedSyntheticCart(context);
  await page.goto(CHECKOUT);

  await expect(page.getByRole('heading', { name: 'Checkout preparation' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Place test order' })).toBeDisabled();
  await expect(page.getByText('No verified delivery option serves this location.', { exact: false })).toBeVisible();

  await page.screenshot({
    path: 'test-results/marketplace-checkout-desktop-synthetic.png',
    fullPage: true,
  });
});
