import type { Metadata } from 'next';
import { getCatalogAdapter } from '@/marketplace/adapters/registry';
import { SearchResults } from '@/marketplace/components/CatalogueResults';
import { parseSearchFilterParams } from '@/marketplace/services/searchUtils';

export const metadata: Metadata = { title: 'Search | BeOneOfUs Marketplace', description: 'Search the BeOneOfUs Marketplace catalogue.' };

export default async function MarketplaceSearchPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const filters = parseSearchFilterParams(raw);
  const catalog = getCatalogAdapter();
  const [baseResult, all, categories, collections] = await Promise.all([catalog.searchProducts({ ...filters, page: 1 }), catalog.searchProducts({ page: 1, pageSize: 48 }), catalog.listCategories(), catalog.listCollections()]);
  const collectionSlug = typeof raw.collection === 'string' ? raw.collection : undefined;
  const selectedCollection = collections.find((collection) => collection.slug === collectionSlug && collection.isActive);
  const collectionProducts = selectedCollection ? baseResult.items.filter((product) => selectedCollection.productIds.includes(product.id)) : baseResult.items;
  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 12;
  const result = selectedCollection ? { items: collectionProducts.slice((page - 1) * pageSize, page * pageSize), total: collectionProducts.length, page, pageSize, totalPages: Math.max(1, Math.ceil(collectionProducts.length / pageSize)) } : await catalog.searchProducts(filters);
  const brands = [...new Set(all.items.map((product) => product.brand))].sort();
  const params = Object.fromEntries(Object.entries(raw).flatMap(([key, value]) => typeof value === 'string' ? [[key, value]] : value ? [[key, value.join(',')]] : []));
  return <SearchResults result={result} filters={filters} params={params} brands={brands} categories={categories} collection={collectionSlug}/>;
}
