'use client';

import Image from 'next/image';
import Link from 'next/link';
import { BadgeCheck, MapPin } from 'lucide-react';
import { useLanguage } from '../../lib/i18n';
import type { PaginatedResult, Product, SellerStorefront } from '../types';
import { pickLocalized } from '../services/i18n';
import { ProductGrid } from './Discovery';

export function SellerStorefrontClient({ seller, result }: { seller: SellerStorefront; result: PaginatedResult<Product> }) {
  const { lang } = useLanguage();
  const en = lang !== 'fr';
  return <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10">
    <section className="relative isolate flex min-h-56 items-end overflow-hidden rounded-[1.75rem] bg-[var(--mkt-blue)] p-6 sm:min-h-72 sm:p-10">{seller.bannerUrl && <Image src={seller.bannerUrl} alt="" fill priority sizes="100vw" className="-z-10 object-cover opacity-30"/>}<div className="max-w-3xl text-white"><p className="text-xs font-semibold uppercase tracking-[.2em] text-white/75">{en ? 'Official storefront' : 'Boutique officielle'}</p><h1 className="mt-3 font-serif text-4xl tracking-tight sm:text-5xl">{seller.displayName}</h1><p className="mt-4 max-w-2xl text-sm leading-6 text-white/85">{pickLocalized(seller.description, lang)}</p></div></section>
    <div className="-mt-7 relative z-10 flex flex-wrap items-center gap-4 rounded-2xl border border-[var(--mkt-border)] bg-[var(--mkt-surface)] p-4 shadow-sm sm:mx-8"><Image src={seller.logoUrl ?? '/logo.png'} alt={`${seller.displayName} logo`} width={64} height={64} className="rounded-full border border-[var(--mkt-border)] bg-white p-1"/><div className="min-w-0 flex-1"><p className="flex items-center gap-1.5 text-sm font-semibold"><BadgeCheck size={17} className="text-[var(--mkt-blue)]"/>{en ? 'Official BeOneOfUs seller' : 'Vendeur officiel BeOneOfUs'}</p><p className="mt-1 flex items-center gap-1 text-xs text-[var(--mkt-ink-muted)]"><MapPin size={13}/>{seller.fulfillmentOrigin}</p></div><Link href="/marketplace/search" className="mkt-focus-ring rounded-lg border border-[var(--mkt-border)] px-4 py-2 text-sm font-medium">{en ? 'Browse all' : 'Tout parcourir'}</Link></div>
    <div className="mt-12"><div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[.16em] text-[var(--mkt-blue)]">{en ? 'The collection' : 'La collection'}</p><h2 className="mt-2 font-serif text-3xl">{en ? 'Products from this store' : 'Produits de cette boutique'}</h2></div><span className="text-sm text-[var(--mkt-ink-muted)]">{result.total} {en ? 'items' : 'articles'}</span></div>{result.items.length ? <ProductGrid products={result.items}/> : <p className="rounded-2xl border border-dashed border-[var(--mkt-border)] p-10 text-center text-sm text-[var(--mkt-ink-muted)]">{en ? 'No active products are available from this store right now.' : 'Aucun produit actif disponible dans cette boutique pour le moment.'}</p>}</div>
    <section className="mt-12 rounded-2xl bg-[var(--mkt-surface-2)] p-6 sm:p-8"><h2 className="font-serif text-2xl">{en ? 'Delivery and service' : 'Livraison et service'}</h2><p className="mt-3 max-w-3xl text-sm leading-6 text-[var(--mkt-ink-secondary)]">{pickLocalized(seller.returnPolicySummary, lang)}</p><p className="mt-2 text-xs text-[var(--mkt-ink-muted)]">{en ? 'Fulfilled from' : 'Expédié depuis'} {seller.fulfillmentOrigin}</p></section>
  </div>;
}

export function SellerUnavailable() {
  const { lang } = useLanguage();
  const en = lang !== 'fr';
  return <div className="mx-auto max-w-3xl px-4 py-20 text-center"><h1 className="font-serif text-3xl">{en ? 'Storefront unavailable' : 'Boutique indisponible'}</h1><p className="mt-3 text-sm text-[var(--mkt-ink-muted)]">{en ? 'This seller does not have an active storefront.' : 'Ce vendeur ne dispose pas d’une boutique active.'}</p><Link href="/marketplace" className="mkt-focus-ring mt-6 inline-flex min-h-11 items-center rounded-lg bg-[var(--mkt-blue)] px-5 text-sm font-semibold text-white">{en ? 'Back to marketplace' : 'Retour au marketplace'}</Link></div>;
}
