import { DEFAULT_TAX_RULES } from '../config/marketplaceConfig';
import type { CountryCode, DeliveryZoneCode, TaxRule } from '../types';
import type { TaxAdapter } from './contracts';

export class ConfigurableTaxAdapter implements TaxAdapter {
  private readonly rules: TaxRule[];

  constructor(rules: TaxRule[] = DEFAULT_TAX_RULES) {
    this.rules = rules;
  }

  async getTaxRules(countryCode: CountryCode, zoneCode?: DeliveryZoneCode): Promise<TaxRule[]> {
    return this.rules.filter((rule) => {
      if (!rule.isActive) return false;
      if (rule.countryCode !== countryCode) return false;
      if (rule.zoneCode && zoneCode && rule.zoneCode !== zoneCode) return false;
      return true;
    });
  }
}
