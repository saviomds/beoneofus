'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Heart, Trash2 } from 'lucide-react';
import { useLanguage } from '../../lib/i18n';
import type { Product } from '../types';
import { formatMoney } from '../services/money';
import { pickLocalized } from '../services/i18n';
import { useMarketplaceIdentity } from '../hooks/useMarketplaceIdentity';
import { useMarketplaceWishlist } from '../hooks/useMarketplaceWishlist';

export function WishlistClient({ products }: { products: Product[] }) {
  const { lang } = useLanguage();
  const en = lang !== 'fr';
  const identity = useMarketplaceIdentity();
  const wishlist = useMarketplaceWishlist();
  const productMap = new Map(products.map((product) => [product.id, product]));
  const currencyLocale = lang === 'fr' ? 'fr' : 'en';

  if (!identity.ready || !wishlist.ready) return <div className="mx-auto max-w-7xl px-4 py-16 text-sm text-[var(--mkt-ink-muted)]">{en ? 'Loading your saved items…' : 'Chargement de vos articles enregistrés…'}</div>;
  return <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4"><div><p className="mb-2 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[.18em] text-[var(--mkt-blue)]"><Heart size={14}/>{en ? 'Your collection' : 'Votre sélection'}</p><h1 className="font-serif text-4xl tracking-tight">{en ? 'Wishlist' : 'Favoris'}</h1><p className="mt-3 max-w-xl text-sm text-[var(--mkt-ink-muted)]">{identity.userId ? (en ? 'Saved to this account on this device. Cloud sync will be available when Marketplace storage is connected.' : 'Enregistré pour ce compte sur cet appareil. La synchronisation cloud sera disponible après connexion du stockage Marketplace.') : (en ? 'Your saved items stay on this device. Sign in to associate this list with your account.' : 'Vos articles restent sur cet appareil. Connectez-vous pour associer cette liste à votre compte.')}</p></div><Link href={identity.userId ? '/marketplace/search' : '/login'} className="mkt-focus-ring rounded-lg border border-[var(--mkt-border)] px-4 py-2 text-sm font-medium">{identity.userId ? (en ? 'Continue browsing' : 'Continuer') : (en ? 'Sign in' : 'Se connecter')}</Link></div>
    {wishlist.error && <p role="alert" className="mb-4 text-sm text-red-700">{wishlist.error}</p>}
    {!wishlist.items.length ? <div className="rounded-2xl border border-dashed border-[var(--mkt-border)] p-12 text-center"><Heart size={24} className="mx-auto text-[var(--mkt-ink-muted)]"/><h2 className="mt-4 font-serif text-2xl">{en ? 'Nothing saved yet' : 'Aucun favori pour le moment'}</h2><p className="mt-2 text-sm text-[var(--mkt-ink-muted)]">{en ? 'Use “Add to wishlist” on a product to keep it here.' : 'Utilisez « Ajouter aux favoris » sur un produit pour le retrouver ici.'}</p><Link href="/marketplace/search" className="mkt-focus-ring mt-5 inline-flex min-h-11 items-center rounded-lg bg-[var(--mkt-blue)] px-5 text-sm font-semibold text-white">{en ? 'Browse products' : 'Parcourir les produits'}</Link></div> : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{wishlist.items.map((item) => {
      const product = productMap.get(item.productId);
      return <article key={`${item.productId}:${item.variantId ?? ''}`} className="overflow-hidden rounded-2xl border border-[var(--mkt-border)] bg-[var(--mkt-surface)]">
        <div className="relative aspect-[1.2] bg-[var(--mkt-surface-2)]">{product && (product.images[0]?.url ? <Image src={product.images[0].url} alt={pickLocalized(product.images[0].alt, lang)} fill sizes="(max-width: 640px) 100vw, 33vw" className="object-cover"/> : <div className="grid h-full place-items-center text-sm text-[var(--mkt-ink-muted)]">{en ? 'Image unavailable' : 'Image indisponible'}</div>)}{!product && <div className="grid h-full place-items-center px-5 text-center text-sm text-[var(--mkt-ink-muted)]">{en ? 'Current catalogue listing could not be verified.' : 'La fiche actuelle du catalogue n’a pas pu être vérifiée.'}</div>}</div>
        <div className="space-y-3 p-4">{product ? <><Link href={`/marketplace/product/${product.slug}`} className="mkt-focus-ring block font-medium leading-5 hover:text-[var(--mkt-blue)]">{pickLocalized(product.name, lang)}</Link><p className="text-xs text-[var(--mkt-ink-muted)]">{product.brand}</p><p className="text-sm font-semibold">{formatMoney(product.price, currencyLocale)}</p></> : <p className="text-sm text-[var(--mkt-ink-muted)]">{en ? 'Saved item' : 'Article enregistré'}</p>}<button type="button" onClick={() => void wishlist.toggle(item.productId, item.variantId)} className="mkt-focus-ring inline-flex min-h-10 items-center gap-2 text-sm text-[var(--mkt-ink-muted)] hover:text-red-600"><Trash2 size={15}/>{en ? 'Remove' : 'Retirer'}</button></div>
      </article>;
    })}</div>}
  </div>;
}
