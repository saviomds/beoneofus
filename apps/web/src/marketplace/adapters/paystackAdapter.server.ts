import { getPlatformSettings } from '../../lib/platformSettings';
import { fetchWithTimeout } from '../../lib/fetchWithTimeout';
import type {
  CurrencyCode,
  PaymentCapabilities,
  PaymentIntentRequest,
  PaymentIntentResponse,
  PaymentMethod,
  PaymentVerificationResult,
} from '../types';
import type { PaymentAdapter } from './contracts';
import { evaluatePaystackCapabilities } from './paystackCapabilities';

async function getSettingValue(key: string): Promise<unknown> {
  const settings = (await getPlatformSettings()) as Record<string, unknown>;
  return settings[key];
}

/**
 * Server-side Paystack adapter reusing existing BeOneOfUs platform_settings & env keys.
 * Phase 1 enforces explicit capability checks (currency + payment method) before
 * permitting any transaction initialization.
 */
export class PaystackServerAdapter implements PaymentAdapter {
  readonly providerId = 'paystack' as const;

  private async getSecretKey(): Promise<string | null> {
    const val = (await getSettingValue('paystack_secret_key')) ?? process.env.PAYSTACK_SECRET_KEY;
    return typeof val === 'string' && val.trim().length > 0 ? val.trim() : null;
  }

  private async getPublicKey(): Promise<string | null> {
    const val =
      (await getSettingValue('paystack_public_key')) ?? process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY;
    return typeof val === 'string' && val.trim().length > 0 ? val.trim() : null;
  }

  async verifyCapabilities(
    currency: CurrencyCode,
    method?: PaymentMethod,
  ): Promise<PaymentCapabilities> {
    const [secretKey, publicKey, configuredCurrencies] = await Promise.all([
      this.getSecretKey(),
      this.getPublicKey(),
      getSettingValue('paystack_supported_currencies'),
    ]);

    const merchantEnabledCurrencies = Array.isArray(configuredCurrencies)
      ? (configuredCurrencies as CurrencyCode[])
      : undefined;

    return evaluatePaystackCapabilities({
      currency,
      method,
      isConfigured: Boolean(secretKey && publicKey),
      merchantEnabledCurrencies,
      allowUsdConversionFallback: false,
    });
  }

  async createPaymentIntent(req: PaymentIntentRequest): Promise<PaymentIntentResponse> {
    const capabilities = await this.verifyCapabilities(req.amount.currency, req.method);

    if (!capabilities.canTransactInRequestedCurrency) {
      return {
        ok: false,
        provider: 'paystack',
        reference: req.reference,
        capabilities,
        error:
          capabilities.notes[0] ??
          `Paystack is not enabled for ${req.amount.currency} / ${req.method}.`,
      };
    }

    const secretKey = await this.getSecretKey();
    if (!secretKey) {
      return {
        ok: false,
        provider: 'paystack',
        reference: req.reference,
        capabilities,
        error: 'Paystack secret key is not configured.',
      };
    }

    const psRes = await fetchWithTimeout('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: req.customerEmail,
        amount: req.amount.amountMinor,
        currency: req.amount.currency,
        reference: req.reference,
        callback_url: req.callbackUrl,
        metadata: {
          order_id: req.orderId,
          idempotency_key: req.idempotencyKey,
          purpose: 'marketplace_order',
          ...req.metadata,
        },
      }),
    });

    const psData = (await psRes.json()) as {
      status?: boolean;
      message?: string;
      data?: { authorization_url?: string; access_code?: string };
    };
    if (!psRes.ok || !psData?.status) {
      return {
        ok: false,
        provider: 'paystack',
        reference: req.reference,
        capabilities,
        error: psData?.message ?? 'Paystack transaction initialization failed.',
      };
    }

    return {
      ok: true,
      provider: 'paystack',
      reference: req.reference,
      authorizationUrl: psData.data?.authorization_url,
      accessCode: psData.data?.access_code,
      chargeAmount: req.amount,
      capabilities,
    };
  }

  async verifyPayment(reference: string): Promise<PaymentVerificationResult> {
    const secretKey = await this.getSecretKey();
    if (!secretKey) {
      return {
        ok: false,
        verified: false,
        status: 'failed',
        reference,
        error: 'Paystack secret key is not configured.',
      };
    }

    const psRes = await fetchWithTimeout(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      {
        headers: { Authorization: `Bearer ${secretKey}` },
      },
    );

    const psData = (await psRes.json()) as {
      status?: boolean;
      message?: string;
      data?: { status?: string; amount?: number; currency?: string };
    };
    const rawStatus = String(psData?.data?.status ?? 'unknown');

    if (!psRes.ok || !psData?.status) {
      return {
        ok: false,
        verified: false,
        status: 'failed',
        reference,
        providerRawStatus: rawStatus,
        error: psData?.message ?? 'Unable to verify Paystack transaction.',
      };
    }

    if (rawStatus === 'success') {
      return {
        ok: true,
        verified: true,
        status: 'succeeded',
        reference,
        paidAmount: {
          amountMinor: Number(psData.data?.amount ?? 0),
          currency: (psData.data?.currency as CurrencyCode) ?? 'KES',
        },
        providerRawStatus: rawStatus,
      };
    }

    const mappedStatus =
      rawStatus === 'abandoned'
        ? 'expired'
        : rawStatus === 'failed'
          ? 'failed'
          : 'pending';

    return {
      ok: true,
      verified: false,
      status: mappedStatus,
      reference,
      providerRawStatus: rawStatus,
    };
  }
}
