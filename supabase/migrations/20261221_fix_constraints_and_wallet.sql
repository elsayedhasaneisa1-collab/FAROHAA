-- =============================================================================
-- FAROHAA (فرحة ديجيتال) — Repair Migration (2026-12-21)
-- Fixes missing CHECK constraint values, sale pricing in buy_product(),
-- order_number on idempotent replay, record_download() NULL/IP safety,
-- products RLS status='approved', media_assets dedup index, make_owner() sync,
-- admin_set_role() preserving owner, and storage bucket MIME types.
-- Safe to re-run (idempotent, non-destructive).
-- =============================================================================
begin;

-- 1. Allow marketplace & wallet upload purposes in media_assets
alter table public.media_assets drop constraint if exists media_assets_purpose_check;
alter table public.media_assets add constraint media_assets_purpose_check
  check (purpose in (
    'gift_photo', 'memory_photo', 'customization_photo',
    'template_cover', 'library_asset', 'avatar',
    'product_image', 'design_file', 'payment_proof'
  ));

-- Scope deduplication by (user_id, sha256_hash, purpose) so a public preview
-- never collides with a private paid design file or payment proof.
drop index if exists public.media_assets_user_hash_uidx;
create unique index if not exists media_assets_user_hash_uidx
  on public.media_assets (user_id, sha256_hash, purpose);

-- 2. Allow marketplace_product in order_items
alter table public.order_items drop constraint if exists order_items_type_check;
alter table public.order_items add constraint order_items_type_check
  check (item_type in ('template', 'commercial_library', 'gift_upgrade', 'plan', 'marketplace_product'));

-- 3. Backfill orders.buyer_id and orders.product_id for legacy manual orders
update public.orders set buyer_id = user_id where buyer_id is null;
update public.orders o
   set product_id = (
     select oi.product_id from public.order_items oi
     where oi.order_id = o.id and oi.product_id is not null
     limit 1
   )
 where o.product_id is null;

-- 4. Ensure shops rows exist for all existing stores and link products.shop_id safely
insert into public.shops (id, owner_id, name, slug, status, approved_at, created_at)
select s.id, sel.user_id, s.name, s.slug,
       case when s.status = 'active' and sel.status = 'active' then 'approved' else 'suspended' end,
       sel.approved_at, s.created_at
from public.stores s
join public.sellers sel on sel.id = s.seller_id
on conflict do nothing;

update public.products p
   set shop_id = sh.id
  from public.sellers sel
  join public.shops sh on sh.owner_id = sel.user_id
 where p.shop_id is null and p.seller_id = sel.id;

-- Keep user_roles in sync with owner/admin accounts
insert into public.user_roles (user_id, role)
select u.id, 'admin' from public.users u where u.role in ('owner', 'admin')
on conflict (user_id) do update set role = 'admin', updated_at = now();

-- 5. Hardened search_path on trigger functions
create or replace function public.deny_row_mutation() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  raise exception 'APPEND_ONLY_TABLE: % rows are immutable', tg_table_name using errcode = 'P0001';
end $$;

create or replace function public.wallet_transactions_immutable() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  raise exception 'APPEND_ONLY_TABLE: % rows are immutable', tg_table_name using errcode = 'P0001';
end $$;

-- 6. make_owner() keeps user_roles + wallets in sync
create or replace function public.make_owner(p_auth_uid uuid)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_user_id uuid;
begin
  if p_auth_uid is null then
    raise exception 'p_auth_uid is required';
  end if;

  update public.users
     set role = 'owner',
         is_active = true,
         updated_at = now()
   where auth_user_id = p_auth_uid or id = p_auth_uid
   returning id into v_user_id;

  if v_user_id is null then
    raise exception 'No existing user found for Auth UID %. Sign the account up first, then run make_owner.', p_auth_uid
      using errcode = 'no_data_found';
  end if;

  insert into public.user_roles (user_id, role) values (v_user_id, 'admin')
  on conflict (user_id) do update set role = 'admin', updated_at = now();

  insert into public.wallets (user_id) values (v_user_id) on conflict (user_id) do nothing;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_user_id, 'owner.grant', 'user', v_user_id::text, jsonb_build_object('auth_uid', p_auth_uid));

  return v_user_id;
end $$;

-- 7. admin_adjust_wallet() respects max_wallet_balance for positive adjustments
create or replace function public.admin_adjust_wallet(p_user uuid, p_amount numeric, p_reference text, p_note text)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_admin uuid := public.app_uid();
  v_cap numeric := public.config_numeric('max_wallet_balance', 50000);
  v_balance numeric;
  v_tx uuid;
  v_ref text := trim(coalesce(p_reference, ''));
begin
  if v_admin is null or not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_user is null or not exists (select 1 from public.users where id = p_user) then raise exception 'INVALID_USER'; end if;
  if p_amount is null or p_amount = 0 then raise exception 'INVALID_AMOUNT'; end if;
  if abs(p_amount) > public.config_numeric('max_topup_amount', 5000) then raise exception 'AMOUNT_OUT_OF_RANGE'; end if;
  if length(trim(coalesce(p_note, ''))) < 5 then raise exception 'NOTE_REQUIRED'; end if;
  if length(v_ref) < 4 or length(v_ref) > 120 then raise exception 'INVALID_REFERENCE'; end if;
  if exists (select 1 from public.wallet_transactions where reference = 'ADJ:' || v_ref) then raise exception 'DUPLICATE_REFERENCE'; end if;

  insert into public.wallets (user_id) values (p_user) on conflict (user_id) do nothing;
  update public.wallets
     set balance = balance + p_amount, version = version + 1, updated_at = now()
   where user_id = p_user
     and balance + p_amount >= 0
     and (p_amount < 0 or balance + p_amount <= v_cap)
   returning balance into v_balance;
  if v_balance is null then
    if p_amount > 0 then raise exception 'BALANCE_CAP_EXCEEDED'; end if;
    raise exception 'INSUFFICIENT_BALANCE';
  end if;

  insert into public.wallet_transactions (user_id, type, amount, balance_after, reference, note, created_by)
  values (p_user, 'adjustment', p_amount, v_balance, 'ADJ:' || v_ref, trim(p_note), v_admin)
  returning id into v_tx;

  insert into public.audit_log (actor_id, action, target_type, target_id, details)
  values (v_admin, 'wallet.adjustment', 'user', p_user::text,
          jsonb_build_object('amount', p_amount, 'reference', v_ref, 'note', trim(p_note), 'transaction', v_tx));
  return jsonb_build_object('transaction_id', v_tx, 'balance', v_balance);
end $$;

-- 8. admin_set_role() preserves users.role = 'owner' when assigning 'admin'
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

  update public.users
     set role = case
           when p_role = 'admin' and role = 'owner' then 'owner'
           when p_role = 'admin' then 'admin'
           when p_role = 'seller' then 'merchant'
           else 'user'
         end,
         updated_at = now()
   where id = p_user;

  insert into public.audit_log (actor_id, action, target_type, target_id, details)
  values (v_admin, 'role.set', 'user', p_user::text, jsonb_build_object('from', v_previous, 'to', p_role));
  return jsonb_build_object('user_id', p_user, 'role', p_role);
end $$;

-- 9. admin_review_topup() returns user_id for cache revalidation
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
  return jsonb_build_object(
    'request_id', p_request,
    'user_id', v_req.user_id,
    'status', case when p_decision = 'approve' then 'approved' else 'rejected' end
  );
end $$;

-- 10. buy_product(): honor active sale_price_cents + return order_number on idempotent replay
create or replace function public.buy_product(p_product uuid, p_idempotency_key text)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.app_uid();
  v_key text := trim(coalesce(p_idempotency_key, ''));
  v_existing public.wallet_transactions;
  v_existing_number text;
  v_product public.products;
  v_shop public.shops;
  v_unit_cents int;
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
    select o.order_number into v_existing_number from public.orders o where o.id::text = v_existing.reference limit 1;
    return jsonb_build_object(
      'order_id', v_existing.reference,
      'order_number', v_existing_number,
      'balance', (select balance from public.wallets where user_id = v_uid),
      'price', abs(v_existing.amount),
      'replayed', true
    );
  end if;

  select * into v_product from public.products where id = p_product and deleted_at is null for update;
  if not found then raise exception 'PRODUCT_NOT_FOUND'; end if;
  if v_product.status <> 'approved' or not v_product.is_active then raise exception 'PRODUCT_INACTIVE'; end if;

  select * into v_shop from public.shops where id = v_product.shop_id;
  if not found or v_shop.status <> 'approved' then raise exception 'SHOP_NOT_APPROVED'; end if;
  if v_shop.owner_id = v_uid then raise exception 'CANNOT_BUY_OWN_PRODUCT'; end if;

  if v_product.is_one_time and exists (
    select 1 from public.orders o
    where coalesce(o.buyer_id, o.user_id) = v_uid and o.product_id = v_product.id and o.status in ('paid', 'completed')) then
    raise exception 'ALREADY_OWNED';
  end if;

  -- Effective price is read from the locked product row (never from the request).
  if v_product.sale_price_cents is not null
     and v_product.sale_price_cents < v_product.price_cents
     and (v_product.sale_starts_at is null or v_product.sale_starts_at <= now())
     and (v_product.sale_ends_at is null or v_product.sale_ends_at > now()) then
    v_unit_cents := v_product.sale_price_cents;
  else
    v_unit_cents := v_product.price_cents;
  end if;

  v_price := round(v_unit_cents::numeric / 100.0, 2);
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
  values (v_number, v_uid, v_uid, v_product.id, 'paid', v_unit_cents, 0, v_unit_cents,
          v_price, coalesce(nullif(v_product.currency, ''), 'EGP'), 'wallet', now(), jsonb_build_object('idempotency_key', v_key))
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
          v_unit_cents, v_unit_cents, 0, v_unit_cents, v_rate,
          round(v_fee * 100)::int, round(v_net * 100)::int)
  returning id into v_order_item;

  insert into public.seller_earnings (shop_id, order_id, amount) values (v_shop.id, v_order, v_net);

  insert into public.commissions (order_item_id, order_id, seller_id, gross_cents, discount_cents, paid_cents,
                                  rate_bps, platform_fee_cents, seller_earning_cents, status, available_at)
  values (v_order_item, v_order, v_product.seller_id, v_unit_cents, 0, v_unit_cents, v_rate,
          round(v_fee * 100)::int, round(v_net * 100)::int, 'pending', now() + (v_hold_days || ' days')::interval)
  on conflict (order_item_id) do nothing;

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

-- 11. record_download(): NULL-safe buyer check, order_items fallback, safe inet cast
create or replace function public.record_download(p_order uuid, p_ip text default null)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.app_uid();
  v_order public.orders;
  v_product_id uuid;
  v_product public.products;
  v_limit int;
  v_ip inet := null;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_order from public.orders where id = p_order for update;
  if not found or coalesce(v_order.buyer_id, v_order.user_id) is distinct from v_uid or v_order.status not in ('paid', 'completed') then
    raise exception 'FORBIDDEN';
  end if;

  v_product_id := v_order.product_id;
  if v_product_id is null then
    select oi.product_id into v_product_id from public.order_items oi
     where oi.order_id = v_order.id and oi.product_id is not null limit 1;
  end if;
  select * into v_product from public.products where id = v_product_id;
  if not found then raise exception 'PRODUCT_NOT_FOUND'; end if;

  v_limit := least(greatest(coalesce(v_product.download_limit, 5), 1), public.config_numeric('max_download_count', 5)::int);
  if v_order.download_count >= v_limit then raise exception 'DOWNLOAD_LIMIT_REACHED'; end if;

  if nullif(trim(coalesce(p_ip, '')), '') is not null then
    begin
      v_ip := trim(p_ip)::inet;
    exception when invalid_text_representation then
      v_ip := null;
    end;
  end if;

  update public.orders set download_count = download_count + 1, updated_at = now() where id = p_order;
  insert into public.download_events (order_id, user_id, product_id, ip)
  values (p_order, v_uid, v_product.id, v_ip);

  return jsonb_build_object(
    'product_id', v_product.id,
    'title', v_product.title,
    'file_url', coalesce(nullif(v_product.download_file_url, ''), v_product.design_files ->> 0, ''),
    'downloads', v_order.download_count + 1,
    'limit', v_limit,
    'ttl_seconds', public.config_numeric('download_url_ttl_seconds', 60)::int
  );
end $$;

-- 12. Tighten products_public_read to approved products only + remove anon select on config
drop policy if exists products_public_read on public.products;
create policy products_public_read on public.products
  for select to anon, authenticated
  using (status = 'approved' and is_active = true and deleted_at is null and public.shop_is_public(shop_id));

drop policy if exists orders_buyer_read on public.orders;
create policy orders_buyer_read on public.orders
  for select to authenticated
  using (coalesce(buyer_id, user_id) = public.app_uid());

revoke select on public.config from anon;

-- Restore public gift token RPC permissions (revoked by 20261220 blanket revoke)
do $$ begin
  if to_regprocedure('public.get_gift_preview_by_token(text)') is not null then
    execute 'grant execute on function public.get_gift_preview_by_token(text) to anon, authenticated';
  end if;
  if to_regprocedure('public.open_gift_by_token(text)') is not null then
    execute 'grant execute on function public.open_gift_by_token(text) to anon, authenticated';
  end if;
  if to_regprocedure('public.react_to_gift_by_token(text, text, text)') is not null then
    execute 'grant execute on function public.react_to_gift_by_token(text, text, text) to anon, authenticated';
  end if;
  if to_regprocedure('public.is_owner()') is not null then
    execute 'grant execute on function public.is_owner() to authenticated';
  end if;
end $$;

-- Ensure admin RPCs stay service_role only after CREATE OR REPLACE
revoke execute on function public.make_owner(uuid) from public, anon, authenticated;
revoke execute on function public.admin_adjust_wallet(uuid, numeric, text, text) from public, anon, authenticated;
revoke execute on function public.admin_set_role(uuid, text) from public, anon, authenticated;
revoke execute on function public.admin_review_topup(uuid, text, text) from public, anon, authenticated;
grant execute on function public.make_owner(uuid) to service_role;
grant execute on function public.admin_adjust_wallet(uuid, numeric, text, text) to service_role;
grant execute on function public.admin_set_role(uuid, text) to service_role;
grant execute on function public.admin_review_topup(uuid, text, text) to service_role;
grant execute on function public.buy_product(uuid, text) to authenticated;
grant execute on function public.record_download(uuid, text) to authenticated;

-- 13. Include image/gif and image/avif in farha-media bucket allowed MIME types
do $$ begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage')
     and to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('farha-media', 'farha-media', false, 10485760, array['image/webp', 'image/png', 'image/jpeg', 'image/gif', 'image/avif', 'application/pdf'])
    on conflict (id) do update
      set public = false,
          file_size_limit = 10485760,
          allowed_mime_types = array['image/webp', 'image/png', 'image/jpeg', 'image/gif', 'image/avif', 'application/pdf'];
  end if;
end $$;

commit;
