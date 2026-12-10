-- =============================================================================
-- FARHA DIGITAL (فرحة ديجيتال) — Multi-Vendor Digital Marketplace Migration
-- Date: 2026-12-11
-- -----------------------------------------------------------------------------
-- Organized, idempotent PostgreSQL / Supabase SQL migration covering:
--   sellers, seller_applications, stores, products, product_categories,
--   orders, order_items, commissions, seller_wallets, wallet_transactions,
--   withdrawal_requests, coupons, coupon_usages, product_reviews.
--
-- Design rules enforced here AND in the Next.js server layer:
--   * Money is integer piastres (cents) of EGP.
--   * Commission / seller earnings are computed ONLY on the server when the
--     owner manually confirms a buyer payment — never from client input.
--   * Wallet balances are mutated only by server-side transactions; RLS gives
--     sellers READ-ONLY access to their own financial rows and NO write policy.
--   * A payment screenshot is NOT payment confirmation; orders stay "pending"
--     until an owner/admin flips them to "paid".
--   * Every seller is isolated by seller_id derived from the session user.
--
-- This migration is additive and safe on top of supabase/schema.sql (the
-- existing FAROHAA gift platform): it never drops user/product/gift data.
-- Run with:  supabase db push   OR   psql "$DATABASE_URL" -f this-file
-- =============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------------------------------------------------------------------------
-- 0. Shared updated_at trigger
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.farha_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ===========================================================================
-- 1. product_categories (marketplace occasions)
-- ===========================================================================
CREATE TABLE IF NOT EXISTS public.product_categories (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug        text NOT NULL UNIQUE,
  name_ar     text NOT NULL,
  description text NOT NULL DEFAULT '',
  icon        text NOT NULL DEFAULT '🎁',
  sort_order  integer NOT NULL DEFAULT 0,
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS product_categories_active_sort_idx
  ON public.product_categories (is_active, sort_order);

DROP TRIGGER IF EXISTS trg_product_categories_touch ON public.product_categories;
CREATE TRIGGER trg_product_categories_touch BEFORE UPDATE ON public.product_categories
  FOR EACH ROW EXECUTE FUNCTION public.farha_touch_updated_at();

-- ===========================================================================
-- 2. seller_applications
-- ===========================================================================
CREATE TABLE IF NOT EXISTS public.seller_applications (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  store_name        text NOT NULL,
  store_slug        text NOT NULL DEFAULT '',
  store_description text NOT NULL DEFAULT '',
  logo_url          text NOT NULL DEFAULT '',
  phone             text NOT NULL DEFAULT '',
  category_id       uuid REFERENCES public.product_categories(id) ON DELETE SET NULL,
  status            text NOT NULL DEFAULT 'pending'
                      CHECK (status IN ('pending','approved','suspended','rejected')),
  review_note       text NOT NULL DEFAULT '',
  reviewed_by       uuid REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_at       timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS seller_applications_user_idx ON public.seller_applications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS seller_applications_status_idx ON public.seller_applications (status, created_at DESC);

-- ===========================================================================
-- 3. sellers (1:1 with users; operational + commission identity)
-- ===========================================================================
CREATE TABLE IF NOT EXISTS public.sellers (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              uuid NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  application_id       uuid REFERENCES public.seller_applications(id) ON DELETE SET NULL,
  status               text NOT NULL DEFAULT 'pending'
                         CHECK (status IN ('pending','approved','suspended','rejected')),
  display_name         text NOT NULL,
  commission_rate_bps  integer CHECK (commission_rate_bps IS NULL OR (commission_rate_bps BETWEEN 0 AND 9000)),
  phone                text NOT NULL DEFAULT '',
  payout_method        text NOT NULL DEFAULT 'instapay',
  payout_details       text NOT NULL DEFAULT '',
  payout_account_name  text NOT NULL DEFAULT '',
  rating_avg           integer NOT NULL DEFAULT 0,   -- rating * 100
  reviews_count        integer NOT NULL DEFAULT 0,
  total_sales_cents    integer NOT NULL DEFAULT 0,
  total_orders         integer NOT NULL DEFAULT 0,
  suspended_reason     text NOT NULL DEFAULT '',
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sellers_status_idx ON public.sellers (status);

-- ===========================================================================
-- 4. stores (independent public storefront per seller)
-- ===========================================================================
CREATE TABLE IF NOT EXISTS public.stores (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id     uuid NOT NULL UNIQUE REFERENCES public.sellers(id) ON DELETE CASCADE,
  slug          text NOT NULL UNIQUE,
  name          text NOT NULL,
  tagline       text NOT NULL DEFAULT '',
  description   text NOT NULL DEFAULT '',
  logo_url      text NOT NULL DEFAULT '',
  cover_url     text NOT NULL DEFAULT '',
  category_id   uuid REFERENCES public.product_categories(id) ON DELETE SET NULL,
  theme         jsonb NOT NULL DEFAULT '{}'::jsonb,
  rating_avg    integer NOT NULL DEFAULT 0,
  reviews_count integer NOT NULL DEFAULT 0,
  products_count integer NOT NULL DEFAULT 0,
  is_active     boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS stores_active_slug_idx ON public.stores (is_active, slug);

-- ===========================================================================
-- 5. products (digital gifts listed by sellers)
-- ===========================================================================
CREATE TABLE IF NOT EXISTS public.products (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id               uuid NOT NULL REFERENCES public.sellers(id) ON DELETE CASCADE,
  store_id                uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  category_id             uuid REFERENCES public.product_categories(id) ON DELETE SET NULL,
  title                   text NOT NULL,
  slug                    text NOT NULL UNIQUE,
  subtitle                text NOT NULL DEFAULT '',
  description             text NOT NULL DEFAULT '',
  features                jsonb NOT NULL DEFAULT '[]'::jsonb,
  price_cents             integer NOT NULL DEFAULT 0 CHECK (price_cents >= 0),
  discount_price_cents    integer NOT NULL DEFAULT 0 CHECK (discount_price_cents >= 0),
  sale_ends_at            timestamptz,
  currency                text NOT NULL DEFAULT 'EGP',
  cover_url               text NOT NULL DEFAULT '',
  images                  jsonb NOT NULL DEFAULT '[]'::jsonb,
  preview_video_url       text NOT NULL DEFAULT '',
  preview_template_id     text,
  customizable_designs    jsonb NOT NULL DEFAULT '[]'::jsonb,
  customization_schema    jsonb NOT NULL DEFAULT '{}'::jsonb,
  status                  text NOT NULL DEFAULT 'pending'
                            CHECK (status IN ('draft','pending','approved','rejected','archived')),
  rejection_reason        text NOT NULL DEFAULT '',
  is_active               boolean NOT NULL DEFAULT true,
  sales_count             integer NOT NULL DEFAULT 0,
  rating_avg              integer NOT NULL DEFAULT 0,
  reviews_count           integer NOT NULL DEFAULT 0,
  published_at            timestamptz,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS products_seller_idx ON public.products (seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS products_store_idx ON public.products (store_id);
CREATE INDEX IF NOT EXISTS products_category_idx ON public.products (category_id);
CREATE INDEX IF NOT EXISTS products_status_active_idx ON public.products (status, is_active, created_at DESC);
CREATE INDEX IF NOT EXISTS products_price_idx ON public.products (price_cents);

-- ===========================================================================
-- 6. orders — extends the EXISTING FAROHAA orders table additively
-- ===========================================================================
CREATE TABLE IF NOT EXISTS public.orders (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number       text NOT NULL UNIQUE,
  user_id            uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  status             text NOT NULL DEFAULT 'pending',
  subtotal_cents     integer NOT NULL DEFAULT 0,
  discount_cents     integer NOT NULL DEFAULT 0,
  total_cents        integer NOT NULL DEFAULT 0,
  currency           text NOT NULL DEFAULT 'EGP',
  payment_provider   text NOT NULL DEFAULT '',
  payment_reference  text NOT NULL DEFAULT '',
  metadata           jsonb NOT NULL DEFAULT '{}'::jsonb,
  paid_at            timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS source               text NOT NULL DEFAULT 'gift'; -- gift | marketplace
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS seller_id            uuid;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS buyer_name           text NOT NULL DEFAULT '';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS buyer_phone          text NOT NULL DEFAULT '';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS coupon_id            uuid;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS coupon_code          text NOT NULL DEFAULT '';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_method       text NOT NULL DEFAULT 'manual';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_proof_url    text NOT NULL DEFAULT '';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_proof_note   text NOT NULL DEFAULT '';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_reviewed_by  uuid;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_reviewed_at  timestamptz;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS admin_note           text NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS orders_user_created_idx ON public.orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_status_idx ON public.orders (status);
CREATE INDEX IF NOT EXISTS orders_seller_idx ON public.orders (seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_source_idx ON public.orders (source, created_at DESC);

-- ===========================================================================
-- 7. order_items — extends the EXISTING FAROHAA order_items table
-- ===========================================================================
CREATE TABLE IF NOT EXISTS public.order_items (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id        uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  item_type       text NOT NULL,
  title           text NOT NULL,
  quantity        integer NOT NULL DEFAULT 1,
  unit_price_cents integer NOT NULL DEFAULT 0,
  total_cents     integer NOT NULL DEFAULT 0,
  created_at      timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS seller_id                  uuid;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS store_id                   uuid;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS product_id                 uuid;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS product_slug               text NOT NULL DEFAULT '';
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS customization              jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS design_selection           jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS delivery_status            text NOT NULL DEFAULT 'pending';
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS delivery_note              text NOT NULL DEFAULT '';
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS gift_token                 text NOT NULL DEFAULT '';
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS delivered_at               timestamptz;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS commission_rate_bps        integer NOT NULL DEFAULT 0;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS platform_commission_cents  integer NOT NULL DEFAULT 0;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS seller_earnings_cents      integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS order_items_order_idx ON public.order_items (order_id);
CREATE INDEX IF NOT EXISTS order_items_seller_idx ON public.order_items (seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS order_items_product_idx ON public.order_items (product_id);
CREATE INDEX IF NOT EXISTS order_items_delivery_idx ON public.order_items (delivery_status);

-- ===========================================================================
-- 8. commissions (one immutable server-computed row per marketplace item)
-- ===========================================================================
CREATE TABLE IF NOT EXISTS public.commissions (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id               uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  order_item_id          uuid NOT NULL UNIQUE REFERENCES public.order_items(id) ON DELETE CASCADE,
  seller_id              uuid NOT NULL REFERENCES public.sellers(id) ON DELETE CASCADE,
  gross_cents            integer NOT NULL,
  commission_rate_bps    integer NOT NULL,
  platform_fee_cents     integer NOT NULL,
  seller_earnings_cents  integer NOT NULL,
  status                 text NOT NULL DEFAULT 'recorded' CHECK (status IN ('recorded','settled','reversed')),
  created_at             timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS commissions_order_idx ON public.commissions (order_id);
CREATE INDEX IF NOT EXISTS commissions_seller_idx ON public.commissions (seller_id, created_at DESC);

-- ===========================================================================
-- 9. seller_wallets (one per seller; server-mutated only)
-- ===========================================================================
CREATE TABLE IF NOT EXISTS public.seller_wallets (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id               uuid NOT NULL UNIQUE REFERENCES public.sellers(id) ON DELETE CASCADE,
  pending_cents           integer NOT NULL DEFAULT 0,
  available_cents         integer NOT NULL DEFAULT 0,
  held_cents              integer NOT NULL DEFAULT 0,
  withdrawn_cents         integer NOT NULL DEFAULT 0,
  total_earned_cents      integer NOT NULL DEFAULT 0,
  total_commission_cents  integer NOT NULL DEFAULT 0,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now()
);

-- ===========================================================================
-- 10. wallet_transactions (append-only ledger)
-- ===========================================================================
CREATE TABLE IF NOT EXISTS public.wallet_transactions (
  id                              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_id                       uuid NOT NULL REFERENCES public.seller_wallets(id) ON DELETE CASCADE,
  seller_id                       uuid NOT NULL REFERENCES public.sellers(id) ON DELETE CASCADE,
  type                            text NOT NULL,
  direction                       text NOT NULL CHECK (direction IN ('credit','debit')),
  amount_cents                    integer NOT NULL CHECK (amount_cents >= 0),
  balance_available_after_cents   integer NOT NULL DEFAULT 0,
  balance_pending_after_cents     integer NOT NULL DEFAULT 0,
  ref_type                        text NOT NULL DEFAULT '',
  ref_id                          text NOT NULL DEFAULT '',
  note                            text NOT NULL DEFAULT '',
  created_by                      uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at                      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wallet_tx_wallet_idx ON public.wallet_transactions (wallet_id, created_at DESC);
CREATE INDEX IF NOT EXISTS wallet_tx_seller_idx ON public.wallet_transactions (seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS wallet_tx_type_idx ON public.wallet_transactions (type);

-- ===========================================================================
-- 11. withdrawal_requests (manual owner review/payout)
-- ===========================================================================
CREATE TABLE IF NOT EXISTS public.withdrawal_requests (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id          uuid NOT NULL REFERENCES public.sellers(id) ON DELETE CASCADE,
  wallet_id          uuid NOT NULL REFERENCES public.seller_wallets(id) ON DELETE CASCADE,
  amount_cents       integer NOT NULL CHECK (amount_cents > 0),
  method             text NOT NULL DEFAULT 'instapay',
  account_details    text NOT NULL DEFAULT '',
  account_name       text NOT NULL DEFAULT '',
  status             text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','rejected')),
  admin_note         text NOT NULL DEFAULT '',
  transfer_reference text NOT NULL DEFAULT '',
  reviewed_by        uuid REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_at        timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS withdrawals_seller_idx ON public.withdrawal_requests (seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS withdrawals_status_idx ON public.withdrawal_requests (status, created_at DESC);

-- ===========================================================================
-- 12. coupons (platform-wide OR seller-scoped)
-- ===========================================================================
CREATE TABLE IF NOT EXISTS public.coupons (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code              text NOT NULL UNIQUE,
  scope             text NOT NULL DEFAULT 'platform' CHECK (scope IN ('platform','seller')),
  seller_id         uuid REFERENCES public.sellers(id) ON DELETE CASCADE,
  discount_type     text NOT NULL DEFAULT 'percent' CHECK (discount_type IN ('percent','fixed')),
  discount_value    integer NOT NULL DEFAULT 0,
  min_purchase_cents integer NOT NULL DEFAULT 0,
  max_discount_cents integer NOT NULL DEFAULT 0,
  starts_at         timestamptz,
  expires_at        timestamptz,
  usage_limit       integer,
  used_count        integer NOT NULL DEFAULT 0,
  per_user_limit    integer NOT NULL DEFAULT 1,
  product_ids       jsonb NOT NULL DEFAULT '[]'::jsonb,
  category_ids      jsonb NOT NULL DEFAULT '[]'::jsonb,
  description       text NOT NULL DEFAULT '',
  status            text NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
  created_by        uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS coupons_seller_idx ON public.coupons (seller_id);
CREATE INDEX IF NOT EXISTS coupons_status_idx ON public.coupons (status, expires_at);

-- ===========================================================================
-- 13. coupon_usages (one redemption per order)
-- ===========================================================================
CREATE TABLE IF NOT EXISTS public.coupon_usages (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id      uuid NOT NULL REFERENCES public.coupons(id) ON DELETE CASCADE,
  order_id       uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  user_id        uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  seller_id      uuid REFERENCES public.sellers(id) ON DELETE SET NULL,
  discount_cents integer NOT NULL DEFAULT 0,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS coupon_usages_coupon_order_uq ON public.coupon_usages (coupon_id, order_id);
CREATE INDEX IF NOT EXISTS coupon_usages_coupon_idx ON public.coupon_usages (coupon_id);
CREATE INDEX IF NOT EXISTS coupon_usages_user_idx ON public.coupon_usages (user_id, coupon_id);

-- ===========================================================================
-- 14. product_reviews (verified-purchase; one per order item)
-- ===========================================================================
CREATE TABLE IF NOT EXISTS public.product_reviews (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id       uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  user_id          uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  seller_id        uuid NOT NULL REFERENCES public.sellers(id) ON DELETE CASCADE,
  order_item_id    uuid NOT NULL UNIQUE REFERENCES public.order_items(id) ON DELETE CASCADE,
  rating           integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title            text NOT NULL DEFAULT '',
  comment          text NOT NULL DEFAULT '',
  seller_reply     text NOT NULL DEFAULT '',
  seller_replied_at timestamptz,
  is_visible       boolean NOT NULL DEFAULT true,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS product_reviews_product_idx ON public.product_reviews (product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS product_reviews_seller_idx ON public.product_reviews (seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS product_reviews_user_idx ON public.product_reviews (user_id);

DROP TRIGGER IF EXISTS trg_products_touch ON public.products;
CREATE TRIGGER trg_products_touch BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.farha_touch_updated_at();
DROP TRIGGER IF EXISTS trg_stores_touch ON public.stores;
CREATE TRIGGER trg_stores_touch BEFORE UPDATE ON public.stores
  FOR EACH ROW EXECUTE FUNCTION public.farha_touch_updated_at();
DROP TRIGGER IF EXISTS trg_sellers_touch ON public.sellers;
CREATE TRIGGER trg_sellers_touch BEFORE UPDATE ON public.sellers
  FOR EACH ROW EXECUTE FUNCTION public.farha_touch_updated_at();
DROP TRIGGER IF EXISTS trg_coupons_touch ON public.coupons;
CREATE TRIGGER trg_coupons_touch BEFORE UPDATE ON public.coupons
  FOR EACH ROW EXECUTE FUNCTION public.farha_touch_updated_at();

-- ===========================================================================
-- 15. ROW LEVEL SECURITY
-- The Next.js server uses the privileged Postgres connection (which bypasses
-- RLS) and enforces isolation in server actions. These policies additionally
-- protect direct Supabase/PostgREST access per the marketplace contract.
-- ===========================================================================

ALTER TABLE public.product_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seller_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sellers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seller_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.withdrawal_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_usages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_reviews ENABLE ROW LEVEL SECURITY;

-- Helper: true when the authenticated Supabase user is an owner/admin profile.
CREATE OR REPLACE FUNCTION public.farha_is_owner()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.auth_user_id = auth.uid() AND u.role IN ('owner','admin') AND u.is_active = true
  );
$$;

-- Helper: seller id(s) owned by the authenticated user.
CREATE OR REPLACE FUNCTION public.farha_my_seller_ids()
RETURNS SETOF uuid
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT s.id FROM public.sellers s
  JOIN public.users u ON u.id = s.user_id
  WHERE u.auth_user_id = auth.uid();
$$;

-- ---- product_categories: public read --------------------------------------
DROP POLICY IF EXISTS "categories_public_read" ON public.product_categories;
CREATE POLICY "categories_public_read" ON public.product_categories FOR SELECT
  USING (is_active = true OR public.farha_is_owner());
DROP POLICY IF EXISTS "categories_owner_write" ON public.product_categories;
CREATE POLICY "categories_owner_write" ON public.product_categories FOR ALL
  USING (public.farha_is_owner()) WITH CHECK (public.farha_is_owner());

-- ---- seller_applications: owner user + platform owner ---------------------
DROP POLICY IF EXISTS "applications_select_own" ON public.seller_applications;
CREATE POLICY "applications_select_own" ON public.seller_applications FOR SELECT
  USING (user_id IN (SELECT id FROM public.users WHERE auth_user_id = auth.uid()) OR public.farha_is_owner());
DROP POLICY IF EXISTS "applications_insert_own" ON public.seller_applications;
CREATE POLICY "applications_insert_own" ON public.seller_applications FOR INSERT
  WITH CHECK (user_id IN (SELECT id FROM public.users WHERE auth_user_id = auth.uid()));
DROP POLICY IF EXISTS "applications_owner_update" ON public.seller_applications;
CREATE POLICY "applications_owner_update" ON public.seller_applications FOR UPDATE
  USING (public.farha_is_owner()) WITH CHECK (public.farha_is_owner());

-- ---- sellers: public approved read; own read; owner all -------------------
DROP POLICY IF EXISTS "sellers_public_read" ON public.sellers;
CREATE POLICY "sellers_public_read" ON public.sellers FOR SELECT
  USING (status = 'approved' OR user_id IN (SELECT id FROM public.users WHERE auth_user_id = auth.uid()) OR public.farha_is_owner());
DROP POLICY IF EXISTS "sellers_owner_all" ON public.sellers;
CREATE POLICY "sellers_owner_all" ON public.sellers FOR ALL
  USING (public.farha_is_owner()) WITH CHECK (public.farha_is_owner());
-- NOTE: sellers have NO self UPDATE policy: commission/status/wallet fields are
-- managed exclusively by the server with the privileged connection.

-- ---- stores: public active read; seller manages own; owner all ------------
DROP POLICY IF EXISTS "stores_public_read" ON public.stores;
CREATE POLICY "stores_public_read" ON public.stores FOR SELECT
  USING (is_active = true OR seller_id IN (SELECT public.farha_my_seller_ids()) OR public.farha_is_owner());
DROP POLICY IF EXISTS "stores_seller_update" ON public.stores;
CREATE POLICY "stores_seller_update" ON public.stores FOR UPDATE
  USING (seller_id IN (SELECT public.farha_my_seller_ids()))
  WITH CHECK (seller_id IN (SELECT public.farha_my_seller_ids()));
DROP POLICY IF EXISTS "stores_owner_all" ON public.stores;
CREATE POLICY "stores_owner_all" ON public.stores FOR ALL
  USING (public.farha_is_owner()) WITH CHECK (public.farha_is_owner());

-- ---- products: public approved read; seller full own; owner all -----------
DROP POLICY IF EXISTS "products_public_read" ON public.products;
CREATE POLICY "products_public_read" ON public.products FOR SELECT
  USING ((status = 'approved' AND is_active = true)
         OR seller_id IN (SELECT public.farha_my_seller_ids())
         OR public.farha_is_owner());
DROP POLICY IF EXISTS "products_seller_insert" ON public.products;
CREATE POLICY "products_seller_insert" ON public.products FOR INSERT
  WITH CHECK (seller_id IN (SELECT public.farha_my_seller_ids()));
DROP POLICY IF EXISTS "products_seller_update" ON public.products;
CREATE POLICY "products_seller_update" ON public.products FOR UPDATE
  USING (seller_id IN (SELECT public.farha_my_seller_ids()))
  WITH CHECK (seller_id IN (SELECT public.farha_my_seller_ids()));
DROP POLICY IF EXISTS "products_seller_delete" ON public.products;
CREATE POLICY "products_seller_delete" ON public.products FOR DELETE
  USING (seller_id IN (SELECT public.farha_my_seller_ids()));
DROP POLICY IF EXISTS "products_owner_all" ON public.products;
CREATE POLICY "products_owner_all" ON public.products FOR ALL
  USING (public.farha_is_owner()) WITH CHECK (public.farha_is_owner());

-- ---- orders: buyer own; seller own rows; owner all ------------------------
DROP POLICY IF EXISTS "orders_buyer_select" ON public.orders;
CREATE POLICY "orders_buyer_select" ON public.orders FOR SELECT
  USING (user_id IN (SELECT id FROM public.users WHERE auth_user_id = auth.uid())
         OR seller_id IN (SELECT public.farha_my_seller_ids())
         OR public.farha_is_owner());
DROP POLICY IF EXISTS "orders_buyer_insert" ON public.orders;
CREATE POLICY "orders_buyer_insert" ON public.orders FOR INSERT
  WITH CHECK (user_id IN (SELECT id FROM public.users WHERE auth_user_id = auth.uid()));
-- No client UPDATE policy: payment confirmation/status changes are server-only.
DROP POLICY IF EXISTS "orders_owner_all" ON public.orders;
CREATE POLICY "orders_owner_all" ON public.orders FOR ALL
  USING (public.farha_is_owner()) WITH CHECK (public.farha_is_owner());

-- ---- order_items: read via buyer/seller/owner; writes server-only ---------
DROP POLICY IF EXISTS "order_items_select" ON public.order_items;
CREATE POLICY "order_items_select" ON public.order_items FOR SELECT
  USING (
    order_id IN (
      SELECT o.id FROM public.orders o
      WHERE o.user_id IN (SELECT id FROM public.users WHERE auth_user_id = auth.uid())
         OR o.seller_id IN (SELECT public.farha_my_seller_ids())
    )
    OR seller_id IN (SELECT public.farha_my_seller_ids())
    OR public.farha_is_owner()
  );
DROP POLICY IF EXISTS "order_items_owner_all" ON public.order_items;
CREATE POLICY "order_items_owner_all" ON public.order_items FOR ALL
  USING (public.farha_is_owner()) WITH CHECK (public.farha_is_owner());

-- ---- commissions / wallets / ledger / withdrawals: read-only for sellers --
DROP POLICY IF EXISTS "commissions_select" ON public.commissions;
CREATE POLICY "commissions_select" ON public.commissions FOR SELECT
  USING (seller_id IN (SELECT public.farha_my_seller_ids()) OR public.farha_is_owner());
DROP POLICY IF EXISTS "commissions_owner_all" ON public.commissions;
CREATE POLICY "commissions_owner_all" ON public.commissions FOR ALL
  USING (public.farha_is_owner()) WITH CHECK (public.farha_is_owner());

DROP POLICY IF EXISTS "wallets_select_own" ON public.seller_wallets;
CREATE POLICY "wallets_select_own" ON public.seller_wallets FOR SELECT
  USING (seller_id IN (SELECT public.farha_my_seller_ids()) OR public.farha_is_owner());
-- Intentionally NO INSERT/UPDATE policy for sellers: balances are server-managed.
DROP POLICY IF EXISTS "wallets_owner_all" ON public.seller_wallets;
CREATE POLICY "wallets_owner_all" ON public.seller_wallets FOR ALL
  USING (public.farha_is_owner()) WITH CHECK (public.farha_is_owner());

DROP POLICY IF EXISTS "wallet_tx_select" ON public.wallet_transactions;
CREATE POLICY "wallet_tx_select" ON public.wallet_transactions FOR SELECT
  USING (seller_id IN (SELECT public.farha_my_seller_ids()) OR public.farha_is_owner());
DROP POLICY IF EXISTS "wallet_tx_owner_all" ON public.wallet_transactions;
CREATE POLICY "wallet_tx_owner_all" ON public.wallet_transactions FOR ALL
  USING (public.farha_is_owner()) WITH CHECK (public.farha_is_owner());

DROP POLICY IF EXISTS "withdrawals_select_own" ON public.withdrawal_requests;
CREATE POLICY "withdrawals_select_own" ON public.withdrawal_requests FOR SELECT
  USING (seller_id IN (SELECT public.farha_my_seller_ids()) OR public.farha_is_owner());
DROP POLICY IF EXISTS "withdrawals_insert_own" ON public.withdrawal_requests;
CREATE POLICY "withdrawals_insert_own" ON public.withdrawal_requests FOR INSERT
  WITH CHECK (seller_id IN (SELECT public.farha_my_seller_ids()));
-- Approval/rejection (UPDATE) is owner/server-only.
DROP POLICY IF EXISTS "withdrawals_owner_update" ON public.withdrawal_requests;
CREATE POLICY "withdrawals_owner_update" ON public.withdrawal_requests FOR UPDATE
  USING (public.farha_is_owner()) WITH CHECK (public.farha_is_owner());

-- ---- coupons: public active read; seller own; owner all -------------------
DROP POLICY IF EXISTS "coupons_public_read" ON public.coupons;
CREATE POLICY "coupons_public_read" ON public.coupons FOR SELECT
  USING (status = 'active' OR seller_id IN (SELECT public.farha_my_seller_ids()) OR public.farha_is_owner());
DROP POLICY IF EXISTS "coupons_seller_write" ON public.coupons;
CREATE POLICY "coupons_seller_write" ON public.coupons FOR ALL
  USING (seller_id IN (SELECT public.farha_my_seller_ids()))
  WITH CHECK (seller_id IN (SELECT public.farha_my_seller_ids()));
DROP POLICY IF EXISTS "coupons_owner_all" ON public.coupons;
CREATE POLICY "coupons_owner_all" ON public.coupons FOR ALL
  USING (public.farha_is_owner()) WITH CHECK (public.farha_is_owner());

-- ---- coupon_usages: own read; owner all; inserts server-only -------------
DROP POLICY IF EXISTS "coupon_usages_select_own" ON public.coupon_usages;
CREATE POLICY "coupon_usages_select_own" ON public.coupon_usages FOR SELECT
  USING (user_id IN (SELECT id FROM public.users WHERE auth_user_id = auth.uid()) OR public.farha_is_owner());
DROP POLICY IF EXISTS "coupon_usages_owner_all" ON public.coupon_usages;
CREATE POLICY "coupon_usages_owner_all" ON public.coupon_usages FOR ALL
  USING (public.farha_is_owner()) WITH CHECK (public.farha_is_owner());

-- ---- product_reviews: public read; verified buyer insert; seller reply ----
DROP POLICY IF EXISTS "reviews_public_read" ON public.product_reviews;
CREATE POLICY "reviews_public_read" ON public.product_reviews FOR SELECT
  USING (is_visible = true OR seller_id IN (SELECT public.farha_my_seller_ids()) OR public.farha_is_owner());
DROP POLICY IF EXISTS "reviews_insert_verified" ON public.product_reviews;
CREATE POLICY "reviews_insert_verified" ON public.product_reviews FOR INSERT
  WITH CHECK (
    user_id IN (SELECT id FROM public.users WHERE auth_user_id = auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.order_items oi
      JOIN public.orders o ON o.id = oi.order_id
      WHERE oi.id = order_item_id AND oi.product_id = product_reviews.product_id
        AND o.user_id IN (SELECT id FROM public.users WHERE auth_user_id = auth.uid())
        AND o.status = 'paid'
    )
  );
DROP POLICY IF EXISTS "reviews_seller_reply" ON public.product_reviews;
CREATE POLICY "reviews_seller_reply" ON public.product_reviews FOR UPDATE
  USING (seller_id IN (SELECT public.farha_my_seller_ids()))
  WITH CHECK (seller_id IN (SELECT public.farha_my_seller_ids()));
DROP POLICY IF EXISTS "reviews_owner_all" ON public.product_reviews;
CREATE POLICY "reviews_owner_all" ON public.product_reviews FOR ALL
  USING (public.farha_is_owner()) WITH CHECK (public.farha_is_owner());

COMMIT;

-- =============================================================================
-- End of migration. After applying, seed baseline data optionally with:
--   node --env-file=.env scripts/seed-marketplace.mjs
-- =============================================================================
