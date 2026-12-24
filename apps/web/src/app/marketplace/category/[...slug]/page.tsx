import { getCatalogAdapter } from '@/marketplace/adapters/registry';
import { CategoryResults } from '@/marketplace/components/CatalogueResults';
import { parseSearchFilterParams } from '@/marketplace/services/searchUtils';

export default async function MarketplaceCategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug }, raw] = await Promise.all([params, searchParams]);
  const catalog = getCatalogAdapter();
  const category = await catalog.getCategoryBySlug(slug);
  if (!category) return <div className="mx-auto max-w-7xl px-4 py-12"><h1 className="font-serif text-3xl">Category not found</h1><a href="/marketplace" className="mt-4 inline-block text-[var(--mkt-blue)]">Back to Marketplace</a></div>;
  const filters = parseSearchFilterParams(raw, category.parentId ? undefined : category.slug, category.parentId ? category.slug : undefined);
  const result = await catalog.searchProducts(filters);
  const children = (await catalog.listCategories()).filter((item) => item.parentId === category.id && item.isActive);
  const queryParams = Object.fromEntries(Object.entries(raw).flatMap(([key, value]) => typeof value === 'string' ? [[key, value]] : value ? [[key, value.join(',')]] : []));
  return <CategoryResults category={category} result={result} categoryChildren={children} filters={filters} params={queryParams}/>;
}
