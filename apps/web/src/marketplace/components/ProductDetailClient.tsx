'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useState } from 'react';
import { Check, ChevronRight, ShieldCheck, Truck } from 'lucide-react';
import { useLanguage } from '../../lib/i18n';
import type { Product, Review } from '../types';
import { pickLocalized } from '../services/i18n';
import { formatMoney } from '../services/money';
import { ProductGrid, SectionHeading } from './Discovery';
import { ProductGallery } from './ProductGallery';
import { WishlistToggle } from './WishlistToggle';
import { useMarketplaceCart } from '../hooks/useMarketplaceCart';

const labels = {
  en: { details: 'Product details', features: 'Details that make a difference', specs: 'Specifications', reviews: 'Customer reviews', none: 'No customer reviews yet.', related: 'You may also like', seller: 'Sold by', stock: 'Available', unavailable: 'Currently unavailable', sku: 'SKU', qty: 'Quantity', add: 'Add to cart', added: 'Added to cart', addFailed: 'This quantity is not currently available.', shipping: 'Delivery options are shown at checkout.', verified: 'Official BeOneOfUs Store', secure: 'Secure checkout is handled in the next phase.', brand: 'Brand', option: 'Choose', save: 'Choose a product option' },
  fr: { details: 'Détails du produit', features: 'Les détails qui font la différence', specs: 'Caractéristiques', reviews: 'Avis clients', none: 'Aucun avis client pour le moment.', related: 'Vous aimerez aussi', seller: 'Vendu par', stock: 'Disponible', unavailable: 'Actuellement indisponible', sku: 'Référence', qty: 'Quantité', add: 'Ajouter au panier', added: 'Ajouté au panier', addFailed: 'Cette quantité n’est pas disponible.', shipping: 'Les options de livraison seront affichées à l’étape de commande.', verified: 'Boutique officielle BeOneOfUs', secure: 'Le paiement sécurisé sera disponible dans une prochaine phase.', brand: 'Marque', option: 'Choisir', save: 'Choisissez une option' },
};

export function ProductUnavailable() {
  const { lang } = useLanguage();
  const en = lang !== 'fr';
  return <div className="mx-auto max-w-3xl px-4 py-20 text-center"><p className="text-xs font-semibold uppercase tracking-[.18em] text-[var(--mkt-blue)]">BeOneOfUs Marketplace</p><h1 className="mt-3 font-serif text-3xl">{en ? 'This product is not available' : 'Ce produit est indisponible'}</h1><p className="mt-3 text-sm text-[var(--mkt-ink-muted)]">{en ? 'We could not find a current catalogue listing for this product.' : 'Aucune fiche active de ce produit n’a été trouvée dans le catalogue.'}</p><Link href="/marketplace/search" className="mkt-focus-ring mt-6 inline-flex min-h-11 items-center rounded-lg bg-[var(--mkt-blue)] px-5 text-sm font-semibold text-white">{en ? 'Browse the catalogue' : 'Parcourir le catalogue'}</Link></div>;
}

export function ProductDetailClient({ product, related, reviews }: { product: Product; related: Product[]; reviews: Review[] }) {
  const { lang } = useLanguage();
  const t = lang === 'fr' ? labels.fr : labels.en;
  const variants = product.variants.filter((variant) => variant.isActive);
  const [selectedVariantId, setSelectedVariantId] = useState(variants[0]?.id);
  const [quantity, setQuantity] = useState(1);
  const [notice, setNotice] = useState('');
  const cart = useMarketplaceCart();
  const variant = variants.find((item) => item.id === selectedVariantId);
  const optionKeys = [...new Set(variants.flatMap((item) => Object.keys(item.options)))];
  const available = Math.max(0, (variant?.stockQuantity ?? product.stockQuantity) - (variant?.reservedQuantity ?? product.reservedQuantity));
  const price = variant?.price ?? product.price;
  const compareAtPrice = variant?.compareAtPrice ?? product.compareAtPrice;
  const images = variant?.images.length ? variant.images : product.images;
  const options = (key: string) => [...new Set(variants.map((item) => item.options[key]).filter(Boolean))];
  const en = lang !== 'fr';

  const chooseOption = (key: string, value: string) => {
    const match = variants.find((item) => item.options[key] === value);
    if (match) {
      setSelectedVariantId(match.id);
      setQuantity(1);
    }
  };

  const addToCart = async () => {
    const added = await cart.add(product, variant, quantity);
    if (added) setNotice(t.added);
    else setNotice(cart.error || t.addFailed);
  };

  return <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10">
    <nav aria-label={en ? 'Breadcrumb' : 'Fil d’Ariane'} className="mb-6 flex items-center gap-2 text-xs text-[var(--mkt-ink-muted)]"><Link href="/marketplace" className="hover:text-[var(--mkt-blue)]">Marketplace</Link><ChevronRight size={13}/><Link href={`/marketplace/category/${product.categorySlug}`} className="hover:text-[var(--mkt-blue)]">{product.categorySlug.replaceAll('-', ' ')}</Link><ChevronRight size={13}/><span className="line-clamp-1 text-[var(--mkt-ink)]">{pickLocalized(product.name, lang)}</span></nav>
    <section className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.08fr)_minmax(360px,.92fr)] lg:gap-14">
      <ProductGallery key={variant?.id ?? 'default'} images={images} label={pickLocalized(product.name, lang)}/>
      <div className="space-y-5 lg:sticky lg:top-24">
        <div><p className="text-xs font-semibold uppercase tracking-[.16em] text-[var(--mkt-blue)]">{product.brand}</p><h1 className="mt-2 font-serif text-3xl leading-tight tracking-tight sm:text-4xl">{pickLocalized(product.name, lang)}</h1><p className="mt-3 text-sm leading-6 text-[var(--mkt-ink-secondary)]">{pickLocalized(product.shortDescription, lang)}</p></div>
        <div className="border-y border-[var(--mkt-border)] py-4"><div className="flex flex-wrap items-baseline gap-3"><span className="text-2xl font-semibold">{formatMoney(price, lang === 'fr' ? 'fr' : 'en')}</span>{compareAtPrice && compareAtPrice.amountMinor > price.amountMinor && <><del className="text-sm text-[var(--mkt-ink-muted)]">{formatMoney(compareAtPrice, lang === 'fr' ? 'fr' : 'en')}</del><span className="text-xs font-semibold text-[var(--mkt-blue)]">{Math.round((1 - price.amountMinor / compareAtPrice.amountMinor) * 100)}% {en ? 'off' : 'de réduction'}</span></>}</div><p className={`mt-2 inline-flex items-center gap-1.5 text-sm ${available > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>{available > 0 ? <><Check size={15}/>{t.stock}: {available}</> : t.unavailable}</p><p className="mt-1 text-xs text-[var(--mkt-ink-muted)]">{t.sku}: {variant?.sku ?? product.sku}</p></div>
        {optionKeys.map((key) => <label key={key} className="block text-sm font-medium capitalize">{key}<select value={variant?.options[key] ?? ''} onChange={(event) => chooseOption(key, event.target.value)} className="mkt-focus-ring mt-2 block h-11 w-full rounded-lg border border-[var(--mkt-border)] bg-[var(--mkt-surface)] px-3 text-sm">{options(key).map((value) => <option key={value} value={value}>{value}</option>)}</select></label>)}
        <div className="flex flex-wrap items-end gap-3"><label className="text-sm font-medium">{t.qty}<select aria-label={t.qty} value={quantity} onChange={(event) => setQuantity(Number(event.target.value))} disabled={available < 1} className="mkt-focus-ring mt-2 block h-11 min-w-20 rounded-lg border border-[var(--mkt-border)] bg-[var(--mkt-surface)] px-3">{Array.from({ length: Math.min(available, 10) }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}</select></label><button type="button" disabled={available < 1 || !cart.ready} onClick={() => void addToCart()} className="mkt-focus-ring min-h-11 flex-1 rounded-lg bg-[var(--mkt-blue)] px-5 text-sm font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50">{t.add}</button></div>
        <div aria-live="polite" className="min-h-5 text-sm">{notice && <p className={notice === t.added ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700'}>{notice} {notice === t.added && <Link className="underline" href="/marketplace/cart">{en ? 'View cart' : 'Voir le panier'}</Link>}</p>}{cart.error && !notice && <p role="alert" className="text-red-700">{cart.error}</p>}</div>
        <WishlistToggle productId={product.id} variantId={variant?.id}/>
        <div className="grid gap-3 rounded-xl bg-[var(--mkt-surface-2)] p-4 text-sm"><p className="flex items-start gap-2"><Truck size={17} className="mt-0.5 shrink-0 text-[var(--mkt-blue)]"/>{t.shipping}</p><p className="flex items-start gap-2"><ShieldCheck size={17} className="mt-0.5 shrink-0 text-[var(--mkt-blue)]"/>{t.secure}</p><Link href={`/marketplace/seller/${product.seller.slug}`} className="flex items-center gap-2 text-[var(--mkt-blue)]"><Image src={product.seller.logoUrl ?? '/logo.png'} alt="" width={24} height={24} className="rounded-full"/>{t.seller}: {product.seller.displayName}</Link></div>
      </div>
    </section>
    <section className="mt-14 grid gap-10 border-t border-[var(--mkt-border)] pt-10 lg:grid-cols-2"><div><h2 className="font-serif text-2xl">{t.details}</h2><p className="mt-4 whitespace-pre-line text-sm leading-7 text-[var(--mkt-ink-secondary)]">{pickLocalized(product.description, lang)}</p><h3 className="mt-7 text-sm font-semibold">{t.features}</h3><ul className="mt-3 space-y-2">{product.features.map((feature, index) => <li key={index} className="flex gap-2 text-sm leading-6"><Check size={16} className="mt-1 shrink-0 text-[var(--mkt-blue)]"/>{pickLocalized(feature, lang)}</li>)}</ul></div><div><h2 className="font-serif text-2xl">{t.specs}</h2><dl className="mt-4 divide-y divide-[var(--mkt-border)]">{product.specifications.map((spec) => <div key={spec.key} className="grid grid-cols-[minmax(100px,.7fr)_1fr] gap-4 py-3 text-sm"><dt className="text-[var(--mkt-ink-muted)]">{pickLocalized(spec.label, lang)}</dt><dd>{pickLocalized(spec.value, lang)}</dd></div>)}<div className="grid grid-cols-[minmax(100px,.7fr)_1fr] gap-4 py-3 text-sm"><dt className="text-[var(--mkt-ink-muted)]">{t.brand}</dt><dd>{product.brand}</dd></div><div className="grid grid-cols-[minmax(100px,.7fr)_1fr] gap-4 py-3 text-sm"><dt className="text-[var(--mkt-ink-muted)]">{t.sku}</dt><dd>{variant?.sku ?? product.sku}</dd></div></dl></div></section>
    <section className="mt-14 border-t border-[var(--mkt-border)] pt-10"><SectionHeading title={t.reviews}/>{reviews.length ? <div className="grid gap-4 md:grid-cols-2">{reviews.map((review) => <article key={review.id} className="rounded-xl border border-[var(--mkt-border)] p-5"><div className="font-medium">{review.title}</div><p className="mt-2 text-sm">{review.body}</p><p className="mt-3 text-xs text-[var(--mkt-ink-muted)]">{review.authorName}{review.isVerifiedPurchase ? ` · ${en ? 'Verified purchase' : 'Achat vérifié'}` : ''}</p></article>)}</div> : <p className="rounded-xl border border-dashed border-[var(--mkt-border)] p-6 text-sm text-[var(--mkt-ink-muted)]">{t.none}</p>}</section>
    {!!related.length && <section className="mt-14 border-t border-[var(--mkt-border)] pt-10"><SectionHeading title={t.related}/><ProductGrid products={related}/></section>}
  </div>;
}
