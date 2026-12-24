import { isMarketplaceMockMode } from '../services/featureFlag';
import { MOCK_CATEGORIES } from './categories';
import { MOCK_BANNERS, MOCK_COLLECTIONS, MOCK_PRODUCTS, MOCK_REVIEWS } from './products';
import { MOCK_SELLERS } from './sellers';

export function getDevMockDataset() {
  if (!isMarketplaceMockMode()) {
    return {
      isMock: false as const,
      categories: [],
      sellers: [],
      products: [],
      collections: [],
      banners: [],
      reviews: [],
    };
  }

  return {
    isMock: true as const,
    categories: MOCK_CATEGORIES,
    sellers: MOCK_SELLERS,
    products: MOCK_PRODUCTS,
    collections: MOCK_COLLECTIONS,
    banners: MOCK_BANNERS,
    reviews: MOCK_REVIEWS,
  };
}
