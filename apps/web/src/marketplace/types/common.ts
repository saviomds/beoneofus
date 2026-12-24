export type CurrencyCode = 'RWF' | 'USD' | 'KES' | 'EUR';

export type LocaleCode = 'en' | 'fr';

export type CountryCode = 'RW' | 'KE' | 'UG' | 'TZ' | 'BI' | 'CD' | string;

export interface LocalizedText {
  en: string;
  fr: string;
}

/**
 * Monetary value represented strictly in integer minor units.
 * Example: 15,000 RWF => { amountMinor: 15000, currency: 'RWF' } (RWF has 0 minor decimals).
 * Example: $19.99 USD => { amountMinor: 1999, currency: 'USD' } (USD has 2 minor decimals).
 */
export interface Money {
  amountMinor: number;
  currency: CurrencyCode;
}

export interface CurrencyMeta {
  code: CurrencyCode;
  symbol: string;
  minorUnitDigits: number;
  name: LocalizedText;
  isDefault: boolean;
  isActive: boolean;
}

export interface PaginationParams {
  page: number;
  pageSize: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export type ServiceResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; code?: string };

export interface AuditTimestamps {
  createdAt: string;
  updatedAt: string;
}
