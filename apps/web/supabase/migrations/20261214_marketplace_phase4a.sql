-- Phase 4A Marketplace backend foundation.
-- Additive only. This file is prepared for review and MUST NOT be applied until
-- the user approves the schema checkpoint and data-residency review is complete.
begin;

create table public.mkt_sellers (
  id uuid primary key default gen_random_uuid(), slug text not null unique,
  display_name text not null, description text,
  status text not null default 'pending' check (status in ('pending','active','suspended')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
-- Known seller identity only; deliberately no products, price or stock are seeded.
insert into public.mkt_sellers(slug, display_name, status)
values ('beoneofus-official', 'BeOneOfUs Official Store', 'active')
on conflict (slug) do nothing;
do $$ begin
  if not exists (select 1 from public.mkt_sellers
    where slug = 'beoneofus-official' and display_name = 'BeOneOfUs Official Store' and status = 'active') then
    raise exception 'BeOneOfUs Official Store slug already belongs to a conflicting or inactive identity';
  end if;
end $$;
create table public.mkt_categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.mkt_categories(id) on delete restrict,
  slug text not null unique, name_en text not null, name_fr text not null,
  status text not null default 'hidden' check (status in ('active','hidden')),
  sort_order integer not null default 0, created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.mkt_products (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.mkt_sellers(id) on delete restrict,
  category_id uuid references public.mkt_categories(id) on delete restrict,
  slug text not null unique, name_en text not null, name_fr text not null,
  description_en text, description_fr text,
  status text not null default 'draft' check (status in ('draft','active','archived')),
  tax_category text not null default 'standard' check (tax_category in ('standard','zero_rated','exempt')),
  currency text not null default 'RWF' check (currency = 'RWF'),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.mkt_product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.mkt_products(id) on delete cascade,
  storage_path text not null, alt_en text, alt_fr text,
  sort_order integer not null default 0, created_at timestamptz not null default now(),
  unique (product_id, storage_path)
);
create table public.mkt_product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.mkt_products(id) on delete cascade,
  sku text unique, label_en text not null, label_fr text not null,
  attributes jsonb not null default '{}'::jsonb check (jsonb_typeof(attributes) = 'object'),
  price_minor bigint not null check (price_minor >= 0),
  compare_at_price_minor bigint check (compare_at_price_minor is null or compare_at_price_minor >= 0),
  status text not null default 'draft' check (status in ('active','archived','draft')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (id, product_id)
);
create table public.mkt_inventory (
  variant_id uuid primary key references public.mkt_product_variants(id) on delete restrict,
  on_hand integer not null default 0 check (on_hand >= 0),
  reserved integer not null default 0 check (reserved >= 0 and reserved <= on_hand),
  updated_at timestamptz not null default now()
);

-- Owner is exclusive: either an authenticated account or a hashed guest token.
-- Guest tokens are never stored in plaintext and guest access is server mediated.
create table public.mkt_carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  guest_token_hash text unique,
  currency text not null default 'RWF' check (currency = 'RWF'),
  expires_at timestamptz, created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(user_id, guest_token_hash) = 1),
  unique (user_id)
);
create table public.mkt_cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references public.mkt_carts(id) on delete cascade,
  variant_id uuid not null references public.mkt_product_variants(id) on delete restrict,
  quantity integer not null check (quantity between 1 and 99),
  observed_price_minor bigint not null check (observed_price_minor >= 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (cart_id, variant_id)
);
create table public.mkt_wishlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  guest_token_hash text unique, expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(user_id, guest_token_hash) = 1), unique (user_id)
);
create table public.mkt_wishlist_items (
  id uuid primary key default gen_random_uuid(),
  wishlist_id uuid not null references public.mkt_wishlists(id) on delete cascade,
  product_id uuid not null references public.mkt_products(id) on delete cascade,
  variant_id uuid references public.mkt_product_variants(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (variant_id, product_id) references public.mkt_product_variants(id, product_id),
  unique (wishlist_id, product_id, variant_id)
);

create table public.mkt_delivery_zones (
  id uuid primary key default gen_random_uuid(), code text not null unique,
  name_en text not null, name_fr text not null, regions text[] not null default '{}',
  active boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.mkt_delivery_methods (
  id uuid primary key default gen_random_uuid(),
  zone_id uuid not null references public.mkt_delivery_zones(id) on delete restrict,
  code text not null, name_en text not null, name_fr text not null,
  price_minor bigint not null check (price_minor >= 0), currency text not null default 'RWF' check (currency = 'RWF'),
  free_over_minor bigint check (free_over_minor is null or free_over_minor >= 0),
  estimated_days_min integer not null check (estimated_days_min >= 0),
  estimated_days_max integer not null check (estimated_days_max >= estimated_days_min),
  active boolean not null default false, created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(), unique (zone_id, code)
);
create table public.mkt_tax_rules (
  id uuid primary key default gen_random_uuid(), code text not null unique,
  zone_id uuid references public.mkt_delivery_zones(id) on delete restrict,
  category_code text not null, rate_basis_points integer not null check (rate_basis_points between 0 and 10000),
  inclusive boolean not null default true, active boolean not null default false,
  valid_from timestamptz not null default now(), valid_until timestamptz,
  check (valid_until is null or valid_until > valid_from)
);
create unique index mkt_tax_rules_active_scope_uidx
  on public.mkt_tax_rules(coalesce(zone_id, '00000000-0000-0000-0000-000000000000'::uuid), category_code)
  where active;
create table public.mkt_discounts (
  id uuid primary key default gen_random_uuid(), code text not null unique,
  kind text not null check (kind in ('fixed','percentage')),
  amount bigint not null check (amount > 0), currency text default 'RWF' check (currency = 'RWF'),
  minimum_subtotal_minor bigint check (minimum_subtotal_minor is null or minimum_subtotal_minor >= 0),
  maximum_discount_minor bigint check (maximum_discount_minor is null or maximum_discount_minor >= 0),
  max_redemptions integer check (max_redemptions is null or max_redemptions > 0),
  redeemed_count integer not null default 0 check (redeemed_count >= 0),
  starts_at timestamptz, ends_at timestamptz, active boolean not null default false,
  created_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at),
  check (kind <> 'percentage' or amount <= 10000)
);

create table public.mkt_orders (
  id uuid primary key default gen_random_uuid(), order_number text not null unique,
  -- Account deletion is a two-step service operation: anonymize retained
  -- order data via mkt_anonymize_customer, then delete the auth user. RESTRICT
  -- prevents silent FK nulling from violating the ownership/data-retention rule.
  user_id uuid references auth.users(id) on delete restrict,
  guest_email text,
  status text not null default 'pending_payment' check (status in (
    'pending_payment','paid','processing','dispatched','out_for_delivery','delivered',
    'cancelled','return_requested','returned','refund_requested','refunded','payment_failed')),
  payment_status text not null default 'pending' check (payment_status in (
    'pending','requires_action','succeeded','failed','cancelled','expired','timed_out','partially_refunded','refunded')),
  currency text not null default 'RWF' check (currency = 'RWF'),
  subtotal_minor bigint not null check (subtotal_minor >= 0),
  discount_minor bigint not null default 0 check (discount_minor >= 0),
  tax_minor bigint not null default 0 check (tax_minor >= 0),
  delivery_minor bigint not null default 0 check (delivery_minor >= 0),
  total_minor bigint not null check (total_minor >= 0),
  discount_id uuid references public.mkt_discounts(id) on delete restrict,
  discount_code_snapshot text,
  delivery_method_id uuid not null references public.mkt_delivery_methods(id) on delete restrict,
  delivery_zone_id uuid not null references public.mkt_delivery_zones(id) on delete restrict,
  shipping_address_snapshot jsonb not null check (jsonb_typeof(shipping_address_snapshot) = 'object'),
  billing_address_snapshot jsonb check (billing_address_snapshot is null or jsonb_typeof(billing_address_snapshot) = 'object'),
  delivery_snapshot jsonb not null check (jsonb_typeof(delivery_snapshot) = 'object'),
  pricing_snapshot jsonb not null check (jsonb_typeof(pricing_snapshot) = 'object'),
  guest_order_token_hash text,
  customer_anonymized_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (user_id is not null or (guest_email is not null and guest_order_token_hash is not null)
    or customer_anonymized_at is not null),
  check (discount_minor <= subtotal_minor)
);
create table public.mkt_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.mkt_orders(id) on delete restrict,
  product_id uuid references public.mkt_products(id) on delete set null,
  variant_id uuid references public.mkt_product_variants(id) on delete set null,
  seller_name_snapshot text not null, product_name_snapshot text not null,
  variant_snapshot jsonb not null default '{}'::jsonb check (jsonb_typeof(variant_snapshot) = 'object'),
  sku_snapshot text, quantity integer not null check (quantity between 1 and 99),
  unit_price_minor bigint not null check (unit_price_minor >= 0),
  line_total_minor bigint not null check (line_total_minor >= 0 and line_total_minor = unit_price_minor * quantity),
  tax_minor bigint not null default 0 check (tax_minor >= 0),
  created_at timestamptz not null default now()
);
create table public.mkt_inventory_reservations (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.mkt_orders(id) on delete restrict,
  variant_id uuid not null references public.mkt_inventory(variant_id) on delete restrict,
  quantity integer not null check (quantity > 0),
  status text not null default 'active' check (status in ('active','consumed','released','expired')),
  expires_at timestamptz not null, transition_no integer not null default 1 check (transition_no > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(), unique (order_id, variant_id)
);
create table public.mkt_inventory_movements (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.mkt_inventory(variant_id) on delete restrict,
  order_id uuid references public.mkt_orders(id) on delete restrict,
  reservation_id uuid references public.mkt_inventory_reservations(id) on delete restrict,
  transition_no integer,
  movement_type text not null check (movement_type in ('reserve','release','expire','consume','adjustment')),
  on_hand_delta integer not null default 0,
  reserved_delta integer not null default 0,
  idempotency_key text not null unique,
  reason_code text,
  actor_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (on_hand_delta <> 0 or reserved_delta <> 0),
  check (movement_type not in ('reserve','release','expire','consume') or reservation_id is not null)
);
create table public.mkt_order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.mkt_orders(id) on delete restrict,
  event_type text not null, details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  actor_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create table public.mkt_shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.mkt_orders(id) on delete restrict,
  carrier text, tracking_reference text,
  status text not null default 'pending' check (status in ('pending','label_created','in_transit','out_for_delivery','delivered','exception','returned')),
  shipped_at timestamptz, delivered_at timestamptz,
  safe_metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(safe_metadata) = 'object'),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.mkt_payment_attempts (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.mkt_orders(id) on delete restrict,
  provider text not null check (provider in ('unconfigured','flutterwave','urubutopay','mtn_momo','airtel_money')),
  provider_reference text, idempotency_key text not null unique,
  status text not null default 'pending' check (status in ('pending','processing','succeeded','failed','cancelled','refunded')),
  amount_minor bigint not null check (amount_minor >= 0), currency text not null default 'RWF' check (currency = 'RWF'),
  provider_status text, safe_metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(safe_metadata) = 'object'),
  provider_expires_at timestamptz, last_reconciled_at timestamptz,
  reconciliation_attempts integer not null default 0 check (reconciliation_attempts >= 0),
  next_reconciliation_at timestamptz, manual_review_required boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (provider, provider_reference)
);
create table public.mkt_webhook_events (
  id uuid primary key default gen_random_uuid(), provider text not null,
  provider_event_id text, payload_sha256 text not null, event_type text not null,
  signature_verified boolean not null, processing_status text not null default 'received'
    check (processing_status in ('received','processing','processed','ignored','failed')),
  payment_attempt_id uuid references public.mkt_payment_attempts(id) on delete set null,
  received_at timestamptz not null default now(), processed_at timestamptz, error_code text,
  unique (provider, provider_event_id), unique (provider, payload_sha256)
);
create table public.mkt_idempotency_keys (
  id uuid primary key default gen_random_uuid(), scope text not null, owner_hash text not null,
  idempotency_key text not null, request_hash text not null,
  order_id uuid references public.mkt_orders(id) on delete set null,
  response_status integer, created_at timestamptz not null default now(), expires_at timestamptz not null,
  unique (scope, owner_hash, idempotency_key)
);
create table public.mkt_returns (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.mkt_orders(id) on delete restrict,
  user_id uuid references auth.users(id) on delete set null,
  status text not null default 'requested' check (status in ('requested','approved','rejected','received','refunded','closed')),
  reason_code text not null, customer_note text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.mkt_return_items (
  id uuid primary key default gen_random_uuid(),
  return_id uuid not null references public.mkt_returns(id) on delete cascade,
  order_item_id uuid not null references public.mkt_order_items(id) on delete restrict,
  quantity integer not null check (quantity > 0), condition_note text,
  created_at timestamptz not null default now(), unique (return_id, order_item_id)
);
create table public.mkt_refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.mkt_orders(id) on delete restrict,
  return_id uuid references public.mkt_returns(id) on delete restrict,
  payment_attempt_id uuid references public.mkt_payment_attempts(id) on delete restrict,
  provider_reference text, status text not null default 'pending'
    check (status in ('pending','processing','succeeded','failed')),
  amount_minor bigint not null check (amount_minor > 0), currency text not null default 'RWF' check (currency = 'RWF'),
  reason_code text not null, idempotency_key text not null unique,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.mkt_notification_outbox (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.mkt_orders(id) on delete set null,
  user_id uuid references auth.users(id) on delete set null,
  channel text not null check (channel in ('email','in_app')),
  template_key text not null, recipient_hash text,
  safe_payload jsonb not null default '{}'::jsonb check (jsonb_typeof(safe_payload) = 'object'),
  status text not null default 'pending' check (status in ('pending','processing','sent','failed','cancelled')),
  attempts integer not null default 0 check (attempts >= 0), available_at timestamptz not null default now(),
  sent_at timestamptz, created_at timestamptz not null default now()
);

create index mkt_products_active_category_idx on public.mkt_products(category_id, created_at desc) where status = 'active';
create index mkt_products_seller_idx on public.mkt_products(seller_id);
create index mkt_variants_product_idx on public.mkt_product_variants(product_id);
create index mkt_cart_items_cart_idx on public.mkt_cart_items(cart_id);
create index mkt_wishlist_items_list_idx on public.mkt_wishlist_items(wishlist_id);
create unique index mkt_wishlist_items_variant_uidx
  on public.mkt_wishlist_items(wishlist_id, product_id, coalesce(variant_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index mkt_orders_user_created_idx on public.mkt_orders(user_id, created_at desc);
create index mkt_orders_status_created_idx on public.mkt_orders(status, created_at);
create index mkt_order_items_order_idx on public.mkt_order_items(order_id);
create index mkt_reservations_expiry_idx on public.mkt_inventory_reservations(expires_at) where status = 'active';
create index mkt_inventory_movements_variant_idx on public.mkt_inventory_movements(variant_id, created_at desc);
create index mkt_order_events_order_idx on public.mkt_order_events(order_id, created_at);
create index mkt_shipments_order_idx on public.mkt_shipments(order_id, created_at desc);
create index mkt_payment_attempts_order_idx on public.mkt_payment_attempts(order_id, created_at desc);
create index mkt_webhook_pending_idx on public.mkt_webhook_events(received_at) where processing_status in ('received','failed');
create index mkt_idempotency_expiry_idx on public.mkt_idempotency_keys(expires_at);
create index mkt_returns_order_idx on public.mkt_returns(order_id, created_at desc);
create index mkt_refunds_order_idx on public.mkt_refunds(order_id, created_at desc);
create index mkt_outbox_pending_idx on public.mkt_notification_outbox(available_at) where status in ('pending','failed');

-- These functions are the only supported atomic stock/order write path. They
-- are SECURITY DEFINER with a fixed search_path and executable only by the
-- server service role. The request API must still validate customer ownership,
-- prices, currency, tax, delivery and feature/data-processing gates.
create function public.mkt_reserve_stock(p_order_id uuid, p_lines jsonb, p_expires_at timestamptz)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare line record; inv public.mkt_inventory%rowtype; prior public.mkt_inventory_reservations%rowtype;
begin
  if auth.role() <> 'service_role' then raise exception 'service role required' using errcode = '42501'; end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'reservation lines required' using errcode = '22023';
  end if;
  if p_expires_at <= now() or p_expires_at > now() + interval '15 minutes' then
    raise exception 'reservation expiry outside allowed window' using errcode = '22023';
  end if;
  for line in
    select variant_id, sum(quantity)::integer as quantity
    from jsonb_to_recordset(p_lines) as x(variant_id uuid, quantity integer)
    group by variant_id order by variant_id
  loop
    if line.variant_id is null or line.quantity < 1 then raise exception 'invalid reservation line' using errcode = '22023'; end if;
    select * into prior from public.mkt_inventory_reservations
      where order_id = p_order_id and variant_id = line.variant_id for update;
    if found and prior.status = 'active' then
      if prior.quantity <> line.quantity then raise exception 'reservation quantity conflict' using errcode = '23505'; end if;
      continue;
    end if;
    if found and prior.status = 'consumed' then raise exception 'stock already consumed' using errcode = '23505'; end if;
    select * into inv from public.mkt_inventory where variant_id = line.variant_id for update;
    if not found or inv.on_hand - inv.reserved < line.quantity then
      raise exception 'insufficient inventory' using errcode = 'P0001';
    end if;
    update public.mkt_inventory set reserved = reserved + line.quantity, updated_at = now()
      where variant_id = line.variant_id;
    if prior.id is null then
      insert into public.mkt_inventory_reservations(order_id, variant_id, quantity, status, expires_at)
      values (p_order_id, line.variant_id, line.quantity, 'active', p_expires_at) returning * into prior;
    else
    update public.mkt_inventory_reservations set quantity = line.quantity, status = 'active',
        expires_at = p_expires_at, transition_no = transition_no + 1, updated_at = now() where id = prior.id
        returning * into prior;
    end if;
    insert into public.mkt_inventory_movements(variant_id, order_id, reservation_id, transition_no,
      movement_type, reserved_delta, idempotency_key, reason_code)
    values (line.variant_id, p_order_id, prior.id, prior.transition_no,
      'reserve', line.quantity, p_order_id::text || ':' || line.variant_id::text || ':' || prior.transition_no::text || ':reserve', 'checkout_reservation');
  end loop;
end $$;

create function public.mkt_release_stock(p_reservation_id uuid, p_expired boolean default false)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.mkt_inventory_reservations%rowtype; reservation_order_id uuid; order_status text;
begin
  if auth.role() <> 'service_role' then raise exception 'service role required' using errcode = '42501'; end if;
  select order_id into reservation_order_id from public.mkt_inventory_reservations where id = p_reservation_id;
  if not found then return false; end if;
  perform 1 from public.mkt_orders where id = reservation_order_id for update;
  select payment_status into order_status from public.mkt_orders where id = reservation_order_id;
  perform 1 from public.mkt_payment_attempts where order_id = reservation_order_id order by created_at for update;
  select * into r from public.mkt_inventory_reservations where id = p_reservation_id for update;
  if not found or r.status <> 'active' then return false; end if;
  if order_status = 'succeeded' or exists (select 1 from public.mkt_payment_attempts a
      where a.order_id = r.order_id and (a.status in ('succeeded','refunded')
        or a.status in ('pending','processing')
        or (a.status in ('failed','cancelled') and a.last_reconciled_at is null))) then return false; end if;
  if p_expired and r.expires_at > now() then return false; end if;
  update public.mkt_inventory set reserved = reserved - r.quantity, updated_at = now()
    where variant_id = r.variant_id and reserved >= r.quantity;
  if not found then raise exception 'inventory reservation ledger mismatch'; end if;
  update public.mkt_inventory_reservations set status = case when p_expired then 'expired' else 'released' end,
    updated_at = now() where id = r.id;
  insert into public.mkt_inventory_movements(variant_id, order_id, reservation_id, transition_no,
    movement_type, reserved_delta, idempotency_key, reason_code)
  values (r.variant_id, r.order_id, r.id, r.transition_no,
    case when p_expired then 'expire' else 'release' end, -r.quantity,
    r.id::text || ':' || r.transition_no::text || ':release', case when p_expired then 'reservation_expired' else 'payment_failed' end);
  return true;
end $$;

create function public.mkt_save_cart(p_user_id uuid, p_guest_hash text, p_lines jsonb)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_cart_id uuid; line record;
begin
  if auth.role() <> 'service_role' then raise exception 'service role required' using errcode = '42501'; end if;
  if num_nonnulls(p_user_id, p_guest_hash) <> 1 or jsonb_typeof(p_lines) <> 'array' then
    raise exception 'invalid cart owner or lines' using errcode = '22023'; end if;
  if p_user_id is not null then
    insert into public.mkt_carts(user_id, currency) values (p_user_id, 'RWF')
      on conflict (user_id) do update set updated_at = now() returning id into v_cart_id;
  else
    insert into public.mkt_carts(guest_token_hash, currency, expires_at)
      values (p_guest_hash, 'RWF', now() + interval '90 days')
      on conflict (guest_token_hash) do update set updated_at = now(), expires_at = excluded.expires_at
      returning id into v_cart_id;
  end if;
  delete from public.mkt_cart_items i where i.cart_id = v_cart_id and not exists (
    select 1 from jsonb_to_recordset(p_lines) as desired(variant_id uuid, quantity integer)
    where desired.variant_id = i.variant_id
  );
  for line in select variant_id, sum(quantity)::integer as quantity
      from jsonb_to_recordset(p_lines) as x(variant_id uuid, quantity integer)
      group by variant_id order by variant_id loop
    if line.variant_id is null or line.quantity < 1 or line.quantity > 99
      or not exists (select 1 from public.mkt_product_variants v join public.mkt_products p on p.id = v.product_id
        join public.mkt_sellers s on s.id = p.seller_id
        where v.id = line.variant_id and v.status = 'active' and p.status = 'active' and s.status = 'active') then
      raise exception 'cart item unavailable or invalid' using errcode = '22023';
    end if;
    insert into public.mkt_cart_items(cart_id, variant_id, quantity, observed_price_minor)
      select v_cart_id, line.variant_id, line.quantity, v.price_minor
      from public.mkt_product_variants v where v.id = line.variant_id
      on conflict (cart_id, variant_id) do update set quantity = excluded.quantity, updated_at = now();
  end loop;
  return v_cart_id;
end $$;

create function public.mkt_save_wishlist(p_user_id uuid, p_guest_hash text, p_items jsonb)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_wishlist_id uuid; item record;
begin
  if auth.role() <> 'service_role' then raise exception 'service role required' using errcode = '42501'; end if;
  if num_nonnulls(p_user_id, p_guest_hash) <> 1 or jsonb_typeof(p_items) <> 'array' then
    raise exception 'invalid wishlist owner or items' using errcode = '22023'; end if;
  if p_user_id is not null then
    insert into public.mkt_wishlists(user_id) values (p_user_id)
      on conflict (user_id) do update set updated_at = now() returning id into v_wishlist_id;
  else
    insert into public.mkt_wishlists(guest_token_hash, expires_at) values (p_guest_hash, now() + interval '90 days')
      on conflict (guest_token_hash) do update set updated_at = now(), expires_at = excluded.expires_at returning id into v_wishlist_id;
  end if;
  delete from public.mkt_wishlist_items where mkt_wishlist_items.wishlist_id = v_wishlist_id;
  for item in select distinct product_id, variant_id from jsonb_to_recordset(p_items) as x(product_id uuid, variant_id uuid) loop
    if item.product_id is null or not exists (select 1 from public.mkt_products p join public.mkt_sellers s on s.id = p.seller_id
      where p.id = item.product_id and p.status = 'active' and s.status = 'active') then
      raise exception 'wishlist product unavailable' using errcode = '22023';
    end if;
    if item.variant_id is not null and not exists (select 1 from public.mkt_product_variants v
      where v.id = item.variant_id and v.product_id = item.product_id and v.status = 'active') then
      raise exception 'wishlist variant unavailable' using errcode = '22023';
    end if;
    insert into public.mkt_wishlist_items(wishlist_id, product_id, variant_id) values (v_wishlist_id, item.product_id, item.variant_id)
      on conflict do nothing;
  end loop;
  return v_wishlist_id;
end $$;

create function public.mkt_set_wishlist_item(p_user_id uuid, p_guest_hash text,
  p_product_id uuid, p_variant_id uuid, p_present boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_wishlist_id uuid;
begin
  if auth.role() <> 'service_role' then raise exception 'service role required' using errcode = '42501'; end if;
  if num_nonnulls(p_user_id, p_guest_hash) <> 1 or p_product_id is null or p_present is null then
    raise exception 'invalid wishlist mutation' using errcode = '22023'; end if;
  if p_user_id is not null then
    insert into public.mkt_wishlists(user_id) values (p_user_id)
      on conflict (user_id) do update set updated_at = now() returning id into v_wishlist_id;
  else
    insert into public.mkt_wishlists(guest_token_hash, expires_at) values (p_guest_hash, now() + interval '90 days')
      on conflict (guest_token_hash) do update set updated_at = now(), expires_at = excluded.expires_at returning id into v_wishlist_id;
  end if;
  if p_present then
    if not exists (select 1 from public.mkt_products p join public.mkt_sellers s on s.id = p.seller_id
      where p.id = p_product_id and p.status = 'active' and s.status = 'active') then
      raise exception 'wishlist product unavailable' using errcode = '22023';
    end if;
    if p_variant_id is not null and not exists (select 1 from public.mkt_product_variants v
      where v.id = p_variant_id and v.product_id = p_product_id and v.status = 'active') then
      raise exception 'wishlist variant unavailable' using errcode = '22023';
    end if;
    insert into public.mkt_wishlist_items(wishlist_id, product_id, variant_id)
      values (v_wishlist_id, p_product_id, p_variant_id) on conflict do nothing;
  else
    delete from public.mkt_wishlist_items where mkt_wishlist_items.wishlist_id = v_wishlist_id
      and product_id = p_product_id and variant_id is not distinct from p_variant_id;
  end if;
end $$;

create function public.mkt_merge_guest_owner(p_user_id uuid, p_guest_hash text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare guest_cart_id uuid; account_cart_id uuid; guest_wishlist_id uuid; account_wishlist_id uuid;
begin
  if auth.role() <> 'service_role' then raise exception 'service role required' using errcode = '42501'; end if;
  if p_user_id is null or p_guest_hash is null then raise exception 'owner required' using errcode = '22023'; end if;
  select id into guest_cart_id from public.mkt_carts where guest_token_hash = p_guest_hash
    and (expires_at is null or expires_at > now()) for update;
  select id into account_cart_id from public.mkt_carts where user_id = p_user_id for update;
  if guest_cart_id is not null then
    if account_cart_id is null then
      update public.mkt_carts set user_id = p_user_id, guest_token_hash = null, expires_at = null, updated_at = now()
        where id = guest_cart_id returning id into account_cart_id;
    else
      insert into public.mkt_cart_items(cart_id, variant_id, quantity, observed_price_minor)
        select account_cart_id, variant_id, quantity, observed_price_minor from public.mkt_cart_items where cart_id = guest_cart_id
        on conflict (cart_id, variant_id) do update set quantity = least(99, mkt_cart_items.quantity + excluded.quantity), updated_at = now();
      delete from public.mkt_carts where id = guest_cart_id;
    end if;
  end if;
  select id into guest_wishlist_id from public.mkt_wishlists where guest_token_hash = p_guest_hash
    and (expires_at is null or expires_at > now()) for update;
  select id into account_wishlist_id from public.mkt_wishlists where user_id = p_user_id for update;
  if guest_wishlist_id is not null then
    if account_wishlist_id is null then
      update public.mkt_wishlists set user_id = p_user_id, guest_token_hash = null, expires_at = null, updated_at = now()
        where id = guest_wishlist_id;
    else
      insert into public.mkt_wishlist_items(wishlist_id, product_id, variant_id)
        select account_wishlist_id, product_id, variant_id from public.mkt_wishlist_items where wishlist_id = guest_wishlist_id
        on conflict do nothing;
      delete from public.mkt_wishlists where id = guest_wishlist_id;
    end if;
  end if;
end $$;

create function public.mkt_create_order(p_order jsonb, p_lines jsonb, p_owner_user_id uuid, p_owner_hash text,
  p_idempotency_key text, p_request_hash text, p_reservation_expires_at timestamptz)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare prior public.mkt_idempotency_keys%rowtype; new_id uuid; line record; calculated_subtotal bigint;
  expected_total bigint; calculated_discount bigint; discount_share bigint; taxable_net bigint;
  calculated_line_tax bigint; calculated_tax bigint := 0; expected_delivery bigint;
  allocated_discount bigint := 0;
  discount_row public.mkt_discounts%rowtype; method_row public.mkt_delivery_methods%rowtype;
  zone_row public.mkt_delivery_zones%rowtype; standard_tax public.mkt_tax_rules%rowtype;
  tax_row public.mkt_tax_rules%rowtype; current_price bigint; current_tax_category text;
begin
  if auth.role() <> 'service_role' then raise exception 'service role required' using errcode = '42501'; end if;
  if jsonb_typeof(p_order) <> 'object' or jsonb_typeof(p_lines) <> 'array'
     or jsonb_array_length(p_lines) = 0 or length(p_owner_hash) < 32
     or length(p_idempotency_key) < 16 or length(p_request_hash) < 32 then
    raise exception 'invalid order request' using errcode = '22023';
  end if;
  if p_owner_user_id is not null then
    if nullif(p_order->>'user_id','')::uuid is distinct from p_owner_user_id
       or nullif(p_order->>'guest_order_token_hash','') is not null then
      raise exception 'authenticated order owner mismatch' using errcode = '42501';
    end if;
  elsif nullif(p_order->>'user_id','') is not null
      or nullif(p_order->>'guest_order_token_hash','') is distinct from p_owner_hash then
    raise exception 'guest order owner mismatch' using errcode = '42501';
  end if;
  insert into public.mkt_idempotency_keys(scope, owner_hash, idempotency_key, request_hash, expires_at)
    values ('create_order', p_owner_hash, p_idempotency_key, p_request_hash, now() + interval '30 days')
    on conflict (scope, owner_hash, idempotency_key) do nothing;
  select * into prior from public.mkt_idempotency_keys
    where scope = 'create_order' and owner_hash = p_owner_hash and idempotency_key = p_idempotency_key for update;
  if found then
    if prior.request_hash <> p_request_hash then raise exception 'idempotency key reused with different request' using errcode = '23505'; end if;
    if prior.order_id is not null then return prior.order_id; end if;
  end if;
  if coalesce((p_order->>'discount_minor')::bigint,0) > 0 then
    if nullif(p_order->>'discount_id','') is null then raise exception 'discount record required'; end if;
    select * into discount_row from public.mkt_discounts
      where id = (p_order->>'discount_id')::uuid for update;
    if not found or not discount_row.active
      or (discount_row.starts_at is not null and discount_row.starts_at > now())
      or (discount_row.ends_at is not null and discount_row.ends_at <= now())
      or (discount_row.max_redemptions is not null and discount_row.redeemed_count >= discount_row.max_redemptions)
      or (discount_row.minimum_subtotal_minor is not null and (p_order->>'subtotal_minor')::bigint < discount_row.minimum_subtotal_minor) then
      raise exception 'discount is no longer valid';
    end if;
    calculated_discount := case when discount_row.kind = 'percentage'
      then round((p_order->>'subtotal_minor')::numeric * discount_row.amount / 10000)::bigint
      else discount_row.amount end;
    calculated_discount := least(calculated_discount, coalesce(discount_row.maximum_discount_minor, calculated_discount),
      (p_order->>'subtotal_minor')::bigint);
    if calculated_discount <> (p_order->>'discount_minor')::bigint then raise exception 'discount amount changed'; end if;
  elsif nullif(p_order->>'discount_id','') is not null then
    raise exception 'discount id supplied without a discount';
  end if;
  select coalesce(sum(quantity::bigint * unit_price_minor),0) into calculated_subtotal
    from jsonb_to_recordset(p_lines) as x(quantity integer, unit_price_minor bigint);
  if calculated_subtotal <> (p_order->>'subtotal_minor')::bigint then raise exception 'subtotal mismatch' using errcode = '22023'; end if;
  select * into method_row from public.mkt_delivery_methods
    where id = (p_order->>'delivery_method_id')::uuid and active for share;
  if not found then raise exception 'delivery method unavailable'; end if;
  select * into zone_row from public.mkt_delivery_zones where id = method_row.zone_id and active for share;
  if not found or zone_row.id <> nullif(p_order->>'delivery_zone_id','')::uuid
    or p_order->'shipping_address_snapshot'->>'countryCode' <> 'RW'
    or not exists (select 1 from unnest(zone_row.regions) region
      where lower(region) = lower(p_order->'shipping_address_snapshot'->>'districtOrCity')
         or lower(region) = lower(p_order->'shipping_address_snapshot'->>'provinceOrState')) then
    raise exception 'delivery method does not cover address';
  end if;
  expected_delivery := method_row.price_minor;
  if method_row.free_over_minor is not null
    and calculated_subtotal - coalesce((p_order->>'discount_minor')::bigint,0) >= method_row.free_over_minor then
    expected_delivery := 0;
  end if;
  if expected_delivery <> coalesce((p_order->>'delivery_minor')::bigint,0) then raise exception 'delivery price changed'; end if;
  select * into standard_tax from public.mkt_tax_rules
    where category_code = 'standard' and active
      and (zone_id is null or zone_id = zone_row.id)
      and valid_from <= now() and (valid_until is null or valid_until > now())
    order by (zone_id is not null) desc limit 1 for share;
  if not found or standard_tax.inclusive <> coalesce((p_order->>'tax_inclusive')::boolean, true) then
    raise exception 'tax configuration is unavailable or changed';
  end if;
  insert into public.mkt_orders(order_number, user_id, guest_email, guest_order_token_hash,
    currency, subtotal_minor, discount_minor, tax_minor, delivery_minor, total_minor,
    discount_id, discount_code_snapshot, delivery_method_id, delivery_zone_id,
    shipping_address_snapshot, billing_address_snapshot, delivery_snapshot, pricing_snapshot)
  values (p_order->>'order_number', nullif(p_order->>'user_id','')::uuid, p_order->>'guest_email',
    nullif(p_order->>'guest_order_token_hash',''), 'RWF', (p_order->>'subtotal_minor')::bigint,
    coalesce((p_order->>'discount_minor')::bigint,0), coalesce((p_order->>'tax_minor')::bigint,0),
    coalesce((p_order->>'delivery_minor')::bigint,0), (p_order->>'total_minor')::bigint,
    nullif(p_order->>'discount_id','')::uuid, case when discount_row.id is null then null else discount_row.code end,
    method_row.id, zone_row.id,
    p_order->'shipping_address_snapshot', case
      when p_order->'billing_address_snapshot' is null or p_order->'billing_address_snapshot' = 'null'::jsonb then null
      else p_order->'billing_address_snapshot' end,
    p_order->'delivery_snapshot', p_order->'pricing_snapshot') returning id into new_id;
  update public.mkt_idempotency_keys set order_id = new_id
    where scope = 'create_order' and owner_hash = p_owner_hash and idempotency_key = p_idempotency_key;
  for line in
    select parsed.*, row_number() over (order by raw.ordinality) as line_no,
      count(*) over () as line_count
    from jsonb_array_elements(p_lines) with ordinality as raw(value, ordinality)
    cross join lateral jsonb_to_record(raw.value) as parsed(
      product_id uuid, variant_id uuid, seller_name_snapshot text, product_name_snapshot text,
      variant_snapshot jsonb, sku_snapshot text, quantity integer, unit_price_minor bigint,
      line_total_minor bigint, tax_minor bigint)
    order by raw.ordinality
  loop
    select v.price_minor, p.tax_category into current_price, current_tax_category
      from public.mkt_product_variants v join public.mkt_products p on p.id = v.product_id
      join public.mkt_sellers s on s.id = p.seller_id
      where v.id = line.variant_id and p.id = line.product_id and v.status = 'active'
        and p.status = 'active' and s.status = 'active' for share of v, p, s;
    if not found or current_price <> line.unit_price_minor then raise exception 'product price changed'; end if;
    if line.quantity < 1 or line.quantity > 99 or line.unit_price_minor < 0
       or line.line_total_minor <> line.quantity * line.unit_price_minor
       or not exists (select 1 from public.mkt_product_variants v join public.mkt_products p on p.id = v.product_id
         join public.mkt_sellers s on s.id = p.seller_id
         where v.id = line.variant_id and p.id = line.product_id and v.status = 'active'
           and p.status = 'active' and s.status = 'active') then
      raise exception 'invalid order line amount' using errcode = '22023';
    end if;
    select * into tax_row from public.mkt_tax_rules
      where category_code = current_tax_category and active
        and (zone_id is null or zone_id = zone_row.id)
        and valid_from <= now() and (valid_until is null or valid_until > now())
      order by (zone_id is not null) desc limit 1 for share;
    if not found then raise exception 'tax rule missing for category %', current_tax_category; end if;
    if tax_row.inclusive <> standard_tax.inclusive then raise exception 'mixed tax modes are not supported'; end if;
    discount_share := case
      when line.line_no = line.line_count then coalesce((p_order->>'discount_minor')::bigint,0) - allocated_discount
      when calculated_subtotal > 0 then floor(line.line_total_minor::numeric / calculated_subtotal
        * coalesce((p_order->>'discount_minor')::bigint,0))::bigint
      else 0 end;
    allocated_discount := allocated_discount + discount_share;
    taxable_net := greatest(0, line.line_total_minor - discount_share);
    calculated_line_tax := case when tax_row.rate_basis_points <= 0 then 0
      when tax_row.inclusive then round(taxable_net::numeric * tax_row.rate_basis_points / (10000 + tax_row.rate_basis_points))::bigint
      else round(taxable_net::numeric * tax_row.rate_basis_points / 10000)::bigint end;
    if calculated_line_tax <> coalesce(line.tax_minor,0) then raise exception 'tax amount changed'; end if;
    calculated_tax := calculated_tax + calculated_line_tax;
    insert into public.mkt_order_items(order_id, product_id, variant_id, seller_name_snapshot,
      product_name_snapshot, variant_snapshot, sku_snapshot, quantity, unit_price_minor, line_total_minor, tax_minor)
    values (new_id, line.product_id, line.variant_id, line.seller_name_snapshot,
      line.product_name_snapshot, coalesce(line.variant_snapshot,'{}'::jsonb), line.sku_snapshot,
      line.quantity, line.unit_price_minor, line.line_total_minor, coalesce(line.tax_minor,0));
  end loop;
  if calculated_tax <> coalesce((p_order->>'tax_minor')::bigint,0) then raise exception 'tax total changed'; end if;
  if coalesce((p_order->>'discount_minor')::bigint,0) > 0 then
    update public.mkt_discounts set redeemed_count = redeemed_count + 1 where id = discount_row.id;
  end if;
  expected_total := (p_order->>'subtotal_minor')::bigint - coalesce((p_order->>'discount_minor')::bigint,0)
    + coalesce((p_order->>'delivery_minor')::bigint,0)
    + case when coalesce((p_order->>'tax_inclusive')::boolean, true) then 0 else coalesce((p_order->>'tax_minor')::bigint,0) end;
  if expected_total <> (p_order->>'total_minor')::bigint then raise exception 'total mismatch' using errcode = '22023'; end if;
  perform public.mkt_reserve_stock(new_id, p_lines, p_reservation_expires_at);
  insert into public.mkt_order_events(order_id, event_type, details)
    values (new_id, 'order_created', jsonb_build_object('status','pending_payment'));
  return new_id;
end $$;

create function public.mkt_confirm_payment(p_attempt_id uuid, p_provider_reference text,
  p_verified_amount bigint, p_verified_currency text)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.mkt_payment_attempts%rowtype; o public.mkt_orders%rowtype; r record;
  reservation_count integer; item_count integer; attempt_order_id uuid;
begin
  if auth.role() <> 'service_role' then raise exception 'service role required' using errcode = '42501'; end if;
  select order_id into attempt_order_id from public.mkt_payment_attempts where id = p_attempt_id;
  if not found then raise exception 'payment attempt not found'; end if;
  select * into o from public.mkt_orders where id = attempt_order_id for update;
  select * into a from public.mkt_payment_attempts where id = p_attempt_id for update;
  if not found or a.order_id <> o.id then raise exception 'payment attempt not found'; end if;
  if o.payment_status = 'succeeded' and a.status = 'succeeded' then return o.id; end if;
  if a.status not in ('pending','processing') or o.payment_status <> 'pending' then
    raise exception 'payment state conflict' using errcode = '23505';
  end if;
  if p_verified_amount <> a.amount_minor or a.amount_minor <> o.total_minor
    or p_verified_currency <> a.currency
    or p_verified_currency <> o.currency
    or (a.provider_reference is not null and p_provider_reference <> a.provider_reference) then
    raise exception 'verified payment does not match order' using errcode = '22023';
  end if;
  if exists (select 1 from public.mkt_inventory_reservations x where x.order_id = o.id
      and (x.status <> 'active' or x.expires_at <= now())) then
    raise exception 'inventory reservation is unavailable';
  end if;
  if exists (
    select 1 from (
      select variant_id, sum(quantity)::integer as quantity from public.mkt_order_items
      where order_id = o.id group by variant_id
    ) i left join public.mkt_inventory_reservations x on x.order_id = o.id and x.variant_id = i.variant_id
    where x.id is null or x.quantity <> i.quantity or x.status <> 'active'
  ) then raise exception 'inventory reservation does not match order'; end if;
  for r in select x.id, x.variant_id, x.quantity, x.expires_at, x.transition_no from public.mkt_inventory_reservations x
      where x.order_id = o.id and x.status = 'active' order by x.variant_id for update
  loop
    if r.expires_at <= now() then raise exception 'inventory reservation expired'; end if;
    update public.mkt_inventory set on_hand = on_hand - r.quantity, reserved = reserved - r.quantity, updated_at = now()
      where variant_id = r.variant_id and on_hand >= r.quantity and reserved >= r.quantity;
    if not found then raise exception 'inventory ledger mismatch'; end if;
    update public.mkt_inventory_reservations set status = 'consumed', updated_at = now() where id = r.id;
    insert into public.mkt_inventory_movements(variant_id, order_id, reservation_id, transition_no,
      movement_type, on_hand_delta, reserved_delta, idempotency_key, reason_code)
    values (r.variant_id, o.id, r.id, r.transition_no, 'consume', -r.quantity, -r.quantity,
      r.id::text || ':' || r.transition_no::text || ':consume', 'payment_confirmed');
  end loop;
  select count(*) into reservation_count from public.mkt_inventory_reservations x where x.order_id = o.id;
  select count(*) into item_count from public.mkt_order_items i where i.order_id = o.id;
  if reservation_count = 0 or item_count = 0 then
    raise exception 'order has no inventory reservation';
  end if;
  update public.mkt_payment_attempts set status = 'succeeded', provider_reference = coalesce(p_provider_reference, provider_reference),
    updated_at = now() where id = a.id;
  update public.mkt_orders set payment_status = 'succeeded', status = 'paid', updated_at = now() where id = o.id;
  insert into public.mkt_order_events(order_id, event_type, details)
    values (o.id, 'payment_succeeded', jsonb_build_object('payment_attempt_id',a.id));
  insert into public.mkt_notification_outbox(order_id, user_id, channel, template_key, safe_payload)
    values (o.id, o.user_id, 'email', 'order_paid', jsonb_build_object('order_number',o.order_number));
  if o.user_id is not null then
    insert into public.mkt_notification_outbox(order_id, user_id, channel, template_key, safe_payload)
      values (o.id, o.user_id, 'in_app', 'order_paid', jsonb_build_object('order_number',o.order_number));
  end if;
  return o.id;
end $$;

-- Account erasure preserves legally required transactional totals while
-- removing directly identifying Marketplace order data first. The caller must
-- separately delete the auth account only after this function succeeds.
create function public.mkt_anonymize_customer(p_user_id uuid)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare affected integer;
begin
  if auth.role() <> 'service_role' then raise exception 'service role required' using errcode = '42501'; end if;
  if p_user_id is null then raise exception 'user id required' using errcode = '22023'; end if;
  update public.mkt_orders set user_id = null, guest_email = null, guest_order_token_hash = null,
    shipping_address_snapshot = '{}'::jsonb, billing_address_snapshot = null,
    delivery_snapshot = '{}'::jsonb,
    customer_anonymized_at = now(), updated_at = now()
    where user_id = p_user_id;
  get diagnostics affected = row_count;
  update public.mkt_returns set user_id = null, customer_note = null, updated_at = now() where user_id = p_user_id;
  update public.mkt_notification_outbox set user_id = null, recipient_hash = null,
    safe_payload = '{}'::jsonb, status = case when status in ('pending','failed') then 'cancelled' else status end
    where user_id = p_user_id;
  return affected;
end $$;

-- A scheduled server worker must query the provider's authoritative status.
-- It calls this RPC only after a definitive failed/cancelled result; transient
-- or unknown statuses remain locked for retry/reconciliation and are escalated
-- for manual review after the provider's documented finality window.
create function public.mkt_record_payment_reconciliation(p_attempt_id uuid,
  p_final_status text, p_provider_status text, p_reconciled_at timestamptz)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.mkt_payment_attempts%rowtype; attempt_order_id uuid;
begin
  if auth.role() <> 'service_role' then raise exception 'service role required' using errcode = '42501'; end if;
  if p_final_status not in ('failed','cancelled') or p_reconciled_at is null
    or p_reconciled_at > now() + interval '1 minute' then
    raise exception 'a definitive terminal provider result is required' using errcode = '22023';
  end if;
  select order_id into attempt_order_id from public.mkt_payment_attempts where id = p_attempt_id;
  if not found then raise exception 'payment attempt not found'; end if;
  perform 1 from public.mkt_orders where id = attempt_order_id for update;
  select * into a from public.mkt_payment_attempts where id = p_attempt_id for update;
  if not found or a.status not in ('pending','processing') then
    raise exception 'payment attempt is not reconcilable' using errcode = '23505';
  end if;
  update public.mkt_payment_attempts set status = p_final_status,
    provider_status = p_provider_status, last_reconciled_at = p_reconciled_at,
    updated_at = now() where id = a.id;
  if not exists (select 1 from public.mkt_payment_attempts
    where order_id = a.order_id and status in ('pending','processing','succeeded')) then
    update public.mkt_orders set payment_status = p_final_status, status = 'payment_failed', updated_at = now()
      where id = a.order_id and payment_status = 'pending';
  end if;
  return a.order_id;
end $$;

-- A scheduled worker calls this after a transient lookup error or unknown
-- provider state. It never releases inventory. After 24 hours it raises an
-- operations-review marker; release still requires a definitive provider
-- terminal result recorded by mkt_record_payment_reconciliation.
create function public.mkt_schedule_payment_reconciliation(p_attempt_id uuid)
returns timestamptz language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.mkt_payment_attempts%rowtype; attempt_order_id uuid; due_at timestamptz;
begin
  if auth.role() <> 'service_role' then raise exception 'service role required' using errcode = '42501'; end if;
  select order_id into attempt_order_id from public.mkt_payment_attempts where id = p_attempt_id;
  if not found then raise exception 'payment attempt not found'; end if;
  perform 1 from public.mkt_orders where id = attempt_order_id for update;
  select * into a from public.mkt_payment_attempts where id = p_attempt_id for update;
  if a.status not in ('pending','processing') then return a.next_reconciliation_at; end if;
  due_at := now() + case
    when a.reconciliation_attempts = 0 then interval '1 minute'
    when a.reconciliation_attempts = 1 then interval '5 minutes'
    when a.reconciliation_attempts = 2 then interval '15 minutes'
    when a.reconciliation_attempts = 3 then interval '1 hour'
    when a.reconciliation_attempts = 4 then interval '6 hours'
    else interval '24 hours' end;
  update public.mkt_payment_attempts set reconciliation_attempts = reconciliation_attempts + 1,
    next_reconciliation_at = due_at,
    manual_review_required = manual_review_required or created_at <= now() - interval '24 hours',
    updated_at = now() where id = a.id;
  if a.created_at <= now() - interval '24 hours' and not a.manual_review_required then
    insert into public.mkt_order_events(order_id, event_type, details)
      values (a.order_id, 'payment_reconciliation_manual_review', jsonb_build_object('payment_attempt_id',a.id));
  end if;
  return due_at;
end $$;

revoke all on function public.mkt_reserve_stock(uuid,jsonb,timestamptz) from public, anon, authenticated;
revoke all on function public.mkt_release_stock(uuid,boolean) from public, anon, authenticated;
revoke all on function public.mkt_save_cart(uuid,text,jsonb) from public, anon, authenticated;
revoke all on function public.mkt_save_wishlist(uuid,text,jsonb) from public, anon, authenticated;
revoke all on function public.mkt_set_wishlist_item(uuid,text,uuid,uuid,boolean) from public, anon, authenticated;
revoke all on function public.mkt_merge_guest_owner(uuid,text) from public, anon, authenticated;
revoke all on function public.mkt_create_order(jsonb,jsonb,uuid,text,text,text,timestamptz) from public, anon, authenticated;
revoke all on function public.mkt_confirm_payment(uuid,text,bigint,text) from public, anon, authenticated;
revoke all on function public.mkt_anonymize_customer(uuid) from public, anon, authenticated;
revoke all on function public.mkt_record_payment_reconciliation(uuid,text,text,timestamptz) from public, anon, authenticated;
revoke all on function public.mkt_schedule_payment_reconciliation(uuid) from public, anon, authenticated;
grant execute on function public.mkt_reserve_stock(uuid,jsonb,timestamptz) to service_role;
grant execute on function public.mkt_release_stock(uuid,boolean) to service_role;
grant execute on function public.mkt_save_cart(uuid,text,jsonb) to service_role;
grant execute on function public.mkt_save_wishlist(uuid,text,jsonb) to service_role;
grant execute on function public.mkt_set_wishlist_item(uuid,text,uuid,uuid,boolean) to service_role;
grant execute on function public.mkt_merge_guest_owner(uuid,text) to service_role;
grant execute on function public.mkt_create_order(jsonb,jsonb,uuid,text,text,text,timestamptz) to service_role;
grant execute on function public.mkt_confirm_payment(uuid,text,bigint,text) to service_role;
grant execute on function public.mkt_anonymize_customer(uuid) to service_role;
grant execute on function public.mkt_record_payment_reconciliation(uuid,text,text,timestamptz) to service_role;
grant execute on function public.mkt_schedule_payment_reconciliation(uuid) to service_role;

-- Default deny, including anon/authenticated writes. Backend routes use the
-- server-only service role and must independently authorize the owner.
do $$ declare t text; begin
  foreach t in array array[
    'mkt_sellers','mkt_categories','mkt_products','mkt_product_images','mkt_product_variants','mkt_inventory',
    'mkt_carts','mkt_cart_items','mkt_wishlists','mkt_wishlist_items','mkt_delivery_zones','mkt_delivery_methods',
    'mkt_tax_rules','mkt_discounts','mkt_orders','mkt_order_items','mkt_inventory_reservations','mkt_inventory_movements','mkt_order_events','mkt_shipments',
    'mkt_payment_attempts','mkt_webhook_events','mkt_idempotency_keys','mkt_returns','mkt_return_items',
    'mkt_refunds','mkt_notification_outbox'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- Public catalogue reads are restricted to active products, their active
-- seller, active variants, and active delivery zones. No anon write policy.
grant select on public.mkt_sellers, public.mkt_categories, public.mkt_products,
  public.mkt_product_images, public.mkt_product_variants,
  public.mkt_delivery_zones, public.mkt_delivery_methods to anon, authenticated;
create policy mkt_seller_public_read on public.mkt_sellers for select to anon, authenticated using (status = 'active');
create policy mkt_category_public_read on public.mkt_categories for select to anon, authenticated using (status = 'active');
create policy mkt_product_public_read on public.mkt_products for select to anon, authenticated using (
  status = 'active' and exists (select 1 from public.mkt_sellers s where s.id = seller_id and s.status = 'active')
);
create policy mkt_image_public_read on public.mkt_product_images for select to anon, authenticated using (
  exists (select 1 from public.mkt_products p join public.mkt_sellers s on s.id = p.seller_id
          where p.id = product_id and p.status = 'active' and s.status = 'active')
);
create policy mkt_variant_public_read on public.mkt_product_variants for select to anon, authenticated using (
  status = 'active' and exists (select 1 from public.mkt_products p join public.mkt_sellers s on s.id = p.seller_id
          where p.id = product_id and p.status = 'active' and s.status = 'active')
);
create policy mkt_zone_public_read on public.mkt_delivery_zones for select to anon, authenticated using (active);
create policy mkt_delivery_public_read on public.mkt_delivery_methods for select to anon, authenticated using (
  active and exists (select 1 from public.mkt_delivery_zones z where z.id = zone_id and z.active)
);

commit;
