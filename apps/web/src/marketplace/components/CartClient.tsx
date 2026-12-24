'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useMemo } from 'react';
import { AlertTriangle, ShoppingBag, Trash2 } from 'lucide-react';
import { useLanguage } from '../../lib/i18n';
import type { CartItem, Product } from '../types';
import { formatMoney } from '../services/money';
import { pickLocalized } from '../services/i18n';
import { useMarketplaceCart } from '../hooks/useMarketplaceCart';
import { useMarketplaceIdentity } from '../hooks/useMarketplaceIdentity';

const text = {
  en: { title: 'Your cart', local: 'Your cart is saved on this device. Sign in to associate it with your account; cloud sync is not connected yet.', account: 'This cart is saved to your account on this device. Cloud sync is not connected yet.', empty: 'Your cart is empty', browse: 'Browse products', loading: 'Loading your cart…', subtotal: 'Estimated subtotal', remove: 'Remove', quantity: 'Quantity', stock: 'Stock has changed', price: 'Price has changed', noCatalogue: 'Current catalogue availability and pricing could not be verified. Remove saved items or return when the catalogue is available.', unavailable: 'No active catalogue listing', adjust: 'Adjust quantity', continue: 'Continue browsing', item: 'item', items: 'items' },
  fr: { title: 'Votre panier', local: 'Votre panier est enregistré sur cet appareil. Connectez-vous pour l’associer à votre compte ; la synchronisation cloud n’est pas encore connectée.', account: 'Ce panier est enregistré sur cet appareil pour votre compte. La synchronisation cloud n’est pas encore connectée.', empty: 'Votre panier est vide', browse: 'Parcourir les produits', loading: 'Chargement de votre panier…', subtotal: 'Sous-total estimé', remove: 'Retirer', quantity: 'Quantité', stock: 'Le stock a changé', price: 'Le prix a changé', noCatalogue: 'Le stock et le prix actuels n’ont pas pu être vérifiés. Retirez les articles ou revenez lorsque le catalogue sera disponible.', unavailable: 'Aucune fiche active au catalogue', adjust: 'Ajuster la quantité', continue: 'Continuer', item: 'article', items: 'articles' },
};

function currentCartItem(item: CartItem, product: Product | undefined): CartItem {
  if (!product) return { ...item, stockWarning: 'unverified' };
  const variant = product.variants.find((candidate) => candidate.id === item.variantId && candidate.isActive);
  if (item.variantId && !variant) return { ...item, maxStock: 0, stockWarning: 'variant_unavailable' };
  const available = Math.max(0, (variant?.stockQuantity ?? product.stockQuantity) - (variant?.reservedQuantity ?? product.reservedQuantity));
  const price = variant?.price ?? product.price;
  const priceChanged = price.currency !== item.unitPrice.currency || price.amountMinor !== item.unitPrice.amountMinor;
  return {
    ...item,
    name: product.name,
    sku: variant?.sku ?? product.sku,
    variantLabel: variant?.title,
    imageUrl: (variant?.images.find((image) => image.isPrimary) ?? product.images.find((image) => image.isPrimary) ?? product.images[0])?.url ?? '',
    unitPrice: price,
    compareAtPrice: variant?.compareAtPrice ?? product.compareAtPrice,
    maxStock: available,
    priceChanged: priceChanged || Boolean(item.priceChanged),
    previousUnitPrice: priceChanged ? item.previousUnitPrice ?? item.unitPrice : item.previousUnitPrice,
    stockWarning: available < 1 ? 'out_of_stock' : item.quantity > available ? 'quantity_exceeds_stock' : undefined,
  };
}

export function CartClient({ products }: { products: Product[] }) {
  const { lang } = useLanguage();
  const en = lang !== 'fr';
  const labels = en ? text.en : text.fr;
  const identity = useMarketplaceIdentity();
  const cartState = useMarketplaceCart();
  const catalog = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);
  const hasCatalog = products.length > 0;

  useEffect(() => {
    if (!cartState.ready || !hasCatalog || cartState.cart.items.length === 0) return;
    const refreshed = cartState.cart.items.map((item) => currentCartItem(item, catalog.get(item.productId)));
    if (JSON.stringify(refreshed) !== JSON.stringify(cartState.cart.items)) void cartState.replaceItems(refreshed);
  }, [cartState, catalog, hasCatalog]);

  const totalsAreVerifiable = hasCatalog && cartState.cart.items.every((item) => {
    const product = catalog.get(item.productId);
    return Boolean(product && (!item.variantId || product.variants.some((variant) => variant.id === item.variantId && variant.isActive)));
  });
  const subtotalMinor = cartState.cart.items.reduce((sum, item) => sum + item.unitPrice.amountMinor * item.quantity, 0);
  const currency = cartState.cart.currency;

  if (!identity.ready || !cartState.ready) return <div className="mx-auto max-w-7xl px-4 py-16 text-sm text-[var(--mkt-ink-muted)]">{labels.loading}</div>;
  return <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
    <div className="mb-8"><p className="mb-2 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[.18em] text-[var(--mkt-blue)]"><ShoppingBag size={14}/>{en ? 'Shopping' : 'Achats'}</p><h1 className="font-serif text-4xl tracking-tight">{labels.title}</h1><p className="mt-3 max-w-2xl text-sm text-[var(--mkt-ink-muted)]">{identity.userId ? labels.account : labels.local}</p></div>
    {cartState.error && <p role="alert" className="mb-4 text-sm text-red-700">{cartState.error}</p>}
    {!cartState.cart.items.length ? <div className="rounded-2xl border border-dashed border-[var(--mkt-border)] p-12 text-center"><ShoppingBag size={25} className="mx-auto text-[var(--mkt-ink-muted)]"/><h2 className="mt-4 font-serif text-2xl">{labels.empty}</h2><Link href="/marketplace/search" className="mkt-focus-ring mt-5 inline-flex min-h-11 items-center rounded-lg bg-[var(--mkt-blue)] px-5 text-sm font-semibold text-white">{labels.browse}</Link></div> : <div className="grid items-start gap-8 lg:grid-cols-[1fr_340px]">
      <div className="space-y-4">{!hasCatalog && <div role="status" className="flex gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100"><AlertTriangle size={18} className="mt-0.5 shrink-0"/>{labels.noCatalogue}</div>}{cartState.cart.items.map((item) => {
        const product = catalog.get(item.productId);
        const oldPrice = item.previousUnitPrice;
        return <article key={item.id} className="grid grid-cols-[88px_1fr] gap-4 rounded-2xl border border-[var(--mkt-border)] bg-[var(--mkt-surface)] p-3 sm:grid-cols-[120px_1fr_auto] sm:p-4">
          <div className="relative aspect-square overflow-hidden rounded-xl bg-[var(--mkt-surface-2)]">{product && item.imageUrl ? <Image src={item.imageUrl} alt={pickLocalized(product.images[0]?.alt ?? product.name, lang)} fill sizes="120px" className="object-cover"/> : <div className="grid h-full place-items-center px-2 text-center text-[10px] text-[var(--mkt-ink-muted)]">{labels.unavailable}</div>}</div>
          <div className="min-w-0"><h2 className="font-medium leading-5">{product ? <Link href={`/marketplace/product/${product.slug}`} className="mkt-focus-ring hover:text-[var(--mkt-blue)]">{pickLocalized(product.name, lang)}</Link> : labels.unavailable}</h2><p className="mt-1 text-xs text-[var(--mkt-ink-muted)]">{product?.brand ?? ''}{item.variantLabel ? ` · ${pickLocalized(item.variantLabel, lang)}` : ''}</p>{product && item.stockWarning !== 'variant_unavailable' && <p className="mt-2 text-sm font-semibold">{formatMoney(item.unitPrice, lang === 'fr' ? 'fr' : 'en')}{oldPrice && <del className="ml-2 text-xs font-normal text-[var(--mkt-ink-muted)]">{formatMoney(oldPrice, lang === 'fr' ? 'fr' : 'en')}</del>}</p>}
            {item.priceChanged && <p className="mt-2 flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300"><AlertTriangle size={13}/>{labels.price}</p>}
            {item.stockWarning && <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-amber-700 dark:text-amber-300"><span className="flex items-center gap-1.5"><AlertTriangle size={13}/>{!product || item.stockWarning === 'out_of_stock' || item.stockWarning === 'variant_unavailable' ? labels.unavailable : labels.stock}</span>{item.maxStock > 0 && <button type="button" onClick={() => void cartState.setQuantity(item.id, item.maxStock)} className="underline">{labels.adjust}: {item.maxStock}</button>}</div>}
            <div className="mt-3 flex items-center gap-3"><label className="text-xs text-[var(--mkt-ink-muted)]">{labels.quantity}<select aria-label={`${labels.quantity}: ${product ? pickLocalized(product.name, lang) : labels.unavailable}`} value={item.quantity} onChange={(event) => void cartState.setQuantity(item.id, Number(event.target.value))} disabled={!product || item.maxStock < 1} className="mkt-focus-ring ml-2 h-9 rounded-lg border border-[var(--mkt-border)] bg-[var(--mkt-surface)] px-2 text-sm">{item.quantity > Math.max(1, Math.min(item.maxStock || 1, 10)) && <option value={item.quantity}>{item.quantity}</option>}{Array.from({ length: Math.max(1, Math.min(item.maxStock || 1, 10)) }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}</select></label><button type="button" onClick={() => void cartState.remove(item.id)} className="mkt-focus-ring inline-flex min-h-9 items-center gap-1.5 text-xs text-[var(--mkt-ink-muted)] hover:text-red-600"><Trash2 size={14}/>{labels.remove}</button></div>
          </div>
        </article>;
      })}</div>
      <aside className="rounded-2xl border border-[var(--mkt-border)] bg-[var(--mkt-surface)] p-5 lg:sticky lg:top-24"><p className="text-sm text-[var(--mkt-ink-muted)]">{cartState.cart.items.length} {cartState.cart.items.length === 1 ? labels.item : labels.items}</p><div className="mt-4 flex justify-between gap-3 border-t border-[var(--mkt-border)] pt-4"><span className="text-sm font-medium">{labels.subtotal}</span><span className="text-sm font-semibold">{totalsAreVerifiable ? formatMoney({ amountMinor: subtotalMinor, currency }, lang === 'fr' ? 'fr' : 'en') : '—'}</span></div>{!totalsAreVerifiable && <p className="mt-3 text-xs leading-5 text-[var(--mkt-ink-muted)]">{labels.noCatalogue}</p>}<Link href="/marketplace/search" className="mkt-focus-ring mt-5 flex min-h-11 items-center justify-center rounded-lg border border-[var(--mkt-border)] px-4 text-sm font-medium">{labels.continue}</Link></aside>
    </div>}
  </div>;
}
