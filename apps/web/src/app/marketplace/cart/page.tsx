import type { Metadata } from 'next';
import { getCatalogAdapter } from '@/marketplace/adapters/registry';
import { CartClient } from '@/marketplace/components/CartClient';

export const metadata: Metadata = { title: 'Cart | BeOneOfUs Marketplace', description: 'Review items in your Marketplace shopping cart.' };

export default async function MarketplaceCartPage() {
  const result = await getCatalogAdapter().searchProducts({ page: 1, pageSize: 48 });
  return <CartClient products={result.items} />;
}
