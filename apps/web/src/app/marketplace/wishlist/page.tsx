import type { Metadata } from 'next';
import { getCatalogAdapter } from '@/marketplace/adapters/registry';
import { WishlistClient } from '@/marketplace/components/WishlistClient';

export const metadata: Metadata = { title: 'Wishlist | BeOneOfUs Marketplace', description: 'Your saved Marketplace items.' };

export default async function MarketplaceWishlistPage() {
  const result = await getCatalogAdapter().searchProducts({ page: 1, pageSize: 48 });
  return <WishlistClient products={result.items} />;
}
