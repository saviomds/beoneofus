import type { LocaleCode, Product, ProductSortOption, SearchFilterParams } from '../types';

/**
 * Lightweight bounded Damerau-Levenshtein distance for typo-tolerant search.
 */
export function editDistance(a: string, b: string): number {
  const la = a.length;
  const lb = b.length;
  if (la === 0) return lb;
  if (lb === 0) return la;

  const dp: number[][] = Array.from({ length: la + 1 }, () => new Array<number>(lb + 1).fill(0));
  for (let i = 0; i <= la; i++) dp[i][0] = i;
  for (let j = 0; j <= lb; j++) dp[0][j] = j;

  for (let i = 1; i <= la; i++) {
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + cost);
      }
    }
  }
  return dp[la][lb];
}

export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Scores a product against a search query with exact, substring, and typo-tolerant token matching.
 * Returns 0 if no match.
 */
export function scoreProductMatch(product: Product, rawQuery: string): number {
  const q = normalizeText(rawQuery);
  if (!q) return 1;

  const haystackFields = [
    { text: normalizeText(product.name.en), weight: 10 },
    { text: normalizeText(product.name.fr), weight: 10 },
    { text: normalizeText(product.brand), weight: 7 },
    { text: normalizeText(product.categorySlug.replace(/-/g, ' ')), weight: 5 },
    { text: normalizeText(product.tags.join(' ')), weight: 4 },
    { text: normalizeText(product.shortDescription.en), weight: 3 },
    { text: normalizeText(product.shortDescription.fr), weight: 3 },
    { text: normalizeText(product.description.en), weight: 2 },
    { text: normalizeText(product.description.fr), weight: 2 },
  ];

  const queryTokens = q.split(/\s+/).filter(Boolean);
  let totalScore = 0;

  for (const token of queryTokens) {
    let bestTokenScore = 0;

    for (const field of haystackFields) {
      if (!field.text) continue;
      if (field.text.includes(token)) {
        bestTokenScore = Math.max(bestTokenScore, field.weight * 2);
        continue;
      }

      if (token.length >= 4) {
        const maxDist = token.length >= 7 ? 2 : 1;
        const words = field.text.split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
        for (const word of words) {
          if (Math.abs(word.length - token.length) > maxDist) continue;
          const dist = editDistance(token, word);
          if (dist <= maxDist) {
            bestTokenScore = Math.max(bestTokenScore, field.weight);
          }
        }
      }
    }

    if (bestTokenScore === 0) return 0;
    totalScore += bestTokenScore;
  }

  return totalScore;
}

const VALID_SORTS: readonly ProductSortOption[] = [
  'relevance',
  'newest',
  'popular',
  'price_asc',
  'price_desc',
];

export function parseSearchFilterParams(
  raw: Record<string, string | string[] | undefined>,
  forcedCategory?: string,
  forcedSubcategory?: string,
): SearchFilterParams {
  const first = (key: string): string | undefined => {
    const val = raw[key];
    return Array.isArray(val) ? val[0] : val;
  };
  const multi = (key: string): string[] | undefined => {
    const val = raw[key];
    if (!val) return undefined;
    const arr = (Array.isArray(val) ? val : val.split(','))
      .map((s) => s.trim())
      .filter(Boolean);
    return arr.length > 0 ? arr : undefined;
  };

  const num = (key: string): number | undefined => {
    const s = first(key);
    if (!s) return undefined;
    const n = Number(s);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : undefined;
  };

  const rawSort = first('sort') as ProductSortOption | undefined;
  const sort = rawSort && VALID_SORTS.includes(rawSort) ? rawSort : 'relevance';

  const attributes: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!k.startsWith('attr_') || !v) continue;
    const attrKey = k.slice(5);
    const vals = (Array.isArray(v) ? v : v.split(',')).map((s) => s.trim()).filter(Boolean);
    if (attrKey && vals.length > 0) attributes[attrKey] = vals;
  }

  const page = Math.max(1, num('page') ?? 1);
  const pageSize = Math.max(1, Math.min(48, num('pageSize') ?? 12));

  return {
    q: first('q')?.trim() || undefined,
    category: forcedCategory ?? first('category')?.trim() ?? undefined,
    subcategory: forcedSubcategory ?? first('subcategory')?.trim() ?? undefined,
    minPriceMinor: num('minPrice'),
    maxPriceMinor: num('maxPrice'),
    brands: multi('brand'),
    sellerId: first('seller')?.trim() || undefined,
    availability: multi('avail') as SearchFilterParams['availability'],
    minRating: num('minRating'),
    attributes: Object.keys(attributes).length > 0 ? attributes : undefined,
    sort,
    page,
    pageSize,
  };
}

export function buildSearchQueryString(params: SearchFilterParams): string {
  const sp = new URLSearchParams();
  if (params.q) sp.set('q', params.q);
  if (params.category) sp.set('category', params.category);
  if (params.subcategory) sp.set('subcategory', params.subcategory);
  if (params.minPriceMinor !== undefined) sp.set('minPrice', String(params.minPriceMinor));
  if (params.maxPriceMinor !== undefined) sp.set('maxPrice', String(params.maxPriceMinor));
  if (params.brands?.length) sp.set('brand', params.brands.join(','));
  if (params.sellerId) sp.set('seller', params.sellerId);
  if (params.availability?.length) sp.set('avail', params.availability.join(','));
  if (params.minRating !== undefined) sp.set('minRating', String(params.minRating));
  if (params.attributes) {
    for (const [k, vals] of Object.entries(params.attributes)) {
      if (vals.length > 0) sp.set(`attr_${k}`, vals.join(','));
    }
  }
  if (params.sort && params.sort !== 'relevance') sp.set('sort', params.sort);
  if (params.page && params.page > 1) sp.set('page', String(params.page));
  return sp.toString();
}

export interface SearchSuggestion {
  type: 'product' | 'category' | 'brand';
  label: string;
  subtitle?: string;
  href: string;
}

export function pickSuggestionLabel(en: string, fr: string, locale: LocaleCode): string {
  return locale === 'fr' ? fr || en : en || fr;
}
