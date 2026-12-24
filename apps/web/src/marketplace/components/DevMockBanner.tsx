'use client';

import { FlaskConical } from 'lucide-react';
import { useLanguage } from '../../lib/i18n';
import { getMarketplaceCopy } from '../services/i18n';
import { isMarketplaceMockMode } from '../services/featureFlag';

export function DevMockBanner() {
  const { lang } = useLanguage();
  if (process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_MARKETPLACE_CHECKOUT_TEST_MODE === 'true') {
    return <div role="status" className="border-b border-red-300 bg-red-50 px-4 py-1.5 text-center text-xs font-bold text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100">
      {lang === 'fr' ? 'Mode de test Marketplace isolé — données synthétiques uniquement' : 'Isolated Marketplace test mode — synthetic data only'}
    </div>;
  }
  if (!isMarketplaceMockMode()) return null;

  const copy = getMarketplaceCopy(lang);
  return (
    <div
      role="status"
      className="border-b border-amber-200 dark:border-amber-800/60 bg-amber-50/90 dark:bg-amber-950/40 px-4 py-1.5 text-center text-xs font-medium text-amber-800 dark:text-amber-200"
    >
      <span className="inline-flex items-center gap-1.5">
        <FlaskConical size={13} aria-hidden="true" />
        <span>{copy.badges.devMock}</span>
      </span>
    </div>
  );
}
