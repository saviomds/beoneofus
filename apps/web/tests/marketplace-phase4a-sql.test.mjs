import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const migrationPath = new URL('../supabase/migrations/20261214_marketplace_phase4a.sql', import.meta.url);
const rollbackPath = new URL('../supabase/rollbacks/20261214_marketplace_phase4a.sql', import.meta.url);
const migration = await readFile(migrationPath, 'utf8');
const rollback = await readFile(rollbackPath, 'utf8');

test('Phase 4A SQL contains only additive Marketplace tables and enables RLS on each', () => {
  assert.match(migration, /\bbegin;/i);
  assert.match(migration, /commit;\s*$/i);
  assert.doesNotMatch(migration, /\bdrop\s+(table|schema|database)\b/i);
  const tables = [...migration.matchAll(/create table public\.(mkt_[a-z_]+)/gi)].map((match) => match[1]);
  assert.ok(tables.length >= 20);
  assert.ok(tables.every((table) => migration.includes(`'${table}'`)));
  assert.match(migration, /revoke all on public\.%I from public, anon, authenticated/i);
  assert.match(migration, /grant all on public\.%I to service_role/i);
  assert.match(migration, /mkt_product_public_read[\s\S]*?status = 'active'/i);
});

test('Phase 4A SQL serializes inventory reservation and makes order creation idempotent', () => {
  assert.match(migration, /select \* into inv[\s\S]*?for update/i);
  assert.match(migration, /inv\.on_hand - inv\.reserved < line\.quantity/i);
  assert.match(migration, /unique \(order_id, variant_id\)/i);
  assert.match(migration, /unique \(scope, owner_hash, idempotency_key\)/i);
  assert.match(migration, /idempotency key reused with different request/i);
  assert.match(migration, /interval '15 minutes'/i);
  assert.match(migration, /status in \('pending','processing','succeeded'\)/i);
  assert.match(migration, /mkt_confirm_payment[\s\S]*?p_verified_amount <> a\.amount_minor[\s\S]*?a\.amount_minor <> o\.total_minor[\s\S]*?p_verified_currency <> a\.currency/i);
  assert.match(migration, /category_code = current_tax_category[\s\S]*?if not found then raise exception 'tax rule missing for category %'/i);
  assert.match(migration, /floor\(line\.line_total_minor::numeric[\s\S]*?allocated_discount := allocated_discount \+ discount_share/i);
  assert.match(migration, /line_total_minor bigint not null check \(line_total_minor >= 0 and line_total_minor = unit_price_minor \* quantity\)/i);
  assert.match(migration, /shipping_address_snapshot = '\{\}'::jsonb, billing_address_snapshot = null,[\s\S]*?delivery_snapshot = '\{\}'::jsonb/i);
  assert.match(migration, /on delete restrict,[\s\S]*?customer_anonymized_at timestamptz/i);
  assert.match(migration, /mkt_record_payment_reconciliation[\s\S]*?last_reconciled_at = p_reconciled_at/i);
  assert.match(migration, /create function public\.mkt_schedule_payment_reconciliation[\s\S]*?manual_review_required = manual_review_required or created_at <= now\(\) - interval '24 hours'/i);
  assert.match(migration, /It never releases inventory/i);
  assert.match(migration, /manual review after the provider's documented finality window/i);
  assert.match(migration, /BeOneOfUs Official Store slug already belongs to a conflicting or inactive identity/i);
});

test('Phase 4A SQL keeps data-writing RPCs service-role only', () => {
  for (const name of ['mkt_reserve_stock', 'mkt_release_stock', 'mkt_save_cart', 'mkt_set_wishlist_item', 'mkt_merge_guest_owner', 'mkt_create_order', 'mkt_confirm_payment', 'mkt_anonymize_customer', 'mkt_record_payment_reconciliation', 'mkt_schedule_payment_reconciliation']) {
    assert.match(migration, new RegExp(`revoke all on function public\\.${name}\\(`, 'i'));
    assert.match(migration, new RegExp(`grant execute on function public\\.${name}\\(`, 'i'));
  }
  assert.match(migration, /security definer set search_path = public, pg_temp/gi);
  assert.match(migration, /auth\.role\(\) <> 'service_role'/i);
});

test('Phase 4A rollback is separate and drops only proposed mkt_* objects', () => {
  assert.match(rollback, /\bbegin;/i);
  assert.match(rollback, /commit;\s*$/i);
  assert.doesNotMatch(rollback, /drop table[^;]*\bcascade\b/i);
  assert.match(rollback, /mkt_schedule_payment_reconciliation\(uuid\)/i);
  assert.ok(!/drop table if exists public\.(?!mkt_)/i.test(rollback));
  assert.ok(!/drop function if exists public\.(?!mkt_)/i.test(rollback));
  assert.match(rollback, /drop table if exists public\.mkt_sellers;/i);
  assert.match(rollback, /unexpected external dependent[\s\S]*?fail and roll back safely/i);
});

test('Phase 4A recovery notes require verified backup and avoid automatic full restore', async () => {
  const recovery = await readFile(new URL('../supabase/migrations/20261214_marketplace_phase4a-review.md', import.meta.url), 'utf8');
  assert.match(recovery, /verify the restore\s+into an isolated non-production database/i);
  assert.match(recovery, /rollback script is destructive/i);
  assert.match(recovery, /Rwanda residency/i);
});
