import { getCatalogAdapter } from '../../marketplace/adapters/registry';
import { CategoryTiles, CollectionTiles, HeroBanner, MarketplaceIntro, MarketplaceSearch, ProductGrid, SectionHeading } from '../../marketplace/components/Discovery';
import { selectFeaturedCategories, selectMostPopular, selectNewArrivals, selectTrendingProducts } from '../../marketplace/services/discovery';
import { isMarketplaceMockMode } from '../../marketplace/services/featureFlag';

export default async function MarketplaceLandingPage() {
  const catalog = getCatalogAdapter();
  const [categories, result, collections, banners] = await Promise.all([
    catalog.listCategories(), catalog.searchProducts({ page: 1, pageSize: 48 }),
    catalog.listCollections(), catalog.listEditorialBanners(),
  ]);
  const products = result.items;
  const hero = banners.find((banner) => banner.placement === 'hero' && banner.isActive);
  const activeCollections = collections.filter((collection) => collection.isActive && collection.productIds.length);
  const activeCategories = selectFeaturedCategories(categories).filter((category) => category.productCount > 0);
  const trending = selectTrendingProducts(products);
  const newArrivals = selectNewArrivals(products);
  const popular = selectMostPopular(products);
  const mock = isMarketplaceMockMode();

  return <div className="pb-16"><div className="mx-auto max-w-7xl space-y-14 px-4 pt-6 sm:px-6 sm:pt-10">
    {hero ? <HeroBanner banner={hero} /> : <MarketplaceIntro />}
    <MarketplaceSearch suggestions={products.flatMap((product) => [product.name.en, product.name.fr])} />
    {!!activeCategories.length && <section><SectionHeading title="Explore by category" href="/marketplace/category/fashion-accessories"/><CategoryTiles categories={activeCategories}/></section>}
    {!!activeCollections.length && <section><SectionHeading title="Curated collections"/><CollectionTiles collections={activeCollections}/></section>}
    {!!trending.length && <section><SectionHeading title="Trending now" href="/marketplace/search?sort=popular"/><ProductGrid products={trending}/></section>}
    {!!newArrivals.length && <section><SectionHeading title="New arrivals" href="/marketplace/search?sort=newest"/><ProductGrid products={newArrivals}/></section>}
    {!!popular.length && <section><SectionHeading title="Most popular" href="/marketplace/search?sort=popular"/><ProductGrid products={popular}/></section>}
    {!!products.length && <section><SectionHeading title="Discover the collection"/><ProductGrid products={products} masonry/></section>}
    {!products.length && !activeCategories.length && !activeCollections.length && <p className="rounded-2xl border border-dashed border-[var(--mkt-border)] p-10 text-center text-sm text-[var(--mkt-ink-muted)]">{mock ? 'No development catalogue items are available.' : 'The catalogue is being prepared. Please check back soon.'}</p>}
  </div></div>;
}
