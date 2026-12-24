import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateOrderLineTaxes } from './checkoutSnapshot.server';

test('order line taxes mirror RPC discount allocation and PostgreSQL half-up rounding', () => {
  const quote = {
    pricing: { subtotal: { amountMinor: 15000 }, discount: { amountMinor: 1500 }, taxMode: 'inclusive', taxTotal: { amountMinor: 2059 } },
    items: [
      { unitPrice: { amountMinor: 10000 }, quantity: 1, taxCategory: 'standard' },
      { unitPrice: { amountMinor: 5000 }, quantity: 1, taxCategory: 'standard' },
    ],
  } as never;
  const result = calculateOrderLineTaxes(quote, [{ id: 'tax', countryCode: 'RW', categoryCode: 'standard', name: { en: 'VAT', fr: 'TVA' }, rateBps: 1800, mode: 'inclusive', isActive: true }]);
  assert.deepEqual(result, [1373, 686]);
});

test('order line tax calculation fails closed when category rules disagree with the quote', () => {
  const quote = {
    pricing: { subtotal: { amountMinor: 1000 }, discount: { amountMinor: 0 }, taxMode: 'inclusive', taxTotal: { amountMinor: 0 } },
    items: [{ unitPrice: { amountMinor: 1000 }, quantity: 1, taxCategory: 'standard' }],
  } as never;
  assert.throws(() => calculateOrderLineTaxes(quote, []), /Tax configuration changed/);
});
