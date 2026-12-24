import { DEFAULT_DELIVERY_ZONES } from '../config/marketplaceConfig';
import type { CountryCode, DeliveryMethod, DeliveryZone, DeliveryZoneCode } from '../types';
import type { DeliveryAdapter } from './contracts';

export class ConfigurableDeliveryAdapter implements DeliveryAdapter {
  private readonly zones: DeliveryZone[];

  constructor(zones: DeliveryZone[] = DEFAULT_DELIVERY_ZONES) {
    this.zones = zones;
  }

  async listZones(countryCode?: CountryCode): Promise<DeliveryZone[]> {
    return this.zones.filter((zone) => {
      if (!zone.isActive) return false;
      if (!countryCode) return true;
      return zone.countryCodes.includes(countryCode);
    });
  }

  async getZone(zoneCode: DeliveryZoneCode): Promise<DeliveryZone | null> {
    return this.zones.find((z) => z.code === zoneCode && z.isActive) ?? null;
  }

  async listMethodsForZone(zoneCode: DeliveryZoneCode): Promise<DeliveryMethod[]> {
    const zone = await this.getZone(zoneCode);
    if (!zone) return [];
    return zone.methods.filter((m) => m.isActive);
  }

  async getMethodById(methodId: string): Promise<DeliveryMethod | null> {
    for (const zone of this.zones) {
      if (!zone.isActive) continue;
      const method = zone.methods.find((m) => m.id === methodId && m.isActive);
      if (method) return method;
    }
    return null;
  }
}
