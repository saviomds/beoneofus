'use client';

import Link from 'next/link';
import { ArrowLeft, Store } from 'lucide-react';
import { useLanguage } from '../../lib/i18n';
import { getMarketplaceCopy } from '../services/i18n';

export function MarketplaceDisabledState() {
  const { lang } = useLanguage();
  const copy = getMarketplaceCopy(lang);

  return (
    <div className="min-h-screen bg-[var(--mkt-bg)] text-[var(--mkt-ink)] flex items-center justify-center px-4 py-16">
      <div className="max-w-md w-full rounded-[var(--mkt-radius-lg)] border border-[var(--mkt-border)] bg-[var(--mkt-card)] p-8 text-center shadow-[var(--mkt-shadow-card)]">
        <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--mkt-blue-soft)] text-[var(--mkt-blue)]">
          <Store size={22} aria-hidden="true" />
        </div>
        <h1 className="text-xl font-bold tracking-tight text-[var(--mkt-ink)] mb-2">
          {copy.disabled.title}
        </h1>
        <p className="text-sm text-[var(--mkt-ink-secondary)] leading-relaxed mb-6">
          {copy.disabled.body}
        </p>
        <Link
          href="/"
          className="mkt-focus-ring inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--mkt-blue)] hover:bg-[var(--mkt-blue-hover)] px-5 py-2.5 text-sm font-semibold text-white transition-colors"
        >
          <ArrowLeft size={15} aria-hidden="true" />
          {copy.disabled.cta}
        </Link>
      </div>
    </div>
  );
}
