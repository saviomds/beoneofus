import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const migration = await readFile(
  new URL('../supabase/migrations/20261214_marketplace_phase4a.sql', import.meta.url),
  'utf8',
);

const IDS = {
  userA: '10000000-0000-4000-8000-000000000001',
  userB: '10000000-0000-4000-8000-000000000002',
  seller: '20000000-0000-4000-8000-000000000001',
  category: '30000000-0000-4000-8000-000000000001',
  product: '40000000-0000-4000-8000-000000000001',
  variant: '50000000-0000-4000-8000-000000000001',
  zone: '60000000-0000-4000-8000-000000000001',
  method: '70000000-0000-4000-8000-000000000001',
  tax: '80000000-0000-4000-8000-000000000001',
};

async function openDatabase() {
  const db = new PGlite();
  await db.exec(`
    create schema auth;
    create table auth.users(id uuid primary key);
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin;
    create function auth.role() returns text language sql stable
      as $$ select coalesce(current_setting('request.jwt.claim.role', true), '') $$;
  `);
  await db.exec(migration);
  await db.query(`insert into auth.users(id) values ($1), ($2) on conflict do nothing`, [IDS.userA, IDS.userB]);
  await db.exec(`
    insert into public.mkt_sellers(id, slug, display_name, status)
    values ('${IDS.seller}', 'synthetic-store', 'Synthetic Store', 'active');
    insert into public.mkt_categories(id, slug, name_en, name_fr, status)
    values ('${IDS.category}', 'synthetic', 'Synthetic', 'Synthétique', 'active');
    insert into public.mkt_products(id, seller_id, category_id, slug, name_en, name_fr, status, tax_category, currency)
    values ('${IDS.product}', '${IDS.seller}', '${IDS.category}', 'synthetic-product',
      'Synthetic Product', 'Produit synthétique', 'active', 'standard', 'RWF');
    insert into public.mkt_product_variants(id, product_id, sku, label_en, label_fr, price_minor, status)
    values ('${IDS.variant}', '${IDS.product}', 'SYNTH-001', 'One', 'Un', 12000, 'active');
    insert into public.mkt_inventory(variant_id, on_hand, reserved)
    values ('${IDS.variant}', 5, 0);
    insert into public.mkt_delivery_zones(id, code, name_en, name_fr, regions, active)
    values ('${IDS.zone}', 'synthetic-kigali', 'Synthetic Kigali', 'Kigali synthétique',
      array['Kigali'], true);
    insert into public.mkt_delivery_methods(id, zone_id, code, name_en, name_fr, price_minor, currency,
      free_over_minor, estimated_days_min, estimated_days_max, active)
    values ('${IDS.method}', '${IDS.zone}', 'standard', 'Synthetic Standard', 'Standard synthétique',
      2000, 'RWF', 75000, 1, 2, true);
    insert into public.mkt_tax_rules(id, code, zone_id, category_code, rate_basis_points, inclusive, active)
    values ('${IDS.tax}', 'synthetic-vat', '${IDS.zone}', 'standard', 1800, true, true);
  `);
  return db;
}

async function setRole(db, role) {
  await db.query(`select set_config('request.jwt.claim.role', $1, false)`, [role]);
}

test('PGlite: migration applies and service-role RPCs reject other roles', async () => {
  const db = await openDatabase();
  await setRole(db, 'anon');
  await assert.rejects(
    () => db.query(`select public.mkt_save_cart($1::uuid, null, $2::jsonb)`, [IDS.userA, JSON.stringify([])]),
    /service role required/,
  );
  await setRole(db, 'authenticated');
  await assert.rejects(
    () => db.query(`select public.mkt_save_cart(null, $1, $2::jsonb)`, ['synthetic-guest-hash', JSON.stringify([])]),
    /service role required/,
  );
  await db.close();
});

test('PGlite: guest and authenticated carts are isolated and merge correctly', async () => {
  const db = await openDatabase();
  await setRole(db, 'service_role');
  await db.query(`select public.mkt_save_cart(null, $1, $2::jsonb)`,
    ['synthetic-guest-hash', JSON.stringify([{ variant_id: IDS.variant, quantity: 2 }])]);
  await db.query(`select public.mkt_save_cart($1::uuid, null, $2::jsonb)`,
    [IDS.userA, JSON.stringify([{ variant_id: IDS.variant, quantity: 1 }])]);

  const before = await db.query(`select user_id, guest_token_hash from public.mkt_carts order by created_at`);
  assert.equal(before.rows.filter(row => row.user_id === IDS.userA).length, 1);
  assert.equal(before.rows.filter(row => row.guest_token_hash === 'synthetic-guest-hash').length, 1);

  await db.query(`select public.mkt_merge_guest_owner($1::uuid, $2)`, [IDS.userA, 'synthetic-guest-hash']);
  const merged = await db.query(`select quantity from public.mkt_cart_items i
    join public.mkt_carts c on c.id=i.cart_id where c.user_id=$1`, [IDS.userA]);
  assert.equal(merged.rows.length, 1);
  assert.equal(Number(merged.rows[0].quantity), 3);
  const guestRows = await db.query(`select count(*)::int as count from public.mkt_carts where guest_token_hash=$1`,
    ['synthetic-guest-hash']);
  assert.equal(Number(guestRows.rows[0].count), 0);
  await db.close();
});

test('PGlite: reservation, insufficient stock, release and idempotency evidence', async () => {
  const db = await openDatabase();
  await setRole(db, 'service_role');

  const stockBefore = await db.query(`select on_hand, reserved from public.mkt_inventory where variant_id=$1`, [IDS.variant]);
  assert.deepEqual(stockBefore.rows[0], { on_hand: 5, reserved: 0 });

  await db.exec(`
    insert into public.mkt_orders(id, order_number, guest_email, guest_order_token_hash, currency,
      subtotal_minor, total_minor, delivery_method_id, delivery_zone_id,
      shipping_address_snapshot, delivery_snapshot, pricing_snapshot)
    values ('90000000-0000-4000-8000-000000000001', 'SYNTH-001', 'synthetic@example.invalid',
      'hash-placeholder', 'RWF', 24000, 26000, '${IDS.method}', '${IDS.zone}',
      '{}', '{}', '{}'::jsonb);
  `);
  await db.query(`select public.mkt_reserve_stock($1::uuid, $2::jsonb, now() + interval '15 minutes')`,
    ['90000000-0000-4000-8000-000000000001', JSON.stringify([{ variant_id: IDS.variant, quantity: 3 }])]);
  const reserved = await db.query(`select reserved from public.mkt_inventory where variant_id=$1`, [IDS.variant]);
  assert.equal(Number(reserved.rows[0].reserved), 3);

  await assert.rejects(
    () => db.query(`select public.mkt_reserve_stock($1::uuid, $2::jsonb, now() + interval '15 minutes')`,
      ['90000000-0000-4000-8000-000000000002', JSON.stringify([{ variant_id: IDS.variant, quantity: 3 }])]),
    /insufficient inventory/,
  );

  const reservation = await db.query(`select id from public.mkt_inventory_reservations
    where order_id=$1`, ['90000000-0000-4000-8000-000000000001']);
  const released = await db.query(`select public.mkt_release_stock($1::uuid, false)`, [reservation.rows[0].id]);
  assert.equal(released.rows[0].mkt_release_stock, true);
  const afterRelease = await db.query(`select reserved from public.mkt_inventory where variant_id=$1`, [IDS.variant]);
  assert.equal(Number(afterRelease.rows[0].reserved), 0);

  await db.close();
});

test('PGlite: server order creation rejects tampered price and duplicate idempotency request', async () => {
  const db = await openDatabase();
  await setRole(db, 'service_role');
  const ownerHash = 'g'.repeat(64);
  const idempotencyKey = 'synthetic-idempotency-key-0001';
  const requestHash = 'r'.repeat(64);
  const pOrder = {
    order_number: 'SYNTH-002',
    user_id: null,
    guest_email: 'synthetic@example.invalid',
    guest_order_token_hash: ownerHash,
    subtotal_minor: 24000,
    discount_minor: 0,
    discount_id: null,
    tax_minor: 3661,
    delivery_minor: 2000,
    total_minor: 26000,
    tax_inclusive: true,
    delivery_method_id: IDS.method,
    delivery_zone_id: IDS.zone,
    shipping_address_snapshot: { countryCode: 'RW', provinceOrState: 'Kigali', districtOrCity: 'Kigali' },
    billing_address_snapshot: null,
    delivery_snapshot: { methodCode: 'standard' },
    pricing_snapshot: { synthetic: true },
  };
  const validLines = [{
    product_id: IDS.product,
    variant_id: IDS.variant,
    seller_name_snapshot: 'Synthetic Store',
    product_name_snapshot: 'Synthetic Product',
    variant_snapshot: { label: 'One' },
    sku_snapshot: 'SYNTH-001',
    quantity: 2,
    unit_price_minor: 12000,
    line_total_minor: 24000,
    tax_minor: 3661,
  }];

  const first = await db.query(`select public.mkt_create_order($1::jsonb,$2::jsonb,null,$3,$4,$5,
    now() + interval '15 minutes')`, [
    JSON.stringify(pOrder),
    JSON.stringify(validLines),
    ownerHash,
    idempotencyKey,
    requestHash,
  ]);
  const orderId = first.rows[0].mkt_create_order;
  assert.match(orderId, /^[0-9a-f-]{36}$/);

  const second = await db.query(`select public.mkt_create_order($1::jsonb,$2::jsonb,null,$3,$4,$5,
    now() + interval '15 minutes')`, [
    JSON.stringify(pOrder),
    JSON.stringify(validLines),
    ownerHash,
    idempotencyKey,
    requestHash,
  ]);
  assert.equal(second.rows[0].mkt_create_order, orderId);

  await assert.rejects(
    () => db.query(`select public.mkt_create_order($1::jsonb,$2::jsonb,null,$3,$4,$5,
      now() + interval '15 minutes')`, [
      JSON.stringify(pOrder),
      JSON.stringify([{ ...validLines[0], unit_price_minor: 1, line_total_minor: 2 }]),
      ownerHash,
      'synthetic-tampered-idempotency',
      't'.repeat(64),
    ]),
    /subtotal mismatch|product price changed/,
  );
  await db.close();
});

test('PGlite: concurrent reservations cannot oversell inventory', async () => {
  const db = await openDatabase();
  await setRole(db, 'service_role');
  await db.exec(`
    insert into public.mkt_orders(id, order_number, guest_email, guest_order_token_hash, currency,
      subtotal_minor, total_minor, delivery_method_id, delivery_zone_id,
      shipping_address_snapshot, delivery_snapshot, pricing_snapshot)
    values
      ('91000000-0000-4000-8000-000000000001', 'SYNTH-C1', 'c1@example.invalid',
       'concurrent-hash-1', 'RWF', 36000, 38000, '${IDS.method}', '${IDS.zone}', '{}', '{}', '{}'),
      ('91000000-0000-4000-8000-000000000002', 'SYNTH-C2', 'c2@example.invalid',
       'concurrent-hash-2', 'RWF', 24000, 26000, '${IDS.method}', '${IDS.zone}', '{}', '{}', '{}');
  `);
  const reserve = (orderId, quantity) => db.query(
    `select public.mkt_reserve_stock($1::uuid, $2::jsonb, now() + interval '15 minutes')`,
    [orderId, JSON.stringify([{ variant_id: IDS.variant, quantity }])],
  );
  const outcomes = await Promise.allSettled([
    reserve('91000000-0000-4000-8000-000000000001', 3),
    reserve('91000000-0000-4000-8000-000000000002', 3),
  ]);
  assert.equal(outcomes.filter(outcome => outcome.status === 'fulfilled').length, 1);
  assert.equal(outcomes.filter(outcome => outcome.status === 'rejected').length, 1);
  const inventory = await db.query(`select on_hand, reserved from public.mkt_inventory where variant_id=$1`,
    [IDS.variant]);
  assert.equal(Number(inventory.rows[0].on_hand), 5);
  assert.equal(Number(inventory.rows[0].reserved), 3);
  await db.close();
});

test('PGlite: public RLS hides inactive products and payment mismatches cannot confirm', async () => {
  const db = await openDatabase();
  await db.exec(`insert into public.mkt_products(id, seller_id, category_id, slug, name_en, name_fr, status, tax_category, currency)
    values ('${'a0000000-0000-4000-8000-000000000001'}', '${IDS.seller}', '${IDS.category}',
      'inactive-synthetic', 'Inactive Product', 'Produit inactif', 'draft', 'standard', 'RWF')`);
  await db.exec(`insert into public.mkt_product_variants(id, product_id, sku, label_en, label_fr, price_minor, status)
    values ('${'a0000000-0000-4000-8000-000000000002'}',
      '${'a0000000-0000-4000-8000-000000000001'}', 'SYNTH-HIDDEN', 'Hidden', 'Masqué', 500, 'active')`);
  await db.exec(`set role anon`);
  const publicRead = await db.query(`select count(*)::int as count from public.mkt_products where slug in ('synthetic-product','inactive-synthetic')`);
  assert.equal(Number(publicRead.rows[0].count), 1);
  await db.exec(`reset role`);

  await setRole(db, 'service_role');
  const orderId = '92000000-0000-4000-8000-000000000001';
  const attemptId = '93000000-0000-4000-8000-000000000001';
  await db.exec(`
    insert into public.mkt_orders(id, order_number, guest_email, guest_order_token_hash, currency,
      subtotal_minor, delivery_minor, tax_minor, total_minor, delivery_method_id, delivery_zone_id,
      shipping_address_snapshot, delivery_snapshot, pricing_snapshot)
    values ('${orderId}', 'SYNTH-PAY', 'pay@example.invalid', 'payment-owner-hash',
      'RWF', 24000, 2000, 3661, 26000, '${IDS.method}', '${IDS.zone}', '{}', '{}', '{}');
    insert into public.mkt_order_items(id, order_id, product_id, variant_id, seller_name_snapshot,
      product_name_snapshot, variant_snapshot, sku_snapshot, quantity, unit_price_minor, line_total_minor, tax_minor)
    values ('94000000-0000-4000-8000-000000000001', '${orderId}', '${IDS.product}', '${IDS.variant}',
      'Synthetic Store', 'Synthetic Product', '{}', 'SYNTH-001', 2, 12000, 24000, 3661);
    insert into public.mkt_payment_attempts(id, order_id, provider, provider_reference, idempotency_key,
      status, amount_minor, currency)
    values ('${attemptId}', '${orderId}', 'unconfigured', 'SYNTH-PROVIDER-REF',
      'synthetic-payment-idempotency', 'pending', 26000, 'RWF');
  `);
  await db.query(`select public.mkt_reserve_stock($1::uuid, $2::jsonb, now() + interval '15 minutes')`,
    [orderId, JSON.stringify([{ variant_id: IDS.variant, quantity: 2 }])]);

  await assert.rejects(
    () => db.query(`select public.mkt_confirm_payment($1::uuid,$2,$3,$4)`,
      [attemptId, 'SYNTH-PROVIDER-REF', 1, 'RWF']),
    /verified payment does not match order/,
  );
  const confirmed = await db.query(`select public.mkt_confirm_payment($1::uuid,$2,$3,$4)`,
    [attemptId, 'SYNTH-PROVIDER-REF', 26000, 'RWF']);
  assert.equal(confirmed.rows[0].mkt_confirm_payment, orderId);
  const paid = await db.query(`select payment_status, status from public.mkt_orders where id=$1`, [orderId]);
  assert.deepEqual(paid.rows[0], { payment_status: 'succeeded', status: 'paid' });
  await db.close();
});
