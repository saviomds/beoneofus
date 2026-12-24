'use client';

import Image from 'next/image';
import Link from 'next/link';

export function MarketplaceLogo({ label = 'Marketplace' }: { label?: string }) {
  return (
    <Link
      href="/marketplace"
      className="mkt-focus-ring inline-flex items-center gap-2.5 rounded-lg py-1 pr-1 shrink-0"
      aria-label={`BeOneOfUs ${label}`}
    >
      <Image
        src="/logo.svg"
        alt="BeOneOfUs"
        width={28}
        height={28}
        className="w-7 h-7 object-contain shrink-0"
        loading="eager"
      />
      <span className="font-black text-base sm:text-lg tracking-tight text-[var(--mkt-ink)]">
        beone<span className="text-[var(--mkt-blue)]">of</span>us
      </span>
      <span className="hidden xs:inline-flex items-center rounded-md bg-[var(--mkt-blue-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--mkt-blue)] border border-[var(--mkt-blue-border)]">
        {label}
      </span>
    </Link>
  );
}
