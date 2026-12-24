import { MarketplaceCheckout } from '@/marketplace/components/MarketplaceCheckout';

export default function MarketplaceCheckoutPage() {
  const testModeEnabled = process.env.NODE_ENV !== 'production'
    && process.env.MARKETPLACE_CHECKOUT_TEST_MODE === 'true'
    && process.env.NEXT_PUBLIC_MARKETPLACE_CHECKOUT_TEST_MODE === 'true';
  return <MarketplaceCheckout testModeEnabled={testModeEnabled} />;
}
