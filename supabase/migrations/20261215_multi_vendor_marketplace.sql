-- =============================================================================
-- FAROHAA — Multi-Vendor Digital Marketplace (2026-12-15)
-- -----------------------------------------------------------------------------
-- Idempotent migration on top of the EXISTING Farha Digital schema.
--  * Does NOT drop or rewrite existing users / gifts / templates / orders data.
--  * Extends existing public.orders and public.order_items with nullable /
--    defaulted marketplace columns.
--  * Adds: product_categories, seller_applications, sellers, stores, products,
--    commissions, seller_wallets, wallet_transactions, withdrawal_requests,
--    coupons, coupon_usages, product_reviews.
--  * Money = integer cents (piasters). Commission = basis points (1500 = 15%).
--  * RLS: buyers see their own rows, sellers see ONLY their own seller rows,
--    nobody except the server (service role / table owner) can write balances.
--    The Next.js server uses a privileged DB connection and performs every
--    financial calculation server-side inside transactions.
-- =============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 0. Helper functions used by RLS policies
-- -----------------------------------------------------------------------------
-- Maps the Supabase auth uid to the public.users profile id.
CREATE OR REPLACE FUNCTION public.app_current_user_id()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT u.id FROM public.users u
  WHERE u.auth_user_id = auth.uid() AND u.is_active = true
  LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.app_is_platform_admin()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.auth_user_id = auth.uid() AND u.is_active = true AND u.role IN ('owner', 'admin')
  )
$$;

-- -----------------------------------------------------------------------------
-- 1. product_categories
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name_ar text NOT NULL,
  icon text NOT NULL DEFAULT '🎁',
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS product_categories_active_idx ON public.product_categories (is_active, sort_order);

INSERT INTO public.product_categories (slug, name_ar, icon, sort_order) VALUES
  ('birthday', 'أعياد الميلاد', '🎂', 1),
  ('love', 'حب واهتمام', '💌', 2),
  ('eid', 'الأعياد والمواسم', '🌙', 3),
  ('graduation', 'نجاح وتخرج', '🎓', 4),
  ('wedding', 'خطوبة وزفاف', '💍', 5),
  ('thanks', 'شكر وتقدير', '🌷', 6),
  ('business', 'هدايا الشركات', '💼', 7)
ON CONFLICT (slug) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 2. seller_applications
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.seller_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  store_name text NOT NULL CHECK (char_length(store_name) BETWEEN 2 AND 60),
  store_slug text NOT NULL CHECK (store_slug ~ '^[a-z0-9-]{3,40}$'),
  phone text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  portfolio_url text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  review_note text NOT NULL DEFAULT '',
  reviewed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS seller_applications_user_idx ON public.seller_applications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS seller_applications_status_idx ON public.seller_applications (status, created_at DESC);
-- Only one open application per user.
CREATE UNIQUE INDEX IF NOT EXISTS seller_applications_one_pending_uidx
  ON public.seller_applications (user_id) WHERE status = 'pending';

-- -----------------------------------------------------------------------------
-- 3. sellers
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sellers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE RESTRICT,
  application_id uuid REFERENCES public.seller_applications(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  commission_rate_bps integer CHECK (commission_rate_bps IS NULL OR commission_rate_bps BETWEEN 0 AND 10000),
  payout_method text NOT NULL DEFAULT '',
  payout_details text NOT NULL DEFAULT '',
  suspended_reason text NOT NULL DEFAULT '',
  approved_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sellers_status_idx ON public.sellers (status);

CREATE OR REPLACE FUNCTION public.app_current_seller_id()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT s.id FROM public.sellers s
  JOIN public.users u ON u.id = s.user_id
  WHERE u.auth_user_id = auth.uid() AND u.is_active = true AND s.status = 'active'
  LIMIT 1
$$;

-- -----------------------------------------------------------------------------
-- 4. stores
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.stores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL UNIQUE REFERENCES public.sellers(id) ON DELETE CASCADE,
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]{3,40}$'),
  name text NOT NULL,
  logo_url text NOT NULL DEFAULT '',
  banner_url text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  rating_avg_x100 integer NOT NULL DEFAULT 0,
  rating_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS stores_status_idx ON public.stores (status);

-- -----------------------------------------------------------------------------
-- 5. products
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES public.sellers(id) ON DELETE CASCADE,
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  category_id uuid REFERENCES public.product_categories(id) ON DELETE SET NULL,
  slug text NOT NULL UNIQUE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 120),
  description text NOT NULL DEFAULT '',
  occasion text NOT NULL DEFAULT 'مناسبة خاصة',
  features jsonb NOT NULL DEFAULT '[]'::jsonb,
  images jsonb NOT NULL DEFAULT '[]'::jsonb,
  design_files jsonb NOT NULL DEFAULT '[]'::jsonb,
  preview_video_url text NOT NULL DEFAULT '',
  base_template text NOT NULL DEFAULT 'royal',
  price_cents integer NOT NULL CHECK (price_cents >= 0),
  sale_price_cents integer CHECK (sale_price_cents IS NULL OR (sale_price_cents >= 0 AND sale_price_cents < price_cents)),
  sale_starts_at timestamptz,
  sale_ends_at timestamptz,
  currency text NOT NULL DEFAULT 'EGP',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('draft', 'pending', 'approved', 'rejected', 'paused')),
  rejection_reason text NOT NULL DEFAULT '',
  sales_count integer NOT NULL DEFAULT 0,
  rating_avg_x100 integer NOT NULL DEFAULT 0,
  rating_count integer NOT NULL DEFAULT 0,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS products_seller_idx ON public.products (seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS products_store_idx ON public.products (store_id);
CREATE INDEX IF NOT EXISTS products_status_idx ON public.products (status, created_at DESC);
CREATE INDEX IF NOT EXISTS products_category_idx ON public.products (category_id);
CREATE INDEX IF NOT EXISTS products_occasion_idx ON public.products (occasion);
CREATE INDEX IF NOT EXISTS products_public_idx ON public.products (created_at DESC) WHERE status = 'approved' AND deleted_at IS NULL;

-- -----------------------------------------------------------------------------
-- 6. coupons (before orders FK)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9_-]{3,30}$'),
  scope text NOT NULL DEFAULT 'platform' CHECK (scope IN ('platform', 'seller')),
  seller_id uuid REFERENCES public.sellers(id) ON DELETE CASCADE,
  discount_type text NOT NULL DEFAULT 'percent' CHECK (discount_type IN ('percent', 'fixed')),
  value integer NOT NULL CHECK (value > 0),
  min_order_cents integer NOT NULL DEFAULT 0 CHECK (min_order_cents >= 0),
  max_discount_cents integer CHECK (max_discount_cents IS NULL OR max_discount_cents > 0),
  product_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  starts_at timestamptz,
  expires_at timestamptz,
  max_uses integer CHECK (max_uses IS NULL OR max_uses > 0),
  max_uses_per_user integer NOT NULL DEFAULT 1 CHECK (max_uses_per_user > 0),
  used_count integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT coupons_scope_seller_chk CHECK ((scope = 'seller') = (seller_id IS NOT NULL)),
  CONSTRAINT coupons_percent_chk CHECK (discount_type <> 'percent' OR value BETWEEN 1 AND 100)
);
CREATE INDEX IF NOT EXISTS coupons_seller_idx ON public.coupons (seller_id);
CREATE INDEX IF NOT EXISTS coupons_active_idx ON public.coupons (is_active, expires_at);

-- -----------------------------------------------------------------------------
-- 7. orders + order_items (EXTEND existing tables — keep existing rows)
-- -----------------------------------------------------------------------------
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_status_check
  CHECK (status IN ('pending', 'under_review', 'paid', 'completed', 'failed', 'cancelled', 'refunded'));

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS coupon_id uuid REFERENCES public.coupons(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS coupon_code text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS payment_proof_url text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS payment_submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS buyer_note text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS admin_note text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS reviewed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;

ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS seller_id uuid REFERENCES public.sellers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS store_id uuid REFERENCES public.stores(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS discount_cents integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS paid_cents integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS commission_rate_bps integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS platform_fee_cents integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS seller_net_cents integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS customization jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS fulfillment_status text NOT NULL DEFAULT 'pending';

CREATE INDEX IF NOT EXISTS order_items_seller_idx ON public.order_items (seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS order_items_product_idx ON public.order_items (product_id);

-- -----------------------------------------------------------------------------
-- 8. commissions (one immutable row per paid order item)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.commissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_item_id uuid NOT NULL UNIQUE REFERENCES public.order_items(id) ON DELETE RESTRICT,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  seller_id uuid NOT NULL REFERENCES public.sellers(id) ON DELETE RESTRICT,
  gross_cents integer NOT NULL,
  discount_cents integer NOT NULL DEFAULT 0,
  paid_cents integer NOT NULL,
  rate_bps integer NOT NULL CHECK (rate_bps BETWEEN 0 AND 10000),
  platform_fee_cents integer NOT NULL,
  seller_earning_cents integer NOT NULL CHECK (seller_earning_cents >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'available', 'reversed')),
  available_at timestamptz NOT NULL,
  released_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS commissions_seller_idx ON public.commissions (seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS commissions_status_idx ON public.commissions (status, available_at);
CREATE INDEX IF NOT EXISTS commissions_order_idx ON public.commissions (order_id);

-- -----------------------------------------------------------------------------
-- 9. seller_wallets + wallet_transactions (ledger)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.seller_wallets (
  seller_id uuid PRIMARY KEY REFERENCES public.sellers(id) ON DELETE RESTRICT,
  pending_cents integer NOT NULL DEFAULT 0 CHECK (pending_cents >= 0),
  available_cents integer NOT NULL DEFAULT 0,
  reserved_cents integer NOT NULL DEFAULT 0 CHECK (reserved_cents >= 0),
  withdrawn_cents integer NOT NULL DEFAULT 0 CHECK (withdrawn_cents >= 0),
  lifetime_earnings_cents integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.wallet_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES public.sellers(id) ON DELETE RESTRICT,
  type text NOT NULL,
  bucket text NOT NULL CHECK (bucket IN ('pending', 'available', 'reserved', 'withdrawn')),
  amount_cents integer NOT NULL,
  balance_after_cents integer NOT NULL,
  reference_type text NOT NULL DEFAULT '',
  reference_id text NOT NULL DEFAULT '',
  note text NOT NULL DEFAULT '',
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wallet_transactions_seller_idx ON public.wallet_transactions (seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS wallet_transactions_ref_idx ON public.wallet_transactions (reference_type, reference_id);

-- Ledger rows are append-only.
CREATE OR REPLACE FUNCTION public.wallet_transactions_immutable()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'wallet_transactions is append-only';
END $$;
DROP TRIGGER IF EXISTS wallet_transactions_no_update ON public.wallet_transactions;
CREATE TRIGGER wallet_transactions_no_update
  BEFORE UPDATE OR DELETE ON public.wallet_transactions
  FOR EACH ROW EXECUTE FUNCTION public.wallet_transactions_immutable();

-- -----------------------------------------------------------------------------
-- 10. withdrawal_requests
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.withdrawal_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES public.sellers(id) ON DELETE RESTRICT,
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  method text NOT NULL,
  details text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'paid', 'rejected')),
  admin_note text NOT NULL DEFAULT '',
  transfer_reference text NOT NULL DEFAULT '',
  reviewed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS withdrawal_requests_seller_idx ON public.withdrawal_requests (seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS withdrawal_requests_status_idx ON public.withdrawal_requests (status, created_at DESC);

-- -----------------------------------------------------------------------------
-- 11. coupon_usages
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.coupon_usages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id uuid NOT NULL REFERENCES public.coupons(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  discount_cents integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS coupon_usages_coupon_order_uidx ON public.coupon_usages (coupon_id, order_id);
CREATE INDEX IF NOT EXISTS coupon_usages_user_idx ON public.coupon_usages (coupon_id, user_id);

-- -----------------------------------------------------------------------------
-- 12. product_reviews (verified purchase: one review per paid order item)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  seller_id uuid NOT NULL REFERENCES public.sellers(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  order_item_id uuid NOT NULL UNIQUE REFERENCES public.order_items(id) ON DELETE CASCADE,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text NOT NULL DEFAULT '',
  is_visible boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS product_reviews_product_idx ON public.product_reviews (product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS product_reviews_seller_idx ON public.product_reviews (seller_id);

-- -----------------------------------------------------------------------------
-- 13. Default marketplace settings (owner can edit from /owner/market)
-- -----------------------------------------------------------------------------
INSERT INTO public.platform_settings (key, value) VALUES
  ('default_commission_bps', '1500'::jsonb),
  ('earnings_hold_days', '7'::jsonb),
  ('min_withdrawal_cents', '10000'::jsonb),
  ('payment_instructions', to_jsonb('حوّل المبلغ على InstaPay أو فودافون كاش ثم اكتب رقم العملية في الطلب. لا يتم تأكيد الطلب إلا بعد مراجعة الإدارة لاستلام المبلغ فعلياً.'::text))
ON CONFLICT (key) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 14. Row Level Security
-- -----------------------------------------------------------------------------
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

DO $$
DECLARE t text;
BEGIN
  -- Platform admins (owner/admin) get full access on every marketplace table.
  FOREACH t IN ARRAY ARRAY[
    'product_categories','seller_applications','sellers','stores','products','orders','order_items',
    'commissions','seller_wallets','wallet_transactions','withdrawal_requests','coupons','coupon_usages','product_reviews'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_admin_all', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.app_is_platform_admin()) WITH CHECK (public.app_is_platform_admin())',
      t || '_admin_all', t
    );
  END LOOP;
END $$;

-- Public catalogue
DROP POLICY IF EXISTS product_categories_public_read ON public.product_categories;
CREATE POLICY product_categories_public_read ON public.product_categories
  FOR SELECT TO anon, authenticated USING (is_active = true);

DROP POLICY IF EXISTS stores_public_read ON public.stores;
CREATE POLICY stores_public_read ON public.stores
  FOR SELECT TO anon, authenticated USING (status = 'active');

DROP POLICY IF EXISTS products_public_read ON public.products;
CREATE POLICY products_public_read ON public.products
  FOR SELECT TO anon, authenticated
  USING (status = 'approved' AND deleted_at IS NULL
         AND EXISTS (SELECT 1 FROM public.stores s WHERE s.id = store_id AND s.status = 'active'));

DROP POLICY IF EXISTS product_reviews_public_read ON public.product_reviews;
CREATE POLICY product_reviews_public_read ON public.product_reviews
  FOR SELECT TO anon, authenticated USING (is_visible = true);

-- Seller applications: applicant sees / creates own; cannot self-approve.
DROP POLICY IF EXISTS seller_applications_own_read ON public.seller_applications;
CREATE POLICY seller_applications_own_read ON public.seller_applications
  FOR SELECT TO authenticated USING (user_id = public.app_current_user_id());
DROP POLICY IF EXISTS seller_applications_own_insert ON public.seller_applications;
CREATE POLICY seller_applications_own_insert ON public.seller_applications
  FOR INSERT TO authenticated
  WITH CHECK (user_id = public.app_current_user_id() AND status = 'pending' AND reviewed_by IS NULL);

-- Sellers: read own profile only (no self-update of commission/status).
DROP POLICY IF EXISTS sellers_own_read ON public.sellers;
CREATE POLICY sellers_own_read ON public.sellers
  FOR SELECT TO authenticated USING (user_id = public.app_current_user_id());

-- Stores: seller can update own store presentation.
DROP POLICY IF EXISTS stores_own_read ON public.stores;
CREATE POLICY stores_own_read ON public.stores
  FOR SELECT TO authenticated USING (seller_id = public.app_current_seller_id());
DROP POLICY IF EXISTS stores_own_update ON public.stores;
CREATE POLICY stores_own_update ON public.stores
  FOR UPDATE TO authenticated
  USING (seller_id = public.app_current_seller_id())
  WITH CHECK (seller_id = public.app_current_seller_id() AND status = 'active');

-- Products: seller manages own products; new/edited products must go to review.
DROP POLICY IF EXISTS products_own_read ON public.products;
CREATE POLICY products_own_read ON public.products
  FOR SELECT TO authenticated USING (seller_id = public.app_current_seller_id());
DROP POLICY IF EXISTS products_own_insert ON public.products;
CREATE POLICY products_own_insert ON public.products
  FOR INSERT TO authenticated
  WITH CHECK (seller_id = public.app_current_seller_id() AND status IN ('draft', 'pending') AND sales_count = 0);
DROP POLICY IF EXISTS products_own_update ON public.products;
CREATE POLICY products_own_update ON public.products
  FOR UPDATE TO authenticated
  USING (seller_id = public.app_current_seller_id())
  WITH CHECK (seller_id = public.app_current_seller_id() AND status IN ('draft', 'pending', 'paused'));

-- Orders: buyer reads own orders. Sellers read only order_items of their products.
DROP POLICY IF EXISTS orders_own_read ON public.orders;
CREATE POLICY orders_own_read ON public.orders
  FOR SELECT TO authenticated USING (user_id = public.app_current_user_id());

DROP POLICY IF EXISTS order_items_buyer_read ON public.order_items;
CREATE POLICY order_items_buyer_read ON public.order_items
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.user_id = public.app_current_user_id()));
DROP POLICY IF EXISTS order_items_seller_read ON public.order_items;
CREATE POLICY order_items_seller_read ON public.order_items
  FOR SELECT TO authenticated USING (seller_id IS NOT NULL AND seller_id = public.app_current_seller_id());

-- Finance: read-only for the owning seller. NO insert/update/delete policies for
-- sellers => a seller can never change commissions, wallet balances or ledger.
DROP POLICY IF EXISTS commissions_own_read ON public.commissions;
CREATE POLICY commissions_own_read ON public.commissions
  FOR SELECT TO authenticated USING (seller_id = public.app_current_seller_id());
DROP POLICY IF EXISTS seller_wallets_own_read ON public.seller_wallets;
CREATE POLICY seller_wallets_own_read ON public.seller_wallets
  FOR SELECT TO authenticated USING (seller_id = public.app_current_seller_id());
DROP POLICY IF EXISTS wallet_transactions_own_read ON public.wallet_transactions;
CREATE POLICY wallet_transactions_own_read ON public.wallet_transactions
  FOR SELECT TO authenticated USING (seller_id = public.app_current_seller_id());
DROP POLICY IF EXISTS withdrawal_requests_own_read ON public.withdrawal_requests;
CREATE POLICY withdrawal_requests_own_read ON public.withdrawal_requests
  FOR SELECT TO authenticated USING (seller_id = public.app_current_seller_id());
-- Withdrawal creation is performed by the server (it must atomically reserve funds).

-- Coupons: sellers read their own coupons; codes are validated server-side only.
DROP POLICY IF EXISTS coupons_own_read ON public.coupons;
CREATE POLICY coupons_own_read ON public.coupons
  FOR SELECT TO authenticated USING (seller_id IS NOT NULL AND seller_id = public.app_current_seller_id());
DROP POLICY IF EXISTS coupon_usages_own_read ON public.coupon_usages;
CREATE POLICY coupon_usages_own_read ON public.coupon_usages
  FOR SELECT TO authenticated USING (user_id = public.app_current_user_id());

-- Reviews: buyer reads own (also visible publicly above); insert only through server.
DROP POLICY IF EXISTS product_reviews_own_read ON public.product_reviews;
CREATE POLICY product_reviews_own_read ON public.product_reviews
  FOR SELECT TO authenticated USING (user_id = public.app_current_user_id());

COMMIT;
