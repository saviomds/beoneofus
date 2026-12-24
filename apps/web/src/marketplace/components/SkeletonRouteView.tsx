'use client';

import Link from 'next/link';
import { ArrowRight, CheckCircle2, Layers } from 'lucide-react';
import { useLanguage } from '../../lib/i18n';
import { getMarketplaceCopy } from '../services/i18n';

export interface SkeletonRouteInfo {
  routePath: string;
  titleEn: string;
  titleFr: string;
  subtitleEn: string;
  subtitleFr: string;
  phaseTarget: string;
  details?: string[];
}

export function SkeletonRouteView({ info }: { info: SkeletonRouteInfo }) {
  const { lang } = useLanguage();
  const copy = getMarketplaceCopy(lang);
  const isFr = lang === 'fr';

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10 sm:py-14 space-y-8">
      <div className="rounded-[var(--mkt-radius-lg)] border border-[var(--mkt-border)] bg-[var(--mkt-card)] p-6 sm:p-10 shadow-[var(--mkt-shadow-card)]">
        <div className="inline-flex items-center gap-2 rounded-full bg-[var(--mkt-blue-soft)] border border-[var(--mkt-blue-border)] px-3 py-1 text-xs font-semibold text-[var(--mkt-blue)] mb-4">
          <Layers size={13} aria-hidden="true" />
          <span>{copy.skeleton.phaseNote}</span>
        </div>

        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--mkt-ink)]">
          {isFr ? info.titleFr : info.titleEn}
        </h1>
        <p className="mt-2 max-w-2xl text-sm sm:text-base text-[var(--mkt-ink-secondary)] leading-relaxed">
          {isFr ? info.subtitleFr : info.subtitleEn}
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3 text-xs text-[var(--mkt-ink-muted)]">
          <span className="rounded-md bg-[var(--mkt-surface)] border border-[var(--mkt-border)] px-2.5 py-1 font-mono">
            {info.routePath}
          </span>
          <span className="rounded-md bg-[var(--mkt-surface)] border border-[var(--mkt-border)] px-2.5 py-1 font-medium">
            {info.phaseTarget}
          </span>
        </div>

        {info.details && info.details.length > 0 && (
          <ul className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {info.details.map((detail) => (
              <li
                key={detail}
                className="flex items-start gap-2 rounded-lg bg-[var(--mkt-surface)] border border-[var(--mkt-border)] px-3.5 py-2.5 text-xs text-[var(--mkt-ink-secondary)]"
              >
                <CheckCircle2 size={14} className="text-[var(--mkt-blue)] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{detail}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/marketplace"
            className="mkt-focus-ring inline-flex items-center gap-2 rounded-lg bg-[var(--mkt-blue)] hover:bg-[var(--mkt-blue-hover)] px-4 py-2.5 text-sm font-semibold text-white transition-colors"
          >
            <span>{copy.nav.discover}</span>
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
          <Link
            href="/marketplace/search"
            className="mkt-focus-ring inline-flex items-center gap-2 rounded-lg border border-[var(--mkt-border)] bg-[var(--mkt-surface)] hover:bg-[var(--mkt-surface-elevated)] px-4 py-2.5 text-sm font-medium text-[var(--mkt-ink)] transition-colors"
          >
            <span>{copy.nav.search}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
