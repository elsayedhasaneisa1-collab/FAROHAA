-- =============================================================================
-- FARHA DIGITAL — Wallet / Library platform, security-first migration (2026-12-20)
-- -----------------------------------------------------------------------------
-- Deny by default. Every table in public has RLS enabled. Sellers/customers can
-- NEVER write money rows or roles directly: only SECURITY DEFINER functions do,
-- and they derive identity from auth.uid() (never from request parameters).
--
-- Money: wallets/wallet_transactions/seller_earnings are numeric(12,2) EGP.
-- products.price_cents remains the catalogue integer (piasters) for compatibility;
-- buy_product converts to EGP internally and never trusts a client price.
--
-- Safe to re-run. Does not drop existing data. Compatible with Supabase and with
-- the local sandbox Postgres (auth.uid() shim created only when absent).
-- =============================================================================
begin;

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- 0. Local/Supabase compatibility shims (no-op on Supabase)
-- -----------------------------------------------------------------------------
do $$ begin
  if to_regprocedure('auth.uid()') is null then
    create schema if not exists auth;
    execute $f$
      create function auth.uid() returns uuid language sql stable as $body$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $body$
    $f$;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;

-- -----------------------------------------------------------------------------
-- 1. Roles (write through functions only; first admin bootstrapped from SQL)
-- -----------------------------------------------------------------------------
create table if not exists public.user_roles (
  user_id uuid primary key references public.users(id) on delete cascade,
  role text not null check (role in ('admin', 'seller', 'customer')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 2. Wallet (ledger-based)
-- -----------------------------------------------------------------------------
create table if not exists public.wallets (
  user_id uuid primary key references public.users(id) on delete cascade,
  balance numeric(12,2) not null default 0 check (balance >= 0),
  version integer not null default 0,
  updated_at timestamptz not null default now()
);

-- The previous seller ledger is renamed so the customer ledger owns this name.
do $$ begin
  if to_regclass('public.wallet_transactions') is not null
     and exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'wallet_transactions' and column_name = 'seller_id') then
    alter table public.wallet_transactions rename to seller_wallet_transactions;
  end if;
end $$;

create table if not exists public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete restrict,
  type text not null check (type in ('topup', 'purchase', 'refund', 'adjustment')),
  amount numeric(12,2) not null check (amount <> 0),
  balance_after numeric(12,2) not null check (balance_after >= 0),
  reference text not null unique,
  idempotency_key text unique,
  note text not null default '',
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists wallet_transactions_user_created_idx on public.wallet_transactions (user_id, created_at desc);
create index if not exists wallet_transactions_type_idx on public.wallet_transactions (type);

create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.users(id) on delete set null,
  action text not null,
  target_type text not null default '',
  target_id text not null default '',
  details jsonb not null default '{}'::jsonb,
  ip inet,
  created_at timestamptz not null default now()
);
create index if not exists audit_log_actor_idx on public.audit_log (actor_id, created_at desc);
create index if not exists audit_log_action_idx on public.audit_log (action, created_at desc);

create table if not exists public.config (
  key text primary key,
  value jsonb not null,
  description text not null default '',
  updated_at timestamptz not null default now()
);

insert into public.config (key, value, description) values
  ('min_topup_amount', '10'::jsonb, 'الحد الأدنى لشحن المحفظة بالجنيه'),
  ('max_topup_amount', '5000'::jsonb, 'الحد الأقصى لعملية شحن واحدة بالجنيه'),
  ('max_wallet_balance', '50000'::jsonb, 'أقصى رصيد مسموح للمحفظة'),
  ('max_download_count', '5'::jsonb, 'أقصى عدد تحميلات لكل طلب'),
  ('download_url_ttl_seconds', '60'::jsonb, 'مدة صلاحية رابط التحميل بالثواني'),
  ('default_commission_bps', '1500'::jsonb, 'نسبة عمولة المنصة الافتراضية (basis points)'),
  ('earnings_hold_days', '7'::jsonb, 'أيام تعليق أرباح البائع قبل الإتاحة')
on conflict (key) do nothing;

-- -----------------------------------------------------------------------------
-- 3. Shops (seller libraries) provisioned from the existing stores/sellers
-- -----------------------------------------------------------------------------
create table if not exists public.shops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.users(id) on delete restrict,
  name text not null,
  slug text unique,
  status text not null default 'pending' check (status in ('pending', 'approved', 'suspended')),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists shops_owner_uidx on public.shops (owner_id);
create index if not exists shops_status_idx on public.shops (status);

insert into public.shops (id, owner_id, name, slug, status, approved_at, created_at)
select s.id, sel.user_id, s.name, s.slug,
       case when s.status = 'active' and sel.status = 'active' then 'approved' else 'suspended' end,
       sel.approved_at, s.created_at
from public.stores s
join public.sellers sel on sel.id = s.seller_id
on conflict do nothing;

-- Products gain the marketplace-library fields required by the new model.
alter table public.products
  add column if not exists shop_id uuid references public.shops(id) on delete set null,
  add column if not exists is_active boolean not null default true,
  add column if not exists is_one_time boolean not null default false,
  add column if not exists download_file_url text not null default '',
  add column if not exists download_limit integer not null default 5 check (download_limit between 1 and 50);

update public.products set shop_id = store_id where shop_id is null and store_id is not null;
create index if not exists products_shop_active_idx on public.products (shop_id, is_active);

alter table public.orders
  add column if not exists download_count integer not null default 0 check (download_count >= 0),
  add column if not exists buyer_id uuid references public.users(id) on delete restrict,
  add column if not exists product_id uuid references public.products(id) on delete set null,
  add column if not exists price_paid numeric(12,2);

update public.orders set buyer_id = user_id where buyer_id is null;
create index if not exists orders_buyer_idx on public.orders (buyer_id, created_at desc);
create index if not exists orders_product_idx on public.orders (product_id);

create table if not exists public.seller_earnings (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete restrict,
  order_id uuid not null references public.orders(id) on delete restrict,
  amount numeric(12,2) not null check (amount >= 0),
  created_at timestamptz not null default now(),
  unique (order_id, shop_id)
);
create index if not exists seller_earnings_shop_idx on public.seller_earnings (shop_id, created_at desc);

-- -----------------------------------------------------------------------------
-- 4. Manual top-ups (no gateway, no webhook) + download / rate-limit bookkeeping
-- -----------------------------------------------------------------------------
create table if not exists public.topup_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  method text not null check (method in ('vodafone_cash', 'instapay', 'bank_transfer')),
  payer_reference text not null,
  proof_url text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  note text not null default '',
  wallet_transaction_id uuid references public.wallet_transactions(id) on delete set null,
  reviewed_by uuid references public.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists topup_requests_user_idx on public.topup_requests (user_id, created_at desc);
create index if not exists topup_requests_status_idx on public.topup_requests (status, created_at desc);

create table if not exists public.download_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  ip inet,
  created_at timestamptz not null default now()
);
create index if not exists download_events_order_idx on public.download_events (order_id, created_at desc);

create table if not exists public.wallet_incidents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  ledger_sum numeric(12,2) not null,
  balance numeric(12,2) not null,
  difference numeric(12,2) not null,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.rate_limits (
  bucket_key text not null,
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (bucket_key, window_start)
);

-- -----------------------------------------------------------------------------
-- 5. Append-only enforcement (UPDATE/DELETE/TRUNCATE rejected)
-- -----------------------------------------------------------------------------
create or replace function public.deny_row_mutation() returns trigger
language plpgsql as $$
begin
  raise exception 'APPEND_ONLY_TABLE: % rows are immutable', tg_table_name using errcode = 'P0001';
end $$;

do $$
declare t text;
begin
  foreach t in array array['wallet_transactions', 'audit_log', 'seller_earnings', 'download_events'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_no_update', t);
    execute format('create trigger %I before update or delete on public.%I for each row execute function public.deny_row_mutation()', t || '_no_update', t);
    execute format('drop trigger if exists %I on public.%I', t || '_no_truncate', t);
    execute format('create trigger %I before truncate on public.%I for each statement execute function public.deny_row_mutation()', t || '_no_truncate', t);
  end loop;
end $$;

-- Old seller ledger is append-only as well.
do $$ begin
  if to_regclass('public.seller_wallet_transactions') is not null then
    execute 'drop trigger if exists seller_wallet_transactions_no_update on public.seller_wallet_transactions';
    execute 'create trigger seller_wallet_transactions_no_update before update or delete on public.seller_wallet_transactions for each row execute function public.deny_row_mutation()';
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 6. Identity / permission helpers (SECURITY DEFINER, never trust JWT metadata)
-- -----------------------------------------------------------------------------
create or replace function public.app_uid() returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select u.id from public.users u
  where (u.auth_user_id = auth.uid() or u.id = auth.uid()) and u.is_active
  limit 1
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.user_roles r where r.user_id = public.app_uid() and r.role = 'admin')
$$;

create or replace function public.has_role(p_role text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.user_roles r where r.user_id = public.app_uid() and r.role = p_role)
$$;

create or replace function public.is_shop_owner(p_shop uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.shops s where s.id = p_shop and s.owner_id = public.app_uid() and s.status = 'approved')
$$;

create or replace function public.shop_is_public(p_shop uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.shops s where s.id = p_shop and s.status = 'approved')
$$;

create or replace function public.owns_order(p_order uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.orders o where o.id = p_order and o.buyer_id = public.app_uid() and o.status in ('paid', 'completed'))
$$;

create or replace function public.config_numeric(p_key text, p_default numeric) returns numeric
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select (c.value #>> '{}')::numeric from public.config c where c.key = p_key), p_default)
$$;

-- New users get a wallet + customer role automatically (roles are still function-written).
create or replace function public.handle_new_user_wallet() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.wallets (user_id) values (new.id) on conflict (user_id) do nothing;
  insert into public.user_roles (user_id, role)
  values (new.id, case when new.role in ('owner', 'admin') then 'admin' when new.role = 'merchant' then 'seller' else 'customer' end)
  on conflict (user_id) do nothing;
  return new;
end $$;

drop trigger if exists users_wallet_bootstrap on public.users;
create trigger users_wallet_bootstrap after insert on public.users
for each row execute function public.handle_new_user_wallet();

-- Backfill roles/wallets for existing accounts (owner/admin => admin, merchant => seller).
insert into public.user_roles (user_id, role)
select u.id, case when u.role in ('owner', 'admin') then 'admin' when u.role = 'merchant' then 'seller' else 'customer' end
from public.users u
on conflict (user_id) do nothing;

insert into public.user_roles (user_id, role)
select s.user_id, 'seller' from public.sellers s
on conflict (user_id) do update set role = 'seller' where public.user_roles.role = 'customer';

insert into public.wallets (user_id) select u.id from public.users u on conflict (user_id) do nothing;

-- -----------------------------------------------------------------------------
-- 7. Financial functions
-- -----------------------------------------------------------------------------

-- Manual top-up: admin only, reference unique, audited.
create or replace function public.admin_topup(p_user uuid, p_amount numeric, p_reference text, p_note text default '')
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_admin uuid := public.app_uid();
  v_min numeric := public.config_numeric('min_topup_amount', 10);
  v_max numeric := public.config_numeric('max_topup_amount', 5000);
  v_cap numeric := public.config_numeric('max_wallet_balance', 50000);
  v_balance numeric;
  v_tx uuid;
  v_ref text := trim(coalesce(p_reference, ''));
begin
  if v_admin is null or not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_user is null or not exists (select 1 from public.users where id = p_user) then raise exception 'INVALID_USER'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'INVALID_AMOUNT'; end if;
  if p_amount < v_min or p_amount > v_max then raise exception 'AMOUNT_OUT_OF_RANGE'; end if;
  if length(v_ref) < 4 or length(v_ref) > 120 then raise exception 'INVALID_REFERENCE'; end if;
  if exists (select 1 from public.wallet_transactions where reference = 'TOPUP:' || v_ref) then raise exception 'DUPLICATE_REFERENCE'; end if;

  insert into public.wallets (user_id) values (p_user) on conflict (user_id) do nothing;
  update public.wallets
     set balance = balance + p_amount, version = version + 1, updated_at = now()
   where user_id = p_user and balance + p_amount <= v_cap
   returning balance into v_balance;
  if v_balance is null then raise exception 'BALANCE_CAP_EXCEEDED'; end if;

  insert into public.wallet_transactions (user_id, type, amount, balance_after, reference, note, created_by)
  values (p_user, 'topup', p_amount, v_balance, 'TOPUP:' || v_ref, coalesce(p_note, ''), v_admin)
  returning id into v_tx;

  insert into public.audit_log (actor_id, action, target_type, target_id, details)
  values (v_admin, 'wallet.topup', 'user', p_user::text,
          jsonb_build_object('amount', p_amount, 'reference', v_ref, 'transaction', v_tx, 'balance_after', v_balance));

  return jsonb_build_object('transaction_id', v_tx, 'balance', v_balance);
end $$;

-- Manual adjustment (positive or negative), audited, balance can never go below zero.
create or replace function public.admin_adjust_wallet(p_user uuid, p_amount numeric, p_reference text, p_note text)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_admin uuid := public.app_uid();
  v_balance numeric;
  v_tx uuid;
  v_ref text := trim(coalesce(p_reference, ''));
begin
  if v_admin is null or not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_user is null or not exists (select 1 from public.users where id = p_user) then raise exception 'INVALID_USER'; end if;
  if p_amount is null or p_amount = 0 then raise exception 'INVALID_AMOUNT'; end if;
  if abs(p_amount) > public.config_numeric('max_topup_amount', 5000) then raise exception 'AMOUNT_OUT_OF_RANGE'; end if;
  if length(coalesce(p_note, '')) < 5 then raise exception 'NOTE_REQUIRED'; end if;
  if length(v_ref) < 4 then raise exception 'INVALID_REFERENCE'; end if;
  if exists (select 1 from public.wallet_transactions where reference = 'ADJ:' || v_ref) then raise exception 'DUPLICATE_REFERENCE'; end if;

  insert into public.wallets (user_id) values (p_user) on conflict (user_id) do nothing;
  update public.wallets
     set balance = balance + p_amount, version = version + 1, updated_at = now()
   where user_id = p_user and balance + p_amount >= 0
   returning balance into v_balance;
  if v_balance is null then raise exception 'INSUFFICIENT_BALANCE'; end if;

  insert into public.wallet_transactions (user_id, type, amount, balance_after, reference, note, created_by)
  values (p_user, 'adjustment', p_amount, v_balance, 'ADJ:' || v_ref, p_note, v_admin)
  returning id into v_tx;

  insert into public.audit_log (actor_id, action, target_type, target_id, details)
  values (v_admin, 'wallet.adjustment', 'user', p_user::text,
          jsonb_build_object('amount', p_amount, 'reference', v_ref, 'note', p_note, 'transaction', v_tx));
  return jsonb_build_object('transaction_id', v_tx, 'balance', v_balance);
end $$;

-- Role changes: admin only, audit, never remove the last admin.
create or replace function public.admin_set_role(p_user uuid, p_role text)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_admin uuid := public.app_uid();
  v_previous text;
begin
  if v_admin is null or not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_role not in ('admin', 'seller', 'customer') then raise exception 'INVALID_ROLE'; end if;
  if p_user is null or not exists (select 1 from public.users where id = p_user) then raise exception 'INVALID_USER'; end if;
  select role into v_previous from public.user_roles where user_id = p_user;
  if v_previous = 'admin' and p_role <> 'admin'
     and (select count(*) from public.user_roles where role = 'admin') <= 1 then
    raise exception 'LAST_ADMIN';
  end if;

  insert into public.user_roles (user_id, role) values (p_user, p_role)
  on conflict (user_id) do update set role = excluded.role, updated_at = now();

  update public.users set role = case p_role when 'admin' then 'admin' when 'seller' then 'merchant' else 'user' end,
         updated_at = now()
  where id = p_user;

  insert into public.audit_log (actor_id, action, target_type, target_id, details)
  values (v_admin, 'role.set', 'user', p_user::text, jsonb_build_object('from', v_previous, 'to', p_role));
  return jsonb_build_object('user_id', p_user, 'role', p_role);
end $$;

-- Shop approval: admin only, keeps the legacy stores/sellers rows in sync.
create or replace function public.approve_shop(p_shop uuid, p_approve boolean, p_note text default '')
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_admin uuid := public.app_uid();
  v_shop public.shops;
  v_status text;
begin
  if v_admin is null or not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  select * into v_shop from public.shops where id = p_shop for update;
  if not found then raise exception 'SHOP_NOT_FOUND'; end if;
  v_status := case when p_approve then 'approved' else 'suspended' end;

  update public.shops set status = v_status,
         approved_at = case when p_approve then coalesce(approved_at, now()) else approved_at end,
         updated_at = now()
   where id = p_shop;

  update public.stores set status = case when p_approve then 'active' else 'suspended' end, updated_at = now()
   where id = p_shop;
  update public.sellers set status = case when p_approve then 'active' else 'suspended' end,
         suspended_reason = case when p_approve then '' else coalesce(p_note, '') end,
         updated_at = now()
   where user_id = v_shop.owner_id;

  if p_approve then
    insert into public.user_roles (user_id, role) values (v_shop.owner_id, 'seller')
    on conflict (user_id) do update set role = 'seller', updated_at = now()
    where public.user_roles.role <> 'admin';
  end if;

  insert into public.audit_log (actor_id, action, target_type, target_id, details)
  values (v_admin, case when p_approve then 'shop.approve' else 'shop.suspend' end, 'shop', p_shop::text,
          jsonb_build_object('note', coalesce(p_note, '')));
  return jsonb_build_object('shop_id', p_shop, 'status', v_status);
end $$;

-- Seller: create a product in own approved shop. Price validated server-side.
create or replace function public.create_product(
  p_title text,
  p_price numeric,
  p_is_one_time boolean default false,
  p_shop uuid default null,
  p_download_file_url text default '',
  p_base_template text default 'royal'
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.app_uid();
  v_shop public.shops;
  v_seller uuid;
  v_id uuid;
  v_slug text;
  v_title text := trim(coalesce(p_title, ''));
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_shop from public.shops
   where (p_shop is null and owner_id = v_uid) or (p_shop is not null and id = p_shop and owner_id = v_uid)
   limit 1;
  if not found then raise exception 'SHOP_NOT_FOUND'; end if;
  if v_shop.status <> 'approved' then raise exception 'SHOP_NOT_APPROVED'; end if;
  if length(v_title) < 3 then raise exception 'INVALID_TITLE'; end if;
  if p_price is null or p_price <= 0 or p_price > 100000 then raise exception 'INVALID_PRICE'; end if;

  select id into v_seller from public.sellers where user_id = v_uid limit 1;
  v_slug := lower(regexp_replace(coalesce(nullif(regexp_replace(v_title, '[^a-zA-Z0-9 ]', '', 'g'), ''), 'gift'), '\s+', '-', 'g'))
            || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);

  insert into public.products (seller_id, store_id, shop_id, slug, title, description, price_cents, status,
                               is_active, is_one_time, download_file_url, download_limit, base_template, images)
  values (v_seller, v_shop.id, v_shop.id, v_slug, v_title, '', round(p_price * 100)::int, 'approved',
          true, coalesce(p_is_one_time, false), coalesce(p_download_file_url, ''),
          public.config_numeric('max_download_count', 5)::int, coalesce(p_base_template, 'royal'), '[]'::jsonb)
  returning id into v_id;

  insert into public.audit_log (actor_id, action, target_type, target_id, details)
  values (v_uid, 'product.create', 'product', v_id::text, jsonb_build_object('shop', v_shop.id, 'price', p_price));
  return jsonb_build_object('product_id', v_id, 'slug', v_slug);
end $$;

-- Seller: price update on own product only (never another shop's product).
create or replace function public.update_product_price(p_product uuid, p_price numeric)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.app_uid();
  v_product public.products;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_product from public.products where id = p_product and deleted_at is null for update;
  if not found then raise exception 'PRODUCT_NOT_FOUND'; end if;
  if not exists (select 1 from public.shops s where s.id = v_product.shop_id and s.owner_id = v_uid and s.status = 'approved') then
    raise exception 'FORBIDDEN';
  end if;
  if p_price is null or p_price <= 0 or p_price > 100000 then raise exception 'INVALID_PRICE'; end if;

  update public.products set price_cents = round(p_price * 100)::int, updated_at = now() where id = p_product;
  insert into public.audit_log (actor_id, action, target_type, target_id, details)
  values (v_uid, 'product.price_update', 'product', p_product::text,
          jsonb_build_object('old_cents', v_product.price_cents, 'new_cents', round(p_price * 100)::int));
  return jsonb_build_object('product_id', p_product, 'price_cents', round(p_price * 100)::int);
end $$;

-- Buyer: top-up request (proof is NOT money; admin verifies manually).
create or replace function public.request_topup(p_amount numeric, p_method text, p_payer_reference text, p_proof_url text default '')
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.app_uid();
  v_min numeric := public.config_numeric('min_topup_amount', 10);
  v_max numeric := public.config_numeric('max_topup_amount', 5000);
  v_ref text := trim(coalesce(p_payer_reference, ''));
  v_id uuid;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_amount is null or p_amount < v_min or p_amount > v_max then raise exception 'AMOUNT_OUT_OF_RANGE'; end if;
  if p_method not in ('vodafone_cash', 'instapay', 'bank_transfer') then raise exception 'INVALID_METHOD'; end if;
  if length(v_ref) < 4 or length(v_ref) > 120 then raise exception 'INVALID_REFERENCE'; end if;
  if exists (select 1 from public.topup_requests t
             where t.user_id = v_uid and t.payer_reference = v_ref and t.status in ('pending', 'approved')) then
    raise exception 'DUPLICATE_REFERENCE';
  end if;
  insert into public.topup_requests (user_id, amount, method, payer_reference, proof_url)
  values (v_uid, p_amount, p_method, v_ref, coalesce(p_proof_url, ''))
  returning id into v_id;
  insert into public.audit_log (actor_id, action, target_type, target_id, details)
  values (v_uid, 'topup.request', 'topup', v_id::text, jsonb_build_object('amount', p_amount, 'method', p_method));
  return jsonb_build_object('request_id', v_id, 'status', 'pending');
end $$;

-- Admin: approve/reject a top-up request.
create or replace function public.admin_review_topup(p_request uuid, p_decision text, p_note text default '')
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_admin uuid := public.app_uid();
  v_req public.topup_requests;
  v_result jsonb;
  v_tx uuid;
begin
  if v_admin is null or not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_decision not in ('approve', 'reject') then raise exception 'INVALID_DECISION'; end if;
  select * into v_req from public.topup_requests where id = p_request for update;
  if not found then raise exception 'REQUEST_NOT_FOUND'; end if;
  if v_req.status <> 'pending' then raise exception 'REQUEST_ALREADY_REVIEWED'; end if;

  if p_decision = 'approve' then
    v_result := public.admin_topup(v_req.user_id, v_req.amount, 'REQ-' || v_req.id::text, coalesce(p_note, 'طلب شحن'));
    v_tx := (v_result ->> 'transaction_id')::uuid;
    update public.topup_requests set status = 'approved', note = coalesce(p_note, ''), reviewed_by = v_admin,
           reviewed_at = now(), wallet_transaction_id = v_tx where id = p_request;
  else
    update public.topup_requests set status = 'rejected', note = coalesce(p_note, ''), reviewed_by = v_admin,
           reviewed_at = now() where id = p_request;
  end if;

  insert into public.audit_log (actor_id, action, target_type, target_id, details)
  values (v_admin, 'topup.' || p_decision, 'topup', p_request::text, jsonb_build_object('note', coalesce(p_note, '')));
  return jsonb_build_object('request_id', p_request, 'status', case when p_decision = 'approve' then 'approved' else 'rejected' end);
end $$;

-- Buyer: atomic, idempotent purchase from wallet. Price comes from the DB only.
create or replace function public.buy_product(p_product uuid, p_idempotency_key text)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.app_uid();
  v_key text := trim(coalesce(p_idempotency_key, ''));
  v_existing public.wallet_transactions;
  v_product public.products;
  v_shop public.shops;
  v_price numeric;
  v_balance numeric;
  v_order uuid;
  v_order_item uuid;
  v_number text;
  v_rate int;
  v_fee numeric;
  v_net numeric;
  v_seller_wallet int;
  v_hold_days int := public.config_numeric('earnings_hold_days', 7)::int;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if length(v_key) < 8 or length(v_key) > 100 then raise exception 'INVALID_IDEMPOTENCY_KEY'; end if;

  -- Serialize identical keys; a retry replays the original result without charging again.
  perform pg_advisory_xact_lock(hashtext(v_key));
  select * into v_existing from public.wallet_transactions where idempotency_key = v_key limit 1;
  if found then
    if v_existing.user_id <> v_uid then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
    return jsonb_build_object('order_id', v_existing.reference, 'balance',
                              (select balance from public.wallets where user_id = v_uid), 'replayed', true);
  end if;

  select * into v_product from public.products where id = p_product and deleted_at is null for update;
  if not found then raise exception 'PRODUCT_NOT_FOUND'; end if;
  if v_product.status <> 'approved' or not v_product.is_active then raise exception 'PRODUCT_INACTIVE'; end if;

  select * into v_shop from public.shops where id = v_product.shop_id;
  if not found or v_shop.status <> 'approved' then raise exception 'SHOP_NOT_APPROVED'; end if;
  if v_shop.owner_id = v_uid then raise exception 'CANNOT_BUY_OWN_PRODUCT'; end if;

  if v_product.is_one_time and exists (
    select 1 from public.orders o
    where o.buyer_id = v_uid and o.product_id = v_product.id and o.status in ('paid', 'completed')) then
    raise exception 'ALREADY_OWNED';
  end if;

  -- Price is read from the locked row, never from the request.
  v_price := round(v_product.price_cents::numeric / 100.0, 2);
  if v_price <= 0 then raise exception 'INVALID_PRICE'; end if;

  insert into public.wallets (user_id) values (v_uid) on conflict (user_id) do nothing;
  v_balance := null;
  update public.wallets
     set balance = balance - v_price, version = version + 1, updated_at = now()
   where user_id = v_uid and balance >= v_price
   returning balance into v_balance;
  if v_balance is null then raise exception 'INSUFFICIENT_FUNDS'; end if;

  v_number := 'FD-W' || to_char(now(), 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
  insert into public.orders (order_number, user_id, buyer_id, product_id, status, subtotal_cents, discount_cents,
                             total_cents, price_paid, currency, payment_provider, paid_at, metadata)
  values (v_number, v_uid, v_uid, v_product.id, 'paid', v_product.price_cents, 0, v_product.price_cents,
          v_price, 'EGP', 'wallet', now(), jsonb_build_object('idempotency_key', v_key))
  returning id into v_order;

  select coalesce(commission_rate_bps, public.config_numeric('default_commission_bps', 1500)::int) into v_rate
    from public.sellers where id = v_product.seller_id;
  v_rate := coalesce(v_rate, public.config_numeric('default_commission_bps', 1500)::int);
  v_fee := round(v_price * v_rate / 10000.0, 2);
  v_net := v_price - v_fee;

  insert into public.order_items (order_id, item_type, product_id, seller_id, store_id, title, quantity,
                                  unit_price_cents, total_cents, discount_cents, paid_cents, commission_rate_bps,
                                  platform_fee_cents, seller_net_cents)
  values (v_order, 'marketplace_product', v_product.id, v_product.seller_id, v_product.store_id, v_product.title, 1,
          v_product.price_cents, v_product.price_cents, 0, v_product.price_cents, v_rate,
          round(v_fee * 100)::int, round(v_net * 100)::int)
  returning id into v_order_item;

  insert into public.seller_earnings (shop_id, order_id, amount) values (v_shop.id, v_order, v_net);

  insert into public.commissions (order_item_id, order_id, seller_id, gross_cents, discount_cents, paid_cents,
                                  rate_bps, platform_fee_cents, seller_earning_cents, status, available_at)
  values (v_order_item, v_order, v_product.seller_id, v_product.price_cents, 0, v_product.price_cents, v_rate,
          round(v_fee * 100)::int, round(v_net * 100)::int, 'pending', now() + (v_hold_days || ' days')::interval)
  on conflict (order_item_id) do nothing;

  -- Seller pending balance + seller ledger (single source: seller_wallets).
  insert into public.seller_wallets (seller_id) values (v_product.seller_id) on conflict (seller_id) do nothing;
  update public.seller_wallets
     set pending_cents = pending_cents + round(v_net * 100)::int,
         lifetime_earnings_cents = lifetime_earnings_cents + round(v_net * 100)::int,
         updated_at = now()
   where seller_id = v_product.seller_id
   returning pending_cents into v_seller_wallet;
  if to_regclass('public.seller_wallet_transactions') is not null then
    execute 'insert into public.seller_wallet_transactions
             (seller_id, type, bucket, amount_cents, balance_after_cents, reference_type, reference_id, note)
             values ($1, ''sale'', ''pending'', $2, $3, ''order'', $4, $5)'
    using v_product.seller_id, round(v_net * 100)::int, v_seller_wallet, v_number, 'بيع من المحفظة';
  end if;

  update public.products set sales_count = sales_count + 1, updated_at = now() where id = v_product.id;

  insert into public.wallet_transactions (user_id, type, amount, balance_after, reference, idempotency_key, note, created_by)
  values (v_uid, 'purchase', -v_price, v_balance, v_order::text, v_key, 'شراء ' || v_product.title, v_uid);

  insert into public.audit_log (actor_id, action, target_type, target_id, details)
  values (v_uid, 'order.purchase', 'order', v_order::text,
          jsonb_build_object('product', v_product.id, 'price', v_price, 'shop', v_shop.id));

  return jsonb_build_object('order_id', v_order, 'order_number', v_number, 'balance', v_balance,
                            'price', v_price, 'replayed', false);
end $$;

-- Buyer: authorize + count a download (ownership checked server-side in SQL).
create or replace function public.record_download(p_order uuid, p_ip text default null)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.app_uid();
  v_order public.orders;
  v_product public.products;
  v_limit int;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_order from public.orders where id = p_order for update;
  if not found or v_order.buyer_id <> v_uid or v_order.status not in ('paid', 'completed') then
    raise exception 'FORBIDDEN';
  end if;
  select * into v_product from public.products where id = v_order.product_id;
  if not found then raise exception 'PRODUCT_NOT_FOUND'; end if;

  v_limit := least(greatest(coalesce(v_product.download_limit, 5), 1), public.config_numeric('max_download_count', 5)::int);
  if v_order.download_count >= v_limit then raise exception 'DOWNLOAD_LIMIT_REACHED'; end if;

  update public.orders set download_count = download_count + 1, updated_at = now() where id = p_order;
  insert into public.download_events (order_id, user_id, product_id, ip)
  values (p_order, v_uid, v_product.id, nullif(p_ip, '')::inet);

  return jsonb_build_object('product_id', v_product.id, 'title', v_product.title,
                            'file_url', v_product.download_file_url,
                            'downloads', v_order.download_count + 1, 'limit', v_limit,
                            'ttl_seconds', public.config_numeric('download_url_ttl_seconds', 60)::int);
end $$;

-- Integrity review: ledger sum must equal the stored balance.
create or replace function public.reconcile_wallets()
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_admin uuid := public.app_uid();
  v_checked int := 0;
  v_incidents int := 0;
  r record;
begin
  if v_admin is not null and not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  for r in
    select w.user_id, w.balance,
           coalesce((select sum(t.amount) from public.wallet_transactions t where t.user_id = w.user_id), 0) as ledger
    from public.wallets w
  loop
    v_checked := v_checked + 1;
    if r.ledger <> r.balance then
      insert into public.wallet_incidents (user_id, ledger_sum, balance, difference)
      values (r.user_id, r.ledger, r.balance, r.balance - r.ledger);
      v_incidents := v_incidents + 1;
    end if;
  end loop;
  if v_admin is not null then
    insert into public.audit_log (actor_id, action, target_type, target_id, details)
    values (v_admin, 'wallet.reconcile', 'wallet', '', jsonb_build_object('checked', v_checked, 'incidents', v_incidents));
  end if;
  return jsonb_build_object('checked', v_checked, 'incidents', v_incidents);
end $$;

-- DB-backed sliding-window rate limiter (atomic).
create or replace function public.consume_rate_limit(p_key text, p_limit int, p_window_seconds int)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_window timestamptz;
  v_hits int;
begin
  if p_key is null or length(p_key) < 3 or p_limit < 1 or p_window_seconds < 1 then raise exception 'INVALID_RATE_LIMIT_ARGS'; end if;
  v_window := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  insert into public.rate_limits (bucket_key, window_start, hits) values (p_key, v_window, 1)
  on conflict (bucket_key, window_start) do update set hits = public.rate_limits.hits + 1
  returning hits into v_hits;
  return jsonb_build_object('allowed', v_hits <= p_limit, 'hits', v_hits, 'limit', p_limit,
                            'retry_after', ceil(extract(epoch from (v_window + (p_window_seconds || ' seconds')::interval - now()))));
end $$;

-- -----------------------------------------------------------------------------
-- 8. Row Level Security — deny by default on every table in public
-- -----------------------------------------------------------------------------
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Products: only active products of approved shops are public; sellers read their own.
drop policy if exists products_public_read on public.products;
create policy products_public_read on public.products
  for select to anon, authenticated
  using (is_active = true and deleted_at is null and public.shop_is_public(shop_id));
drop policy if exists products_owner_read on public.products;
create policy products_owner_read on public.products
  for select to authenticated using (public.is_shop_owner(shop_id));

-- Shops.
drop policy if exists shops_public_read on public.shops;
create policy shops_public_read on public.shops
  for select to anon, authenticated using (status = 'approved');
drop policy if exists shops_owner_read on public.shops;
create policy shops_owner_read on public.shops
  for select to authenticated using (owner_id = public.app_uid());

-- Orders: buyers read their own only (never written directly).
drop policy if exists orders_buyer_read on public.orders;
create policy orders_buyer_read on public.orders
  for select to authenticated using (buyer_id = public.app_uid());

drop policy if exists order_items_buyer_read on public.order_items;
create policy order_items_buyer_read on public.order_items
  for select to authenticated using (public.owns_order(order_id));

-- Wallet: read-only own rows; no insert/update/delete policies for anyone.
drop policy if exists wallets_owner_read on public.wallets;
create policy wallets_owner_read on public.wallets
  for select to authenticated using (user_id = public.app_uid());

drop policy if exists wallet_tx_owner_read on public.wallet_transactions;
create policy wallet_tx_owner_read on public.wallet_transactions
  for select to authenticated using (user_id = public.app_uid());

drop policy if exists user_roles_self_read on public.user_roles;
create policy user_roles_self_read on public.user_roles
  for select to authenticated using (user_id = public.app_uid());

-- Top-up requests: own rows only; creation goes through request_topup().
drop policy if exists topup_requests_owner_read on public.topup_requests;
create policy topup_requests_owner_read on public.topup_requests
  for select to authenticated using (user_id = public.app_uid());

-- Seller earnings: shop owner only; append-only table (no DML policies).
drop policy if exists seller_earnings_owner_read on public.seller_earnings;
create policy seller_earnings_owner_read on public.seller_earnings
  for select to authenticated
  using (public.is_shop_owner(shop_id));

-- Admin-only reads.
drop policy if exists audit_log_admin_read on public.audit_log;
create policy audit_log_admin_read on public.audit_log
  for select to authenticated using (public.is_admin());

drop policy if exists wallet_incidents_admin_read on public.wallet_incidents;
create policy wallet_incidents_admin_read on public.wallet_incidents
  for select to authenticated using (public.is_admin());

drop policy if exists config_auth_read on public.config;
create policy config_auth_read on public.config
  for select to authenticated using (public.app_uid() is not null);

-- download_events / rate_limits: no policies at all => deny to anon & authenticated.

-- Legacy tables already had RLS policies from earlier migrations; keep the new
-- ones restrictive (no policies => deny). Nothing here grants direct DML.

-- -----------------------------------------------------------------------------
-- 9. Grants / revokes (least privilege)
-- -----------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke all on all functions in schema public from anon;
revoke all on all functions in schema public from public;
revoke execute on all functions in schema public from anon;

grant usage on schema public to anon, authenticated;

grant select on public.products, public.shops, public.config to anon, authenticated;
grant select on public.orders, public.order_items, public.wallets, public.wallet_transactions,
      public.user_roles, public.topup_requests, public.seller_earnings, public.audit_log,
      public.wallet_incidents to authenticated;

grant execute on function public.app_uid() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.has_role(text) to authenticated;
grant execute on function public.is_shop_owner(uuid) to authenticated;
grant execute on function public.shop_is_public(uuid) to authenticated, anon;
grant execute on function public.owns_order(uuid) to authenticated;
grant execute on function public.is_shop_owner(uuid) to authenticated;
grant execute on function public.buy_product(uuid, text) to authenticated;
grant execute on function public.request_topup(numeric, text, text, text) to authenticated;
grant execute on function public.record_download(uuid, text) to authenticated;
grant execute on function public.create_product(text, numeric, boolean, uuid, text, text) to authenticated;
grant execute on function public.update_product_price(uuid, numeric) to authenticated;
grant execute on function public.config_numeric(text, numeric) to authenticated;

-- Admin-only RPCs are deliberately NOT granted to authenticated: the Next.js
-- server invokes them through its privileged connection after verifying the
-- admin role server-side. (Grants can be added per environment if needed.)
-- Server-only RPCs: granted to the service role (the Next.js server), never to clients.
grant execute on function public.admin_topup(uuid, numeric, text, text) to service_role;
grant execute on function public.admin_adjust_wallet(uuid, numeric, text, text) to service_role;
grant execute on function public.admin_review_topup(uuid, text, text) to service_role;
grant execute on function public.admin_set_role(uuid, text) to service_role;
grant execute on function public.approve_shop(uuid, boolean, text) to service_role;
grant execute on function public.reconcile_wallets() to service_role;
grant execute on function public.consume_rate_limit(text, int, int) to service_role;
grant execute on function public.request_topup(numeric, text, text, text) to authenticated;
grant execute on function public.buy_product(uuid, text) to authenticated;
grant execute on function public.record_download(uuid, text) to authenticated;
grant execute on function public.create_product(text, numeric, boolean, uuid, text, text) to authenticated;
grant execute on function public.update_product_price(uuid, numeric) to authenticated;

revoke execute on function public.admin_topup(uuid, numeric, text, text) from public, anon, authenticated;
revoke execute on function public.admin_adjust_wallet(uuid, numeric, text, text) from public, anon, authenticated;
revoke execute on function public.admin_review_topup(uuid, text, text) from public, anon, authenticated;
revoke execute on function public.admin_set_role(uuid, text) from public, anon, authenticated;
revoke execute on function public.approve_shop(uuid, boolean, text) from public, anon, authenticated;
revoke execute on function public.reconcile_wallets() from public, anon, authenticated;
revoke execute on function public.consume_rate_limit(text, int, int) from public, anon, authenticated;
revoke execute on function public.handle_new_user_wallet() from public, anon, authenticated;
revoke execute on function public.deny_row_mutation() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 10. Storage: private buckets, signed URLs only (generated by the server)
--    farha-media -> product images / design files (compressed to WebP)
--    farha-pied  -> payment proofs
-- -----------------------------------------------------------------------------
do $$ begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('farha-media', 'farha-media', false, 10485760, array['image/webp', 'image/png', 'image/jpeg', 'application/pdf'])
    on conflict (id) do update set public = false, file_size_limit = 10485760;
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('farha-pied', 'farha-pied', false, 5242880, array['image/webp', 'image/png', 'image/jpeg'])
    on conflict (id) do update set public = false, file_size_limit = 5242880;

    -- Explicit deny for clients: no policies on these buckets means no access via
    -- the anon/authenticated keys. Servers use the service role for signed URLs.
    if exists (select 1 from pg_tables where schemaname = 'storage' and tablename = 'objects') then
      execute 'drop policy if exists farha_media_no_client_read on storage.objects';
      execute 'drop policy if exists farha_pied_no_client_read on storage.objects';
      execute $p$create policy farha_media_no_client_read on storage.objects for select to anon, authenticated using (bucket_id = 'farha-media' and false)$p$;
      execute $p$create policy farha_pied_no_client_read on storage.objects for select to anon, authenticated using (bucket_id = 'farha-pied' and false)$p$;
      execute 'drop policy if exists farha_media_no_client_write on storage.objects';
      execute 'drop policy if exists farha_pied_no_client_write on storage.objects';
      execute $p$create policy farha_media_no_client_write on storage.objects for insert to anon, authenticated with check (bucket_id = 'farha-media' and false)$p$;
      execute $p$create policy farha_pied_no_client_write on storage.objects for insert to anon, authenticated with check (bucket_id = 'farha-pied' and false)$p$;
    end if;
  end if;
end $$;

commit;
