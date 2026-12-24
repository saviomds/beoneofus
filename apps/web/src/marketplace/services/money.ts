import { CURRENCIES } from '../config/marketplaceConfig';
import type { CurrencyCode, LocaleCode, Money } from '../types';

export function getCurrencyMeta(currency: CurrencyCode) {
  return CURRENCIES[currency] ?? CURRENCIES.RWF;
}

export function createMoney(amountMinor: number, currency: CurrencyCode): Money {
  if (!Number.isFinite(amountMinor) || !Number.isInteger(amountMinor)) {
    throw new Error(`Money amountMinor must be an integer, received: ${amountMinor}`);
  }
  return { amountMinor, currency };
}

export function zeroMoney(currency: CurrencyCode): Money {
  return { amountMinor: 0, currency };
}

function assertSameCurrency(a: Money, b: Money): void {
  if (a.currency !== b.currency) {
    throw new Error(`Currency mismatch: ${a.currency} vs ${b.currency}`);
  }
}

export function addMoney(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return { amountMinor: a.amountMinor + b.amountMinor, currency: a.currency };
}

export function subtractMoney(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return { amountMinor: a.amountMinor - b.amountMinor, currency: a.currency };
}

export function multiplyMoney(money: Money, quantity: number): Money {
  if (!Number.isInteger(quantity) || quantity < 0) {
    throw new Error(`Quantity must be a non-negative integer, received: ${quantity}`);
  }
  return { amountMinor: money.amountMinor * quantity, currency: money.currency };
}

export function applyBps(money: Money, bps: number): Money {
  if (!Number.isFinite(bps) || bps < 0) {
    throw new Error(`Basis points must be non-negative, received: ${bps}`);
  }
  return {
    amountMinor: Math.round((money.amountMinor * bps) / 10_000),
    currency: money.currency,
  };
}

export function extractInclusiveTaxBps(grossMoney: Money, bps: number): Money {
  if (bps <= 0) return zeroMoney(grossMoney.currency);
  return {
    amountMinor: Math.round((grossMoney.amountMinor * bps) / (10_000 + bps)),
    currency: grossMoney.currency,
  };
}

export function formatMoney(money: Money, locale: LocaleCode = 'en'): string {
  const meta = getCurrencyMeta(money.currency);
  const divisor = Math.pow(10, meta.minorUnitDigits);
  const majorValue = money.amountMinor / divisor;
  const intlLocale = locale === 'fr' ? 'fr-RW' : 'en-RW';

  return new Intl.NumberFormat(intlLocale, {
    style: 'currency',
    currency: money.currency,
    minimumFractionDigits: meta.minorUnitDigits,
    maximumFractionDigits: meta.minorUnitDigits,
  }).format(majorValue);
}
