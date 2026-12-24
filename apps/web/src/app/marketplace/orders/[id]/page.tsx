import { OrderDetailClient } from '@/marketplace/components/OrderDetailClient';

export default async function MarketplaceOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return <OrderDetailClient id={id} />;
}
