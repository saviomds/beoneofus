import { MarketplaceAdminPreview } from '@/marketplace/components/MarketplaceAdminPreview';
import { isMarketplaceMockMode } from '@/marketplace/services/featureFlag';

export default function MarketplaceAdminPage() {
  if (!isMarketplaceMockMode()) return <section className="mx-auto max-w-3xl px-4 py-16"><h1 className="text-2xl font-semibold">Marketplace administration unavailable</h1><p className="mt-3 text-sm text-[var(--mkt-ink-secondary)]">The preparation workspace is restricted to development previews.</p></section>;
  return <MarketplaceAdminPreview />;
}
