import { groupCartItemsBySeller } from '../services/pricing';
import type { Cart, CartItem, Product, ProductVariant, ServiceResult, WishlistItem } from '../types';
import type { CartAdapter, WishlistAdapter } from './contracts';
import { isMarketplaceMockMode } from '../services/featureFlag';

const WISHLIST_PREFIX = 'boo_marketplace_wishlist_v1:';
const CART_PREFIX = 'boo_marketplace_cart_v1:';
const GUEST_SESSION_KEY = 'boo_marketplace_guest_session_v1';

export function getOrCreateGuestSessionId(): string {
  if (!storageAvailable()) return 'server';
  try {
    let id = window.localStorage.getItem(GUEST_SESSION_KEY);
    if (!id) {
      id = typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `guest-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      window.localStorage.setItem(GUEST_SESSION_KEY, id);
    }
    return id;
  } catch {
    return `guest-volatile-${Date.now()}`;
  }
}

function storageAvailable(): boolean {
  try {
    return typeof window !== 'undefined' && !!window.localStorage;
  } catch {
    return false;
  }
}

function identityKey(identity: { userId?: string; guestSessionId?: string }): string {
  return identity.userId ? `user:${identity.userId}` : `guest:${identity.guestSessionId ?? 'unassigned'}`;
}

function readJson<T>(key: string, fallback: T): T {
  if (!storageAvailable()) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) as T : fallback;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): boolean {
  if (!storageAvailable()) return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function emptyCart(identity: { userId?: string; guestSessionId?: string }): Cart {
  return {
    id: `cart-${identityKey(identity)}`,
    customerType: identity.userId ? 'registered' : 'guest',
    userId: identity.userId,
    guestSessionId: identity.userId ? undefined : identity.guestSessionId,
    currency: 'RWF',
    items: [],
    sellerGroups: [],
    updatedAt: new Date().toISOString(),
  };
}

function persistCart(cart: Cart): boolean {
  const identity = { userId: cart.userId, guestSessionId: cart.guestSessionId };
  const normalized: Cart = {
    ...cart,
    customerType: cart.userId ? 'registered' : 'guest',
    sellerGroups: groupCartItemsBySeller(cart.items, cart.currency),
    updatedAt: new Date().toISOString(),
  };
  return writeJson(`${CART_PREFIX}${identityKey(identity)}`, normalized);
}

export function mergeCartItems(existing: CartItem[], incoming: CartItem[]): CartItem[] {
  const merged = new Map<string, CartItem>();
  for (const item of [...existing, ...incoming]) {
    const key = `${item.productId}:${item.variantId ?? ''}`;
    const prior = merged.get(key);
    if (!prior) {
      merged.set(key, {
        ...item,
        quantity: item.maxStock > 0 ? Math.min(item.quantity, item.maxStock) : item.quantity,
        stockWarning: item.maxStock < 1 ? 'out_of_stock' : item.quantity > item.maxStock ? 'quantity_exceeds_stock' : item.stockWarning,
      });
    } else {
      const maxStock = Math.min(prior.maxStock, item.maxStock);
      const combinedQuantity = prior.quantity + item.quantity;
      merged.set(key, {
        ...prior,
        quantity: maxStock > 0 ? Math.min(maxStock, combinedQuantity) : combinedQuantity,
        maxStock,
        stockWarning: maxStock < 1 ? 'out_of_stock' : combinedQuantity > maxStock ? 'quantity_exceeds_stock' : undefined,
      });
    }
  }
  return [...merged.values()].filter((item) => item.quantity > 0);
}

export function toCartItem(product: Product, variant: ProductVariant | undefined, quantity: number): CartItem {
  const available = Math.max(0, (variant?.stockQuantity ?? product.stockQuantity) - (variant?.reservedQuantity ?? product.reservedQuantity));
  return {
    id: `ci-${product.id}-${variant?.id ?? 'default'}`,
    productId: product.id,
    variantId: variant?.id,
    sellerId: product.seller.id,
    sellerSlug: product.seller.slug,
    sellerName: product.seller.displayName,
    slug: product.slug,
    name: product.name,
    variantLabel: variant?.title,
    sku: variant?.sku ?? product.sku,
    imageUrl: (variant?.images.find((image) => image.isPrimary) ?? product.images.find((image) => image.isPrimary) ?? product.images[0])?.url ?? '',
    unitPrice: variant?.price ?? product.price,
    compareAtPrice: variant?.compareAtPrice ?? product.compareAtPrice,
    quantity: Math.max(1, Math.min(quantity, available)),
    maxStock: available,
    taxCategory: product.taxCategory,
    weightGrams: variant?.weightGrams,
  };
}

export class BrowserIntentAdapter implements CartAdapter, WishlistAdapter {
  private async serverRequest<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    const { supabase } = await import('../../app/supabaseClient.js');
    const { data } = await supabase.auth.getSession();
    const headers = new Headers({ 'Content-Type': 'application/json' });
    if (data.session?.access_token) headers.set('Authorization', `Bearer ${data.session.access_token}`);
    const response = await fetch(path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      credentials: 'same-origin',
    });
    const result = await response.json().catch(() => ({})) as { error?: string } & T;
    if (!response.ok) throw new Error(result.error ?? 'Marketplace storage is unavailable.');
    return result;
  }

  async getWishlist(identity: { userId?: string; guestSessionId?: string }): Promise<WishlistItem[]> {
    if (!isMarketplaceMockMode()) {
      const result = await this.serverRequest<{ items: WishlistItem[] }>('/api/marketplace/wishlist');
      return result.items;
    }
    return readJson(`${WISHLIST_PREFIX}${identityKey(identity)}`, [] as WishlistItem[]);
  }

  async addItem(identity: { userId?: string; guestSessionId?: string }, productId: string, variantId?: string): Promise<ServiceResult<WishlistItem[]>> {
    if (!isMarketplaceMockMode()) {
      try {
        const result = await this.serverRequest<{ items: WishlistItem[] }>('/api/marketplace/wishlist', 'POST', { action: 'add', productId, variantId });
        return { ok: true, data: result.items };
      } catch (error) {
        return { ok: false, code: 'server_unavailable', error: error instanceof Error ? error.message : 'Wishlist could not be saved.' };
      }
    }
    const items = await this.getWishlist(identity);
    if (!items.some((item) => item.productId === productId && item.variantId === variantId)) {
      items.unshift({ id: `wi-${productId}-${variantId ?? 'default'}`, userId: identity.userId, guestSessionId: identity.userId ? undefined : identity.guestSessionId, productId, variantId, addedAt: new Date().toISOString() });
    }
    return writeJson(`${WISHLIST_PREFIX}${identityKey(identity)}`, items)
      ? { ok: true, data: items }
      : { ok: false, code: 'storage_unavailable', error: 'Wishlist could not be saved on this device.' };
  }

  async removeItem(identity: { userId?: string; guestSessionId?: string }, productId: string, variantId?: string): Promise<ServiceResult<WishlistItem[]>> {
    if (!isMarketplaceMockMode()) {
      try {
        const result = await this.serverRequest<{ items: WishlistItem[] }>('/api/marketplace/wishlist', 'POST', { action: 'remove', productId, variantId });
        return { ok: true, data: result.items };
      } catch (error) {
        return { ok: false, code: 'server_unavailable', error: error instanceof Error ? error.message : 'Wishlist could not be updated.' };
      }
    }
    const items = (await this.getWishlist(identity)).filter((item) => item.productId !== productId || item.variantId !== variantId);
    return writeJson(`${WISHLIST_PREFIX}${identityKey(identity)}`, items)
      ? { ok: true, data: items }
      : { ok: false, code: 'storage_unavailable', error: 'Wishlist could not be updated on this device.' };
  }

  async mergeGuestWishlist(guestSessionId: string, userId: string): Promise<ServiceResult<WishlistItem[]>> {
    if (!isMarketplaceMockMode()) {
      try {
        await this.serverRequest<{ merged: boolean }>('/api/marketplace/merge', 'POST', {});
        const result = await this.serverRequest<{ items: WishlistItem[] }>('/api/marketplace/wishlist');
        return { ok: true, data: result.items };
      } catch (error) {
        return { ok: false, code: 'server_unavailable', error: error instanceof Error ? error.message : 'Wishlist could not be merged.' };
      }
    }
    const guestIdentity = { guestSessionId };
    const userIdentity = { userId };
    const guest = await this.getWishlist(guestIdentity);
    const current = await this.getWishlist(userIdentity);
    const keys = new Set(current.map((item) => `${item.productId}:${item.variantId ?? ''}`));
    const merged = [...current, ...guest.filter((item) => !keys.has(`${item.productId}:${item.variantId ?? ''}`)).map((item) => ({ ...item, userId, guestSessionId: undefined }))];
    if (!writeJson(`${WISHLIST_PREFIX}${identityKey(userIdentity)}`, merged)) return { ok: false, code: 'storage_unavailable', error: 'Wishlist could not be merged on this device.' };
    if (storageAvailable()) window.localStorage.removeItem(`${WISHLIST_PREFIX}${identityKey(guestIdentity)}`);
    return { ok: true, data: merged };
  }

  async getCart(identity: { userId?: string; guestSessionId?: string }): Promise<Cart> {
    if (!isMarketplaceMockMode()) {
      const result = await this.serverRequest<{ cart: Cart }>('/api/marketplace/cart');
      return result.cart;
    }
    const cart = readJson<Cart | null>(`${CART_PREFIX}${identityKey(identity)}`, null);
    return cart ? { ...cart, sellerGroups: groupCartItemsBySeller(cart.items, cart.currency) } : emptyCart(identity);
  }

  async saveCart(cart: Cart): Promise<ServiceResult<Cart>> {
    if (!isMarketplaceMockMode()) {
      try {
        const result = await this.serverRequest<{ cart: Cart }>('/api/marketplace/cart', 'PUT', {
          items: cart.items.map((item) => ({ variantId: item.variantId, quantity: item.quantity })),
        });
        return { ok: true, data: result.cart };
      } catch (error) {
        return { ok: false, code: 'server_unavailable', error: error instanceof Error ? error.message : 'Cart could not be saved.' };
      }
    }
    const normalized = { ...cart, sellerGroups: groupCartItemsBySeller(cart.items, cart.currency), updatedAt: new Date().toISOString() };
    return persistCart(normalized)
      ? { ok: true, data: normalized }
      : { ok: false, code: 'storage_unavailable', error: 'Cart could not be saved on this device.' };
  }

  async mergeGuestCart(guestSessionId: string, userId: string): Promise<ServiceResult<Cart>> {
    if (!isMarketplaceMockMode()) {
      try {
        await this.serverRequest<{ merged: boolean }>('/api/marketplace/merge', 'POST', {});
        const result = await this.serverRequest<{ cart: Cart }>('/api/marketplace/cart');
        return { ok: true, data: result.cart };
      } catch (error) {
        return { ok: false, code: 'server_unavailable', error: error instanceof Error ? error.message : 'Cart could not be merged.' };
      }
    }
    const guest = await this.getCart({ guestSessionId });
    const account = await this.getCart({ userId });
    const merged: Cart = {
      ...account,
      customerType: 'registered',
      userId,
      guestSessionId: undefined,
      items: mergeCartItems(account.items, guest.items),
    };
    const saved = await this.saveCart(merged);
    if (!saved.ok) return saved;
    if (storageAvailable()) window.localStorage.removeItem(`${CART_PREFIX}${identityKey({ guestSessionId })}`);
    return saved;
  }
}

export const browserIntentAdapter = new BrowserIntentAdapter();
