-- DESTRUCTIVE rollback for 20261214_marketplace_phase4a.sql.
-- Review backups and obtain separate approval before executing.
begin;
drop function if exists public.mkt_confirm_payment(uuid,text,bigint,text);
drop function if exists public.mkt_record_payment_reconciliation(uuid,text,text,timestamptz);
drop function if exists public.mkt_schedule_payment_reconciliation(uuid);
drop function if exists public.mkt_anonymize_customer(uuid);
drop function if exists public.mkt_create_order(jsonb,jsonb,uuid,text,text,text,timestamptz);
drop function if exists public.mkt_merge_guest_owner(uuid,text);
drop function if exists public.mkt_save_wishlist(uuid,text,jsonb);
drop function if exists public.mkt_set_wishlist_item(uuid,text,uuid,uuid,boolean);
drop function if exists public.mkt_save_cart(uuid,text,jsonb);
drop function if exists public.mkt_release_stock(uuid,boolean);
drop function if exists public.mkt_reserve_stock(uuid,jsonb,timestamptz);
-- Dependency order is explicit. No CASCADE: an unexpected external dependent
-- object causes this transaction to fail and roll back safely for review.
drop table if exists public.mkt_notification_outbox;
drop table if exists public.mkt_refunds;
drop table if exists public.mkt_return_items;
drop table if exists public.mkt_returns;
drop table if exists public.mkt_idempotency_keys;
drop table if exists public.mkt_webhook_events;
drop table if exists public.mkt_payment_attempts;
drop table if exists public.mkt_order_events;
drop table if exists public.mkt_shipments;
drop table if exists public.mkt_inventory_movements;
drop table if exists public.mkt_inventory_reservations;
drop table if exists public.mkt_order_items;
drop table if exists public.mkt_orders;
drop table if exists public.mkt_discounts;
drop table if exists public.mkt_tax_rules;
drop table if exists public.mkt_delivery_methods;
drop table if exists public.mkt_delivery_zones;
drop table if exists public.mkt_wishlist_items;
drop table if exists public.mkt_wishlists;
drop table if exists public.mkt_cart_items;
drop table if exists public.mkt_carts;
drop table if exists public.mkt_inventory;
drop table if exists public.mkt_product_variants;
drop table if exists public.mkt_product_images;
drop table if exists public.mkt_products;
drop table if exists public.mkt_categories;
drop table if exists public.mkt_sellers;
commit;
