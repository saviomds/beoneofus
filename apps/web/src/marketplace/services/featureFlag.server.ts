import { getSettingOr } from '../../lib/platformSettings';
import { isMarketplaceEnvEnabled } from './featureFlag';

/**
 * Server-side feature flag resolver.
 * Combines the build/env kill-switch (NEXT_PUBLIC_MARKETPLACE_ENABLED)
 * with the runtime `platform_settings.marketplace_enabled` flag.
 */
export async function isMarketplaceEnabledServer(): Promise<boolean> {
  const rawEnv = process.env.NEXT_PUBLIC_MARKETPLACE_ENABLED;
  if (rawEnv === 'false' || rawEnv === '0') {
    return false;
  }

  try {
    const dbFlag = await getSettingOr('marketplace_enabled', null);
    if (dbFlag === false || dbFlag === 'false') return false;
    if (dbFlag === true || dbFlag === 'true') return true;
  } catch {
    // Fall back safely to env/node_env rule if DB is unreachable
  }

  return isMarketplaceEnvEnabled();
}
