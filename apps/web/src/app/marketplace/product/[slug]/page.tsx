import type { Metadata } from 'next';
import { getCatalogAdapter, getReviewAdapter } from '@/marketplace/adapters/registry';
import { ProductDetailClient, ProductUnavailable } from '@/marketplace/components/ProductDetailClient';
import { selectRecommendedProducts } from '@/marketplace/services/discovery';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const product = await getCatalogAdapter().getProductBySlug(slug);
  return {
    title: product?.name.en ?? 'Product unavailable',
    description: product?.shortDescription.en ?? 'View current BeOneOfUs Marketplace catalogue listings.',
  };
}

export default async function MarketplaceProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const catalog = getCatalogAdapter();
  const product = await catalog.getProductBySlug(slug);
  if (!product || product.status !== 'active') return <ProductUnavailable />;

  const [allProducts, reviews, related] = await Promise.all([
    catalog.searchProducts({ page: 1, pageSize: 48 }),
    getReviewAdapter().listReviewsForProduct(product.id),
    catalog.getRelatedProducts(product.id, 8),
  ]);
  const sameCategory = allProducts.items.filter((item) => item.id !== product.id && item.categorySlug === product.categorySlug);
  const recommendations = selectRecommendedProducts(allProducts.items, [product.id], 8);
  const relatedProducts = [...new Map([...sameCategory, ...related, ...recommendations].map((item) => [item.id, item])).values()].slice(0, 8);

  return <ProductDetailClient product={product} related={relatedProducts} reviews={reviews} />;
}
