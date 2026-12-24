'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PackageCheck } from 'lucide-react';
import { useLanguage } from '../../lib/i18n';
import { supabase } from '../../app/supabaseClient';
import { formatMoney } from '../services/money';

type OrderRow = { id: string; order_number: string; status: string; payment_status: string; currency: string; total_minor: number; created_at: string };

export function OrdersClient() {
  const { lang } = useLanguage();
  const fr = lang === 'fr';
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'blocked'>('loading');
  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(async ({ data }) => {
      const token = data.session?.access_token;
      const response = await fetch('/api/marketplace/orders', { headers: token ? { Authorization: `Bearer ${token}` } : undefined, cache: 'no-store' });
      const payload = await response.json().catch(() => null);
      if (!active) return;
      if (response.ok && Array.isArray(payload?.orders)) { setOrders(payload.orders); setState('ready'); }
      else setState('blocked');
    }).catch(() => { if (active) setState('blocked'); });
    return () => { active = false; };
  }, []);
  const title = fr ? 'Vos commandes' : 'Your orders';
  return <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14"><p className="text-xs font-semibold uppercase tracking-[.18em] text-[var(--mkt-blue)]">BeOneOfUs Marketplace</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">{title}</h1><p className="mt-2 text-sm text-[var(--mkt-ink-secondary)]">{fr ? 'Suivi et historique de commandes associés à votre session vérifiée.' : 'Order history and tracking for the verified session.'}</p>
    {state === 'loading' && <p className="mt-8 text-sm text-[var(--mkt-ink-muted)]">{fr ? 'Chargement…' : 'Loading…'}</p>}
    {state === 'blocked' && <p className="mt-8 rounded-xl border border-[var(--mkt-border)] bg-[var(--mkt-surface)] p-5 text-sm">{fr ? 'L’historique des commandes n’est pas disponible pour le moment.' : 'Order history is not available right now.'}</p>}
    {state === 'ready' && orders.length === 0 && <div className="mt-8 rounded-2xl border border-[var(--mkt-border)] bg-[var(--mkt-surface)] p-8 text-center"><PackageCheck className="mx-auto text-[var(--mkt-blue)]"/><h2 className="mt-3 text-lg font-semibold">{fr ? 'Aucune commande' : 'No orders yet'}</h2><p className="mt-1 text-sm text-[var(--mkt-ink-secondary)]">{fr ? 'Vos commandes apparaîtront ici une fois le service activé.' : 'Your orders will appear here when the service is enabled.'}</p><Link className="mkt-focus-ring mt-5 inline-flex rounded-lg bg-[var(--mkt-blue)] px-4 py-2.5 text-sm font-semibold text-white" href="/marketplace/search">{fr ? 'Explorer le catalogue' : 'Explore catalogue'}</Link></div>}
    {state === 'ready' && orders.length > 0 && <ul className="mt-8 divide-y divide-[var(--mkt-border)] rounded-xl border border-[var(--mkt-border)] bg-[var(--mkt-card)]">{orders.map(order => <li key={order.id}><Link className="mkt-focus-ring flex flex-wrap items-center justify-between gap-3 p-5" href={`/marketplace/orders/${order.id}`}><span><strong className="block">{order.order_number}</strong><span className="text-xs text-[var(--mkt-ink-muted)]">{new Date(order.created_at).toLocaleDateString(fr ? 'fr-RW' : 'en-RW')}</span></span><span className="text-sm">{order.status.replaceAll('_', ' ')}</span><strong>{formatMoney({ amountMinor: order.total_minor, currency: order.currency as 'RWF' }, fr ? 'fr' : 'en')}</strong></Link></li>)}</ul>}
  </section>;
}
