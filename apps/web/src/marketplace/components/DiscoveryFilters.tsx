'use client';

import { useLanguage } from '../../lib/i18n';
import type { ProductSortOption } from '../types';
import { discoveryCopy } from './Discovery';

export function DiscoveryFilters({ query = '', sort = 'relevance', page = 1 }: { query?: string; sort?: ProductSortOption; page?: number }) {
  const { lang } = useLanguage();
  const t = lang === 'fr' ? discoveryCopy.fr : discoveryCopy.en;
  return <form action="" className="mb-6 grid gap-3 rounded-2xl border border-[var(--mkt-border)] bg-[var(--mkt-surface)] p-4 sm:grid-cols-2 lg:grid-cols-5">
    {query && <input type="hidden" name="q" value={query} />}
    <label className="text-xs font-medium text-[var(--mkt-ink-muted)]">{t.sort}<select name="sort" defaultValue={sort} className="mt-1 block h-10 w-full rounded-lg border border-[var(--mkt-border)] bg-[var(--mkt-bg)] px-3 text-sm text-[var(--mkt-ink)]"><option value="relevance">{t.relevance}</option><option value="newest">{t.newest}</option><option value="popular">{t.popularSort}</option><option value="price_asc">{t.low}</option><option value="price_desc">{t.high}</option></select></label>
    <label className="text-xs font-medium text-[var(--mkt-ink-muted)]">{t.min}<input type="number" min="0" name="minPrice" inputMode="numeric" className="mt-1 block h-10 w-full rounded-lg border border-[var(--mkt-border)] bg-[var(--mkt-bg)] px-3 text-sm text-[var(--mkt-ink)]" /></label>
    <label className="text-xs font-medium text-[var(--mkt-ink-muted)]">{t.max}<input type="number" min="0" name="maxPrice" inputMode="numeric" className="mt-1 block h-10 w-full rounded-lg border border-[var(--mkt-border)] bg-[var(--mkt-bg)] px-3 text-sm text-[var(--mkt-ink)]" /></label>
    <div className="flex items-end gap-2"><label className="flex h-10 flex-1 items-center gap-2 rounded-lg border border-[var(--mkt-border)] px-3 text-xs"><input type="checkbox" name="avail" value="in_stock" />{t.inStock}</label><input type="hidden" name="page" value={page} /><button className="h-10 rounded-lg bg-[var(--mkt-blue)] px-4 text-sm font-semibold text-white">{t.apply}</button></div>
  </form>;
}

export function Pagination({ page, totalPages, baseParams }: { page: number; totalPages: number; baseParams: Record<string, string> }) {
  const { lang } = useLanguage();
  const t = lang === 'fr' ? discoveryCopy.fr : discoveryCopy.en;
  const href = (next: number) => { const params = new URLSearchParams(baseParams); if (next > 1) params.set('page', String(next)); else params.delete('page'); const query = params.toString(); return query ? `?${query}` : '?'; };
  if (totalPages <= 1) return null;
  return <nav aria-label="Pagination" className="mt-8 flex items-center justify-center gap-4 text-sm"><a aria-disabled={page <= 1} className={`mkt-focus-ring rounded-lg border border-[var(--mkt-border)] px-3 py-2 ${page <= 1 ? 'pointer-events-none opacity-40' : ''}`} href={href(Math.max(1, page - 1))}>{t.previous}</a><span aria-live="polite">{t.page} {page} / {totalPages}</span><a aria-disabled={page >= totalPages} className={`mkt-focus-ring rounded-lg border border-[var(--mkt-border)] px-3 py-2 ${page >= totalPages ? 'pointer-events-none opacity-40' : ''}`} href={href(Math.min(totalPages, page + 1))}>{t.next}</a></nav>;
}
