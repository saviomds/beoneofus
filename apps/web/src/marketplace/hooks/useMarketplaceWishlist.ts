'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { getWishlistAdapter } from '../adapters/registry';
import type { WishlistItem } from '../types';
import { useMarketplaceIdentity } from './useMarketplaceIdentity';

export function useMarketplaceWishlist() {
  const identity = useMarketplaceIdentity();
  const adapter = getWishlistAdapter();
  const [items, setItems] = useState<WishlistItem[]>([]);
  const [loadedFor, setLoadedFor] = useState('');
  const [error, setError] = useState('');
  const storageIdentity = identity.userId ? `user:${identity.userId}` : `guest:${identity.guestSessionId ?? ''}`;

  useEffect(() => {
    if (!identity.ready) return;
    let active = true;
    void adapter.getWishlist({ userId: identity.userId, guestSessionId: identity.guestSessionId }).then((wishlist) => {
      if (active) {
        setItems(wishlist);
        setLoadedFor(storageIdentity);
      }
    }).catch(() => {
      if (active) {
        setError('Wishlist could not be loaded from this device.');
        setLoadedFor(storageIdentity);
      }
    });
    return () => { active = false; };
  }, [adapter, identity.ready, identity.userId, identity.guestSessionId, storageIdentity]);

  const toggle = useCallback(async (productId: string, variantId?: string) => {
    if (!identity.ready) return;
    const exists = items.some((item) => item.productId === productId && item.variantId === variantId);
    const result = exists
      ? await adapter.removeItem(identity, productId, variantId)
      : await adapter.addItem(identity, productId, variantId);
    if (result.ok === true) {
      setItems(result.data);
      setError('');
    } else {
      setError(result.error);
    }
  }, [adapter, identity, items]);

  const productIds = useMemo(() => new Set(items.map((item) => item.productId)), [items]);
  return { items, productIds, ready: identity.ready && loadedFor === storageIdentity, error, toggle };
}
