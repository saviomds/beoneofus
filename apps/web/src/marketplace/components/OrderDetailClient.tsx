'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useLanguage } from '../../lib/i18n';
import { supabase } from '../../app/supabaseClient';
import { formatMoney } from '../services/money';

export function OrderDetailClient({ id }: { id: string }) {
  const { lang } = useLanguage();
  const fr = lang === 'fr';
  const [order, setOrder] = useState<any>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(async ({ data }) => {
      const response = await fetch(`/api/marketplace/orders/${encodeURIComponent(id)}`, { headers: data.session?.access_token ? { Authorization: `Bearer ${data.session.access_token}` } : undefined, cache: 'no-store' });
      const payload = await response.json().catch(() => null);
      if (active) { setOrder(response.ok ? payload?.order ?? null : null); setReady(true); }
    }).catch(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, [id]);
  return <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14"><Link href="/marketplace/orders" className="mkt-focus-ring text-sm text-[var(--mkt-blue)]">← {fr ? 'Toutes les commandes' : 'All orders'}</Link>{!ready ? <p className="mt-8">{fr ? 'Chargement…' : 'Loading…'}</p> : !order ? <div className="mt-6 rounded-2xl border border-[var(--mkt-border)] bg-[var(--mkt-surface)] p-6"><h1 className="text-2xl font-semibold">{fr ? 'Commande indisponible' : 'Order unavailable'}</h1><p className="mt-2 text-sm text-[var(--mkt-ink-secondary)]">{fr ? 'La commande est introuvable ou ne correspond pas à cette session.' : 'The order was not found or does not belong to this session.'}</p></div> : <><div className="mt-6 flex flex-wrap justify-between gap-4"><div><p className="text-xs uppercase tracking-widest text-[var(--mkt-blue)]">{fr ? 'Commande' : 'Order'}</p><h1 className="mt-1 text-3xl font-semibold">{order.order_number}</h1></div><span className="h-fit rounded-full bg-[var(--mkt-blue-soft)] px-3 py-1.5 text-sm font-medium">{order.status.replaceAll('_', ' ')}</span></div><div className="mt-8 grid gap-6 lg:grid-cols-[1fr_320px]"><div className="rounded-2xl border border-[var(--mkt-border)] bg-[var(--mkt-card)] p-5"><h2 className="font-semibold">{fr ? 'Articles' : 'Items'}</h2><ul className="mt-4 divide-y divide-[var(--mkt-border)]">{(order.mkt_order_items ?? []).map((item: any) => <li key={item.id} className="flex justify-between gap-4 py-4 text-sm"><span>{item.product_name_snapshot} × {item.quantity}</span><span>{formatMoney({ amountMinor: Number(item.line_total_minor), currency: order.currency }, fr ? 'fr' : 'en')}</span></li>)}</ul><h2 className="mt-5 font-semibold">{fr ? 'Suivi' : 'Tracking'}</h2><ol className="mt-3 space-y-3 text-sm">{(order.mkt_order_events ?? []).map((event: any, index: number) => <li key={`${event.event_type}-${index}`} className="border-l-2 border-[var(--mkt-blue-border)] pl-3"><span className="font-medium">{event.event_type.replaceAll('_', ' ')}</span><span className="ml-2 text-xs text-[var(--mkt-ink-muted)]">{new Date(event.created_at).toLocaleString(fr ? 'fr-RW' : 'en-RW')}</span></li>)}</ol></div><aside className="h-fit rounded-2xl border border-[var(--mkt-border)] bg-[var(--mkt-surface)] p-5"><h2 className="font-semibold">{fr ? 'Paiement' : 'Payment'}</h2><p className="mt-2 text-sm">{order.payment_status.replaceAll('_', ' ')}</p><p className="mt-5 border-t border-[var(--mkt-border)] pt-4 text-sm">{fr ? 'Total' : 'Total'} <strong className="float-right">{formatMoney({ amountMinor: Number(order.total_minor), currency: order.currency }, fr ? 'fr' : 'en')}</strong></p><p className="mt-4 text-xs text-[var(--mkt-ink-muted)]">{fr ? 'Les demandes d’annulation et de retour restent désactivées jusqu’à approbation des règles commerciales.' : 'Cancellation and return requests remain disabled pending commercial policy approval.'}</p></aside></div></>}</section>;
}
