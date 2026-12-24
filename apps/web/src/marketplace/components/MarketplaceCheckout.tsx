'use client';

import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLanguage } from '../../lib/i18n';
import { supabase } from '../../app/supabaseClient';
import { useMarketplaceCart } from '../hooks/useMarketplaceCart';
import { formatMoney } from '../services/money';

type DeliveryOption = { id: string; name: { en: string; fr: string }; feeMinor: number; minDays: number; maxDays: number };
type UpdatedQuote = { items: Array<{ variantId: string; name: { en: string; fr: string }; quantity: number; unitPrice: { amountMinor: number; currency: 'RWF' } }>; pricing: { grandTotal: { amountMinor: number; currency: 'RWF' } } };

export function MarketplaceCheckout({ testModeEnabled }: { testModeEnabled: boolean }) {
  const { lang } = useLanguage();
  const router = useRouter();
  const fr = lang === 'fr';
  const cart = useMarketplaceCart();
  const formRef = useRef<HTMLFormElement>(null);
  const idempotencyKey = useRef('');
  const [message, setMessage] = useState('');
  const [methods, setMethods] = useState<DeliveryOption[]>([]);
  const [updatedQuote, setUpdatedQuote] = useState<UpdatedQuote | null>(null);
  const [selectedMethod, setSelectedMethod] = useState('');
  const [busy, setBusy] = useState(false);
  const subtotal = useMemo(() => cart.cart.items.reduce((sum, item) => sum + item.unitPrice.amountMinor * item.quantity, 0), [cart.cart.items]);
  const t = fr
    ? { title: 'Préparation de commande', intro: 'Les montants définitifs seront calculés par le serveur à partir du catalogue, du stock, de la zone et des règles commerciales actives.', contact: 'Coordonnées', email: 'Adresse e-mail', name: 'Nom complet', phone: 'Téléphone', address: 'Adresse de livraison', province: 'Province', district: 'District ou ville', street: 'Secteur, rue et repères', delivery: 'Livraison', noDelivery: 'Aucune zone et aucun tarif de livraison vérifiés ne sont configurés.', summary: 'Résumé', subtotal: 'Sous-total indicatif', empty: 'Votre panier est vide.', browse: 'Parcourir le catalogue', blocked: 'La création de commande est désactivée pendant la préparation. Aucune commande ni donnée client n’est envoyée.', submit: 'Valider le devis serveur', gate: 'Les approbations et la configuration sont requises avant le devis.' }
    : { title: 'Checkout preparation', intro: 'Final totals will be calculated by the server from the catalogue, stock, delivery zone and active commercial rules.', contact: 'Contact details', email: 'Email address', name: 'Full name', phone: 'Phone', address: 'Delivery address', province: 'Province', district: 'District or city', street: 'Sector, street and landmarks', delivery: 'Delivery', noDelivery: 'No verified delivery option serves this location. Commercial delivery settings remain inactive.', summary: 'Summary', subtotal: 'Indicative subtotal', empty: 'Your cart is empty.', browse: 'Browse catalogue', blocked: 'Use synthetic test details only. Order creation is disabled outside the isolated checkout test mode.', submit: 'Place test order', gate: 'Checkout test mode is disabled. No customer information was sent.', finding: 'Checking verified delivery options…', noMethods: 'No active delivery methods are configured for this area.', failed: 'Checkout could not be completed. Review the cart and try again.' };
  const labels = fr ? t : { ...t, finding: 'Checking verified delivery options…', noMethods: 'No active delivery methods are configured for this area.', failed: 'Checkout could not be completed. Review the cart and try again.' };
  async function loadDeliveryOptions() {
    if (!testModeEnabled) { setMessage(labels.noMethods); return; }
    const form = formRef.current;
    if (!form) return;
    const data = new FormData(form);
    const province = String(data.get('provinceOrState') ?? '').trim();
    const district = String(data.get('districtOrCity') ?? '').trim();
    if (!province || !district) return;
    setMessage(labels.finding);
    try {
      const session = await supabase.auth.getSession();
      const token = session.data.session?.access_token;
      const query = new URLSearchParams({ province, district });
      const response = await fetch(`/api/marketplace/delivery-options?${query}`, { headers: token ? { Authorization: `Bearer ${token}` } : undefined, cache: 'no-store' });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error();
      setMethods(Array.isArray(payload?.methods) ? payload.methods : []);
      setSelectedMethod('');
      setMessage(Array.isArray(payload?.methods) && payload.methods.length ? '' : labels.noMethods);
    } catch { setMethods([]); setSelectedMethod(''); setMessage(labels.noMethods); }
  }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!testModeEnabled) { setMessage(labels.gate); return; }
    if (!selectedMethod || !formRef.current) { setMessage(labels.noMethods); return; }
    const data = new FormData(formRef.current);
    const session = await supabase.auth.getSession();
    const token = session.data.session?.access_token;
    if (!idempotencyKey.current) idempotencyKey.current = crypto.randomUUID();
    setBusy(true); setMessage('');
    try {
      const response = await fetch('/api/marketplace/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey.current, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          lines: cart.cart.items.map(item => ({ variantId: item.variantId, quantity: item.quantity })),
          email: String(data.get('email') ?? ''), deliveryMethodId: selectedMethod,
          shippingAddress: {
            recipientName: String(data.get('recipientName') ?? ''), phone: String(data.get('phone') ?? ''), countryCode: 'RW',
            provinceOrState: String(data.get('provinceOrState') ?? ''), districtOrCity: String(data.get('districtOrCity') ?? ''),
            sectorOrStreet: String(data.get('sectorOrStreet') ?? ''), addressLine2: String(data.get('addressLine2') ?? ''),
          },
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || typeof payload?.orderId !== 'string') {
        if (payload?.code === 'PRICE_CHANGED' && payload.quote) setUpdatedQuote(payload.quote);
        const localized: Record<string, string> = fr ? {
          ORDER_CREATION_DISABLED: 'La création de commande est désactivée.',
          CHECKOUT_TEST_MODE_DISABLED: 'Le mode de test isolé est désactivé.',
          SCHEMA_NOT_READY: 'Les services Marketplace ne sont pas prêts.',
          DATA_PROCESSING_NOT_APPROVED: 'Le traitement des données n’est pas approuvé.',
          PRICE_CHANGED: 'Un prix a changé. Vérifiez le nouveau devis ci-dessous.',
          CHECKOUT_REVIEW_REQUIRED: 'Le stock, la livraison ou le prix a changé. Vérifiez votre panier.',
        } : {
          ORDER_CREATION_DISABLED: 'Order creation is disabled.',
          CHECKOUT_TEST_MODE_DISABLED: 'Isolated checkout test mode is disabled.',
          SCHEMA_NOT_READY: 'Marketplace services are not ready.',
          DATA_PROCESSING_NOT_APPROVED: 'Data processing has not been approved.',
          PRICE_CHANGED: 'A price changed. Review the updated quote below.',
          CHECKOUT_REVIEW_REQUIRED: 'Stock, delivery or pricing changed. Review your cart.',
        };
        throw new Error(localized[payload?.code] ?? (fr ? labels.failed : payload?.error ?? labels.failed));
      }
      router.push(`/marketplace/orders/${encodeURIComponent(payload.orderId)}`);
    } catch (error) { setMessage(error instanceof Error ? error.message : labels.failed); }
    finally { setBusy(false); }
  }
  if (!cart.cart.items.length) return <section className="mx-auto max-w-5xl px-4 py-12"><h1 className="text-3xl font-semibold">{t.title}</h1><p className="mt-5 text-[var(--mkt-ink-secondary)]">{t.empty}</p><Link className="mkt-focus-ring mt-5 inline-flex rounded-lg bg-[var(--mkt-blue)] px-4 py-3 text-white" href="/marketplace/search">{t.browse}</Link></section>;
  return <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
    <div className="mb-8 max-w-2xl"><p className="text-xs font-semibold uppercase tracking-[.18em] text-[var(--mkt-blue)]">BeOneOfUs Marketplace</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">{t.title}</h1><p className="mt-3 text-sm leading-6 text-[var(--mkt-ink-secondary)]">{t.intro}</p></div>
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <form ref={formRef} onSubmit={submit} onChange={() => { idempotencyKey.current = ''; }} className="space-y-5 rounded-2xl border border-[var(--mkt-border)] bg-[var(--mkt-card)] p-5 sm:p-7">
        <fieldset className="grid gap-4 sm:grid-cols-2"><legend className="mb-4 text-lg font-semibold">{t.contact}</legend><label className="text-sm">{t.name}<input name="recipientName" required autoComplete="name" className="mkt-focus-ring mt-1.5 min-h-11 w-full rounded-lg border border-[var(--mkt-border)] bg-[var(--mkt-surface)] px-3" /></label><label className="text-sm">{t.email}<input name="email" required type="email" autoComplete="email" className="mkt-focus-ring mt-1.5 min-h-11 w-full rounded-lg border border-[var(--mkt-border)] bg-[var(--mkt-surface)] px-3" /></label><label className="text-sm sm:col-span-2">{t.phone}<input name="phone" required autoComplete="tel" className="mkt-focus-ring mt-1.5 min-h-11 w-full rounded-lg border border-[var(--mkt-border)] bg-[var(--mkt-surface)] px-3" /></label></fieldset>
        <fieldset className="grid gap-4 border-t border-[var(--mkt-border)] pt-5 sm:grid-cols-2"><legend className="mb-4 text-lg font-semibold">{t.address}</legend><label className="text-sm">{t.province}<input name="provinceOrState" required autoComplete="address-level1" onBlur={() => void loadDeliveryOptions()} className="mkt-focus-ring mt-1.5 min-h-11 w-full rounded-lg border border-[var(--mkt-border)] bg-[var(--mkt-surface)] px-3" /></label><label className="text-sm">{t.district}<input name="districtOrCity" required autoComplete="address-level2" onBlur={() => void loadDeliveryOptions()} className="mkt-focus-ring mt-1.5 min-h-11 w-full rounded-lg border border-[var(--mkt-border)] bg-[var(--mkt-surface)] px-3" /></label><label className="text-sm sm:col-span-2">{t.street}<textarea name="sectorOrStreet" required autoComplete="street-address" rows={3} className="mkt-focus-ring mt-1.5 w-full rounded-lg border border-[var(--mkt-border)] bg-[var(--mkt-surface)] p-3" /></label><label className="text-sm sm:col-span-2">{fr ? 'Complément d’adresse' : 'Address line 2'}<input name="addressLine2" autoComplete="address-line2" className="mkt-focus-ring mt-1.5 min-h-11 w-full rounded-lg border border-[var(--mkt-border)] bg-[var(--mkt-surface)] px-3" /></label></fieldset>
        <div className="rounded-xl border border-amber-300/70 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100"><p className="font-semibold">{t.delivery}</p>{methods.length ? <><label className="mt-2 block">{fr ? 'Option de livraison' : 'Delivery option'}<select required value={selectedMethod} onChange={event => setSelectedMethod(event.target.value)} className="mkt-focus-ring mt-1.5 min-h-11 w-full rounded-lg border border-amber-300 bg-white px-3 text-slate-900"><option value="">{fr ? 'Choisir une option' : 'Select an option'}</option>{methods.map(method => <option key={method.id} value={method.id}>{method.name[fr ? 'fr' : 'en']} · {method.feeMinor} RWF · {method.minDays}–{method.maxDays} {fr ? 'jours' : 'days'}</option>)}</select></label></> : <p className="mt-1">{t.noDelivery}</p>}</div><button disabled={!testModeEnabled || busy || !methods.length} type="submit" className="mkt-focus-ring min-h-11 rounded-lg bg-[var(--mkt-blue)] px-5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">{busy ? (fr ? 'Traitement…' : 'Processing…') : t.submit}</button>{message && <p role="status" aria-live="polite" className="text-sm text-[var(--mkt-ink-secondary)]">{message}</p>}<p className="text-xs leading-5 text-[var(--mkt-ink-muted)]">{t.blocked}</p>
      </form>
      <aside className="h-fit rounded-2xl border border-[var(--mkt-border)] bg-[var(--mkt-surface)] p-5 lg:sticky lg:top-24"><h2 className="text-lg font-semibold">{t.summary}</h2>{updatedQuote && <div role="status" className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100"><p className="font-semibold">{fr ? 'Prix actuels vérifiés par le serveur' : 'Current server-verified prices'}</p><ul className="mt-2 space-y-1">{updatedQuote.items.map(item => <li key={item.variantId} className="flex justify-between gap-2"><span>{item.name[fr ? 'fr' : 'en']} × {item.quantity}</span><span>{formatMoney({ amountMinor: item.unitPrice.amountMinor * item.quantity, currency: item.unitPrice.currency }, fr ? 'fr' : 'en')}</span></li>)}</ul><p className="mt-2 flex justify-between border-t border-amber-300 pt-2 font-semibold dark:border-amber-800"><span>{fr ? 'Total estimé' : 'Estimated total'}</span><span>{formatMoney(updatedQuote.pricing.grandTotal, fr ? 'fr' : 'en')}</span></p></div>}<ul className="mt-4 space-y-3 border-y border-[var(--mkt-border)] py-4">{cart.cart.items.map(item => <li key={item.id} className="flex justify-between gap-3 text-sm"><span>{item.name[fr ? 'fr' : 'en']} × {item.quantity}</span><span className="whitespace-nowrap">{formatMoney({ amountMinor: item.unitPrice.amountMinor * item.quantity, currency: 'RWF' }, fr ? 'fr' : 'en')}</span></li>)}</ul><div className="mt-4 flex justify-between gap-2 text-sm"><span>{t.subtotal}</span><span className="font-semibold">{formatMoney({ amountMinor: subtotal, currency: 'RWF' }, fr ? 'fr' : 'en')}</span></div></aside>
    </div>
  </section>;
}
