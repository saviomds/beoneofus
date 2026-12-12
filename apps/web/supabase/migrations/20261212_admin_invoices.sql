create table if not exists public.admin_invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  issue_date date not null,
  due_date date not null,
  currency text not null check (currency in ('RWF', 'USD', 'EUR', 'MUR')),
  bill_to_name text not null default '',
  bill_to_email text not null default '',
  total numeric(18, 2) not null default 0 check (total >= 0),
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  status text not null default 'draft'
    check (status in ('draft', 'sent', 'paid')),
  sent_at timestamptz,
  paid_at timestamptz,
  paid_by uuid references auth.users(id) on delete set null,
  payment_reference text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.admin_invoices
  add column if not exists bill_to_email text not null default '',
  add column if not exists status text not null default 'draft',
  add column if not exists sent_at timestamptz,
  add column if not exists paid_at timestamptz,
  add column if not exists paid_by uuid references auth.users(id) on delete set null,
  add column if not exists payment_reference text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.admin_invoices'::regclass
      and conname = 'admin_invoices_status_check'
  ) then
    alter table public.admin_invoices
      add constraint admin_invoices_status_check
      check (status in ('draft', 'sent', 'paid'));
  end if;
end $$;

create index if not exists admin_invoices_created_at_idx
  on public.admin_invoices (created_at desc);
create index if not exists admin_invoices_paid_client_idx
  on public.admin_invoices (lower(btrim(bill_to_email)), currency)
  where status = 'paid' and bill_to_email <> '';

alter table public.admin_invoices enable row level security;
revoke all on public.admin_invoices from anon, authenticated;
grant all on public.admin_invoices to service_role;

create table if not exists public.admin_invoice_sequences (
  year integer primary key check (year between 2000 and 9999),
  last_sequence bigint not null check (last_sequence > 0)
);

alter table public.admin_invoice_sequences enable row level security;
revoke all on public.admin_invoice_sequences from anon, authenticated;
grant all on public.admin_invoice_sequences to service_role;

create or replace view public.admin_invoice_top_clients as
select
  lower(btrim(bill_to_email)) as client_email,
  max(bill_to_name) as client_name,
  currency,
  sum(total) as total_paid,
  count(*)::integer as paid_invoice_count
from public.admin_invoices
where status = 'paid' and nullif(btrim(bill_to_email), '') is not null
group by lower(btrim(bill_to_email)), currency;

revoke all on public.admin_invoice_top_clients from public, anon, authenticated;
grant select on public.admin_invoice_top_clients to service_role;

create or replace function public.next_admin_invoice_number(invoice_year integer)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  next_sequence bigint;
begin
  if invoice_year < 2000 or invoice_year > 9999 then
    raise exception 'Invoice year is invalid';
  end if;

  insert into public.admin_invoice_sequences (year, last_sequence)
  values (invoice_year, 1)
  on conflict (year) do update
    set last_sequence = public.admin_invoice_sequences.last_sequence + 1
  returning last_sequence into next_sequence;

  return 'B1-' || invoice_year::text || '-' || lpad(next_sequence::text, 3, '0');
end;
$$;

revoke all on function public.next_admin_invoice_number(integer) from public, anon, authenticated;
grant execute on function public.next_admin_invoice_number(integer) to service_role;
