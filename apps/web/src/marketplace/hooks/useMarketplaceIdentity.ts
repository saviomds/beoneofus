'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../app/supabaseClient';
import { browserIntentAdapter, getOrCreateGuestSessionId } from '../adapters/browserIntentAdapter';

export interface MarketplaceIdentity {
  userId?: string;
  guestSessionId?: string;
  ready: boolean;
}

export function useMarketplaceIdentity(): MarketplaceIdentity {
  const [identity, setIdentity] = useState<MarketplaceIdentity>({ ready: false });

  useEffect(() => {
    let active = true;
    let revision = 0;
    const guestSessionId = getOrCreateGuestSessionId();

    const resolveIdentity = async (userId?: string) => {
      const currentRevision = ++revision;
      if (userId) {
        await Promise.all([
          browserIntentAdapter.mergeGuestCart(guestSessionId, userId),
          browserIntentAdapter.mergeGuestWishlist(guestSessionId, userId),
        ]);
      }
      if (active && currentRevision === revision) {
        setIdentity({ userId, guestSessionId, ready: true });
      }
    };

    void supabase.auth.getSession().then(({ data }: { data: { session: { user: { id: string } } | null } }) => {
      void resolveIdentity(data.session?.user.id);
    }).catch(() => { void resolveIdentity(); });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event: string, session: { user: { id: string } } | null) => {
      void resolveIdentity(session?.user.id);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  return identity;
}
