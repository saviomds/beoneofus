import type {
  CountryCode,
  CurrencyCode,
  CurrencyMeta,
  DeliveryZone,
  LaunchCategorySlug,
  LocalizedText,
  TaxRule,
} from '../types';

export type MarketplaceStoreMode = 'single_store' | 'multi_vendor';

export interface MarketplaceConfig {
  storeMode: MarketplaceStoreMode;
  defaultCountry: CountryCode;
  defaultCurrency: CurrencyCode;
  supportedLocales: readonly ['en', 'fr'];
  allowGuestCheckout: boolean;
  supportEmail: string;
  officialSellerId: string;
  officialSellerSlug: string;
  officialSellerName: string;
  stockReservationMinutes: number;
  maxCartItemQuantity: number;
}

export const MARKETPLACE_CONFIG: MarketplaceConfig = {
  storeMode: 'single_store',
  defaultCountry: 'RW',
  defaultCurrency: 'RWF',
  supportedLocales: ['en', 'fr'],
  allowGuestCheckout: true,
  supportEmail: 'support@b1overs.com',
  officialSellerId: 'beoneofus-official',
  officialSellerSlug: 'beoneofus-official',
  officialSellerName: 'BeOneOfUs Official Store',
  stockReservationMinutes: 15,
  maxCartItemQuantity: 25,
};

/** Proposed policy only. It is not enforced until approved and published. */
export const PROPOSED_RETURN_WINDOW_DAYS = 14;

export const CURRENCIES: Record<CurrencyCode, CurrencyMeta> = {
  RWF: {
    code: 'RWF',
    symbol: 'RWF',
    minorUnitDigits: 0,
    name: { en: 'Rwandan Franc', fr: 'Franc rwandais' },
    isDefault: true,
    isActive: true,
  },
  USD: {
    code: 'USD',
    symbol: '$',
    minorUnitDigits: 2,
    name: { en: 'US Dollar', fr: 'Dollar américain' },
    isDefault: false,
    isActive: false,
  },
  KES: {
    code: 'KES',
    symbol: 'KES',
    minorUnitDigits: 2,
    name: { en: 'Kenyan Shilling', fr: 'Shilling kényan' },
    isDefault: false,
    isActive: false,
  },
  EUR: {
    code: 'EUR',
    symbol: '€',
    minorUnitDigits: 2,
    name: { en: 'Euro', fr: 'Euro' },
    isDefault: false,
    isActive: false,
  },
};

export interface MarketCountryConfig {
  code: CountryCode;
  name: LocalizedText;
  defaultCurrency: CurrencyCode;
  isDefault: boolean;
  isActive: boolean;
}

export const SUPPORTED_COUNTRIES: MarketCountryConfig[] = [
  {
    code: 'RW',
    name: { en: 'Rwanda', fr: 'Rwanda' },
    defaultCurrency: 'RWF',
    isDefault: true,
    isActive: true,
  },
  {
    code: 'KE',
    name: { en: 'Kenya (Expansion Ready)', fr: 'Kenya (Prêt pour expansion)' },
    defaultCurrency: 'KES',
    isDefault: false,
    isActive: false,
  },
  {
    code: 'UG',
    name: { en: 'Uganda (Expansion Ready)', fr: 'Ouganda (Prêt pour expansion)' },
    defaultCurrency: 'USD',
    isDefault: false,
    isActive: false,
  },
];

export const DEFAULT_DELIVERY_ZONES: DeliveryZone[] = [
  {
    code: 'rw_kigali',
    countryCodes: ['RW'],
    name: { en: 'Kigali City', fr: 'Ville de Kigali' },
    regions: ['Gasabo', 'Kicukiro', 'Nyarugenge'],
    isActive: false,
    methods: [
      {
        id: 'rw_kigali_standard',
        code: 'standard',
        zoneCode: 'rw_kigali',
        name: { en: 'Standard Kigali Courier', fr: 'Livraison standard Kigali' },
        description: {
          en: 'Doorstep delivery across Kigali within 1–2 business days.',
          fr: 'Livraison à domicile à Kigali sous 1 à 2 jours ouvrables.',
        },
        fee: { amountMinor: 2000, currency: 'RWF' },
        freeOverSubtotal: { amountMinor: 75000, currency: 'RWF' },
        minDays: 1,
        maxDays: 2,
        carrierName: 'BeOneOfUs Kigali Dispatch',
        isActive: false,
      },
      {
        id: 'rw_kigali_express',
        code: 'express',
        zoneCode: 'rw_kigali',
        name: { en: 'Same-Day Express', fr: 'Express le jour même' },
        description: {
          en: 'Priority courier delivery within 4 hours for orders before 15:00.',
          fr: 'Livraison prioritaire sous 4 heures pour toute commande avant 15h00.',
        },
        fee: { amountMinor: 4500, currency: 'RWF' },
        minDays: 0,
        maxDays: 1,
        carrierName: 'BeOneOfUs Express',
        isActive: false,
      },
      {
        id: 'rw_kigali_pickup',
        code: 'pickup',
        zoneCode: 'rw_kigali',
        name: { en: 'Kigali Pickup Hub', fr: 'Point de retrait Kigali' },
        description: {
          en: 'Collect your order at our Kigali pickup desk once confirmed.',
          fr: 'Retirez votre commande à notre comptoir de Kigali après confirmation.',
        },
        fee: { amountMinor: 0, currency: 'RWF' },
        minDays: 0,
        maxDays: 1,
        carrierName: 'BeOneOfUs Pickup Hub',
        isActive: false,
      },
    ],
  },
  {
    code: 'rw_provinces',
    countryCodes: ['RW'],
    name: { en: 'Rwanda Provinces', fr: 'Provinces du Rwanda' },
    regions: ['Northern', 'Southern', 'Eastern', 'Western'],
    isActive: false,
    methods: [
      {
        id: 'rw_provinces_standard',
        code: 'standard',
        zoneCode: 'rw_provinces',
        name: { en: 'Regional Courier', fr: 'Courrier régional' },
        description: {
          en: 'Reliable delivery to major provincial towns in 2–4 business days.',
          fr: 'Livraison fiable vers les chefs-lieux provinciaux sous 2 à 4 jours ouvrables.',
        },
        fee: { amountMinor: 4000, currency: 'RWF' },
        freeOverSubtotal: { amountMinor: 120000, currency: 'RWF' },
        minDays: 2,
        maxDays: 4,
        carrierName: 'Rwanda Regional Dispatch',
        isActive: false,
      },
    ],
  },
  {
    code: 'international',
    countryCodes: ['KE', 'UG', 'TZ', 'BI', 'CD'],
    name: { en: 'International (Configurable)', fr: 'International (Configurable)' },
    regions: ['East Africa & Global'],
    isActive: false,
    methods: [
      {
        id: 'intl_standard',
        code: 'standard',
        zoneCode: 'international',
        name: { en: 'Cross-Border Courier', fr: 'Courrier international' },
        description: {
          en: 'Tracked cross-border shipping (enabled upon international launch).',
          fr: 'Expédition internationale suivie (activée lors du lancement international).',
        },
        fee: { amountMinor: 2500, currency: 'USD' },
        minDays: 5,
        maxDays: 10,
        carrierName: 'International Partner',
        isActive: false,
      },
    ],
  },
];

export const DEFAULT_TAX_RULES: TaxRule[] = [
  {
    id: 'rw-vat-standard',
    countryCode: 'RW',
    categoryCode: 'standard',
    name: { en: 'Rwanda VAT (18%)', fr: 'TVA Rwanda (18 %)' },
    rateBps: 1800,
    mode: 'inclusive',
    isActive: false,
  },
  {
    id: 'rw-vat-zero',
    countryCode: 'RW',
    categoryCode: 'zero_rated',
    name: { en: 'Zero-rated VAT (0%)', fr: 'TVA taux zéro (0 %)' },
    rateBps: 0,
    mode: 'inclusive',
    isActive: false,
  },
  {
    id: 'rw-vat-exempt',
    countryCode: 'RW',
    categoryCode: 'exempt',
    name: { en: 'Tax Exempt', fr: 'Exonéré de taxe' },
    rateBps: 0,
    mode: 'inclusive',
    isActive: false,
  },
];

export const CATEGORY_RESTRICTION_POLICIES: Partial<
  Record<LaunchCategorySlug, { requiresReview: boolean; note: LocalizedText }>
> = {
  'health-wellness': {
    requiresReview: true,
    note: {
      en: 'Prescription medicines and unapproved medical claims are prohibited. Approved supplements and wellness devices require compliance review.',
      fr: 'Les médicaments sur ordonnance et allégations médicales non approuvées sont interdits. Les compléments et appareils de bien-être nécessitent une vérification.',
    },
  },
  'food-beverages': {
    requiresReview: true,
    note: {
      en: 'Packaged shelf-stable goods only; perishable items, alcohol, and uncertified food products require explicit regulatory clearance.',
      fr: 'Produits emballés de longue conservation uniquement ; les denrées périssables, l’alcool et les produits non certifiés nécessitent une autorisation.',
    },
  },
  automotive: {
    requiresReview: true,
    note: {
      en: 'Safety-critical OEM parts, airbags, and hazardous fluids are restricted unless certified and approved.',
      fr: 'Les pièces critiques de sécurité, airbags et fluides dangereux sont restreints sauf certification approuvée.',
    },
  },
};
