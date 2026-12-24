/**
 * Client-safe feature flag check for the Marketplace module.
 * Set NEXT_PUBLIC_MARKETPLACE_ENABLED=false to disable the Marketplace cleanly.
 */
export function isMarketplaceEnvEnabled(): boolean {
  const raw = process.env.NEXT_PUBLIC_MARKETPLACE_ENABLED;
  if (raw === 'false' || raw === '0') return false;
  if (raw === 'true' || raw === '1') return true;
  // Enabled by default in local development unless explicitly turned off.
  // In production, require explicit opt-in via NEXT_PUBLIC_MARKETPLACE_ENABLED=true
  // or platform_settings.marketplace_enabled=true.
  return process.env.NODE_ENV !== 'production';
}

export function isMarketplaceMockMode(): boolean {
  return process.env.NODE_ENV !== 'production'
    && process.env.NEXT_PUBLIC_MARKETPLACE_CHECKOUT_TEST_MODE !== 'true';
}
