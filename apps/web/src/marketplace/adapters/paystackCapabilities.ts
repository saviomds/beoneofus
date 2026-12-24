import type { CurrencyCode, PaymentCapabilities, PaymentMethod } from '../types';

/**
 * Paystack natively settles in these ISO currencies depending on merchant country.
 * RWF is NOT natively settled by standard Paystack accounts unless explicitly
 * enabled or converted via a verified settlement currency.
 */
export const PAYSTACK_NATIVE_CURRENCIES: readonly CurrencyCode[] = ['KES', 'USD'];
export const PAYSTACK_ALL_DOCUMENTED_CURRENCIES: readonly string[] = [
  'NGN',
  'GHS',
  'ZAR',
  'KES',
  'USD',
  'XOF',
];

export const PAYSTACK_SUPPORTED_METHODS: readonly PaymentMethod[] = [
  'card',
  'mobile_money',
  'bank_transfer',
];

export interface PaystackCapabilityCheckInput {
  currency: CurrencyCode;
  method?: PaymentMethod;
  isConfigured: boolean;
  merchantEnabledCurrencies?: CurrencyCode[];
  allowUsdConversionFallback?: boolean;
}

export function evaluatePaystackCapabilities(
  input: PaystackCapabilityCheckInput,
): PaymentCapabilities {
  const supportedCurrencies: CurrencyCode[] =
    input.merchantEnabledCurrencies && input.merchantEnabledCurrencies.length > 0
      ? input.merchantEnabledCurrencies
      : [...PAYSTACK_NATIVE_CURRENCIES];

  // Marketplace checkout must never use Paystack for RWF, even if a platform
  // setting is accidentally populated. Rwanda/RWF requires a separately approved provider.
  const currencySupportedNatively = input.currency !== 'RWF' && supportedCurrencies.includes(input.currency);
  const methodSupported =
    !input.method || PAYSTACK_SUPPORTED_METHODS.includes(input.method);

  const notes: string[] = [];

  if (!input.isConfigured) {
    notes.push(
      'Paystack secret/public key is not configured in environment or platform_settings.',
    );
  }

  if (!currencySupportedNatively) {
    notes.push(
      input.currency === 'RWF'
        ? 'Paystack RWF transactions are disabled for Marketplace.'
        : `Currency ${input.currency} is not in the Paystack merchant's native settlement currencies (${supportedCurrencies.join(', ')}).`,
    );
  }

  if (input.method && !methodSupported) {
    notes.push(
      `Payment method "${input.method}" is not handled by Paystack (handled methods: ${PAYSTACK_SUPPORTED_METHODS.join(', ')}).`,
    );
  }

  const requiresConversion = !currencySupportedNatively && Boolean(input.allowUsdConversionFallback);
  const canTransactInRequestedCurrency =
    input.isConfigured &&
    methodSupported &&
    (currencySupportedNatively || requiresConversion);

  return {
    provider: 'paystack',
    supportedCurrencies,
    supportedMethods: [...PAYSTACK_SUPPORTED_METHODS],
    requestedCurrency: input.currency,
    currencySupportedNatively,
    requiresConversion,
    settlementCurrency: currencySupportedNatively
      ? input.currency
      : requiresConversion
        ? 'KES'
        : undefined,
    canTransactInRequestedCurrency,
    isConfigured: input.isConfigured,
    notes,
  };
}
