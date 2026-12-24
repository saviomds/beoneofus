import type { LocaleCode, LocalizedText } from '../types';

export function pickLocalized(text: LocalizedText | undefined, locale: LocaleCode | string): string {
  if (!text) return '';
  return locale === 'fr' ? text.fr || text.en : text.en || text.fr;
}

export const MARKETPLACE_COPY = {
  en: {
    brandLabel: 'Marketplace',
    skipToContent: 'Skip to marketplace content',
    searchPlaceholder: 'Search products, brands, or categories…',
    nav: {
      discover: 'Discover',
      categories: 'Categories',
      search: 'Search',
      wishlist: 'Wishlist',
      cart: 'Cart',
      orders: 'Orders',
      account: 'Platform',
    },
    badges: {
      devMock: 'Development Mock Data — Not Live Inventory',
      rwMarket: 'Rwanda Store (RWF)',
      singleStoreReady: 'Official Store',
    },
    disabled: {
      title: 'Marketplace is currently unavailable',
      body: 'This module is turned off via platform configuration. Return to the main BeOneOfUs platform.',
      cta: 'Back to BeOneOfUs',
    },
    skeleton: {
      phaseNote: 'Phase 1 Foundation Skeleton — Architecture, Types, Adapters & Design Tokens Active',
    },
    footer: {
      tagline: 'Curated commerce inside BeOneOfUs.',
      support: 'Support',
      privacy: 'Privacy',
      terms: 'Terms',
    },
  },
  fr: {
    brandLabel: 'Marketplace',
    skipToContent: 'Aller au contenu du marketplace',
    searchPlaceholder: 'Rechercher produits, marques ou catégories…',
    nav: {
      discover: 'Découvrir',
      categories: 'Catégories',
      search: 'Rechercher',
      wishlist: 'Favoris',
      cart: 'Panier',
      orders: 'Commandes',
      account: 'Plateforme',
    },
    badges: {
      devMock: 'Données fictives de développement — Stock non réel',
      rwMarket: 'Boutique Rwanda (RWF)',
      singleStoreReady: 'Boutique officielle',
    },
    disabled: {
      title: 'Le Marketplace est actuellement indisponible',
      body: 'Ce module est désactivé dans la configuration de la plateforme. Retournez sur BeOneOfUs.',
      cta: 'Retour sur BeOneOfUs',
    },
    skeleton: {
      phaseNote: 'Squelette Fondation Phase 1 — Architecture, Types, Adaptateurs et Design Tokens actifs',
    },
    footer: {
      tagline: 'Commerce sélectionné au sein de BeOneOfUs.',
      support: 'Support',
      privacy: 'Confidentialité',
      terms: 'Conditions',
    },
  },
} as const;

export function getMarketplaceCopy(locale: string | undefined) {
  return locale === 'fr' ? MARKETPLACE_COPY.fr : MARKETPLACE_COPY.en;
}
