import { MARKETPLACE_CONFIG } from '../config/marketplaceConfig';
import type { SellerStorefront, SellerSummary } from '../types';

const NOW = '2026-12-01T00:00:00.000Z';

export const OFFICIAL_SELLER_SUMMARY: SellerSummary = {
  id: MARKETPLACE_CONFIG.officialSellerId,
  slug: MARKETPLACE_CONFIG.officialSellerSlug,
  displayName: MARKETPLACE_CONFIG.officialSellerName,
  logoUrl: '/logo.png',
  verificationStatus: 'official_store',
  countryCode: 'RW',
  ratingAverage: 4.9,
  ratingCount: 128,
  isOfficialStore: true,
};

export const MOCK_SELLERS: SellerStorefront[] = [
  {
    ...OFFICIAL_SELLER_SUMMARY,
    bannerUrl: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1400&q=80',
    description: {
      en: 'The official BeOneOfUs flagship store serving Rwanda with curated lifestyle, technology, office, and travel essentials.',
      fr: 'La boutique officielle BeOneOfUs desservant le Rwanda avec une sélection d’essentiels mode, technologie, bureau et voyage.',
    },
    returnPolicySummary: {
      en: '14-day return window for unused items in original packaging.',
      fr: 'Retour sous 14 jours pour les articles non utilisés dans leur emballage d’origine.',
    },
    fulfillmentOrigin: 'Kigali, Rwanda',
    supportedZoneCodes: ['rw_kigali', 'rw_provinces'],
    productCount: 11,
    isActive: true,
    createdAt: NOW,
    updatedAt: NOW,
  },
];
