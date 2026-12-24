'use client';

import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, Search } from 'lucide-react';
import { useLanguage } from '../../lib/i18n';
import type { Category, Collection, EditorialBanner, Product } from '../types';
import { formatMoney } from '../services/money';
import { pickLocalized } from '../services/i18n';

const copy = {
  en: { search: 'Search the collection', explore: 'Explore collection', categories: 'Explore by category', trending: 'Trending now', latest: 'New arrivals', popular: 'Most popular', curated: 'Curated for you', discover: 'A considered collection for everyday life.', all: 'View all', empty: 'No products to show yet. Check back soon.', results: 'products', sort: 'Sort by', relevance: 'Relevance', newest: 'Newest', popularSort: 'Popularity', low: 'Price: low to high', high: 'Price: high to low', min: 'Min RWF', max: 'Max RWF', apply: 'Apply filters', clear: 'Clear', page: 'Page', previous: 'Previous', next: 'Next', noImage: 'Image unavailable', availability: 'Availability', inStock: 'In stock' },
  fr: { search: 'Rechercher dans la collection', explore: 'Découvrir la collection', categories: 'Explorer par catégorie', trending: 'Tendances', latest: 'Nouveautés', popular: 'Les plus populaires', curated: 'Sélection pour vous', discover: 'Une collection choisie pour le quotidien.', all: 'Tout voir', empty: 'Aucun produit à afficher. Revenez bientôt.', results: 'produits', sort: 'Trier par', relevance: 'Pertinence', newest: 'Nouveautés', popularSort: 'Popularité', low: 'Prix croissant', high: 'Prix décroissant', min: 'Min RWF', max: 'Max RWF', apply: 'Appliquer les filtres', clear: 'Effacer', page: 'Page', previous: 'Précédent', next: 'Suivant', noImage: 'Image indisponible', availability: 'Disponibilité', inStock: 'En stock' },
};

export function ProductCard({ product, featured = false }: { product: Product; featured?: boolean }) {
  const { lang } = useLanguage();
  const t = lang === 'fr' ? copy.fr : copy.en;
  const image = product.images.find((item) => item.isPrimary) ?? product.images[0];
  const discount = product.compareAtPrice && product.compareAtPrice.amountMinor > product.price.amountMinor
    ? Math.round((1 - product.price.amountMinor / product.compareAtPrice.amountMinor) * 100)
    : 0;
  return (
    <article className={`group min-w-0 ${featured ? 'md:col-span-2' : ''}`}>
      <Link href={`/marketplace/product/${product.slug}`} className="mkt-focus-ring block overflow-hidden rounded-2xl bg-[var(--mkt-surface-2)]">
        <div className={`relative overflow-hidden ${featured ? 'aspect-[1.45]' : 'aspect-[0.88]'}`}>
          {image ? <Image src={image.url} alt={pickLocalized(image.alt, lang)} fill sizes={featured ? '(max-width: 768px) 100vw, 50vw' : '(max-width: 768px) 50vw, 25vw'} className="object-cover transition-transform duration-500 group-hover:scale-[1.035]" /> : <div className="grid h-full place-items-center text-sm text-[var(--mkt-ink-muted)]">{t.noImage}</div>}
          {discount > 0 && <span className="absolute left-3 top-3 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[var(--mkt-blue)]">−{discount}%</span>}
        </div>
        <div className="space-y-1.5 px-1 py-3">
          <div className="flex items-start justify-between gap-2"><h3 className="line-clamp-2 text-sm font-medium leading-5">{pickLocalized(product.name, lang)}</h3><span className="shrink-0 text-[10px] font-medium uppercase tracking-wide text-[var(--mkt-ink-muted)]">{product.availability === 'in_stock' ? '●' : '○'}</span></div>
          <p className="text-xs text-[var(--mkt-ink-muted)]">{product.brand}</p>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="text-sm font-semibold">{formatMoney(product.price, lang === 'fr' ? 'fr' : 'en')}</span>{discount > 0 && <del className="text-xs text-[var(--mkt-ink-muted)]">{formatMoney(product.compareAtPrice!, lang === 'fr' ? 'fr' : 'en')}</del>}</div>
        </div>
      </Link>
    </article>
  );
}

export function ProductGrid({ products, masonry = false }: { products: Product[]; masonry?: boolean }) {
  const { lang } = useLanguage();
  const t = lang === 'fr' ? copy.fr : copy.en;
  if (!products.length) return <p className="rounded-2xl border border-dashed border-[var(--mkt-border)] px-6 py-10 text-center text-sm text-[var(--mkt-ink-muted)]">{t.empty}</p>;
  return <div className={masonry ? 'grid grid-cols-2 items-start gap-x-4 gap-y-7 md:grid-cols-4 md:gap-x-6' : 'grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4 md:gap-x-6'}>{products.map((product, i) => <ProductCard key={product.id} product={product} featured={masonry && i === 0} />)}</div>;
}

export function SectionHeading({ title, href }: { title: string; href?: string }) {
  const { lang } = useLanguage();
  const t = lang === 'fr' ? copy.fr : copy.en;
  const translations: Record<string, string> = { 'Explore by category': 'Explorer par catégorie', 'Curated collections': 'Collections choisies', 'Trending now': 'Tendances', 'New arrivals': 'Nouveautés', 'Most popular': 'Les plus populaires', 'Discover the collection': 'Découvrir la collection' };
  return <div className="mb-5 flex items-end justify-between gap-4"><h2 className="font-serif text-2xl tracking-tight sm:text-3xl">{lang === 'fr' ? translations[title] ?? title : title}</h2>{href && <Link href={href} className="mkt-focus-ring inline-flex items-center gap-1 text-sm font-medium text-[var(--mkt-blue)]">{t.all}<ArrowRight size={15} /></Link>}</div>;
}

export function MarketplaceIntro() {
  const { lang } = useLanguage();
  return <section className="rounded-[1.75rem] bg-[var(--mkt-blue-soft)] px-6 py-10 sm:px-12 sm:py-14"><p className="mb-3 text-xs font-semibold uppercase tracking-[.2em] text-[var(--mkt-blue)]">BeOneOfUs Marketplace</p><h1 className="max-w-2xl font-serif text-4xl leading-tight tracking-tight sm:text-6xl">{lang === 'fr' ? 'Une collection choisie pour le quotidien.' : 'A considered collection for everyday life.'}</h1></section>;
}

export function MarketplaceSearch({ value = '', action = '/marketplace/search', suggestions = [] }: { value?: string; action?: string; suggestions?: string[] }) {
  const { lang } = useLanguage();
  const t = lang === 'fr' ? copy.fr : copy.en;
  return <form action={action} role="search" className="flex min-w-0 items-center gap-3 rounded-xl border border-[var(--mkt-border)] bg-[var(--mkt-surface)] px-4 shadow-sm focus-within:ring-2 focus-within:ring-[var(--mkt-blue)]"><Search size={18} className="shrink-0 text-[var(--mkt-ink-muted)]" /><input name="q" defaultValue={value} list="marketplace-suggestions" placeholder={t.search} aria-label={t.search} className="h-12 min-w-0 flex-1 bg-transparent text-sm outline-none" /><datalist id="marketplace-suggestions">{suggestions.map((suggestion) => <option key={suggestion} value={suggestion} />)}</datalist><button className="rounded-lg bg-[var(--mkt-blue)] px-4 py-2 text-sm font-semibold text-white">{lang === 'fr' ? 'Rechercher' : 'Search'}</button></form>;
}

export function CategoryTiles({ categories }: { categories: Category[] }) {
  const { lang } = useLanguage();
  return <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">{categories.map((category) => <Link key={category.id} href={`/marketplace/category/${category.slug}`} className="mkt-focus-ring group relative flex min-h-32 items-end overflow-hidden rounded-2xl bg-[var(--mkt-surface-2)] p-4">{category.imageUrl && <Image src={category.imageUrl} alt="" fill sizes="(max-width: 640px) 50vw, 16vw" className="object-cover transition-transform duration-500 group-hover:scale-105" />}<span className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-900/10 to-transparent" /><span className="relative text-sm font-semibold text-white">{pickLocalized(category.name, lang)}</span></Link>)}</div>;
}

export function CollectionTiles({ collections }: { collections: Collection[] }) {
  const { lang } = useLanguage();
  return <div className="grid gap-4 sm:grid-cols-2">{collections.map((collection) => <Link key={collection.id} href={`/marketplace/search?collection=${collection.slug}`} className="mkt-focus-ring group relative flex min-h-56 items-end overflow-hidden rounded-2xl bg-[var(--mkt-surface-2)] p-6">{collection.coverImageUrl && <Image src={collection.coverImageUrl} alt="" fill sizes="(max-width: 640px) 100vw, 50vw" className="object-cover transition-transform duration-700 group-hover:scale-105" />}<span className="absolute inset-0 bg-gradient-to-t from-slate-950/75 to-transparent"/><span className="relative text-white"><span className="mb-2 block text-xs uppercase tracking-[.18em]">{lang === 'fr' ? 'Sélection' : 'Curated edit'}</span><strong className="font-serif text-2xl">{pickLocalized(collection.title, lang)}</strong><span className="mt-2 block text-sm text-white/80">{pickLocalized(collection.subtitle, lang)}</span></span></Link>)}</div>;
}

export function HeroBanner({ banner }: { banner: EditorialBanner }) {
  const { lang } = useLanguage();
  return <section className="relative flex min-h-[390px] items-end overflow-hidden rounded-[1.75rem] bg-slate-900 px-6 py-8 sm:min-h-[470px] sm:px-12 sm:py-12"><Image src={banner.imageUrl} alt="" fill priority sizes="100vw" className="object-cover opacity-80"/><div className="absolute inset-0 bg-gradient-to-r from-slate-950/80 via-slate-900/35 to-transparent"/><div className="relative max-w-xl text-white"><p className="mb-4 text-xs font-semibold uppercase tracking-[.2em] text-white/75">{pickLocalized(banner.eyebrow, lang)}</p><h1 className="font-serif text-4xl leading-tight tracking-tight sm:text-6xl">{pickLocalized(banner.title, lang)}</h1><p className="mt-4 max-w-md text-sm leading-6 text-white/80 sm:text-base">{pickLocalized(banner.subtitle, lang)}</p><Link href={banner.ctaHref} className="mkt-focus-ring mt-7 inline-flex items-center gap-2 rounded-lg bg-white px-5 py-3 text-sm font-semibold text-slate-950">{pickLocalized(banner.ctaLabel, lang)}<ArrowRight size={16}/></Link></div></section>;
}

export const discoveryCopy = copy;
