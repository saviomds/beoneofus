'use client';

import { useCallback, useEffect, useState } from 'react';
import { getCartAdapter } from '../adapters/registry';
import { toCartItem } from '../adapters/browserIntentAdapter';
import type { Cart, Product, ProductVariant } from '../types';
import { useMarketplaceIdentity } from './useMarketplaceIdentity';

function makeEmptyCart(identity: { userId?: string; guestSessionId?: string }): Cart {
  return {
    id: `cart-${identity.userId ?? identity.guestSessionId ?? 'guest'}`,
    customerType: identity.userId ? 'registered' : 'guest',
    userId: identity.userId,
    guestSessionId: identity.userId ? undefined : identity.guestSessionId,
    currency: 'RWF',
    items: [],
    sellerGroups: [],
    updatedAt: new Date().toISOString(),
  };
}

export function useMarketplaceCart() {
  const identity = useMarketplaceIdentity();
  const adapter = getCartAdapter();
  const [cart, setCart] = useState<Cart>(() => makeEmptyCart({}));
  const [loadedFor, setLoadedFor] = useState('');
  const [error, setError] = useState('');
  const storageIdentity = identity.userId ? `user:${identity.userId}` : `guest:${identity.guestSessionId ?? ''}`;

  useEffect(() => {
    if (!identity.ready) return;
    let active = true;
    const currentIdentity = { userId: identity.userId, guestSessionId: identity.guestSessionId };
    void adapter.getCart(currentIdentity).then((nextCart) => {
      if (active) {
        setCart(nextCart);
        setLoadedFor(storageIdentity);
      }
    }).catch(() => {
      if (active) {
        setCart(makeEmptyCart(currentIdentity));
        setError('Cart could not be loaded from this device.');
        setLoadedFor(storageIdentity);
      }
    });
    return () => { active = false; };
  }, [adapter, identity.ready, identity.userId, identity.guestSessionId, storageIdentity]);

  const persist = useCallback(async (nextCart: Cart) => {
    const result = await adapter.saveCart(nextCart);
    if (result.ok === true) {
      setCart(result.data);
      setError('');
      return true;
    }
    setError(result.error);
    return false;
  }, [adapter]);

  const add = useCallback(async (product: Product, variant: ProductVariant | undefined, quantity: number) => {
    if (!identity.ready) return false;
    const incoming = toCartItem(product, variant, quantity);
    if (incoming.maxStock < 1) {
      setError('This option is currently unavailable.');
      return false;
    }
    const existing = cart.items.find((item) => item.productId === incoming.productId && item.variantId === incoming.variantId);
    const updatedItems = existing
      ? cart.items.map((item) => item === existing ? { ...incoming, quantity: Math.min(incoming.maxStock, item.quantity + incoming.quantity) } : item)
      : [...cart.items, incoming];
    return persist({ ...cart, ...identity, customerType: identity.userId ? 'registered' : 'guest', items: updatedItems });
  }, [cart, identity, persist]);

  const setQuantity = useCallback(async (itemId: string, requested: number) => {
    const target = cart.items.find((item) => item.id === itemId);
    if (requested > 0 && target && target.maxStock < 1) {
      setError('This item is no longer available. Remove it from your cart.');
      return false;
    }
    const updatedItems = cart.items.flatMap((item) => {
      if (item.id !== itemId) return [item];
      if (requested <= 0) return [];
      return [{ ...item, quantity: Math.max(1, Math.min(Math.floor(requested), item.maxStock || 1)) }];
    });
    return persist({ ...cart, items: updatedItems });
  }, [cart, persist]);

  const remove = useCallback(async (itemId: string) => {
    return persist({ ...cart, items: cart.items.filter((item) => item.id !== itemId) });
  }, [cart, persist]);

  const replaceItems = useCallback(async (items: Cart['items']) => persist({ ...cart, items }), [cart, persist]);

  return { cart, ready: identity.ready && loadedFor === storageIdentity, error, add, setQuantity, remove, replaceItems };
}
