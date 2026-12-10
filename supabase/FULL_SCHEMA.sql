-- =============================================================================
-- FAROHAA (فرحة ديجيتال) — كود قاعدة البيانات الكامل (ملف واحد جاهز للتشغيل)
-- =============================================================================
-- طريقة التشغيل:
--   Supabase Dashboard -> SQL Editor -> New query -> الصق هذا الملف بالكامل -> Run
--   أو عبر psql:  psql "$DATABASE_URL" -f supabase/FULL_SCHEMA.sql
--
-- المميزات:
--   * آمن لإعادة التشغيل (Idempotent): لا يحذف أي بيانات موجودة.
--   * يعمل على قاعدة بيانات جديدة تماماً أو فوق نسخة أقدم لإصلاح كل القيود والأعمدة.
--   * يشمل: الجداول الأساسية + القوالب الثمانية + لوحة المالك + السوق متعدد البائعين
--     + المحفظة الداخلية والشحن اليدوي + RLS على كل جدول + الدوال الأمنية
--     + إنشاء buckets التخزين الخاصة (farha-media, farha-pied).
--
-- بعد التشغيل، لترقية حسابك إلى مالك (Owner + Admin):
--   1) أنشئ حساباً عادياً من صفحة /signup في الموقع.
--   2) نفّذ في SQL Editor (مع استبدال البريد الإلكتروني ببريدك):
--      SELECT public.make_owner(id) FROM public.users WHERE email = 'you@example.com';
-- =============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- =============================================================================
-- 0. توافق الأدوار ودالة auth.uid() (لا يغيّر شيئاً داخل Supabase)
-- =============================================================================
DO $$
BEGIN
  IF to_regprocedure('auth.uid()') IS NULL THEN
    CREATE SCHEMA IF NOT EXISTS auth;
    EXECUTE $f$
      CREATE FUNCTION auth.uid() RETURNS uuid
      LANGUAGE sql STABLE
      AS $body$
        SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $body$
    $f$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END $$;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- =============================================================================
-- 1. الجداول الأساسية (المستخدمون، الجلسات، القوالب، المكتبات، الهدايا، الوسائط)
-- =============================================================================

-- 1.1 users
CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid UNIQUE,
  email text NOT NULL UNIQUE,
  name text NOT NULL,
  password_hash text,
  role text NOT NULL DEFAULT 'user',
  avatar_url text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS auth_user_id uuid,
  ADD COLUMN IF NOT EXISTS password_hash text,
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'user',
  ADD COLUMN IF NOT EXISTS avatar_url text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE public.users ADD CONSTRAINT users_role_check
  CHECK (role IN ('user', 'merchant', 'admin', 'owner'));
CREATE UNIQUE INDEX IF NOT EXISTS users_auth_user_id_uidx ON public.users (auth_user_id) WHERE auth_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS users_role_idx ON public.users (role);

-- 1.2 sessions
CREATE TABLE IF NOT EXISTS public.sessions (
  id text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON public.sessions (user_id);
CREATE INDEX IF NOT EXISTS sessions_expires_idx ON public.sessions (expires_at);

-- 1.3 template_categories
CREATE TABLE IF NOT EXISTS public.template_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name_ar text NOT NULL,
  description text NOT NULL DEFAULT '',
  icon text NOT NULL DEFAULT '🎁',
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.template_categories
  ADD COLUMN IF NOT EXISTS slug text,
  ADD COLUMN IF NOT EXISTS name_ar text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS icon text NOT NULL DEFAULT '🎁',
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
UPDATE public.template_categories
   SET slug = 'cat-' || substr(replace(id::text, '-', ''), 1, 12)
 WHERE slug IS NULL OR btrim(slug) = '';
CREATE UNIQUE INDEX IF NOT EXISTS template_categories_slug_uidx ON public.template_categories (slug);
CREATE INDEX IF NOT EXISTS template_categories_active_sort_idx ON public.template_categories (is_active, sort_order);

-- 1.4 commercial_libraries
CREATE TABLE IF NOT EXISTS public.commercial_libraries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  cover_image_url text NOT NULL DEFAULT '',
  license_type text NOT NULL DEFAULT 'commercial',
  price_cents integer NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'EGP',
  is_public boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT commercial_libraries_slug_check CHECK (slug ~ '^[a-z0-9][a-z0-9_-]{1,64}$'),
  CONSTRAINT commercial_libraries_name_check CHECK (char_length(btrim(name)) BETWEEN 2 AND 120),
  CONSTRAINT commercial_libraries_license_check CHECK (license_type IN ('personal', 'commercial', 'enterprise')),
  CONSTRAINT commercial_libraries_price_check CHECK (price_cents >= 0),
  CONSTRAINT commercial_libraries_currency_check CHECK (currency ~ '^[A-Z]{3}$'),
  CONSTRAINT commercial_libraries_cover_check CHECK (cover_image_url = '' OR cover_image_url ~* '^https?://' OR cover_image_url LIKE '/api/media/%')
);
CREATE INDEX IF NOT EXISTS commercial_libraries_owner_idx ON public.commercial_libraries (owner_id);
CREATE INDEX IF NOT EXISTS commercial_libraries_public_idx ON public.commercial_libraries (is_public, is_active);

-- 1.5 templates
CREATE TABLE IF NOT EXISTS public.templates (
  id text PRIMARY KEY,
  category_id uuid REFERENCES public.template_categories(id) ON DELETE SET NULL,
  library_id uuid REFERENCES public.commercial_libraries(id) ON DELETE SET NULL,
  name text NOT NULL,
  tagline text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  emoji text NOT NULL DEFAULT '🎁',
  occasion text NOT NULL DEFAULT 'مفاجأة',
  default_effect text NOT NULL DEFAULT 'confetti',
  cover_image_url text NOT NULL DEFAULT '',
  page_bg text NOT NULL DEFAULT '',
  primary_color text NOT NULL DEFAULT '#FF5A36',
  accent_color text NOT NULL DEFAULT '#D9FF4F',
  soft_color text NOT NULL DEFAULT '#FFFFFF',
  closed_cta text NOT NULL DEFAULT 'افتح هديتك',
  stage_hint text NOT NULL DEFAULT 'دوس على الهدية',
  features jsonb NOT NULL DEFAULT '[]'::jsonb,
  default_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_free boolean NOT NULL DEFAULT true,
  price_cents integer NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'EGP',
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT templates_id_check CHECK (id ~ '^[a-z0-9][a-z0-9_-]{1,48}$'),
  CONSTRAINT templates_effect_check CHECK (default_effect IN ('confetti', 'hearts', 'stars')),
  CONSTRAINT templates_price_check CHECK (price_cents >= 0),
  CONSTRAINT templates_currency_check CHECK (currency ~ '^[A-Z]{3}$')
);
CREATE INDEX IF NOT EXISTS templates_category_idx ON public.templates (category_id);
CREATE INDEX IF NOT EXISTS templates_library_idx ON public.templates (library_id);
CREATE INDEX IF NOT EXISTS templates_active_sort_idx ON public.templates (is_active, sort_order);

-- 1.6 library_items
CREATE TABLE IF NOT EXISTS public.library_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  library_id uuid NOT NULL REFERENCES public.commercial_libraries(id) ON DELETE CASCADE,
  template_id text REFERENCES public.templates(id) ON DELETE SET NULL,
  item_type text NOT NULL DEFAULT 'image',
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  asset_url text NOT NULL DEFAULT '',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT library_items_type_check CHECK (item_type IN ('template', 'image', 'sticker', 'audio_ref', 'voucher')),
  CONSTRAINT library_items_title_check CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  CONSTRAINT library_items_asset_url_check CHECK (asset_url = '' OR asset_url ~* '^https?://' OR asset_url LIKE '/api/media/%')
);
CREATE INDEX IF NOT EXISTS library_items_library_idx ON public.library_items (library_id, sort_order);

-- 1.7 gifts
CREATE TABLE IF NOT EXISTS public.gifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  library_id uuid REFERENCES public.commercial_libraries(id) ON DELETE SET NULL,
  token text NOT NULL UNIQUE,
  template text NOT NULL DEFAULT 'christmas',
  config jsonb,
  recipient_name text NOT NULL,
  sender_name text NOT NULL,
  occasion text NOT NULL,
  message text NOT NULL,
  surprise_url text NOT NULL DEFAULT '',
  effect text NOT NULL DEFAULT 'confetti',
  status text NOT NULL DEFAULT 'published',
  unlock_at timestamptz,
  reaction text NOT NULL DEFAULT '',
  reply text NOT NULL DEFAULT '',
  replied_at timestamptz,
  opened_at timestamptz,
  published_at timestamptz DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.gifts
  ADD COLUMN IF NOT EXISTS library_id uuid REFERENCES public.commercial_libraries(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'published',
  ADD COLUMN IF NOT EXISTS published_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.gifts DROP CONSTRAINT IF EXISTS gifts_status_check;
ALTER TABLE public.gifts ADD CONSTRAINT gifts_status_check CHECK (status IN ('draft', 'published', 'archived'));
ALTER TABLE public.gifts DROP CONSTRAINT IF EXISTS gifts_effect_check;
ALTER TABLE public.gifts ADD CONSTRAINT gifts_effect_check CHECK (effect IN ('confetti', 'hearts', 'stars'));
ALTER TABLE public.gifts DROP CONSTRAINT IF EXISTS gifts_token_length_check;
ALTER TABLE public.gifts ADD CONSTRAINT gifts_token_length_check CHECK (char_length(token) BETWEEN 16 AND 128);
ALTER TABLE public.gifts DROP CONSTRAINT IF EXISTS gifts_reply_length_check;
ALTER TABLE public.gifts ADD CONSTRAINT gifts_reply_length_check CHECK (char_length(reply) <= 280);
ALTER TABLE public.gifts DROP CONSTRAINT IF EXISTS gifts_surprise_url_check;
ALTER TABLE public.gifts ADD CONSTRAINT gifts_surprise_url_check CHECK (surprise_url = '' OR surprise_url ~* '^https?://');
CREATE INDEX IF NOT EXISTS gifts_user_idx ON public.gifts (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS gifts_template_idx ON public.gifts (template);
CREATE INDEX IF NOT EXISTS gifts_status_idx ON public.gifts (status);

-- 1.8 gift_links
CREATE TABLE IF NOT EXISTS public.gift_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gift_id uuid NOT NULL REFERENCES public.gifts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  custom_slug text UNIQUE,
  is_active boolean NOT NULL DEFAULT true,
  open_count integer NOT NULL DEFAULT 0,
  last_opened_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT gift_links_token_check CHECK (char_length(token) BETWEEN 16 AND 128),
  CONSTRAINT gift_links_slug_check CHECK (custom_slug IS NULL OR custom_slug ~ '^[a-z0-9][a-z0-9_-]{3,48}$'),
  CONSTRAINT gift_links_open_count_check CHECK (open_count >= 0)
);
CREATE INDEX IF NOT EXISTS gift_links_gift_idx ON public.gift_links (gift_id);
CREATE INDEX IF NOT EXISTS gift_links_user_idx ON public.gift_links (user_id, created_at DESC);

-- 1.9 media_assets (يشمل كل أغراض السوق والمحفظة)
CREATE TABLE IF NOT EXISTS public.media_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  gift_id uuid REFERENCES public.gifts(id) ON DELETE SET NULL,
  library_id uuid REFERENCES public.commercial_libraries(id) ON DELETE SET NULL,
  provider text NOT NULL DEFAULT 'supabase',
  provider_file_key text NOT NULL DEFAULT '',
  url text NOT NULL,
  sha256_hash text NOT NULL,
  mime_type text NOT NULL,
  size_bytes integer NOT NULL,
  original_name text NOT NULL DEFAULT '',
  purpose text NOT NULL DEFAULT 'gift_photo',
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.media_assets DROP CONSTRAINT IF EXISTS media_assets_provider_check;
ALTER TABLE public.media_assets ADD CONSTRAINT media_assets_provider_check
  CHECK (provider IN ('supabase', 'catbox', 'external', 'legacy_local'));
ALTER TABLE public.media_assets DROP CONSTRAINT IF EXISTS media_assets_url_check;
ALTER TABLE public.media_assets ADD CONSTRAINT media_assets_url_check
  CHECK (url ~* '^https?://' OR url LIKE '/api/media/%' OR url LIKE '/uploads/%');
ALTER TABLE public.media_assets DROP CONSTRAINT IF EXISTS media_assets_sha256_check;
ALTER TABLE public.media_assets ADD CONSTRAINT media_assets_sha256_check
  CHECK (sha256_hash ~ '^[a-f0-9]{64}$');
ALTER TABLE public.media_assets DROP CONSTRAINT IF EXISTS media_assets_mime_check;
ALTER TABLE public.media_assets ADD CONSTRAINT media_assets_mime_check
  CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'));
ALTER TABLE public.media_assets DROP CONSTRAINT IF EXISTS media_assets_size_check;
ALTER TABLE public.media_assets ADD CONSTRAINT media_assets_size_check
  CHECK (size_bytes > 0 AND size_bytes <= 209715200);
ALTER TABLE public.media_assets DROP CONSTRAINT IF EXISTS media_assets_purpose_check;
ALTER TABLE public.media_assets ADD CONSTRAINT media_assets_purpose_check
  CHECK (purpose IN (
    'gift_photo', 'memory_photo', 'customization_photo',
    'template_cover', 'library_asset', 'avatar',
    'product_image', 'design_file', 'payment_proof'
  ));
ALTER TABLE public.media_assets DROP CONSTRAINT IF EXISTS media_assets_status_check;
ALTER TABLE public.media_assets ADD CONSTRAINT media_assets_status_check
  CHECK (status IN ('active', 'deleted'));

DROP INDEX IF EXISTS public.media_assets_user_hash_uidx;
CREATE UNIQUE INDEX IF NOT EXISTS media_assets_user_hash_uidx ON public.media_assets (user_id, sha256_hash, purpose);
CREATE INDEX IF NOT EXISTS media_assets_hash_active_idx ON public.media_assets (sha256_hash) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS media_assets_user_created_idx ON public.media_assets (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS media_assets_gift_idx ON public.media_assets (gift_id) WHERE gift_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS media_assets_library_idx ON public.media_assets (library_id) WHERE library_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS media_assets_file_key_idx ON public.media_assets (provider_file_key) WHERE provider_file_key <> '';

-- =============================================================================
-- 2. لوحة المالك وإعدادات المنصة
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL DEFAULT '',
  entity_id text NOT NULL DEFAULT '',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_logs_actor_idx ON public.audit_logs (actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_action_idx ON public.audit_logs (action, created_at DESC);

CREATE TABLE IF NOT EXISTS public.platform_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 3. السوق متعدد البائعين (البائعون، المتاجر، المكتبات، المنتجات، الكوبونات)
-- =============================================================================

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
CREATE UNIQUE INDEX IF NOT EXISTS seller_applications_one_pending_uidx
  ON public.seller_applications (user_id) WHERE status = 'pending';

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

CREATE TABLE IF NOT EXISTS public.shops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  name text NOT NULL,
  slug text UNIQUE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'suspended')),
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS shops_owner_uidx ON public.shops (owner_id);
CREATE INDEX IF NOT EXISTS shops_status_idx ON public.shops (status);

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
  shop_id uuid REFERENCES public.shops(id) ON DELETE SET NULL,
  is_active boolean NOT NULL DEFAULT true,
  is_one_time boolean NOT NULL DEFAULT false,
  download_file_url text NOT NULL DEFAULT '',
  download_limit integer NOT NULL DEFAULT 5 CHECK (download_limit BETWEEN 1 AND 50),
  sales_count integer NOT NULL DEFAULT 0,
  rating_avg_x100 integer NOT NULL DEFAULT 0,
  rating_count integer NOT NULL DEFAULT 0,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS shop_id uuid REFERENCES public.shops(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS is_one_time boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS download_file_url text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS download_limit integer NOT NULL DEFAULT 5;
CREATE INDEX IF NOT EXISTS products_seller_idx ON public.products (seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS products_store_idx ON public.products (store_id);
CREATE INDEX IF NOT EXISTS products_status_idx ON public.products (status, created_at DESC);
CREATE INDEX IF NOT EXISTS products_category_idx ON public.products (category_id);
CREATE INDEX IF NOT EXISTS products_occasion_idx ON public.products (occasion);
CREATE INDEX IF NOT EXISTS products_shop_active_idx ON public.products (shop_id, is_active);
CREATE INDEX IF NOT EXISTS products_public_idx ON public.products (created_at DESC) WHERE status = 'approved' AND deleted_at IS NULL;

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

-- =============================================================================
-- 4. الطلبات، العمولات، محفظة البائع، التقييمات
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'pending',
  subtotal_cents integer NOT NULL DEFAULT 0,
  discount_cents integer NOT NULL DEFAULT 0,
  total_cents integer NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'EGP',
  payment_provider text NOT NULL DEFAULT '',
  payment_reference text NOT NULL DEFAULT '',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  coupon_id uuid REFERENCES public.coupons(id) ON DELETE SET NULL,
  coupon_code text NOT NULL DEFAULT '',
  payment_proof_url text NOT NULL DEFAULT '',
  payment_submitted_at timestamptz,
  buyer_note text NOT NULL DEFAULT '',
  admin_note text NOT NULL DEFAULT '',
  reviewed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  download_count integer NOT NULL DEFAULT 0 CHECK (download_count >= 0),
  buyer_id uuid REFERENCES public.users(id) ON DELETE RESTRICT,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  price_paid numeric(12,2),
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orders_amounts_check CHECK (
    subtotal_cents >= 0
    AND discount_cents >= 0
    AND total_cents >= 0
    AND total_cents = GREATEST(0, subtotal_cents - discount_cents)
  ),
  CONSTRAINT orders_currency_check CHECK (currency ~ '^[A-Z]{3}$')
);
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS coupon_id uuid REFERENCES public.coupons(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS coupon_code text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS payment_proof_url text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS payment_submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS buyer_note text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS admin_note text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS reviewed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS download_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS buyer_id uuid REFERENCES public.users(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS price_paid numeric(12,2);
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_status_check
  CHECK (status IN ('pending', 'under_review', 'paid', 'completed', 'failed', 'cancelled', 'refunded'));
CREATE INDEX IF NOT EXISTS orders_user_idx ON public.orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_status_idx ON public.orders (status);
CREATE INDEX IF NOT EXISTS orders_buyer_idx ON public.orders (buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_product_idx ON public.orders (product_id);

CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  item_type text NOT NULL,
  template_id text REFERENCES public.templates(id) ON DELETE SET NULL,
  library_id uuid REFERENCES public.commercial_libraries(id) ON DELETE SET NULL,
  gift_id uuid REFERENCES public.gifts(id) ON DELETE SET NULL,
  title text NOT NULL,
  quantity integer NOT NULL DEFAULT 1,
  unit_price_cents integer NOT NULL DEFAULT 0,
  total_cents integer NOT NULL DEFAULT 0,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  seller_id uuid REFERENCES public.sellers(id) ON DELETE SET NULL,
  store_id uuid REFERENCES public.stores(id) ON DELETE SET NULL,
  discount_cents integer NOT NULL DEFAULT 0,
  paid_cents integer NOT NULL DEFAULT 0,
  commission_rate_bps integer NOT NULL DEFAULT 0,
  platform_fee_cents integer NOT NULL DEFAULT 0,
  seller_net_cents integer NOT NULL DEFAULT 0,
  customization jsonb NOT NULL DEFAULT '{}'::jsonb,
  fulfillment_status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_items_qty_check CHECK (quantity >= 1),
  CONSTRAINT order_items_price_check CHECK (
    unit_price_cents >= 0
    AND total_cents >= 0
    AND total_cents = quantity * unit_price_cents
  )
);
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
ALTER TABLE public.order_items DROP CONSTRAINT IF EXISTS order_items_type_check;
ALTER TABLE public.order_items ADD CONSTRAINT order_items_type_check
  CHECK (item_type IN ('template', 'commercial_library', 'gift_upgrade', 'plan', 'marketplace_product'));
CREATE INDEX IF NOT EXISTS order_items_order_idx ON public.order_items (order_id);
CREATE INDEX IF NOT EXISTS order_items_seller_idx ON public.order_items (seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS order_items_product_idx ON public.order_items (product_id);

CREATE TABLE IF NOT EXISTS public.user_entitlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  entitlement_type text NOT NULL,
  template_id text REFERENCES public.templates(id) ON DELETE CASCADE,
  library_id uuid REFERENCES public.commercial_libraries(id) ON DELETE CASCADE,
  license_type text NOT NULL DEFAULT 'personal',
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_entitlements_type_check CHECK (entitlement_type IN ('template', 'commercial_library')),
  CONSTRAINT user_entitlements_license_check CHECK (license_type IN ('personal', 'commercial', 'enterprise')),
  CONSTRAINT user_entitlements_target_check CHECK (
    (entitlement_type = 'template' AND template_id IS NOT NULL AND library_id IS NULL)
    OR (entitlement_type = 'commercial_library' AND library_id IS NOT NULL AND template_id IS NULL)
  )
);
CREATE INDEX IF NOT EXISTS user_entitlements_user_idx ON public.user_entitlements (user_id);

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

CREATE TABLE IF NOT EXISTS public.seller_wallets (
  seller_id uuid PRIMARY KEY REFERENCES public.sellers(id) ON DELETE RESTRICT,
  pending_cents integer NOT NULL DEFAULT 0 CHECK (pending_cents >= 0),
  available_cents integer NOT NULL DEFAULT 0,
  reserved_cents integer NOT NULL DEFAULT 0 CHECK (reserved_cents >= 0),
  withdrawn_cents integer NOT NULL DEFAULT 0 CHECK (withdrawn_cents >= 0),
  lifetime_earnings_cents integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ترقية آمنة إذا كان جدول wallet_transactions القديم خاصاً بالبائعين
DO $$
BEGIN
  IF to_regclass('public.wallet_transactions') IS NOT NULL
     AND to_regclass('public.seller_wallet_transactions') IS NULL
     AND EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'wallet_transactions' AND column_name = 'seller_id'
     ) THEN
    ALTER TABLE public.wallet_transactions RENAME TO seller_wallet_transactions;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.seller_wallet_transactions (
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
CREATE INDEX IF NOT EXISTS wallet_transactions_seller_idx ON public.seller_wallet_transactions (seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS wallet_transactions_ref_idx ON public.seller_wallet_transactions (reference_type, reference_id);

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

-- =============================================================================
-- 5. المحفظة الداخلية للعملاء والأدوار الأمنية وسجل التدقيق (Append-Only)
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.user_roles (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('admin', 'seller', 'customer')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.wallets (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  balance numeric(12,2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
  version integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.wallet_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  type text NOT NULL CHECK (type IN ('topup', 'purchase', 'refund', 'adjustment')),
  amount numeric(12,2) NOT NULL CHECK (amount <> 0),
  balance_after numeric(12,2) NOT NULL CHECK (balance_after >= 0),
  reference text NOT NULL UNIQUE,
  idempotency_key text UNIQUE,
  note text NOT NULL DEFAULT '',
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wallet_transactions_user_created_idx ON public.wallet_transactions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS wallet_transactions_type_idx ON public.wallet_transactions (type);

CREATE TABLE IF NOT EXISTS public.audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  target_type text NOT NULL DEFAULT '',
  target_id text NOT NULL DEFAULT '',
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip inet,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_log_actor_idx ON public.audit_log (actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_log_action_idx ON public.audit_log (action, created_at DESC);

CREATE TABLE IF NOT EXISTS public.config (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  description text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.seller_earnings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE RESTRICT,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, shop_id)
);
CREATE INDEX IF NOT EXISTS seller_earnings_shop_idx ON public.seller_earnings (shop_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.topup_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  method text NOT NULL CHECK (method IN ('vodafone_cash', 'instapay', 'bank_transfer')),
  payer_reference text NOT NULL,
  proof_url text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  note text NOT NULL DEFAULT '',
  wallet_transaction_id uuid REFERENCES public.wallet_transactions(id) ON DELETE SET NULL,
  reviewed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS topup_requests_user_idx ON public.topup_requests (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS topup_requests_status_idx ON public.topup_requests (status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.download_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  ip inet,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS download_events_order_idx ON public.download_events (order_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.wallet_incidents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  ledger_sum numeric(12,2) NOT NULL,
  balance numeric(12,2) NOT NULL,
  difference numeric(12,2) NOT NULL,
  resolved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.rate_limits (
  bucket_key text NOT NULL,
  window_start timestamptz NOT NULL,
  hits integer NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket_key, window_start)
);

-- =============================================================================
-- 6. البيانات الافتراضية (القوالب الـ 8، التصنيفات، إعدادات المنصة والمحفظة)
-- =============================================================================

INSERT INTO public.template_categories (slug, name_ar, description, icon, sort_order, is_active)
VALUES ('premium', 'قوالب فرحة المميزة', 'قوالب أصلية بهويات متنوعة للهدايا الشخصية', '✨', 1, true)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.templates (
  id, category_id, name, tagline, description, emoji, occasion, default_effect,
  page_bg, primary_color, accent_color, soft_color, closed_cta, stage_hint,
  features, default_config, is_free, price_cents, currency, is_active, sort_order
) VALUES
('royal', (SELECT id FROM public.template_categories WHERE slug='premium'),
 'Royal Elegance','هوية ملكية عاجية وذهبية','دعوة ملكية فاخرة بزخارف وذهب ومعرض صور راقٍ.','👑','مناسبة راقية','stars',
 'linear-gradient(165deg,#FBF4E2 0%,#F3E2B3 52%,#E7D3A0 130%)','#8A6A1F','#C9A24B','#FBF6E9','افتح الدعوة الملكية','استعرض المشاهد الملكية',
 '["Hero ملكي سينمائي","زخارف ذهبية","معرض صور فاخر","حركات ناعمة"]'::jsonb,'{"themeAccent":"#C9A24B"}'::jsonb,true,0,'EGP',true,1),
('soft', (SELECT id FROM public.template_categories WHERE slug='premium'),
 'Soft Memories','رومانسي هادئ بوردي وبيج','تصميم رومانسي ناعم بذكريات وتايم لاين وإطارات أنيقة.','🌸','ذكرى سعيدة','hearts',
 'linear-gradient(165deg,#FFE9F0 0%,#FBEAD9 55%,#FFFFFF 130%)','#D6336C','#F4A6C0','#FFF5F8','افتح ذكرياتنا','تنقل عبر الذكريات',
 '["أجواء وردية","تايم لاين الذكريات","إطارات أنيقة","انتقالات سلسة"]'::jsonb,'{"themeAccent":"#D6336C"}'::jsonb,true,0,'EGP',true,2),
('editorial', (SELECT id FROM public.template_categories WHERE slug='premium'),
 'Modern Editorial','مستوحى من المجلات العالمية','تايبوغرافي قوية وتوزيع غير تقليدي ومساحات بيضاء مدروسة.','📰','دعوة عصرية','confetti',
 'linear-gradient(165deg,#FFFFFF 0%,#F2F1EC 55%,#E7E4DA 130%)','#151311','#FF5A36','#F7F6F2','افتح العدد الخاص','اقلب صفحات التجربة التحريرية',
 '["Typography قوية","توزيع مجلات","صور بأحجام مختلفة","مساحات بيضاء"]'::jsonb,'{"themeAccent":"#FF5A36"}'::jsonb,true,0,'EGP',true,3),
('cinematic', (SELECT id FROM public.template_categories WHERE slug='premium'),
 'Cinematic Experience','تجربة بصرية سينمائية داكنة','صور Full Screen وحركات Ken Burns وانتقالات أفلام.','🎬','عرض سينمائي','stars',
 'linear-gradient(165deg,#DCE7FF 0%,#C9B8FF 55%,#F6E7C8 130%)','#0B1B33','#7AA2FF','#0E1726','ابدأ التجربة السينمائية','شغّل المشاهد السينمائية',
 '["افتتاحية سينمائية","صور Full Screen","انتقالات ومراحل","أقسام متداخلة"]'::jsonb,'{"themeAccent":"#7AA2FF"}'::jsonb,true,0,'EGP',true,4),
('minimal', (SELECT id FROM public.template_categories WHERE slug='premium'),
 'Minimal Luxury','مينيمل راقٍ بألوان محايدة','مساحات واسعة وخطوط رفيعة وتفاصيل ذهبية دقيقة بلا ازدحام.','🤍','مناسبة هادئة وراقية','stars',
 'linear-gradient(165deg,#FAFAF7 0%,#F1EFE7 60%,#E6E2D4 130%)','#3A362C','#B79B5E','#F7F5EF','افتح الدعوة الهادئة','استمتع بالتفاصيل البسيطة',
 '["مساحات واسعة","تفاصيل ذهبية دقيقة","خطوط رفيعة","بلا ازدحام"]'::jsonb,'{"themeAccent":"#B79B5E"}'::jsonb,true,0,'EGP',true,5),
('christmas', (SELECT id FROM public.template_categories WHERE slug='premium'),
 'Christmas Magic — سحر الكريسماس','ليلة ثلجية وشجرة مضيئة ورسالة سانتا وصندوق مفاجأة','تجربة كريسماس سينمائية متعددة المشاهد.','🎄','كريسماس','stars',
 'linear-gradient(165deg,#EAF6FF 0%,#DCEBFF 46%,#F8E7C6 125%)','#C81E3A','#F6C453','#F7FBFF','افتح مفاجأتك','اتنقل بين المشاهد',
 '["مشهد افتتاحي","رسالة سانتا","صندوق مفاجأة","ثلوج وأمنية سنة"]'::jsonb,
 '{"letterTitle":"رسالة سانتا 🎅","signature":"","photoUrl":"","photos":[],"giftMessage":"","newYearWish":""}'::jsonb,
 true,0,'EGP',true,6),
('eid', (SELECT id FROM public.template_categories WHERE slug='premium'),
 'Eid Moments — فرحة العيد','هلال مرسوم وحكاية عيد من صورك وكلماتك',
 'تجربة معايدة من ثلاثة مشاهد: افتتاحية هلالية مرحة، رسالة شخصية مع صور العيد، وختام بأمنية ورابط مفاجأة اختياري.',
 '🌙','العيد','stars',
 'linear-gradient(165deg,#F6F1E7 0%,#C9B8FF 58%,#D9FF4F 130%)','#151311','#D9FF4F','#F6F1E7',
 'افتح تهنئة العيد','من الهلال إلى حكايتكم',
 '["هلال مرسوم بحركة ناعمة","تهنئة ومعرض صور","أمنية ختامية","رابط مفاجأة اختياري"]'::jsonb,
 '{"themeAccent":"#D9FF4F","headline":"العيد أحلى بيك","subtitle":"","closing":"","gallery":[]}'::jsonb,
 true,0,'EGP',true,7),
('graduation', (SELECT id FROM public.template_categories WHERE slug='premium'),
 'The Milestone — مشوار إنجاز','محطات الرحلة ورسالة فخر للحظة الوصول',
 'هدية تخرج وإنجاز تحكي المشوار في محطات قابلة للتعديل، وتختم برسالة فخر وتشجيع للخطوة القادمة.',
 '🎓','نجاح وإنجاز','confetti',
 'linear-gradient(165deg,#F6F1E7 0%,#9FD8FF 56%,#D9FF4F 130%)','#151311','#FF5A36','#F6F1E7',
 'افتح رسالة الفخر','كل محطة قرّبتك من لحظتك',
 '["افتتاحية للحظة الوصول","خط زمني لمحطات الرحلة","رسالة فخر شخصية","ختام يحتفل بالخطوة القادمة"]'::jsonb,
 '{"themeAccent":"#FF5A36","headline":"من أول خطوة للحظة الوصول","subtitle":"","closing":"","gallery":[],"timeline":[]}'::jsonb,
 true,0,'EGP',true,8)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.product_categories (slug, name_ar, icon, sort_order) VALUES
  ('birthday', 'أعياد الميلاد', '🎂', 1),
  ('love', 'حب واهتمام', '💌', 2),
  ('eid', 'الأعياد والمواسم', '🌙', 3),
  ('graduation', 'نجاح وتخرج', '🎓', 4),
  ('wedding', 'خطوبة وزفاف', '💍', 5),
  ('thanks', 'شكر وتقدير', '🌷', 6),
  ('business', 'هدايا الشركات', '💼', 7)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.platform_settings (key, value) VALUES
  ('site_name', to_jsonb('فرحة ديجيتال'::text)),
  ('allow_signups', 'true'::jsonb),
  ('maintenance_mode', 'false'::jsonb),
  ('default_template', to_jsonb('royal'::text)),
  ('default_commission_bps', '1500'::jsonb),
  ('earnings_hold_days', '7'::jsonb),
  ('min_withdrawal_cents', '10000'::jsonb),
  ('payment_instructions', to_jsonb('حوّل المبلغ على InstaPay أو فودافون كاش ثم اكتب رقم العملية في الطلب. لا يتم تأكيد الطلب إلا بعد مراجعة الإدارة لاستلام المبلغ فعلياً.'::text))
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.config (key, value, description) VALUES
  ('min_topup_amount', '10'::jsonb, 'الحد الأدنى لشحن المحفظة بالجنيه'),
  ('max_topup_amount', '5000'::jsonb, 'الحد الأقصى لعملية شحن واحدة بالجنيه'),
  ('max_wallet_balance', '50000'::jsonb, 'أقصى رصيد مسموح للمحفظة'),
  ('max_download_count', '5'::jsonb, 'أقصى عدد تحميلات لكل طلب'),
  ('download_url_ttl_seconds', '60'::jsonb, 'مدة صلاحية رابط التحميل بالثواني'),
  ('default_commission_bps', '1500'::jsonb, 'نسبة عمولة المنصة الافتراضية (basis points)'),
  ('earnings_hold_days', '7'::jsonb, 'أيام تعليق أرباح البائع قبل الإتاحة')
ON CONFLICT (key) DO NOTHING;

-- =============================================================================
-- 7. الدوال المساعدة والحراس (Triggers & SECURITY DEFINER Functions)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.deny_row_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  RAISE EXCEPTION 'APPEND_ONLY_TABLE: % rows are immutable', TG_TABLE_NAME USING ERRCODE = 'P0001';
END $$;

CREATE OR REPLACE FUNCTION public.app_uid()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT u.id FROM public.users u
  WHERE auth.uid() IS NOT NULL AND (u.auth_user_id = auth.uid() OR u.id = auth.uid()) AND u.is_active
  LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles r WHERE r.user_id = public.app_uid() AND r.role = 'admin'
  )
$$;

CREATE OR REPLACE FUNCTION public.is_owner()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users u
    WHERE auth.uid() IS NOT NULL
      AND (u.auth_user_id = auth.uid() OR u.id = auth.uid())
      AND u.role IN ('owner', 'admin')
      AND u.is_active = true
  )
$$;

CREATE OR REPLACE FUNCTION public.has_role(p_role text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles r WHERE r.user_id = public.app_uid() AND r.role = p_role
  )
$$;

CREATE OR REPLACE FUNCTION public.is_shop_owner(p_shop uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.shops s WHERE s.id = p_shop AND s.owner_id = public.app_uid() AND s.status = 'approved'
  )
$$;

CREATE OR REPLACE FUNCTION public.shop_is_public(p_shop uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.shops s WHERE s.id = p_shop AND s.status = 'approved'
  )
$$;

CREATE OR REPLACE FUNCTION public.owns_order(p_order uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.id = p_order AND coalesce(o.buyer_id, o.user_id) = public.app_uid() AND o.status IN ('paid', 'completed')
  )
$$;

CREATE OR REPLACE FUNCTION public.config_numeric(p_key text, p_default numeric)
RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce((SELECT (c.value #>> '{}')::numeric FROM public.config c WHERE c.key = p_key), p_default)
$$;

-- منع رفع الصلاحيات المباشر على جدول users
CREATE OR REPLACE FUNCTION public.prevent_user_privilege_escalation()
RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF current_user NOT IN ('postgres', 'service_role', 'supabase_admin') AND NOT public.is_owner() THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id
       OR NEW.email IS DISTINCT FROM OLD.email
       OR NEW.role IS DISTINCT FROM OLD.role
       OR NEW.is_active IS DISTINCT FROM OLD.is_active THEN
      RAISE EXCEPTION 'Insufficient privileges to modify protected user fields' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END $$;

-- مزامنة gift_links تلقائياً عند إنشاء أو تعديل هدية
CREATE OR REPLACE FUNCTION public.sync_gift_link()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.gift_links (gift_id, user_id, token, is_active, created_at)
    VALUES (NEW.id, NEW.user_id, NEW.token, (NEW.status = 'published'), NEW.created_at)
    ON CONFLICT (token) DO UPDATE SET is_active = EXCLUDED.is_active;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.token IS DISTINCT FROM OLD.token THEN
      UPDATE public.gift_links SET token = NEW.token, is_active = (NEW.status = 'published')
      WHERE gift_id = NEW.id AND token = OLD.token;
    ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
      UPDATE public.gift_links SET is_active = (NEW.status = 'published')
      WHERE gift_id = NEW.id AND token = NEW.token;
    END IF;
  END IF;
  RETURN NEW;
END $$;

-- إنشاء محفظة + دور تلقائي لكل مستخدم جديد في public.users
CREATE OR REPLACE FUNCTION public.handle_new_user_wallet()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  INSERT INTO public.wallets (user_id) VALUES (NEW.id) ON CONFLICT (user_id) DO NOTHING;
  INSERT INTO public.user_roles (user_id, role)
  VALUES (
    NEW.id,
    CASE WHEN NEW.role IN ('owner', 'admin') THEN 'admin'
         WHEN NEW.role = 'merchant' THEN 'seller'
         ELSE 'customer' END
  )
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END $$;

-- مزامنة حسابات Supabase Auth (auth.users -> public.users)
CREATE OR REPLACE FUNCTION public.handle_new_supabase_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_email text;
  v_name text;
  v_avatar text;
BEGIN
  v_email := lower(btrim(COALESCE(NEW.email, '')));
  IF v_email = '' THEN RETURN NEW; END IF;

  v_name := btrim(COALESCE(
    NULLIF(btrim(NEW.raw_user_meta_data ->> 'name'), ''),
    NULLIF(btrim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    split_part(v_email, '@', 1)
  ));
  IF char_length(v_name) < 2 THEN v_name := 'مستخدم'; END IF;
  v_name := left(v_name, 120);

  v_avatar := btrim(COALESCE(
    NULLIF(btrim(NEW.raw_user_meta_data ->> 'avatar_url'), ''),
    NULLIF(btrim(NEW.raw_user_meta_data ->> 'picture'), ''),
    ''
  ));
  IF v_avatar !~* '^https?://' OR char_length(v_avatar) > 1500 THEN v_avatar := ''; END IF;

  INSERT INTO public.users (id, auth_user_id, email, name, password_hash, role, avatar_url, is_active)
  VALUES (NEW.id, NEW.id, v_email, v_name, NULL, 'user', v_avatar, true)
  ON CONFLICT (email) DO UPDATE
    SET auth_user_id = COALESCE(public.users.auth_user_id, EXCLUDED.auth_user_id),
        avatar_url = CASE WHEN public.users.avatar_url = '' AND EXCLUDED.avatar_url <> '' THEN EXCLUDED.avatar_url ELSE public.users.avatar_url END,
        updated_at = now();
  RETURN NEW;
END $$;

-- ترقية حساب موجود إلى مالك (owner + admin) من SQL فقط
CREATE OR REPLACE FUNCTION public.make_owner(p_auth_uid uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_user_id uuid;
BEGIN
  IF p_auth_uid IS NULL THEN RAISE EXCEPTION 'p_auth_uid is required'; END IF;

  UPDATE public.users
     SET role = 'owner', is_active = true, updated_at = now()
   WHERE auth_user_id = p_auth_uid OR id = p_auth_uid
   RETURNING id INTO v_user_id;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'No existing user found for Auth UID %. Sign the account up first, then run make_owner.', p_auth_uid
      USING ERRCODE = 'no_data_found';
  END IF;

  INSERT INTO public.user_roles (user_id, role) VALUES (v_user_id, 'admin')
  ON CONFLICT (user_id) DO UPDATE SET role = 'admin', updated_at = now();

  INSERT INTO public.wallets (user_id) VALUES (v_user_id) ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (v_user_id, 'owner.grant', 'user', v_user_id::text, jsonb_build_object('auth_uid', p_auth_uid));

  RETURN v_user_id;
END $$;

-- ربط الـ Triggers
DROP TRIGGER IF EXISTS trg_users_updated_at ON public.users;
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_users_protect_fields ON public.users;
CREATE TRIGGER trg_users_protect_fields BEFORE UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION public.prevent_user_privilege_escalation();

DROP TRIGGER IF EXISTS users_wallet_bootstrap ON public.users;
CREATE TRIGGER users_wallet_bootstrap AFTER INSERT ON public.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_wallet();

DROP TRIGGER IF EXISTS trg_template_categories_updated_at ON public.template_categories;
CREATE TRIGGER trg_template_categories_updated_at BEFORE UPDATE ON public.template_categories FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_commercial_libraries_updated_at ON public.commercial_libraries;
CREATE TRIGGER trg_commercial_libraries_updated_at BEFORE UPDATE ON public.commercial_libraries FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_templates_updated_at ON public.templates;
CREATE TRIGGER trg_templates_updated_at BEFORE UPDATE ON public.templates FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_gifts_updated_at ON public.gifts;
CREATE TRIGGER trg_gifts_updated_at BEFORE UPDATE ON public.gifts FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_gifts_sync_link ON public.gifts;
CREATE TRIGGER trg_gifts_sync_link AFTER INSERT OR UPDATE OF token, status ON public.gifts FOR EACH ROW EXECUTE FUNCTION public.sync_gift_link();

DROP TRIGGER IF EXISTS trg_orders_updated_at ON public.orders;
CREATE TRIGGER trg_orders_updated_at BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['wallet_transactions', 'audit_log', 'seller_earnings', 'download_events', 'seller_wallet_transactions'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_no_update', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.deny_row_mutation()', t || '_no_update', t);
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_no_truncate', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON public.%I FOR EACH STATEMENT EXECUTE FUNCTION public.deny_row_mutation()', t || '_no_truncate', t);
  END LOOP;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'auth' AND table_name = 'users') THEN
    EXECUTE 'DROP TRIGGER IF EXISTS on_auth_user_created_farohaa ON auth.users';
    EXECUTE 'CREATE TRIGGER on_auth_user_created_farohaa AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_supabase_user()';
  END IF;
END $$;

-- مزامنة البيانات الموجودة مسبقاً (عند الترقية من نسخة أقدم)
INSERT INTO public.gift_links (gift_id, user_id, token, is_active, created_at)
SELECT g.id, g.user_id, g.token, (g.status = 'published'), g.created_at
FROM public.gifts g
ON CONFLICT (token) DO NOTHING;

INSERT INTO public.shops (id, owner_id, name, slug, status, approved_at, created_at)
SELECT s.id, sel.user_id, s.name, s.slug,
       CASE WHEN s.status = 'active' AND sel.status = 'active' THEN 'approved' ELSE 'suspended' END,
       sel.approved_at, s.created_at
FROM public.stores s
JOIN public.sellers sel ON sel.id = s.seller_id
ON CONFLICT DO NOTHING;

UPDATE public.products p
   SET shop_id = sh.id
  FROM public.sellers sel
  JOIN public.shops sh ON sh.owner_id = sel.user_id
 WHERE p.shop_id IS NULL AND p.seller_id = sel.id;

UPDATE public.orders SET buyer_id = user_id WHERE buyer_id IS NULL;
UPDATE public.orders o
   SET product_id = (
     SELECT oi.product_id FROM public.order_items oi
     WHERE oi.order_id = o.id AND oi.product_id IS NOT NULL
     LIMIT 1
   )
 WHERE o.product_id IS NULL;

INSERT INTO public.user_roles (user_id, role)
SELECT u.id, CASE WHEN u.role IN ('owner', 'admin') THEN 'admin' WHEN u.role = 'merchant' THEN 'seller' ELSE 'customer' END
FROM public.users u
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO public.user_roles (user_id, role)
SELECT u.id, 'admin' FROM public.users u WHERE u.role IN ('owner', 'admin')
ON CONFLICT (user_id) DO UPDATE SET role = 'admin', updated_at = now();

INSERT INTO public.user_roles (user_id, role)
SELECT s.user_id, 'seller' FROM public.sellers s
ON CONFLICT (user_id) DO UPDATE SET role = 'seller', updated_at = now() WHERE public.user_roles.role = 'customer';

INSERT INTO public.wallets (user_id) SELECT u.id FROM public.users u ON CONFLICT (user_id) DO NOTHING;

-- =============================================================================
-- 8. دوال الهدايا العامة الآمنة عبر التوكن
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_gift_preview_by_token(p_token text)
RETURNS TABLE (
  token text, template text, recipient_name text, sender_name text,
  occasion text, effect text, unlock_at timestamptz, is_locked boolean, is_opened boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT g.token, g.template, g.recipient_name, g.sender_name, g.occasion, g.effect, g.unlock_at,
         (g.unlock_at IS NOT NULL AND g.unlock_at > now()) AS is_locked,
         (g.opened_at IS NOT NULL) AS is_opened
  FROM public.gifts g
  LEFT JOIN public.gift_links gl ON gl.gift_id = g.id AND gl.token = g.token
  WHERE g.token = p_token
    AND g.status = 'published'
    AND (gl.id IS NULL OR (gl.is_active = true AND (gl.expires_at IS NULL OR gl.expires_at > now())))
  LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.open_gift_by_token(p_token text)
RETURNS TABLE (result_status text, message text, surprise_url text, config jsonb, unlock_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_gift public.gifts%ROWTYPE;
  v_link_ok boolean;
BEGIN
  SELECT g.* INTO v_gift FROM public.gifts g WHERE g.token = p_token AND g.status = 'published' LIMIT 1;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::text, NULL::text, NULL::jsonb, NULL::timestamptz;
    RETURN;
  END IF;

  SELECT COALESCE(bool_and(gl.is_active AND (gl.expires_at IS NULL OR gl.expires_at > now())), true)
    INTO v_link_ok
    FROM public.gift_links gl WHERE gl.gift_id = v_gift.id AND gl.token = p_token;
  IF NOT v_link_ok THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::text, NULL::text, NULL::jsonb, NULL::timestamptz;
    RETURN;
  END IF;

  IF v_gift.unlock_at IS NOT NULL AND v_gift.unlock_at > now() THEN
    RETURN QUERY SELECT 'locked'::text, NULL::text, NULL::text, NULL::jsonb, v_gift.unlock_at;
    RETURN;
  END IF;

  UPDATE public.gifts SET opened_at = COALESCE(opened_at, now()) WHERE id = v_gift.id;
  UPDATE public.gift_links SET open_count = open_count + 1, last_opened_at = now()
   WHERE gift_id = v_gift.id AND token = p_token;

  RETURN QUERY SELECT 'ok'::text, v_gift.message, v_gift.surprise_url, v_gift.config, v_gift.unlock_at;
END $$;

CREATE OR REPLACE FUNCTION public.react_to_gift_by_token(p_token text, p_reaction text, p_reply text DEFAULT '')
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_id uuid;
  v_opened_at timestamptz;
BEGIN
  IF p_reaction NOT IN ('😍', '🥹', '😂', '🔥', '🙏') THEN RETURN 'invalid_reaction'; END IF;
  SELECT id, opened_at INTO v_id, v_opened_at FROM public.gifts WHERE token = p_token AND status = 'published' LIMIT 1;
  IF v_id IS NULL THEN RETURN 'not_found'; END IF;
  IF v_opened_at IS NULL THEN RETURN 'not_opened'; END IF;
  UPDATE public.gifts
     SET reaction = p_reaction, reply = left(btrim(COALESCE(p_reply, '')), 280), replied_at = now()
   WHERE id = v_id;
  RETURN 'ok';
END $$;

-- =============================================================================
-- 9. الدوال المالية والإدارية (المحفظة، الشحن اليدوي، الشراء الذري، التحميل)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.admin_topup(p_user uuid, p_amount numeric, p_reference text, p_note text DEFAULT '')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_admin uuid := public.app_uid();
  v_min numeric := public.config_numeric('min_topup_amount', 10);
  v_max numeric := public.config_numeric('max_topup_amount', 5000);
  v_cap numeric := public.config_numeric('max_wallet_balance', 50000);
  v_balance numeric;
  v_tx uuid;
  v_ref text := trim(coalesce(p_reference, ''));
BEGIN
  IF v_admin IS NULL OR NOT public.is_admin() THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  IF p_user IS NULL OR NOT EXISTS (SELECT 1 FROM public.users WHERE id = p_user) THEN RAISE EXCEPTION 'INVALID_USER'; END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'INVALID_AMOUNT'; END IF;
  IF p_amount < v_min OR p_amount > v_max THEN RAISE EXCEPTION 'AMOUNT_OUT_OF_RANGE'; END IF;
  IF length(v_ref) < 4 OR length(v_ref) > 120 THEN RAISE EXCEPTION 'INVALID_REFERENCE'; END IF;
  IF EXISTS (SELECT 1 FROM public.wallet_transactions WHERE reference = 'TOPUP:' || v_ref) THEN RAISE EXCEPTION 'DUPLICATE_REFERENCE'; END IF;

  INSERT INTO public.wallets (user_id) VALUES (p_user) ON CONFLICT (user_id) DO NOTHING;
  UPDATE public.wallets
     SET balance = balance + p_amount, version = version + 1, updated_at = now()
   WHERE user_id = p_user AND balance + p_amount <= v_cap
   RETURNING balance INTO v_balance;
  IF v_balance IS NULL THEN RAISE EXCEPTION 'BALANCE_CAP_EXCEEDED'; END IF;

  INSERT INTO public.wallet_transactions (user_id, type, amount, balance_after, reference, note, created_by)
  VALUES (p_user, 'topup', p_amount, v_balance, 'TOPUP:' || v_ref, coalesce(p_note, ''), v_admin)
  RETURNING id INTO v_tx;

  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, details)
  VALUES (v_admin, 'wallet.topup', 'user', p_user::text,
          jsonb_build_object('amount', p_amount, 'reference', v_ref, 'transaction', v_tx, 'balance_after', v_balance));

  RETURN jsonb_build_object('transaction_id', v_tx, 'balance', v_balance);
END $$;

CREATE OR REPLACE FUNCTION public.admin_adjust_wallet(p_user uuid, p_amount numeric, p_reference text, p_note text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_admin uuid := public.app_uid();
  v_cap numeric := public.config_numeric('max_wallet_balance', 50000);
  v_balance numeric;
  v_tx uuid;
  v_ref text := trim(coalesce(p_reference, ''));
BEGIN
  IF v_admin IS NULL OR NOT public.is_admin() THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  IF p_user IS NULL OR NOT EXISTS (SELECT 1 FROM public.users WHERE id = p_user) THEN RAISE EXCEPTION 'INVALID_USER'; END IF;
  IF p_amount IS NULL OR p_amount = 0 THEN RAISE EXCEPTION 'INVALID_AMOUNT'; END IF;
  IF abs(p_amount) > public.config_numeric('max_topup_amount', 5000) THEN RAISE EXCEPTION 'AMOUNT_OUT_OF_RANGE'; END IF;
  IF length(trim(coalesce(p_note, ''))) < 5 THEN RAISE EXCEPTION 'NOTE_REQUIRED'; END IF;
  IF length(v_ref) < 4 OR length(v_ref) > 120 THEN RAISE EXCEPTION 'INVALID_REFERENCE'; END IF;
  IF EXISTS (SELECT 1 FROM public.wallet_transactions WHERE reference = 'ADJ:' || v_ref) THEN RAISE EXCEPTION 'DUPLICATE_REFERENCE'; END IF;

  INSERT INTO public.wallets (user_id) VALUES (p_user) ON CONFLICT (user_id) DO NOTHING;
  UPDATE public.wallets
     SET balance = balance + p_amount, version = version + 1, updated_at = now()
   WHERE user_id = p_user
     AND balance + p_amount >= 0
     AND (p_amount < 0 OR balance + p_amount <= v_cap)
   RETURNING balance INTO v_balance;
  IF v_balance IS NULL THEN
    IF p_amount > 0 THEN RAISE EXCEPTION 'BALANCE_CAP_EXCEEDED'; END IF;
    RAISE EXCEPTION 'INSUFFICIENT_BALANCE';
  END IF;

  INSERT INTO public.wallet_transactions (user_id, type, amount, balance_after, reference, note, created_by)
  VALUES (p_user, 'adjustment', p_amount, v_balance, 'ADJ:' || v_ref, trim(p_note), v_admin)
  RETURNING id INTO v_tx;

  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, details)
  VALUES (v_admin, 'wallet.adjustment', 'user', p_user::text,
          jsonb_build_object('amount', p_amount, 'reference', v_ref, 'note', trim(p_note), 'transaction', v_tx));
  RETURN jsonb_build_object('transaction_id', v_tx, 'balance', v_balance);
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_role(p_user uuid, p_role text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_admin uuid := public.app_uid();
  v_previous text;
BEGIN
  IF v_admin IS NULL OR NOT public.is_admin() THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  IF p_role NOT IN ('admin', 'seller', 'customer') THEN RAISE EXCEPTION 'INVALID_ROLE'; END IF;
  IF p_user IS NULL OR NOT EXISTS (SELECT 1 FROM public.users WHERE id = p_user) THEN RAISE EXCEPTION 'INVALID_USER'; END IF;
  SELECT role INTO v_previous FROM public.user_roles WHERE user_id = p_user;
  IF v_previous = 'admin' AND p_role <> 'admin'
     AND (SELECT count(*) FROM public.user_roles WHERE role = 'admin') <= 1 THEN
    RAISE EXCEPTION 'LAST_ADMIN';
  END IF;

  INSERT INTO public.user_roles (user_id, role) VALUES (p_user, p_role)
  ON CONFLICT (user_id) DO UPDATE SET role = EXCLUDED.role, updated_at = now();

  UPDATE public.users
     SET role = CASE
           WHEN p_role = 'admin' AND role = 'owner' THEN 'owner'
           WHEN p_role = 'admin' THEN 'admin'
           WHEN p_role = 'seller' THEN 'merchant'
           ELSE 'user'
         END,
         updated_at = now()
   WHERE id = p_user;

  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, details)
  VALUES (v_admin, 'role.set', 'user', p_user::text, jsonb_build_object('from', v_previous, 'to', p_role));
  RETURN jsonb_build_object('user_id', p_user, 'role', p_role);
END $$;

CREATE OR REPLACE FUNCTION public.approve_shop(p_shop uuid, p_approve boolean, p_note text DEFAULT '')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_admin uuid := public.app_uid();
  v_shop public.shops;
  v_status text;
BEGIN
  IF v_admin IS NULL OR NOT public.is_admin() THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  SELECT * INTO v_shop FROM public.shops WHERE id = p_shop FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'SHOP_NOT_FOUND'; END IF;
  v_status := CASE WHEN p_approve THEN 'approved' ELSE 'suspended' END;

  UPDATE public.shops
     SET status = v_status,
         approved_at = CASE WHEN p_approve THEN coalesce(approved_at, now()) ELSE approved_at END,
         updated_at = now()
   WHERE id = p_shop;

  UPDATE public.stores SET status = CASE WHEN p_approve THEN 'active' ELSE 'suspended' END, updated_at = now()
   WHERE id = p_shop OR seller_id IN (SELECT id FROM public.sellers WHERE user_id = v_shop.owner_id);

  UPDATE public.sellers
     SET status = CASE WHEN p_approve THEN 'active' ELSE 'suspended' END,
         suspended_reason = CASE WHEN p_approve THEN '' ELSE coalesce(p_note, '') END,
         updated_at = now()
   WHERE user_id = v_shop.owner_id;

  IF p_approve THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (v_shop.owner_id, 'seller')
    ON CONFLICT (user_id) DO UPDATE SET role = 'seller', updated_at = now()
    WHERE public.user_roles.role <> 'admin';
  END IF;

  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, details)
  VALUES (v_admin, CASE WHEN p_approve THEN 'shop.approve' ELSE 'shop.suspend' END, 'shop', p_shop::text,
          jsonb_build_object('note', coalesce(p_note, '')));
  RETURN jsonb_build_object('shop_id', p_shop, 'status', v_status);
END $$;

CREATE OR REPLACE FUNCTION public.create_product(
  p_title text,
  p_price numeric,
  p_is_one_time boolean DEFAULT false,
  p_shop uuid DEFAULT NULL,
  p_download_file_url text DEFAULT '',
  p_base_template text DEFAULT 'royal'
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_uid uuid := public.app_uid();
  v_shop public.shops;
  v_seller uuid;
  v_store uuid;
  v_id uuid;
  v_slug text;
  v_title text := trim(coalesce(p_title, ''));
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'UNAUTHENTICATED'; END IF;
  SELECT * INTO v_shop FROM public.shops
   WHERE (p_shop IS NULL AND owner_id = v_uid) OR (p_shop IS NOT NULL AND id = p_shop AND owner_id = v_uid)
   LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'SHOP_NOT_FOUND'; END IF;
  IF v_shop.status <> 'approved' THEN RAISE EXCEPTION 'SHOP_NOT_APPROVED'; END IF;
  IF length(v_title) < 3 THEN RAISE EXCEPTION 'INVALID_TITLE'; END IF;
  IF p_price IS NULL OR p_price <= 0 OR p_price > 100000 THEN RAISE EXCEPTION 'INVALID_PRICE'; END IF;

  SELECT id INTO v_seller FROM public.sellers WHERE user_id = v_uid LIMIT 1;
  SELECT id INTO v_store FROM public.stores WHERE seller_id = v_seller LIMIT 1;
  v_slug := lower(regexp_replace(coalesce(nullif(regexp_replace(v_title, '[^a-zA-Z0-9 ]', '', 'g'), ''), 'gift'), '\s+', '-', 'g'))
            || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);

  INSERT INTO public.products (seller_id, store_id, shop_id, slug, title, description, price_cents, status,
                               is_active, is_one_time, download_file_url, download_limit, base_template, images)
  VALUES (v_seller, coalesce(v_store, v_shop.id), v_shop.id, v_slug, v_title, '', round(p_price * 100)::int, 'approved',
          true, coalesce(p_is_one_time, false), coalesce(p_download_file_url, ''),
          public.config_numeric('max_download_count', 5)::int, coalesce(p_base_template, 'royal'), '[]'::jsonb)
  RETURNING id INTO v_id;

  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, details)
  VALUES (v_uid, 'product.create', 'product', v_id::text, jsonb_build_object('shop', v_shop.id, 'price', p_price));
  RETURN jsonb_build_object('product_id', v_id, 'slug', v_slug);
END $$;

CREATE OR REPLACE FUNCTION public.update_product_price(p_product uuid, p_price numeric)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_uid uuid := public.app_uid();
  v_product public.products;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'UNAUTHENTICATED'; END IF;
  SELECT * INTO v_product FROM public.products WHERE id = p_product AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'PRODUCT_NOT_FOUND'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.shops s WHERE s.id = v_product.shop_id AND s.owner_id = v_uid AND s.status = 'approved') THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;
  IF p_price IS NULL OR p_price <= 0 OR p_price > 100000 THEN RAISE EXCEPTION 'INVALID_PRICE'; END IF;

  UPDATE public.products SET price_cents = round(p_price * 100)::int, updated_at = now() WHERE id = p_product;
  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, details)
  VALUES (v_uid, 'product.price_update', 'product', p_product::text,
          jsonb_build_object('old_cents', v_product.price_cents, 'new_cents', round(p_price * 100)::int));
  RETURN jsonb_build_object('product_id', p_product, 'price_cents', round(p_price * 100)::int);
END $$;

CREATE OR REPLACE FUNCTION public.request_topup(p_amount numeric, p_method text, p_payer_reference text, p_proof_url text DEFAULT '')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_uid uuid := public.app_uid();
  v_min numeric := public.config_numeric('min_topup_amount', 10);
  v_max numeric := public.config_numeric('max_topup_amount', 5000);
  v_ref text := trim(coalesce(p_payer_reference, ''));
  v_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'UNAUTHENTICATED'; END IF;
  IF p_amount IS NULL OR p_amount < v_min OR p_amount > v_max THEN RAISE EXCEPTION 'AMOUNT_OUT_OF_RANGE'; END IF;
  IF p_method NOT IN ('vodafone_cash', 'instapay', 'bank_transfer') THEN RAISE EXCEPTION 'INVALID_METHOD'; END IF;
  IF length(v_ref) < 4 OR length(v_ref) > 120 THEN RAISE EXCEPTION 'INVALID_REFERENCE'; END IF;
  IF EXISTS (
    SELECT 1 FROM public.topup_requests t
    WHERE t.user_id = v_uid AND t.payer_reference = v_ref AND t.status IN ('pending', 'approved')
  ) THEN
    RAISE EXCEPTION 'DUPLICATE_REFERENCE';
  END IF;

  INSERT INTO public.topup_requests (user_id, amount, method, payer_reference, proof_url)
  VALUES (v_uid, p_amount, p_method, v_ref, coalesce(p_proof_url, ''))
  RETURNING id INTO v_id;

  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, details)
  VALUES (v_uid, 'topup.request', 'topup', v_id::text, jsonb_build_object('amount', p_amount, 'method', p_method));
  RETURN jsonb_build_object('request_id', v_id, 'status', 'pending');
END $$;

CREATE OR REPLACE FUNCTION public.admin_review_topup(p_request uuid, p_decision text, p_note text DEFAULT '')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_admin uuid := public.app_uid();
  v_req public.topup_requests;
  v_result jsonb;
  v_tx uuid;
BEGIN
  IF v_admin IS NULL OR NOT public.is_admin() THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  IF p_decision NOT IN ('approve', 'reject') THEN RAISE EXCEPTION 'INVALID_DECISION'; END IF;
  SELECT * INTO v_req FROM public.topup_requests WHERE id = p_request FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'REQUEST_NOT_FOUND'; END IF;
  IF v_req.status <> 'pending' THEN RAISE EXCEPTION 'REQUEST_ALREADY_REVIEWED'; END IF;

  IF p_decision = 'approve' THEN
    v_result := public.admin_topup(v_req.user_id, v_req.amount, 'REQ-' || v_req.id::text, coalesce(p_note, 'طلب شحن'));
    v_tx := (v_result ->> 'transaction_id')::uuid;
    UPDATE public.topup_requests
       SET status = 'approved', note = coalesce(p_note, ''), reviewed_by = v_admin,
           reviewed_at = now(), wallet_transaction_id = v_tx
     WHERE id = p_request;
  ELSE
    UPDATE public.topup_requests
       SET status = 'rejected', note = coalesce(p_note, ''), reviewed_by = v_admin,
           reviewed_at = now()
     WHERE id = p_request;
  END IF;

  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, details)
  VALUES (v_admin, 'topup.' || p_decision, 'topup', p_request::text, jsonb_build_object('note', coalesce(p_note, '')));
  RETURN jsonb_build_object(
    'request_id', p_request,
    'user_id', v_req.user_id,
    'status', CASE WHEN p_decision = 'approve' THEN 'approved' ELSE 'rejected' END
  );
END $$;

CREATE OR REPLACE FUNCTION public.buy_product(p_product uuid, p_idempotency_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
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
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'UNAUTHENTICATED'; END IF;
  IF length(v_key) < 8 OR length(v_key) > 100 THEN RAISE EXCEPTION 'INVALID_IDEMPOTENCY_KEY'; END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_key));
  SELECT * INTO v_existing FROM public.wallet_transactions WHERE idempotency_key = v_key LIMIT 1;
  IF FOUND THEN
    IF v_existing.user_id <> v_uid THEN RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT'; END IF;
    SELECT o.order_number INTO v_existing_number FROM public.orders o WHERE o.id::text = v_existing.reference LIMIT 1;
    RETURN jsonb_build_object(
      'order_id', v_existing.reference,
      'order_number', v_existing_number,
      'balance', (SELECT balance FROM public.wallets WHERE user_id = v_uid),
      'price', abs(v_existing.amount),
      'replayed', true
    );
  END IF;

  SELECT * INTO v_product FROM public.products WHERE id = p_product AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'PRODUCT_NOT_FOUND'; END IF;
  IF v_product.status <> 'approved' OR NOT v_product.is_active THEN RAISE EXCEPTION 'PRODUCT_INACTIVE'; END IF;

  SELECT * INTO v_shop FROM public.shops WHERE id = v_product.shop_id;
  IF NOT FOUND OR v_shop.status <> 'approved' THEN RAISE EXCEPTION 'SHOP_NOT_APPROVED'; END IF;
  IF v_shop.owner_id = v_uid THEN RAISE EXCEPTION 'CANNOT_BUY_OWN_PRODUCT'; END IF;

  IF v_product.is_one_time AND EXISTS (
    SELECT 1 FROM public.orders o
    WHERE coalesce(o.buyer_id, o.user_id) = v_uid AND o.product_id = v_product.id AND o.status IN ('paid', 'completed')
  ) THEN
    RAISE EXCEPTION 'ALREADY_OWNED';
  END IF;

  -- احتساب السعر الفعّال (مع احترام فترة التخفيض) من قاعدة البيانات فقط
  IF v_product.sale_price_cents IS NOT NULL
     AND v_product.sale_price_cents < v_product.price_cents
     AND (v_product.sale_starts_at IS NULL OR v_product.sale_starts_at <= now())
     AND (v_product.sale_ends_at IS NULL OR v_product.sale_ends_at > now()) THEN
    v_unit_cents := v_product.sale_price_cents;
  ELSE
    v_unit_cents := v_product.price_cents;
  END IF;

  v_price := round(v_unit_cents::numeric / 100.0, 2);
  IF v_price <= 0 THEN RAISE EXCEPTION 'INVALID_PRICE'; END IF;

  INSERT INTO public.wallets (user_id) VALUES (v_uid) ON CONFLICT (user_id) DO NOTHING;
  v_balance := NULL;
  UPDATE public.wallets
     SET balance = balance - v_price, version = version + 1, updated_at = now()
   WHERE user_id = v_uid AND balance >= v_price
   RETURNING balance INTO v_balance;
  IF v_balance IS NULL THEN RAISE EXCEPTION 'INSUFFICIENT_FUNDS'; END IF;

  v_number := 'FD-W' || to_char(now(), 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
  INSERT INTO public.orders (order_number, user_id, buyer_id, product_id, status, subtotal_cents, discount_cents,
                             total_cents, price_paid, currency, payment_provider, paid_at, metadata)
  VALUES (v_number, v_uid, v_uid, v_product.id, 'paid', v_unit_cents, 0, v_unit_cents,
          v_price, coalesce(nullif(v_product.currency, ''), 'EGP'), 'wallet', now(), jsonb_build_object('idempotency_key', v_key))
  RETURNING id INTO v_order;

  SELECT coalesce(commission_rate_bps, public.config_numeric('default_commission_bps', 1500)::int) INTO v_rate
    FROM public.sellers WHERE id = v_product.seller_id;
  v_rate := coalesce(v_rate, public.config_numeric('default_commission_bps', 1500)::int);
  v_fee := round(v_price * v_rate / 10000.0, 2);
  v_net := v_price - v_fee;

  INSERT INTO public.order_items (order_id, item_type, product_id, seller_id, store_id, title, quantity,
                                  unit_price_cents, total_cents, discount_cents, paid_cents, commission_rate_bps,
                                  platform_fee_cents, seller_net_cents)
  VALUES (v_order, 'marketplace_product', v_product.id, v_product.seller_id, v_product.store_id, v_product.title, 1,
          v_unit_cents, v_unit_cents, 0, v_unit_cents, v_rate,
          round(v_fee * 100)::int, round(v_net * 100)::int)
  RETURNING id INTO v_order_item;

  INSERT INTO public.seller_earnings (shop_id, order_id, amount) VALUES (v_shop.id, v_order, v_net);

  INSERT INTO public.commissions (order_item_id, order_id, seller_id, gross_cents, discount_cents, paid_cents,
                                  rate_bps, platform_fee_cents, seller_earning_cents, status, available_at)
  VALUES (v_order_item, v_order, v_product.seller_id, v_unit_cents, 0, v_unit_cents, v_rate,
          round(v_fee * 100)::int, round(v_net * 100)::int, 'pending', now() + (v_hold_days || ' days')::interval)
  ON CONFLICT (order_item_id) DO NOTHING;

  INSERT INTO public.seller_wallets (seller_id) VALUES (v_product.seller_id) ON CONFLICT (seller_id) DO NOTHING;
  UPDATE public.seller_wallets
     SET pending_cents = pending_cents + round(v_net * 100)::int,
         lifetime_earnings_cents = lifetime_earnings_cents + round(v_net * 100)::int,
         updated_at = now()
   WHERE seller_id = v_product.seller_id
   RETURNING pending_cents INTO v_seller_wallet;

  INSERT INTO public.seller_wallet_transactions
    (seller_id, type, bucket, amount_cents, balance_after_cents, reference_type, reference_id, note)
  VALUES
    (v_product.seller_id, 'sale', 'pending', round(v_net * 100)::int, v_seller_wallet, 'order', v_number, 'بيع من المحفظة');

  UPDATE public.products SET sales_count = sales_count + 1, updated_at = now() WHERE id = v_product.id;

  INSERT INTO public.wallet_transactions (user_id, type, amount, balance_after, reference, idempotency_key, note, created_by)
  VALUES (v_uid, 'purchase', -v_price, v_balance, v_order::text, v_key, 'شراء ' || v_product.title, v_uid);

  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, details)
  VALUES (v_uid, 'order.purchase', 'order', v_order::text,
          jsonb_build_object('product', v_product.id, 'price', v_price, 'shop', v_shop.id));

  RETURN jsonb_build_object('order_id', v_order, 'order_number', v_number, 'balance', v_balance,
                            'price', v_price, 'replayed', false);
END $$;

CREATE OR REPLACE FUNCTION public.record_download(p_order uuid, p_ip text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_uid uuid := public.app_uid();
  v_order public.orders;
  v_product_id uuid;
  v_product public.products;
  v_limit int;
  v_ip inet := NULL;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'UNAUTHENTICATED'; END IF;
  SELECT * INTO v_order FROM public.orders WHERE id = p_order FOR UPDATE;
  IF NOT FOUND OR coalesce(v_order.buyer_id, v_order.user_id) IS DISTINCT FROM v_uid OR v_order.status NOT IN ('paid', 'completed') THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  v_product_id := v_order.product_id;
  IF v_product_id IS NULL THEN
    SELECT oi.product_id INTO v_product_id FROM public.order_items oi
     WHERE oi.order_id = v_order.id AND oi.product_id IS NOT NULL LIMIT 1;
  END IF;
  SELECT * INTO v_product FROM public.products WHERE id = v_product_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'PRODUCT_NOT_FOUND'; END IF;

  v_limit := least(greatest(coalesce(v_product.download_limit, 5), 1), public.config_numeric('max_download_count', 5)::int);
  IF v_order.download_count >= v_limit THEN RAISE EXCEPTION 'DOWNLOAD_LIMIT_REACHED'; END IF;

  IF nullif(trim(coalesce(p_ip, '')), '') IS NOT NULL THEN
    BEGIN
      v_ip := trim(p_ip)::inet;
    EXCEPTION WHEN invalid_text_representation THEN
      v_ip := NULL;
    END;
  END IF;

  UPDATE public.orders SET download_count = download_count + 1, updated_at = now() WHERE id = p_order;
  INSERT INTO public.download_events (order_id, user_id, product_id, ip)
  VALUES (p_order, v_uid, v_product.id, v_ip);

  RETURN jsonb_build_object(
    'product_id', v_product.id,
    'title', v_product.title,
    'file_url', coalesce(nullif(v_product.download_file_url, ''), v_product.design_files ->> 0, ''),
    'downloads', v_order.download_count + 1,
    'limit', v_limit,
    'ttl_seconds', public.config_numeric('download_url_ttl_seconds', 60)::int
  );
END $$;

CREATE OR REPLACE FUNCTION public.reconcile_wallets()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_admin uuid := public.app_uid();
  v_checked int := 0;
  v_incidents int := 0;
  r record;
BEGIN
  IF v_admin IS NOT NULL AND NOT public.is_admin() THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  FOR r IN
    SELECT w.user_id, w.balance,
           coalesce((SELECT sum(t.amount) FROM public.wallet_transactions t WHERE t.user_id = w.user_id), 0) AS ledger
    FROM public.wallets w
  LOOP
    v_checked := v_checked + 1;
    IF r.ledger <> r.balance THEN
      INSERT INTO public.wallet_incidents (user_id, ledger_sum, balance, difference)
      VALUES (r.user_id, r.ledger, r.balance, r.balance - r.ledger);
      v_incidents := v_incidents + 1;
    END IF;
  END LOOP;
  IF v_admin IS NOT NULL THEN
    INSERT INTO public.audit_log (actor_id, action, target_type, target_id, details)
    VALUES (v_admin, 'wallet.reconcile', 'wallet', '', jsonb_build_object('checked', v_checked, 'incidents', v_incidents));
  END IF;
  RETURN jsonb_build_object('checked', v_checked, 'incidents', v_incidents);
END $$;

CREATE OR REPLACE FUNCTION public.consume_rate_limit(p_key text, p_limit int, p_window_seconds int)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_window timestamptz;
  v_hits int;
BEGIN
  IF p_key IS NULL OR length(p_key) < 3 OR p_limit < 1 OR p_window_seconds < 1 THEN
    RAISE EXCEPTION 'INVALID_RATE_LIMIT_ARGS';
  END IF;
  v_window := to_timestamp(floor(extract(epoch FROM now()) / p_window_seconds) * p_window_seconds);
  INSERT INTO public.rate_limits (bucket_key, window_start, hits) VALUES (p_key, v_window, 1)
  ON CONFLICT (bucket_key, window_start) DO UPDATE SET hits = public.rate_limits.hits + 1
  RETURNING hits INTO v_hits;
  RETURN jsonb_build_object(
    'allowed', v_hits <= p_limit,
    'hits', v_hits,
    'limit', p_limit,
    'retry_after', ceil(extract(epoch FROM (v_window + (p_window_seconds || ' seconds')::interval - now())))
  );
END $$;

-- =============================================================================
-- 10. تفعيل RLS على جميع الجداول (Deny by Default) والسياسات الصريحة
-- =============================================================================

DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;

-- الكتالوج العام
DROP POLICY IF EXISTS template_categories_public_read ON public.template_categories;
CREATE POLICY template_categories_public_read ON public.template_categories
  FOR SELECT TO anon, authenticated USING (is_active = true);

DROP POLICY IF EXISTS templates_public_read ON public.templates;
CREATE POLICY templates_public_read ON public.templates
  FOR SELECT TO anon, authenticated USING (is_active = true);

DROP POLICY IF EXISTS product_categories_public_read ON public.product_categories;
CREATE POLICY product_categories_public_read ON public.product_categories
  FOR SELECT TO anon, authenticated USING (is_active = true);

DROP POLICY IF EXISTS shops_public_read ON public.shops;
CREATE POLICY shops_public_read ON public.shops
  FOR SELECT TO anon, authenticated USING (status = 'approved');

DROP POLICY IF EXISTS shops_owner_read ON public.shops;
CREATE POLICY shops_owner_read ON public.shops
  FOR SELECT TO authenticated USING (owner_id = public.app_uid());

DROP POLICY IF EXISTS stores_public_read ON public.stores;
CREATE POLICY stores_public_read ON public.stores
  FOR SELECT TO anon, authenticated USING (status = 'active');

DROP POLICY IF EXISTS products_public_read ON public.products;
CREATE POLICY products_public_read ON public.products
  FOR SELECT TO anon, authenticated
  USING (status = 'approved' AND is_active = true AND deleted_at IS NULL AND public.shop_is_public(shop_id));

DROP POLICY IF EXISTS products_owner_read ON public.products;
CREATE POLICY products_owner_read ON public.products
  FOR SELECT TO authenticated USING (public.is_shop_owner(shop_id));

DROP POLICY IF EXISTS product_reviews_public_read ON public.product_reviews;
CREATE POLICY product_reviews_public_read ON public.product_reviews
  FOR SELECT TO anon, authenticated USING (is_visible = true);

-- بيانات المستخدم الخاصة
DROP POLICY IF EXISTS users_self_read ON public.users;
CREATE POLICY users_self_read ON public.users
  FOR SELECT TO authenticated USING (id = public.app_uid());

DROP POLICY IF EXISTS gifts_owner_read ON public.gifts;
CREATE POLICY gifts_owner_read ON public.gifts
  FOR SELECT TO authenticated USING (user_id = public.app_uid());

DROP POLICY IF EXISTS gift_links_owner_read ON public.gift_links;
CREATE POLICY gift_links_owner_read ON public.gift_links
  FOR SELECT TO authenticated USING (user_id = public.app_uid());

DROP POLICY IF EXISTS media_assets_owner_read ON public.media_assets;
CREATE POLICY media_assets_owner_read ON public.media_assets
  FOR SELECT TO authenticated USING (user_id = public.app_uid() AND status = 'active');

DROP POLICY IF EXISTS user_entitlements_owner_read ON public.user_entitlements;
CREATE POLICY user_entitlements_owner_read ON public.user_entitlements
  FOR SELECT TO authenticated USING (user_id = public.app_uid());

DROP POLICY IF EXISTS orders_buyer_read ON public.orders;
CREATE POLICY orders_buyer_read ON public.orders
  FOR SELECT TO authenticated USING (coalesce(buyer_id, user_id) = public.app_uid());

DROP POLICY IF EXISTS order_items_buyer_read ON public.order_items;
CREATE POLICY order_items_buyer_read ON public.order_items
  FOR SELECT TO authenticated USING (public.owns_order(order_id));

DROP POLICY IF EXISTS wallets_owner_read ON public.wallets;
CREATE POLICY wallets_owner_read ON public.wallets
  FOR SELECT TO authenticated USING (user_id = public.app_uid());

DROP POLICY IF EXISTS wallet_tx_owner_read ON public.wallet_transactions;
CREATE POLICY wallet_tx_owner_read ON public.wallet_transactions
  FOR SELECT TO authenticated USING (user_id = public.app_uid());

DROP POLICY IF EXISTS user_roles_self_read ON public.user_roles;
CREATE POLICY user_roles_self_read ON public.user_roles
  FOR SELECT TO authenticated USING (user_id = public.app_uid());

DROP POLICY IF EXISTS topup_requests_owner_read ON public.topup_requests;
CREATE POLICY topup_requests_owner_read ON public.topup_requests
  FOR SELECT TO authenticated USING (user_id = public.app_uid());

DROP POLICY IF EXISTS seller_earnings_owner_read ON public.seller_earnings;
CREATE POLICY seller_earnings_owner_read ON public.seller_earnings
  FOR SELECT TO authenticated USING (public.is_shop_owner(shop_id));

-- جداول الإدارة فقط
DROP POLICY IF EXISTS audit_log_admin_read ON public.audit_log;
CREATE POLICY audit_log_admin_read ON public.audit_log
  FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS audit_logs_owner_select ON public.audit_logs;
CREATE POLICY audit_logs_owner_select ON public.audit_logs
  FOR SELECT TO authenticated USING (public.is_owner());

DROP POLICY IF EXISTS platform_settings_owner_select ON public.platform_settings;
CREATE POLICY platform_settings_owner_select ON public.platform_settings
  FOR SELECT TO authenticated USING (public.is_owner());

DROP POLICY IF EXISTS wallet_incidents_admin_read ON public.wallet_incidents;
CREATE POLICY wallet_incidents_admin_read ON public.wallet_incidents
  FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS config_auth_read ON public.config;
CREATE POLICY config_auth_read ON public.config
  FOR SELECT TO authenticated USING (public.app_uid() IS NOT NULL);

-- =============================================================================
-- 11. الصلاحيات (Least Privilege Grants & Revokes)
-- =============================================================================

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;

GRANT SELECT ON public.template_categories, public.templates, public.product_categories,
                public.shops, public.stores, public.products, public.product_reviews
  TO anon, authenticated;

GRANT SELECT ON public.users, public.gifts, public.gift_links, public.media_assets,
                public.user_entitlements, public.orders, public.order_items,
                public.wallets, public.wallet_transactions, public.user_roles,
                public.topup_requests, public.seller_earnings, public.audit_log,
                public.audit_logs, public.platform_settings, public.wallet_incidents,
                public.config
  TO authenticated;

GRANT EXECUTE ON FUNCTION public.shop_is_public(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_gift_preview_by_token(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.open_gift_by_token(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.react_to_gift_by_token(text, text, text) TO anon, authenticated;

GRANT EXECUTE ON FUNCTION public.app_uid() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_owner() TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_shop_owner(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.owns_order(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.config_numeric(text, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.buy_product(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_topup(numeric, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_download(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_product(text, numeric, boolean, uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_product_price(uuid, numeric) TO authenticated;

-- دوال الإدارة محصورة على service_role (السيرفر فقط)
REVOKE EXECUTE ON FUNCTION public.make_owner(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_topup(uuid, numeric, text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_adjust_wallet(uuid, numeric, text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_review_topup(uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_set_role(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.approve_shop(uuid, boolean, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.reconcile_wallets() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.consume_rate_limit(text, int, int) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user_wallet() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_supabase_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.deny_row_mutation() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.make_owner(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_topup(uuid, numeric, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_adjust_wallet(uuid, numeric, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_review_topup(uuid, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_set_role(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.approve_shop(uuid, boolean, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.reconcile_wallets() TO service_role;
GRANT EXECUTE ON FUNCTION public.consume_rate_limit(text, int, int) TO service_role;

-- =============================================================================
-- 12. التخزين الخاص (Supabase Storage Buckets: farha-media + farha-pied)
-- =============================================================================

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'storage')
     AND to_regclass('storage.buckets') IS NOT NULL THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES ('farha-media', 'farha-media', false, 10485760, ARRAY['image/webp', 'image/png', 'image/jpeg', 'image/gif', 'image/avif', 'application/pdf'])
    ON CONFLICT (id) DO UPDATE
      SET public = false,
          file_size_limit = 10485760,
          allowed_mime_types = ARRAY['image/webp', 'image/png', 'image/jpeg', 'image/gif', 'image/avif', 'application/pdf'];

    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES ('farha-pied', 'farha-pied', false, 5242880, ARRAY['image/webp', 'image/png', 'image/jpeg'])
    ON CONFLICT (id) DO UPDATE
      SET public = false,
          file_size_limit = 5242880,
          allowed_mime_types = ARRAY['image/webp', 'image/png', 'image/jpeg'];

    IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'storage' AND tablename = 'objects') THEN
      EXECUTE 'DROP POLICY IF EXISTS farha_media_no_client_read ON storage.objects';
      EXECUTE 'DROP POLICY IF EXISTS farha_pied_no_client_read ON storage.objects';
      EXECUTE $p$CREATE POLICY farha_media_no_client_read ON storage.objects FOR SELECT TO anon, authenticated USING (bucket_id = 'farha-media' AND false)$p$;
      EXECUTE $p$CREATE POLICY farha_pied_no_client_read ON storage.objects FOR SELECT TO anon, authenticated USING (bucket_id = 'farha-pied' AND false)$p$;
      EXECUTE 'DROP POLICY IF EXISTS farha_media_no_client_write ON storage.objects';
      EXECUTE 'DROP POLICY IF EXISTS farha_pied_no_client_write ON storage.objects';
      EXECUTE $p$CREATE POLICY farha_media_no_client_write ON storage.objects FOR INSERT TO anon, authenticated WITH CHECK (bucket_id = 'farha-media' AND false)$p$;
      EXECUTE $p$CREATE POLICY farha_pied_no_client_write ON storage.objects FOR INSERT TO anon, authenticated WITH CHECK (bucket_id = 'farha-pied' AND false)$p$;
    END IF;
  END IF;
END $$;

COMMIT;

-- =============================================================================
-- خطوة أخيرة (بعد تسجيل حسابك في /signup):
-- SELECT public.make_owner(id) FROM public.users WHERE email = 'you@example.com';
-- =============================================================================
