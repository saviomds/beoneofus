import type { Metadata } from 'next';
import { getSellerAdapter } from '@/marketplace/adapters/registry';
import { SellerStorefrontClient, SellerUnavailable } from '@/marketplace/components/SellerStorefrontClient';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const seller = await getSellerAdapter().getSellerBySlug(slug);
  return { title: seller?.displayName ?? 'Storefront unavailable', description: seller?.description.en ?? 'Marketplace seller storefront.' };
}

export default async function MarketplaceSellerPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const sellerAdapter = getSellerAdapter();
  const seller = await sellerAdapter.getSellerBySlug(slug);
  if (!seller || !seller.isActive) return <SellerUnavailable />;
  const products = await sellerAdapter.listSellerProducts(seller.id, { page: 1, pageSize: 48 });
  return <SellerStorefrontClient seller={seller} result={products} />;
}
