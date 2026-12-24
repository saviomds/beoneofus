import type { AuditTimestamps, CurrencyCode, LocalizedText, Money } from './common';
import type {
  Address,
  CheckoutPricingBreakdown,
  CustomerIdentity,
  DeliveryZoneCode,
} from './commerce';

export type OrderStatus =
  | 'pending_payment'
  | 'paid'
  | 'processing'
  | 'dispatched'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'refund_requested'
  | 'refunded';

export type PaymentStatus =
  | 'pending'
  | 'requires_action'
  | 'succeeded'
  | 'failed'
  | 'cancelled'
  | 'expired'
  | 'timed_out'
  | 'refunded';

export type PaymentMethod =
  | 'card'
  | 'mobile_money'
  | 'bank_transfer'
  | 'cash_on_delivery';

export type PaymentProviderId =
  | 'paystack'
  | 'flutterwave'
  | 'urubutopay'
  | 'mtn_momo'
  | 'airtel_money'
  | 'manual_cod'
  | 'unconfigured';

export interface PaymentCapabilities {
  provider: PaymentProviderId;
  supportedCurrencies: CurrencyCode[];
  supportedMethods: PaymentMethod[];
  requestedCurrency: CurrencyCode;
  currencySupportedNatively: boolean;
  requiresConversion: boolean;
  settlementCurrency?: CurrencyCode;
  canTransactInRequestedCurrency: boolean;
  isConfigured: boolean;
  notes: string[];
}

export interface PaymentIntentRequest {
  orderId: string;
  reference: string;
  idempotencyKey: string;
  amount: Money;
  customerEmail: string;
  method: PaymentMethod;
  callbackUrl?: string;
  metadata?: Record<string, string | number | boolean>;
}

export interface PaymentIntentResponse {
  ok: boolean;
  provider: PaymentProviderId;
  reference: string;
  authorizationUrl?: string;
  accessCode?: string;
  chargeAmount?: Money;
  capabilities: PaymentCapabilities;
  error?: string;
}

export interface PaymentVerificationResult {
  ok: boolean;
  verified: boolean;
  status: PaymentStatus;
  reference: string;
  paidAmount?: Money;
  providerRawStatus?: string;
  error?: string;
}

export interface OrderItem {
  id: string;
  productId: string;
  variantId?: string;
  sellerId: string;
  sku: string;
  name: LocalizedText;
  variantLabel?: LocalizedText;
  imageUrl: string;
  quantity: number;
  unitPrice: Money;
  lineTotal: Money;
  taxAmount: Money;
}

export interface Order extends AuditTimestamps {
  id: string;
  orderNumber: string;
  idempotencyKey: string;
  customer: CustomerIdentity;
  shippingAddress: Address;
  deliveryMethodId: string;
  deliveryZoneCode: DeliveryZoneCode;
  deliveryEstimateLabel: LocalizedText;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  paymentProvider: PaymentProviderId;
  paymentReference?: string;
  items: OrderItem[];
  pricing: CheckoutPricingBreakdown;
  trackingNumber?: string;
  supportEmail: string;
  guestLookupTokenHash?: string;
  stockReservedUntil?: string;
}

export type ReturnReason =
  | 'damaged'
  | 'wrong_item'
  | 'not_as_described'
  | 'changed_mind'
  | 'other';

export interface ReturnRequest extends AuditTimestamps {
  id: string;
  orderId: string;
  orderItemIds: string[];
  reason: ReturnReason;
  notes: string;
  status: 'requested' | 'approved' | 'rejected' | 'refunded';
  refundAmount: Money;
}

export type ReviewModerationStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'flagged';

export interface Review {
  id: string;
  productId: string;
  userId: string;
  authorName: string;
  isVerifiedPurchase: boolean;
  rating: 1 | 2 | 3 | 4 | 5;
  title: string;
  body: string;
  moderationStatus: ReviewModerationStatus;
  reportCount: number;
  createdAt: string;
}

export interface SellerCommissionRule {
  sellerId?: string;
  categorySlug?: string;
  /** Basis points: 1000 = 10.00% */
  rateBps: number;
}
