'use client';

import Link from 'next/link';
import { useLanguage } from '../../lib/i18n';
import type { Category, PaginatedResult, Product, SearchFilterParams } from '../types';
import { pickLocalized } from '../services/i18n';
import { DiscoveryFilters, Pagination } from './DiscoveryFilters';
import { MarketplaceSearch, ProductGrid } from './Discovery';

export function CategoryResults({ category, result, categoryChildren, filters, params }: {
  category: Category;
  result: PaginatedResult<Product>;
  categoryChildren: Category[];
  filters: SearchFilterParams;
  params: Record<string, string>;
}) {
  const { lang } = useLanguage();
  const en = lang !== 'fr';
  return <div className="mx-auto max-w-7xl space-y-7 px-4 py-8 sm:px-6 sm:py-12">
    <div><p className="mb-2 text-xs font-semibold uppercase tracking-[.18em] text-[var(--mkt-blue)]">{en ? 'Category' : 'Catégorie'}</p><h1 className="font-serif text-4xl tracking-tight">{pickLocalized(category.name, lang)}</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--mkt-ink-muted)]">{pickLocalized(category.description, lang)}</p>{category.isRestricted && category.restrictionNote && <p className="mt-3 rounded-lg bg-amber-500/10 p-3 text-sm">{pickLocalized(category.restrictionNote, lang)}</p>}</div>
    <MarketplaceSearch value={filters.q} suggestions={result.items.flatMap((product) => [product.name.en, product.name.fr])}/>
    {!!categoryChildren.length && <div className="flex flex-wrap gap-2">{categoryChildren.map((item) => <Link key={item.id} href={`/marketplace/category/${category.slug}/${item.slug}`} className="mkt-focus-ring rounded-full border border-[var(--mkt-border)] px-4 py-2 text-sm">{pickLocalized(item.name, lang)}</Link>)}</div>}
    <DiscoveryFilters query={filters.q} sort={filters.sort} page={filters.page}/>
    <p className="text-sm text-[var(--mkt-ink-muted)]">{result.total} {en ? 'products' : 'produits'}</p><ProductGrid products={result.items}/><Pagination page={result.page} totalPages={result.totalPages} baseParams={params}/>
  </div>;
}

export function SearchResults({ result, filters, params, brands, categories, collection }: { result: PaginatedResult<Product>; filters: SearchFilterParams; params: Record<string, string>; brands: string[]; categories: Category[]; collection?: string }) {
  const { lang } = useLanguage();
  const en = lang !== 'fr';
  return <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 sm:py-12"><div><p className="mb-2 text-xs font-semibold uppercase tracking-[.18em] text-[var(--mkt-blue)]">{en ? 'Discover' : 'Découvrir'}</p><h1 className="font-serif text-4xl tracking-tight">{filters.q ? `${en ? 'Results for' : 'Résultats pour'} “${filters.q}”` : en ? 'Search the marketplace' : 'Rechercher dans le marketplace'}</h1></div><MarketplaceSearch value={filters.q} suggestions={brands}/><form action="/marketplace/search" className="grid gap-3 rounded-2xl border border-[var(--mkt-border)] bg-[var(--mkt-surface)] p-4 sm:grid-cols-2 lg:grid-cols-6">
    {filters.q && <input type="hidden" name="q" value={filters.q}/>} {collection && <input type="hidden" name="collection" value={collection}/>}<label className="text-xs">{en ? 'Category' : 'Catégorie'}<select name="category" defaultValue={filters.category ?? ''} className="mt-1 block h-10 w-full rounded-lg border border-[var(--mkt-border)] bg-[var(--mkt-bg)] px-3 text-sm"><option value="">{en ? 'All categories' : 'Toutes les catégories'}</option>{categories.filter((category) => category.parentId === null).map((category) => <option key={category.id} value={category.slug}>{pickLocalized(category.name, lang)}</option>)}</select></label>
    <label className="text-xs">{en ? 'Brand' : 'Marque'}<select name="brand" defaultValue={filters.brands?.[0] ?? ''} className="mt-1 block h-10 w-full rounded-lg border border-[var(--mkt-border)] bg-[var(--mkt-bg)] px-3 text-sm"><option value="">{en ? 'All brands' : 'Toutes les marques'}</option>{brands.map((brand) => <option key={brand}>{brand}</option>)}</select></label>
    <label className="text-xs">{en ? 'Sort by' : 'Trier par'}<select name="sort" defaultValue={filters.sort ?? 'relevance'} className="mt-1 block h-10 w-full rounded-lg border border-[var(--mkt-border)] bg-[var(--mkt-bg)] px-3 text-sm"><option value="relevance">{en ? 'Relevance' : 'Pertinence'}</option><option value="newest">{en ? 'Newest' : 'Nouveautés'}</option><option value="popular">{en ? 'Popularity' : 'Popularité'}</option><option value="price_asc">{en ? 'Price: low to high' : 'Prix croissant'}</option><option value="price_desc">{en ? 'Price: high to low' : 'Prix décroissant'}</option></select></label>
    <label className="text-xs">Min RWF<input name="minPrice" type="number" min="0" defaultValue={filters.minPriceMinor} className="mt-1 block h-10 w-full rounded-lg border border-[var(--mkt-border)] bg-[var(--mkt-bg)] px-3 text-sm"/></label><label className="text-xs">Max RWF<input name="maxPrice" type="number" min="0" defaultValue={filters.maxPriceMinor} className="mt-1 block h-10 w-full rounded-lg border border-[var(--mkt-border)] bg-[var(--mkt-bg)] px-3 text-sm"/></label>
    <label className="text-xs">{en ? 'Availability' : 'Disponibilité'}<select name="avail" defaultValue={filters.availability?.[0] ?? ''} className="mt-1 block h-10 w-full rounded-lg border border-[var(--mkt-border)] bg-[var(--mkt-bg)] px-3 text-sm"><option value="">{en ? 'Any' : 'Tout'}</option><option value="in_stock">{en ? 'In stock' : 'En stock'}</option><option value="out_of_stock">{en ? 'Out of stock' : 'Épuisé'}</option><option value="preorder">{en ? 'Preorder' : 'Précommande'}</option></select></label>
    <div className="flex items-end"><button className="h-10 w-full rounded-lg bg-[var(--mkt-blue)] px-4 text-sm font-semibold text-white">{en ? 'Apply filters' : 'Appliquer'}</button></div>
  </form><p className="text-sm text-[var(--mkt-ink-muted)]">{result.total} {en ? 'products' : 'produits'}</p><ProductGrid products={result.items}/><Pagination page={result.page} totalPages={result.totalPages} baseParams={params}/></div>;
}
