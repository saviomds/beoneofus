'use client';

import { Heart } from 'lucide-react';
import { useLanguage } from '../../lib/i18n';
import { useMarketplaceWishlist } from '../hooks/useMarketplaceWishlist';

export function WishlistToggle({ productId, variantId }: { productId: string; variantId?: string }) {
  const { lang } = useLanguage();
  const wishlist = useMarketplaceWishlist();
  const saved = wishlist.productIds.has(productId);
  const en = lang !== 'fr';
  return <div className="space-y-1"><button type="button" disabled={!wishlist.ready} aria-pressed={saved} onClick={() => void wishlist.toggle(productId, variantId)} className="mkt-focus-ring inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--mkt-border)] bg-[var(--mkt-surface)] px-4 text-sm font-medium hover:border-[var(--mkt-blue)] disabled:opacity-50"><Heart size={17} className={saved ? 'fill-[var(--mkt-blue)] text-[var(--mkt-blue)]' : ''}/>{saved ? (en ? 'Saved to wishlist' : 'Ajouté aux favoris') : (en ? 'Add to wishlist' : 'Ajouter aux favoris')}</button>{wishlist.error && <p role="alert" className="text-xs text-red-600">{wishlist.error}</p>}</div>;
}
