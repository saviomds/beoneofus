import type { Metadata } from 'next';
import '../../marketplace/styles/tokens.css';
import { MarketplaceDisabledState, MarketplaceShell } from '../../marketplace/components';
import { isMarketplaceEnabledServer } from '../../marketplace/services/featureFlag.server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: {
    default: 'Marketplace | BeOneOfUs',
    template: '%s | BeOneOfUs Marketplace',
  },
  description:
    'Discover curated products across Rwanda in RWF on the BeOneOfUs Marketplace.',
};

export default async function MarketplaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const enabled = await isMarketplaceEnabledServer();

  if (!enabled) {
    return <MarketplaceDisabledState />;
  }

  return <MarketplaceShell>{children}</MarketplaceShell>;
}
