'use client';

import { useState } from 'react';
import { useLanguage } from '../../lib/i18n';

const areas = [
  ['Delivery zones & prices', 'Zones et tarifs de livraison', 'Kigali / Provinces', 'Kigali / Provinces'],
  ['VAT & tax rules', 'TVA et règles fiscales', 'Inactive · awaiting commercial review', 'Inactif · en attente de validation commerciale'],
  ['Discounts & promo codes', 'Remises et codes promo', 'No active promotions', 'Aucune promotion active'],
  ['Returns & refunds', 'Retours et remboursements', '14-day draft · not approved', 'Projet de 14 jours · non approuvé'],
  ['Cancellation rules', 'Règles d’annulation', 'Payment-safe policy required', 'Politique sécurisée requise'],
  ['Products & categories', 'Produits et catégories', 'Connected to approved catalogue only', 'Catalogue approuvé uniquement'],
  ['Images, variants & stock', 'Images, variantes et stock', 'Live inventory unavailable', 'Stock réel indisponible'],
  ['Orders & delivery', 'Commandes et livraison', 'Customer writes disabled', 'Écritures client désactivées'],
  ['Support & sales reports', 'Support et rapports de vente', 'No production data loaded', 'Aucune donnée de production chargée'],
];

export function MarketplaceAdminPreview() {
  const { lang } = useLanguage();
  const fr = lang === 'fr';
  const [notes, setNotes] = useState('');
  const [draft, setDraft] = useState({ kigaliFee: '', provinceFee: '', freeDelivery: '', vatPercent: '', discountCode: '', returnDays: '14' });
  const [saved, setSaved] = useState(false);
  function restoreDraft() { try { const value = JSON.parse(localStorage.getItem('mkt-admin-config-draft') ?? '{}'); setDraft(current => ({ ...current, ...value.draft })); setNotes(typeof value.notes === 'string' ? value.notes : ''); setSaved(false); } catch { setSaved(false); } }
  function saveDraft(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try { localStorage.setItem('mkt-admin-config-draft', JSON.stringify({ draft, notes })); setSaved(true); } catch { setSaved(false); }
  }
  return <section className="mx-auto max-w-7xl px-4 py-9 sm:px-6 sm:py-12"><div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[.18em] text-[var(--mkt-blue)]">{fr ? 'Espace de préparation' : 'Preparation workspace'}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">{fr ? 'Administration Marketplace' : 'Marketplace administration'}</h1><p className="mt-2 text-sm text-[var(--mkt-ink-secondary)]">{fr ? 'Aperçu local uniquement. Aucun changement n’est envoyé au serveur.' : 'Local preview only. No changes are sent to the server.'}</p></div><span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100">{fr ? 'Brouillon · inactif' : 'Draft · inactive'}</span></div>
    <div className="mt-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{areas.map(([en, frTitle, enDetail, frDetail]) => <article key={en} className="rounded-xl border border-[var(--mkt-border)] bg-[var(--mkt-card)] p-5"><h2 className="font-semibold">{fr ? frTitle : en}</h2><p className="mt-2 text-sm text-[var(--mkt-ink-secondary)]">{fr ? frDetail : enDetail}</p><span className="mt-4 inline-flex rounded-md bg-[var(--mkt-surface)] px-2.5 py-1 text-[11px] text-[var(--mkt-ink-muted)]">{fr ? 'Configuration non publiée' : 'Configuration not published'}</span></article>)}</div>
    <form onSubmit={saveDraft} className="mt-7 max-w-4xl rounded-2xl border border-[var(--mkt-border)] bg-[var(--mkt-surface)] p-5 sm:p-6"><label className="font-semibold">{fr ? 'Paramètres commerciaux proposés' : 'Proposed commercial settings'}</label><p className="mt-1 text-xs text-[var(--mkt-ink-muted)]">{fr ? 'Valeurs indicatives uniquement. Aucun tarif, TVA, remise ou politique n’est activé. Brouillon stocké dans ce navigateur.' : 'Indicative values only. No delivery price, VAT, discount or policy is active. Draft is stored in this browser.'}</p><div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{([["kigaliFee", fr ? 'Livraison Kigali (RWF)' : 'Kigali delivery (RWF)'], ["provinceFee", fr ? 'Livraison provinces (RWF)' : 'Provincial delivery (RWF)'], ["freeDelivery", fr ? 'Seuil livraison gratuite (RWF)' : 'Free delivery threshold (RWF)'], ["vatPercent", fr ? 'TVA proposée (%)' : 'Proposed VAT (%)'], ["discountCode", fr ? 'Code promotionnel brouillon' : 'Draft promotion code'], ["returnDays", fr ? 'Fenêtre de retour proposée (jours)' : 'Proposed return window (days)']] as const).map(([key, label]) => <label key={key} className="text-sm">{label}<input value={draft[key]} onChange={event => { setDraft(current => ({ ...current, [key]: event.target.value })); setSaved(false); }} inputMode={key === 'discountCode' ? 'text' : 'decimal'} className="mkt-focus-ring mt-1.5 min-h-10 w-full rounded-lg border border-[var(--mkt-border)] bg-[var(--mkt-card)] px-3" /></label>)}</div><label htmlFor="commercial-draft" className="mt-5 block text-sm font-medium">{fr ? 'Notes et zones de livraison' : 'Notes and delivery zones'}</label><textarea id="commercial-draft" value={notes} onChange={event => { setNotes(event.target.value); setSaved(false); }} rows={3} placeholder="Kigali: Gasabo, Kicukiro, Nyarugenge · Provinces: North, South, East, West" className="mkt-focus-ring mt-1.5 w-full rounded-lg border border-[var(--mkt-border)] bg-[var(--mkt-card)] p-3 text-sm" /><div className="mt-3 flex gap-2"><button className="mkt-focus-ring min-h-10 rounded-lg bg-[var(--mkt-blue)] px-4 text-sm font-semibold text-white">{fr ? 'Enregistrer le brouillon local' : 'Save local draft'}</button><button type="button" onClick={restoreDraft} className="mkt-focus-ring min-h-10 rounded-lg border border-[var(--mkt-border)] px-4 text-sm">{fr ? 'Restaurer le brouillon' : 'Restore draft'}</button></div>{saved && <span role="status" className="mt-3 inline-block text-xs text-[var(--mkt-ink-secondary)]">{fr ? 'Enregistré sur cet appareil' : 'Saved on this device'}</span>}</form>
  </section>;
}
