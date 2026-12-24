'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Heart, Package, Search, ShoppingBag, Compass, Grid2x2 } from 'lucide-react';
import LanguageSwitcher from '../../app/components/LanguageSwitcher';
import { ThemeToggle } from '../../app/components/ui/ThemeToggle';
import { useLanguage } from '../../lib/i18n';
import { getMarketplaceCopy } from '../services/i18n';
import { MarketplaceLogo } from './MarketplaceLogo';
import { DevMockBanner } from './DevMockBanner';

export function MarketplaceShell({ children }: { children: React.ReactNode }) {
  const { lang } = useLanguage();
  const pathname = usePathname();
  const copy = getMarketplaceCopy(lang);

  const navItems = [
    { href: '/marketplace', label: copy.nav.discover, icon: Compass, exact: true },
    {
      href: '/marketplace/category/fashion-accessories',
      label: copy.nav.categories,
      icon: Grid2x2,
      matchPrefix: '/marketplace/category',
    },
    { href: '/marketplace/search', label: copy.nav.search, icon: Search },
    { href: '/marketplace/wishlist', label: copy.nav.wishlist, icon: Heart },
    { href: '/marketplace/cart', label: copy.nav.cart, icon: ShoppingBag },
    { href: '/marketplace/orders', label: copy.nav.orders, icon: Package, matchPrefix: '/marketplace/orders' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--mkt-bg)] text-[var(--mkt-ink)] overflow-x-hidden">
      <a
        href="#marketplace-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-lg focus:bg-[var(--mkt-blue)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        {copy.skipToContent}
      </a>

      <DevMockBanner />

      <header className="sticky top-0 z-40 border-b border-[var(--mkt-border)] bg-[var(--mkt-bg)]/95 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-4 min-w-0">
            <MarketplaceLogo label={copy.brandLabel} />
            <span className="hidden lg:inline-flex items-center rounded-full bg-[var(--mkt-surface)] border border-[var(--mkt-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--mkt-ink-secondary)]">
              {copy.badges.rwMarket}
            </span>
          </div>

          <nav aria-label="Marketplace navigation" className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = item.exact
                ? pathname === item.href
                : item.matchPrefix
                  ? pathname?.startsWith(item.matchPrefix)
                  : pathname === item.href;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? 'page' : undefined}
                  className={`mkt-focus-ring inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[var(--mkt-blue-soft)] text-[var(--mkt-blue)]'
                      : 'text-[var(--mkt-ink-secondary)] hover:bg-[var(--mkt-surface)] hover:text-[var(--mkt-ink)]'
                  }`}
                >
                  <Icon size={15} aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/marketplace/search"
              aria-label={copy.nav.search}
              className="mkt-focus-ring md:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--mkt-border)] bg-[var(--mkt-surface)] text-[var(--mkt-ink-secondary)] hover:text-[var(--mkt-ink)]"
            >
              <Search size={16} aria-hidden="true" />
            </Link>
            <Link
              href="/marketplace/cart"
              aria-label={copy.nav.cart}
              className="mkt-focus-ring md:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--mkt-border)] bg-[var(--mkt-surface)] text-[var(--mkt-ink-secondary)] hover:text-[var(--mkt-ink)]"
            >
              <ShoppingBag size={16} aria-hidden="true" />
            </Link>
            <LanguageSwitcher compact />
            <ThemeToggle />
            <Link
              href="/"
              className="mkt-focus-ring hidden sm:inline-flex items-center rounded-lg border border-[var(--mkt-border)] bg-[var(--mkt-surface)] hover:bg-[var(--mkt-surface-elevated)] px-3 py-2 text-xs font-semibold text-[var(--mkt-ink-secondary)] transition-colors"
            >
              {copy.nav.account}
            </Link>
          </div>
        </div>
      </header>

      <main id="marketplace-main" className="flex-1">
        {children}
      </main>

      <footer className="border-t border-[var(--mkt-border)] bg-[var(--mkt-surface)]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[var(--mkt-ink-muted)]">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[var(--mkt-ink)]">BeOneOfUs Marketplace</span>
            <span>·</span>
            <span>{copy.footer.tagline}</span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/contact" className="mkt-focus-ring hover:text-[var(--mkt-ink)]">
              {copy.footer.support}
            </Link>
            <Link href="/privacy" className="mkt-focus-ring hover:text-[var(--mkt-ink)]">
              {copy.footer.privacy}
            </Link>
            <Link href="/terms" className="mkt-focus-ring hover:text-[var(--mkt-ink)]">
              {copy.footer.terms}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
