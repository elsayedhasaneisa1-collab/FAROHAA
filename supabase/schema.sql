-- =============================================================================
-- FAROHAA (فرحة ديجيتال) — Complete Supabase / PostgreSQL Schema & Migration
-- =============================================================================
-- Safe, idempotent, non-destructive SQL:
--   * Works on a brand-new Supabase project AND on an existing FAROHAA database
--     that already contains public.users, public.sessions, and public.gifts.
--   * Never drops tables, never drops existing columns, and never deletes rows.
--   * Enables Row Level Security (RLS) on every application table with strict
--     owner/role isolation and secure token-based RPC functions for public gift
--     viewing so private gift messages are never exposed.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Extensions
-- -----------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 2. Tables & Safe Additive Migrations
-- -----------------------------------------------------------------------------

-- 2.1 Users & Profiles (extends existing public.users without data loss)
CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  name text NOT NULL,
  password_hash text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.users ALTER COLUMN password_hash DROP NOT NULL;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS auth_user_id uuid;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'user';
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS avatar_url text NOT NULL DEFAULT '';
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_email_unique') THEN
    ALTER TABLE public.users ADD CONSTRAINT users_email_unique UNIQUE (email);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_auth_user_id_unique') THEN
    ALTER TABLE public.users ADD CONSTRAINT users_auth_user_id_unique UNIQUE (auth_user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_role_check') THEN
    ALTER TABLE public.users ADD CONSTRAINT users_role_check
      CHECK (role IN ('user', 'merchant', 'admin'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_name_length_check') THEN
    ALTER TABLE public.users ADD CONSTRAINT users_name_length_check
      CHECK (char_length(btrim(name)) BETWEEN 2 AND 120);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_email_format_check') THEN
    ALTER TABLE public.users ADD CONSTRAINT users_email_format_check
      CHECK (email = lower(btrim(email)) AND email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_avatar_url_check') THEN
    ALTER TABLE public.users ADD CONSTRAINT users_avatar_url_check
      CHECK (avatar_url = '' OR avatar_url ~* '^https?://');
  END IF;
  -- Link auth_user_id -> auth.users(id) on Supabase instances where auth schema exists.
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'auth' AND table_name = 'users'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_auth_user_id_fkey'
  ) THEN
    ALTER TABLE public.users
      ADD CONSTRAINT users_auth_user_id_fkey
      FOREIGN KEY (auth_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
  END IF;
END $$;

-- 2.2 Server Sessions (preserved for backward compatibility / non-Supabase-Auth mode)
CREATE TABLE IF NOT EXISTS public.sessions (
  id text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2.3 Template Categories (تصنيفات القوالب)
CREATE TABLE IF NOT EXISTS public.template_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name_ar text NOT NULL,
  description text NOT NULL DEFAULT '',
  icon text NOT NULL DEFAULT '🎁',
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT template_categories_slug_check CHECK (slug ~ '^[a-z0-9][a-z0-9_-]{1,48}$'),
  CONSTRAINT template_categories_name_check CHECK (char_length(btrim(name_ar)) BETWEEN 2 AND 80)
);

-- 2.4 Commercial Libraries (المكتبات التجارية / حزم القوالب والأصول)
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
  CONSTRAINT commercial_libraries_cover_check CHECK (cover_image_url = '' OR cover_image_url ~* '^https?://')
);

-- 2.5 Templates Catalog (مكتبة القوالب — المجانية والمدفوعة)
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
  CONSTRAINT templates_name_check CHECK (char_length(btrim(name)) BETWEEN 2 AND 100),
  CONSTRAINT templates_effect_check CHECK (default_effect IN ('confetti', 'hearts', 'stars')),
  CONSTRAINT templates_price_check CHECK (
    price_cents >= 0
    AND ((is_free = true AND price_cents = 0) OR (is_free = false AND price_cents > 0))
  ),
  CONSTRAINT templates_currency_check CHECK (currency ~ '^[A-Z]{3}$'),
  CONSTRAINT templates_cover_check CHECK (cover_image_url = '' OR cover_image_url ~* '^https?://')
);

-- 2.6 Commercial Library Items (عناصر المكتبات التجارية)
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
  CONSTRAINT library_items_asset_url_check CHECK (asset_url = '' OR asset_url ~* '^https?://')
);

-- 2.7 Seed Default Categories & 5 Free FAROHAA Templates (safe, idempotent)
INSERT INTO public.template_categories (slug, name_ar, description, icon, sort_order, is_active)
VALUES
  ('birthday', 'أعياد الميلاد', 'قوالب احتفالية لأعياد الميلاد والشموع', '🎂', 1, true),
  ('letters',  'رسائل ومشاعر',  'ظروف ورسائل شخصية واهتمام',            '💌', 2, true),
  ('memories', 'ذكريات وألبومات', 'خطوط زمنية وألبومات صور تفاعلية',    '📸', 3, true),
  ('games',    'تحديات وألعاب', 'أسئلة وتحديات ممتعة للأصحاب',          '🧩', 4, true),
  ('general',  'مفاجآت عامة',   'صناديق هدايا تناسب كل المناسبات',      '🎁', 5, true)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.templates (
  id, category_id, name, tagline, description, emoji, occasion, default_effect,
  page_bg, primary_color, accent_color, soft_color, closed_cta, stage_hint,
  features, is_free, price_cents, currency, is_active, sort_order
)
VALUES
  (
    'birthday',
    (SELECT id FROM public.template_categories WHERE slug = 'birthday'),
    'مفاجأة عيد الميلاد',
    'مقدمة سينمائية، معرض صور، وشموع',
    'تجربة عيد ميلاد كاملة: مقدمة باسم صاحب الهدية، معرض صور متحرك، تهنئة شخصية، مؤثرات احتفالية، ومفاجأة أخيرة تفاعلية.',
    '🎂', 'عيد ميلاد', 'confetti',
    'linear-gradient(165deg,#FFD1E3 0%,#FFE9A8 58%,#D9FF4F 135%)',
    '#FF5A36', '#FFB8D1', '#FFF6FB',
    'افتح مفاجأة عيد ميلادك', 'اتنقل بين المشاهد ودوس على الشموع',
    '["مقدمة سينمائية بالاسم","معرض صور متحرك","شموع بتفاعل حقيقي","مفاجأة أخيرة"]'::jsonb,
    true, 0, 'EGP', true, 1
  ),
  (
    'letter',
    (SELECT id FROM public.template_categories WHERE slug = 'letters'),
    'رسالة إليك',
    'ظرف أنيق ورسالة بتتفتح تدريجيًا',
    'ظرف رقمي بتصميم راقٍ، حركة فتح سلسة، ورسالة تخرج وتنكشف تدريجيًا مع توقيع وصورة اختيارية.',
    '💌', 'حب واهتمام', 'hearts',
    'linear-gradient(165deg,#F1E6FF 0%,#FFE3EE 55%,#FFF3D4 130%)',
    '#D6336C', '#C9B8FF', '#FFF7FB',
    'افتح رسالتك', 'دوس على الظرف وكمّل فتح الرسالة',
    '["ظرف بتصميم أنيق","فتح تدريجي للرسالة","توقيع وصورة","خاتمة بقلوب"]'::jsonb,
    true, 0, 'EGP', true, 2
  ),
  (
    'memories',
    (SELECT id FROM public.template_categories WHERE slug = 'memories'),
    'ذكرياتنا',
    'ألبوم صور وخط زمني للحظاتكم',
    'خط زمني تفاعلي للذكريات، كل محطة فيها تاريخ وعنوان ووصف وصورة، ومشهد ختامي برسالة شخصية.',
    '📸', 'مناسبة خاصة', 'stars',
    'linear-gradient(165deg,#DCEFFF 0%,#DDF6E7 55%,#F6F1E7 130%)',
    '#0F766E', '#9FD8FF', '#F4FBF8',
    'افتح ألبوم ذكرياتنا', 'تنقّل عبر المحطات الزمنية',
    '["خط زمني للذكريات","تاريخ وعنوان ووصف لكل صورة","ألبوم صور","مشهد ختامي"]'::jsonb,
    true, 0, 'EGP', true, 3
  ),
  (
    'challenge',
    (SELECT id FROM public.template_categories WHERE slug = 'games'),
    'تحدي أعز صديق',
    '10 أسئلة ونتيجة متحركة',
    'لعبة أسئلة تفاعلية من 10 أسئلة بإجابات قابلة للتخصيص، مؤشر تقدم، وشاشة نتائج متحركة مع رسالة ختامية.',
    '🧩', 'للأصحاب', 'confetti',
    'linear-gradient(165deg,#E7FFB0 0%,#D9C6FF 55%,#FFD1BD 130%)',
    '#6D28D9', '#D9FF4F', '#FAF7FF',
    'ابدأ تحدي أعز صديق', 'جاوب على 10 أسئلة وشوف نتيجتك',
    '["10 أسئلة تفاعلية","إجابات قابلة للتخصيص","مؤشر تقدم","شاشة نتائج متحركة"]'::jsonb,
    true, 0, 'EGP', true, 4
  ),
  (
    'surprise',
    (SELECT id FROM public.template_categories WHERE slug = 'general'),
    'افتح هديتك',
    'صندوق بيفتح تدريجيًا ومفاجأة إضافية',
    'صندوق هدية تفاعلي بحركة فتح على مراحل، ظهور الصورة والرسالة، ومفاجأة إضافية اختيارية في النهاية.',
    '🎁', 'مفاجأة', 'confetti',
    'linear-gradient(165deg,#C9B8FF 0%,#F6F1E7 52%,#FFD1BD 135%)',
    '#FF5A36', '#D9FF4F', '#FFFFFF',
    'افتح هديتك', 'دوس على الصندوق وافتحه على مراحل',
    '["فتح تدريجي للصندوق","ظهور صورة ورسالة","مفاجأة إضافية اختيارية","لحظة احتفال أخيرة"]'::jsonb,
    true, 0, 'EGP', true, 5
  )
ON CONFLICT (id) DO NOTHING;

-- 2.8 Gifts & Customizations (extends existing public.gifts without data loss)
CREATE TABLE IF NOT EXISTS public.gifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  template text NOT NULL DEFAULT 'surprise',
  config jsonb,
  recipient_name text NOT NULL,
  sender_name text NOT NULL,
  occasion text NOT NULL,
  message text NOT NULL,
  surprise_url text NOT NULL DEFAULT '',
  effect text NOT NULL DEFAULT 'confetti',
  unlock_at timestamptz,
  reaction text NOT NULL DEFAULT '',
  reply text NOT NULL DEFAULT '',
  replied_at timestamptz,
  opened_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.gifts ADD COLUMN IF NOT EXISTS library_id uuid;
ALTER TABLE public.gifts ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'published';
ALTER TABLE public.gifts ADD COLUMN IF NOT EXISTS published_at timestamptz DEFAULT now();
ALTER TABLE public.gifts ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- Safely map any legacy template keys in existing rows before adding the FK.
UPDATE public.gifts
SET template = CASE template
  WHEN 'love' THEN 'letter'
  WHEN 'thanks' THEN 'memories'
  WHEN 'success' THEN 'challenge'
  WHEN 'celebration' THEN 'birthday'
  WHEN 'classic' THEN 'surprise'
  ELSE template
END
WHERE template IN ('love', 'thanks', 'success', 'celebration', 'classic');

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gifts_token_unique') THEN
    ALTER TABLE public.gifts ADD CONSTRAINT gifts_token_unique UNIQUE (token);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gifts_library_id_fkey') THEN
    ALTER TABLE public.gifts
      ADD CONSTRAINT gifts_library_id_fkey
      FOREIGN KEY (library_id) REFERENCES public.commercial_libraries(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gifts_template_fkey')
     AND NOT EXISTS (SELECT 1 FROM public.gifts g WHERE NOT EXISTS (SELECT 1 FROM public.templates t WHERE t.id = g.template)) THEN
    ALTER TABLE public.gifts
      ADD CONSTRAINT gifts_template_fkey
      FOREIGN KEY (template) REFERENCES public.templates(id) ON UPDATE CASCADE ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gifts_status_check') THEN
    ALTER TABLE public.gifts ADD CONSTRAINT gifts_status_check
      CHECK (status IN ('draft', 'published', 'archived'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gifts_effect_check') THEN
    ALTER TABLE public.gifts ADD CONSTRAINT gifts_effect_check
      CHECK (effect IN ('confetti', 'hearts', 'stars'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gifts_token_length_check') THEN
    ALTER TABLE public.gifts ADD CONSTRAINT gifts_token_length_check
      CHECK (char_length(token) BETWEEN 16 AND 128);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gifts_names_check') THEN
    ALTER TABLE public.gifts ADD CONSTRAINT gifts_names_check
      CHECK (char_length(btrim(recipient_name)) BETWEEN 2 AND 80 AND char_length(btrim(sender_name)) BETWEEN 2 AND 80);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gifts_message_check') THEN
    ALTER TABLE public.gifts ADD CONSTRAINT gifts_message_check
      CHECK (char_length(btrim(message)) BETWEEN 10 AND 2000);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gifts_reply_length_check') THEN
    ALTER TABLE public.gifts ADD CONSTRAINT gifts_reply_length_check
      CHECK (char_length(reply) <= 280);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gifts_surprise_url_check') THEN
    ALTER TABLE public.gifts ADD CONSTRAINT gifts_surprise_url_check
      CHECK (surprise_url = '' OR surprise_url ~* '^https?://');
  END IF;
END $$;

-- 2.9 Published Gift Links (روابط الهدايا المنشورة وتتبع فتحها)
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

-- Backfill gift_links safely for any pre-existing gifts.
INSERT INTO public.gift_links (gift_id, user_id, token, is_active, open_count, last_opened_at, created_at)
SELECT
  g.id,
  g.user_id,
  g.token,
  (g.status = 'published'),
  CASE WHEN g.opened_at IS NOT NULL THEN 1 ELSE 0 END,
  g.opened_at,
  g.created_at
FROM public.gifts g
ON CONFLICT (token) DO NOTHING;

-- 2.10 Media Assets (Supabase Storage; Catbox rows retained for legacy links only)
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
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT media_assets_provider_check CHECK (provider IN ('supabase', 'catbox', 'external', 'legacy_local')),
  CONSTRAINT media_assets_url_check CHECK (url ~* '^https?://' OR url LIKE '/api/media/%' OR url LIKE '/uploads/%'),
  CONSTRAINT media_assets_sha256_check CHECK (sha256_hash ~ '^[a-f0-9]{64}$'),
  CONSTRAINT media_assets_mime_check CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif')),
  CONSTRAINT media_assets_size_check CHECK (size_bytes > 0 AND size_bytes <= 209715200),
  CONSTRAINT media_assets_purpose_check CHECK (purpose IN ('gift_photo', 'memory_photo', 'customization_photo', 'template_cover', 'library_asset', 'avatar')),
  CONSTRAINT media_assets_status_check CHECK (status IN ('active', 'deleted'))
);

-- 2.11 Orders & Purchases (الطلبات والمشتريات)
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
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orders_status_check CHECK (status IN ('pending', 'paid', 'failed', 'cancelled', 'refunded')),
  CONSTRAINT orders_amounts_check CHECK (
    subtotal_cents >= 0
    AND discount_cents >= 0
    AND total_cents >= 0
    AND total_cents = GREATEST(0, subtotal_cents - discount_cents)
  ),
  CONSTRAINT orders_currency_check CHECK (currency ~ '^[A-Z]{3}$')
);

-- 2.12 Order Items (عناصر الطلبات)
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
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_items_type_check CHECK (item_type IN ('template', 'commercial_library', 'gift_upgrade', 'plan')),
  CONSTRAINT order_items_qty_check CHECK (quantity >= 1),
  CONSTRAINT order_items_price_check CHECK (
    unit_price_cents >= 0
    AND total_cents >= 0
    AND total_cents = quantity * unit_price_cents
  )
);

-- 2.13 User Entitlements (القوالب والمكتبات التجارية المشتراة/المفعّلة للمستخدم)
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

-- -----------------------------------------------------------------------------
-- 3. Indexes
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS users_auth_user_idx ON public.users (auth_user_id) WHERE auth_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS users_role_idx ON public.users (role);

CREATE INDEX IF NOT EXISTS sessions_user_idx ON public.sessions (user_id);
CREATE INDEX IF NOT EXISTS sessions_expires_idx ON public.sessions (expires_at);

CREATE INDEX IF NOT EXISTS template_categories_active_sort_idx ON public.template_categories (is_active, sort_order);

CREATE INDEX IF NOT EXISTS commercial_libraries_owner_idx ON public.commercial_libraries (owner_id);
CREATE INDEX IF NOT EXISTS commercial_libraries_public_idx ON public.commercial_libraries (is_public, is_active);

CREATE INDEX IF NOT EXISTS templates_category_idx ON public.templates (category_id);
CREATE INDEX IF NOT EXISTS templates_library_idx ON public.templates (library_id);
CREATE INDEX IF NOT EXISTS templates_active_sort_idx ON public.templates (is_active, sort_order);

CREATE INDEX IF NOT EXISTS library_items_library_idx ON public.library_items (library_id, sort_order);
CREATE INDEX IF NOT EXISTS library_items_template_idx ON public.library_items (template_id) WHERE template_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS gifts_user_idx ON public.gifts (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS gifts_template_idx ON public.gifts (template);
CREATE INDEX IF NOT EXISTS gifts_status_idx ON public.gifts (status);
CREATE INDEX IF NOT EXISTS gifts_library_idx ON public.gifts (library_id) WHERE library_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS gift_links_gift_idx ON public.gift_links (gift_id);
CREATE INDEX IF NOT EXISTS gift_links_user_idx ON public.gift_links (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS gift_links_active_token_idx ON public.gift_links (token) WHERE is_active = true;

CREATE UNIQUE INDEX IF NOT EXISTS media_assets_user_hash_uidx ON public.media_assets (user_id, sha256_hash);
CREATE INDEX IF NOT EXISTS media_assets_hash_active_idx ON public.media_assets (sha256_hash) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS media_assets_user_created_idx ON public.media_assets (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS media_assets_gift_idx ON public.media_assets (gift_id) WHERE gift_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS media_assets_library_idx ON public.media_assets (library_id) WHERE library_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS media_assets_file_key_idx ON public.media_assets (provider_file_key) WHERE provider_file_key <> '';

CREATE INDEX IF NOT EXISTS orders_user_created_idx ON public.orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_status_idx ON public.orders (status);
CREATE INDEX IF NOT EXISTS order_items_order_idx ON public.order_items (order_id);
CREATE INDEX IF NOT EXISTS order_items_template_idx ON public.order_items (template_id) WHERE template_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS order_items_library_idx ON public.order_items (library_id) WHERE library_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS user_entitlements_user_idx ON public.user_entitlements (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS user_entitlements_user_template_uidx
  ON public.user_entitlements (user_id, template_id) WHERE template_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS user_entitlements_user_library_uidx
  ON public.user_entitlements (user_id, library_id) WHERE library_id IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 4. Helper Functions & Triggers
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Resolves the current Supabase Auth user to public.users.id (works for both new
-- Supabase Auth users and legacy accounts linked via auth_user_id).
CREATE OR REPLACE FUNCTION public.current_app_user_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.id
  FROM public.users u
  WHERE auth.uid() IS NOT NULL
    AND (u.auth_user_id = auth.uid() OR u.id = auth.uid())
    AND u.is_active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users u
    WHERE auth.uid() IS NOT NULL
      AND (u.auth_user_id = auth.uid() OR u.id = auth.uid())
      AND u.role = 'admin'
      AND u.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_merchant_or_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users u
    WHERE auth.uid() IS NOT NULL
      AND (u.auth_user_id = auth.uid() OR u.id = auth.uid())
      AND u.role IN ('merchant', 'admin')
      AND u.is_active = true
  );
$$;

-- Prevents non-admin clients from escalating their own role or altering identity fields.
CREATE OR REPLACE FUNCTION public.prevent_user_privilege_escalation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user NOT IN ('postgres', 'service_role', 'supabase_admin') AND NOT public.is_admin() THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id
       OR NEW.email IS DISTINCT FROM OLD.email
       OR NEW.role IS DISTINCT FROM OLD.role
       OR NEW.is_active IS DISTINCT FROM OLD.is_active THEN
      RAISE EXCEPTION 'Insufficient privileges to modify protected user fields'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Keeps public.gift_links synchronized whenever a gift is inserted or its status/token changes.
CREATE OR REPLACE FUNCTION public.sync_gift_link()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.gift_links (gift_id, user_id, token, is_active, created_at)
    VALUES (NEW.id, NEW.user_id, NEW.token, (NEW.status = 'published'), NEW.created_at)
    ON CONFLICT (token) DO UPDATE
      SET is_active = EXCLUDED.is_active;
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
END;
$$;

-- Automatically syncs new Supabase Auth signups (including Google OAuth) into public.users.
CREATE OR REPLACE FUNCTION public.handle_new_supabase_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
  v_name text;
  v_avatar text;
BEGIN
  v_email := lower(btrim(COALESCE(NEW.email, '')));
  IF v_email = '' THEN
    RETURN NEW;
  END IF;
  v_name := btrim(COALESCE(
    NULLIF(btrim(NEW.raw_user_meta_data ->> 'name'), ''),
    NULLIF(btrim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    split_part(v_email, '@', 1)
  ));
  IF char_length(v_name) < 2 THEN
    v_name := 'مستخدم';
  END IF;
  v_name := left(v_name, 120);

  v_avatar := btrim(COALESCE(
    NULLIF(btrim(NEW.raw_user_meta_data ->> 'avatar_url'), ''),
    NULLIF(btrim(NEW.raw_user_meta_data ->> 'picture'), ''),
    ''
  ));
  IF v_avatar !~* '^https?://' OR char_length(v_avatar) > 1500 THEN
    v_avatar := '';
  END IF;

  INSERT INTO public.users (id, auth_user_id, email, name, password_hash, role, avatar_url, is_active)
  VALUES (NEW.id, NEW.id, v_email, v_name, NULL, 'user', v_avatar, true)
  ON CONFLICT (email) DO UPDATE
    SET auth_user_id = COALESCE(public.users.auth_user_id, EXCLUDED.auth_user_id),
        avatar_url = CASE WHEN public.users.avatar_url = '' AND EXCLUDED.avatar_url <> '' THEN EXCLUDED.avatar_url ELSE public.users.avatar_url END,
        updated_at = now();

  RETURN NEW;
END;
$$;

-- Attach triggers idempotently.
DROP TRIGGER IF EXISTS trg_users_updated_at ON public.users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_users_protect_fields ON public.users;
CREATE TRIGGER trg_users_protect_fields
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.prevent_user_privilege_escalation();

DROP TRIGGER IF EXISTS trg_template_categories_updated_at ON public.template_categories;
CREATE TRIGGER trg_template_categories_updated_at
  BEFORE UPDATE ON public.template_categories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_commercial_libraries_updated_at ON public.commercial_libraries;
CREATE TRIGGER trg_commercial_libraries_updated_at
  BEFORE UPDATE ON public.commercial_libraries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_templates_updated_at ON public.templates;
CREATE TRIGGER trg_templates_updated_at
  BEFORE UPDATE ON public.templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_gifts_updated_at ON public.gifts;
CREATE TRIGGER trg_gifts_updated_at
  BEFORE UPDATE ON public.gifts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_gifts_sync_link ON public.gifts;
CREATE TRIGGER trg_gifts_sync_link
  AFTER INSERT OR UPDATE OF token, status ON public.gifts
  FOR EACH ROW EXECUTE FUNCTION public.sync_gift_link();

DROP TRIGGER IF EXISTS trg_orders_updated_at ON public.orders;
CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'auth' AND table_name = 'users'
  ) THEN
    EXECUTE 'DROP TRIGGER IF EXISTS on_auth_user_created_farohaa ON auth.users';
    EXECUTE 'CREATE TRIGGER on_auth_user_created_farohaa
      AFTER INSERT ON auth.users
      FOR EACH ROW EXECUTE FUNCTION public.handle_new_supabase_user()';
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 5. Secure Token-Based Public Gift RPCs (no direct anonymous SELECT on gifts)
-- -----------------------------------------------------------------------------

-- Returns only public-safe envelope metadata. Never returns message, surprise_url, config, or user_id.
CREATE OR REPLACE FUNCTION public.get_gift_preview_by_token(p_token text)
RETURNS TABLE (
  token text,
  template text,
  recipient_name text,
  sender_name text,
  occasion text,
  effect text,
  unlock_at timestamptz,
  is_locked boolean,
  is_opened boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    g.token,
    g.template,
    g.recipient_name,
    g.sender_name,
    g.occasion,
    g.effect,
    g.unlock_at,
    (g.unlock_at IS NOT NULL AND g.unlock_at > now()) AS is_locked,
    (g.opened_at IS NOT NULL) AS is_opened
  FROM public.gifts g
  LEFT JOIN public.gift_links gl ON gl.gift_id = g.id AND gl.token = g.token
  WHERE g.token = p_token
    AND g.status = 'published'
    AND (gl.id IS NULL OR (gl.is_active = true AND (gl.expires_at IS NULL OR gl.expires_at > now())))
  LIMIT 1;
$$;

-- Unlocks and returns the private message/config only after unlock_at has passed.
CREATE OR REPLACE FUNCTION public.open_gift_by_token(p_token text)
RETURNS TABLE (
  result_status text,
  message text,
  surprise_url text,
  config jsonb,
  unlock_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_gift public.gifts%ROWTYPE;
  v_link_ok boolean;
BEGIN
  SELECT g.* INTO v_gift
  FROM public.gifts g
  WHERE g.token = p_token AND g.status = 'published'
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::text, NULL::text, NULL::jsonb, NULL::timestamptz;
    RETURN;
  END IF;

  SELECT COALESCE(bool_and(gl.is_active AND (gl.expires_at IS NULL OR gl.expires_at > now())), true)
  INTO v_link_ok
  FROM public.gift_links gl
  WHERE gl.gift_id = v_gift.id AND gl.token = p_token;

  IF NOT v_link_ok THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::text, NULL::text, NULL::jsonb, NULL::timestamptz;
    RETURN;
  END IF;

  IF v_gift.unlock_at IS NOT NULL AND v_gift.unlock_at > now() THEN
    RETURN QUERY SELECT 'locked'::text, NULL::text, NULL::text, NULL::jsonb, v_gift.unlock_at;
    RETURN;
  END IF;

  UPDATE public.gifts
  SET opened_at = COALESCE(opened_at, now())
  WHERE id = v_gift.id;

  UPDATE public.gift_links
  SET open_count = open_count + 1, last_opened_at = now()
  WHERE gift_id = v_gift.id AND token = p_token;

  RETURN QUERY SELECT 'ok'::text, v_gift.message, v_gift.surprise_url, v_gift.config, v_gift.unlock_at;
END;
$$;

-- Records a recipient reaction and short reply on an already-opened gift.
CREATE OR REPLACE FUNCTION public.react_to_gift_by_token(
  p_token text,
  p_reaction text,
  p_reply text DEFAULT ''
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
  v_opened_at timestamptz;
BEGIN
  IF p_reaction NOT IN ('😍', '🥹', '😂', '🔥', '🙏') THEN
    RETURN 'invalid_reaction';
  END IF;

  SELECT id, opened_at INTO v_id, v_opened_at
  FROM public.gifts
  WHERE token = p_token AND status = 'published'
  LIMIT 1;

  IF v_id IS NULL THEN
    RETURN 'not_found';
  END IF;

  IF v_opened_at IS NULL THEN
    RETURN 'not_opened';
  END IF;

  UPDATE public.gifts
  SET reaction = p_reaction,
      reply = left(btrim(COALESCE(p_reply, '')), 280),
      replied_at = now()
  WHERE id = v_id;

  RETURN 'ok';
END;
$$;

-- -----------------------------------------------------------------------------
-- 6. Row Level Security (RLS) Policies
-- -----------------------------------------------------------------------------
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.template_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commercial_libraries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.library_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gift_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_entitlements ENABLE ROW LEVEL SECURITY;

-- 6.1 users
DROP POLICY IF EXISTS users_select_own_or_admin ON public.users;
CREATE POLICY users_select_own_or_admin ON public.users
  FOR SELECT TO authenticated
  USING (
    id = (SELECT public.current_app_user_id())
    OR (SELECT public.is_admin())
  );

DROP POLICY IF EXISTS users_insert_self ON public.users;
CREATE POLICY users_insert_self ON public.users
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) IS NOT NULL
    AND (auth_user_id = (SELECT auth.uid()) OR (auth_user_id IS NULL AND id = (SELECT auth.uid())))
    AND role = 'user'
  );

DROP POLICY IF EXISTS users_update_own_or_admin ON public.users;
CREATE POLICY users_update_own_or_admin ON public.users
  FOR UPDATE TO authenticated
  USING (
    id = (SELECT public.current_app_user_id())
    OR (SELECT public.is_admin())
  )
  WITH CHECK (
    id = (SELECT public.current_app_user_id())
    OR (SELECT public.is_admin())
  );

-- 6.2 sessions (strictly backend / service_role only — no policies for anon/authenticated)
DROP POLICY IF EXISTS sessions_service_role_only ON public.sessions;
CREATE POLICY sessions_service_role_only ON public.sessions
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

-- 6.3 template_categories
DROP POLICY IF EXISTS template_categories_select_active ON public.template_categories;
CREATE POLICY template_categories_select_active ON public.template_categories
  FOR SELECT TO anon, authenticated
  USING (is_active = true OR (SELECT public.is_admin()));

DROP POLICY IF EXISTS template_categories_admin_manage ON public.template_categories;
CREATE POLICY template_categories_admin_manage ON public.template_categories
  FOR ALL TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

-- 6.4 commercial_libraries
DROP POLICY IF EXISTS commercial_libraries_select ON public.commercial_libraries;
CREATE POLICY commercial_libraries_select ON public.commercial_libraries
  FOR SELECT TO anon, authenticated
  USING (
    (is_public = true AND is_active = true)
    OR owner_id = (SELECT public.current_app_user_id())
    OR (SELECT public.is_admin())
    OR EXISTS (
      SELECT 1 FROM public.user_entitlements ue
      WHERE ue.user_id = (SELECT public.current_app_user_id())
        AND ue.library_id = commercial_libraries.id
        AND (ue.expires_at IS NULL OR ue.expires_at > now())
    )
  );

DROP POLICY IF EXISTS commercial_libraries_insert ON public.commercial_libraries;
CREATE POLICY commercial_libraries_insert ON public.commercial_libraries
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.is_merchant_or_admin())
    AND (owner_id = (SELECT public.current_app_user_id()) OR (SELECT public.is_admin()))
  );

DROP POLICY IF EXISTS commercial_libraries_update ON public.commercial_libraries;
CREATE POLICY commercial_libraries_update ON public.commercial_libraries
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT public.current_app_user_id()) OR (SELECT public.is_admin()))
  WITH CHECK (owner_id = (SELECT public.current_app_user_id()) OR (SELECT public.is_admin()));

DROP POLICY IF EXISTS commercial_libraries_delete ON public.commercial_libraries;
CREATE POLICY commercial_libraries_delete ON public.commercial_libraries
  FOR DELETE TO authenticated
  USING (owner_id = (SELECT public.current_app_user_id()) OR (SELECT public.is_admin()));

-- 6.5 templates
DROP POLICY IF EXISTS templates_select_active ON public.templates;
CREATE POLICY templates_select_active ON public.templates
  FOR SELECT TO anon, authenticated
  USING (is_active = true OR (SELECT public.is_admin()));

DROP POLICY IF EXISTS templates_admin_manage ON public.templates;
CREATE POLICY templates_admin_manage ON public.templates
  FOR ALL TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

-- 6.6 library_items
DROP POLICY IF EXISTS library_items_select ON public.library_items;
CREATE POLICY library_items_select ON public.library_items
  FOR SELECT TO anon, authenticated
  USING (
    is_active = true
    AND EXISTS (
      SELECT 1 FROM public.commercial_libraries cl
      WHERE cl.id = library_items.library_id
        AND (
          (cl.is_public = true AND cl.is_active = true)
          OR cl.owner_id = (SELECT public.current_app_user_id())
          OR (SELECT public.is_admin())
          OR EXISTS (
            SELECT 1 FROM public.user_entitlements ue
            WHERE ue.user_id = (SELECT public.current_app_user_id())
              AND ue.library_id = cl.id
              AND (ue.expires_at IS NULL OR ue.expires_at > now())
          )
        )
    )
  );

DROP POLICY IF EXISTS library_items_manage_owner_or_admin ON public.library_items;
CREATE POLICY library_items_manage_owner_or_admin ON public.library_items
  FOR ALL TO authenticated
  USING (
    (SELECT public.is_admin())
    OR EXISTS (
      SELECT 1 FROM public.commercial_libraries cl
      WHERE cl.id = library_items.library_id
        AND cl.owner_id = (SELECT public.current_app_user_id())
    )
  )
  WITH CHECK (
    (SELECT public.is_admin())
    OR EXISTS (
      SELECT 1 FROM public.commercial_libraries cl
      WHERE cl.id = library_items.library_id
        AND cl.owner_id = (SELECT public.current_app_user_id())
    )
  );

-- 6.7 gifts (private by default — recipients access via token RPCs above)
DROP POLICY IF EXISTS gifts_select_own_or_admin ON public.gifts;
CREATE POLICY gifts_select_own_or_admin ON public.gifts
  FOR SELECT TO authenticated
  USING (user_id = (SELECT public.current_app_user_id()) OR (SELECT public.is_admin()));

DROP POLICY IF EXISTS gifts_insert_own ON public.gifts;
CREATE POLICY gifts_insert_own ON public.gifts
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT public.current_app_user_id()));

DROP POLICY IF EXISTS gifts_update_own_or_admin ON public.gifts;
CREATE POLICY gifts_update_own_or_admin ON public.gifts
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT public.current_app_user_id()) OR (SELECT public.is_admin()))
  WITH CHECK (user_id = (SELECT public.current_app_user_id()) OR (SELECT public.is_admin()));

DROP POLICY IF EXISTS gifts_delete_own_or_admin ON public.gifts;
CREATE POLICY gifts_delete_own_or_admin ON public.gifts
  FOR DELETE TO authenticated
  USING (user_id = (SELECT public.current_app_user_id()) OR (SELECT public.is_admin()));

-- 6.8 gift_links
DROP POLICY IF EXISTS gift_links_select_own_or_admin ON public.gift_links;
CREATE POLICY gift_links_select_own_or_admin ON public.gift_links
  FOR SELECT TO authenticated
  USING (user_id = (SELECT public.current_app_user_id()) OR (SELECT public.is_admin()));

DROP POLICY IF EXISTS gift_links_insert_own ON public.gift_links;
CREATE POLICY gift_links_insert_own ON public.gift_links
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT public.current_app_user_id())
    AND EXISTS (
      SELECT 1 FROM public.gifts g
      WHERE g.id = gift_links.gift_id AND g.user_id = (SELECT public.current_app_user_id())
    )
  );

DROP POLICY IF EXISTS gift_links_update_own_or_admin ON public.gift_links;
CREATE POLICY gift_links_update_own_or_admin ON public.gift_links
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT public.current_app_user_id()) OR (SELECT public.is_admin()))
  WITH CHECK (user_id = (SELECT public.current_app_user_id()) OR (SELECT public.is_admin()));

DROP POLICY IF EXISTS gift_links_delete_own_or_admin ON public.gift_links;
CREATE POLICY gift_links_delete_own_or_admin ON public.gift_links
  FOR DELETE TO authenticated
  USING (user_id = (SELECT public.current_app_user_id()) OR (SELECT public.is_admin()));

-- 6.9 media_assets
DROP POLICY IF EXISTS media_assets_select_own_or_admin ON public.media_assets;
CREATE POLICY media_assets_select_own_or_admin ON public.media_assets
  FOR SELECT TO authenticated
  USING (user_id = (SELECT public.current_app_user_id()) OR (SELECT public.is_admin()));

DROP POLICY IF EXISTS media_assets_insert_own ON public.media_assets;
CREATE POLICY media_assets_insert_own ON public.media_assets
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT public.current_app_user_id())
    AND (
      gift_id IS NULL
      OR EXISTS (SELECT 1 FROM public.gifts g WHERE g.id = media_assets.gift_id AND g.user_id = (SELECT public.current_app_user_id()))
    )
    AND (
      library_id IS NULL
      OR EXISTS (SELECT 1 FROM public.commercial_libraries cl WHERE cl.id = media_assets.library_id AND cl.owner_id = (SELECT public.current_app_user_id()))
    )
  );

DROP POLICY IF EXISTS media_assets_update_own_or_admin ON public.media_assets;
CREATE POLICY media_assets_update_own_or_admin ON public.media_assets
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT public.current_app_user_id()) OR (SELECT public.is_admin()))
  WITH CHECK (user_id = (SELECT public.current_app_user_id()) OR (SELECT public.is_admin()));

DROP POLICY IF EXISTS media_assets_delete_own_or_admin ON public.media_assets;
CREATE POLICY media_assets_delete_own_or_admin ON public.media_assets
  FOR DELETE TO authenticated
  USING (user_id = (SELECT public.current_app_user_id()) OR (SELECT public.is_admin()));

-- 6.10 orders (users may view own & create pending; only admin/service_role updates payment state)
DROP POLICY IF EXISTS orders_select_own_or_admin ON public.orders;
CREATE POLICY orders_select_own_or_admin ON public.orders
  FOR SELECT TO authenticated
  USING (user_id = (SELECT public.current_app_user_id()) OR (SELECT public.is_admin()));

DROP POLICY IF EXISTS orders_insert_own_pending ON public.orders;
CREATE POLICY orders_insert_own_pending ON public.orders
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT public.current_app_user_id())
    AND status = 'pending'
    AND paid_at IS NULL
  );

DROP POLICY IF EXISTS orders_update_admin_only ON public.orders;
CREATE POLICY orders_update_admin_only ON public.orders
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

-- 6.11 order_items
DROP POLICY IF EXISTS order_items_select_own_or_admin ON public.order_items;
CREATE POLICY order_items_select_own_or_admin ON public.order_items
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_admin())
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_items.order_id AND o.user_id = (SELECT public.current_app_user_id())
    )
  );

DROP POLICY IF EXISTS order_items_insert_own_pending ON public.order_items;
CREATE POLICY order_items_insert_own_pending ON public.order_items
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_items.order_id
        AND o.user_id = (SELECT public.current_app_user_id())
        AND o.status = 'pending'
    )
  );

-- 6.12 user_entitlements (read own; write strictly by admin/service_role after payment confirmation)
DROP POLICY IF EXISTS user_entitlements_select_own_or_admin ON public.user_entitlements;
CREATE POLICY user_entitlements_select_own_or_admin ON public.user_entitlements
  FOR SELECT TO authenticated
  USING (user_id = (SELECT public.current_app_user_id()) OR (SELECT public.is_admin()));

DROP POLICY IF EXISTS user_entitlements_admin_manage ON public.user_entitlements;
CREATE POLICY user_entitlements_admin_manage ON public.user_entitlements
  FOR ALL TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

-- -----------------------------------------------------------------------------
-- 7. Role Grants (least-privilege access; password_hash hidden from API roles)
-- -----------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

REVOKE ALL ON public.users FROM anon, authenticated;
GRANT SELECT (id, auth_user_id, email, name, role, avatar_url, is_active, created_at, updated_at)
  ON public.users TO authenticated;
GRANT INSERT (id, auth_user_id, email, name, avatar_url, role)
  ON public.users TO authenticated;
GRANT UPDATE (name, avatar_url, role, is_active, updated_at)
  ON public.users TO authenticated;
GRANT ALL ON public.users TO service_role;

REVOKE ALL ON public.sessions FROM anon, authenticated;
GRANT ALL ON public.sessions TO service_role;

REVOKE ALL ON public.template_categories FROM anon, authenticated;
GRANT SELECT ON public.template_categories TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.template_categories TO authenticated;
GRANT ALL ON public.template_categories TO service_role;

REVOKE ALL ON public.commercial_libraries FROM anon, authenticated;
GRANT SELECT ON public.commercial_libraries TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.commercial_libraries TO authenticated;
GRANT ALL ON public.commercial_libraries TO service_role;

REVOKE ALL ON public.templates FROM anon, authenticated;
GRANT SELECT ON public.templates TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.templates TO authenticated;
GRANT ALL ON public.templates TO service_role;

REVOKE ALL ON public.library_items FROM anon, authenticated;
GRANT SELECT ON public.library_items TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.library_items TO authenticated;
GRANT ALL ON public.library_items TO service_role;

REVOKE ALL ON public.gifts FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.gifts TO authenticated;
GRANT ALL ON public.gifts TO service_role;

REVOKE ALL ON public.gift_links FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.gift_links TO authenticated;
GRANT ALL ON public.gift_links TO service_role;

REVOKE ALL ON public.media_assets FROM anon, authenticated;
-- Image metadata and signed-object paths are written only by the authorized backend.
GRANT SELECT ON public.media_assets TO authenticated;
GRANT ALL ON public.media_assets TO service_role;

REVOKE ALL ON public.orders FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.orders TO authenticated;
GRANT ALL ON public.orders TO service_role;

REVOKE ALL ON public.order_items FROM anon, authenticated;
GRANT SELECT, INSERT ON public.order_items TO authenticated;
GRANT ALL ON public.order_items TO service_role;

REVOKE ALL ON public.user_entitlements FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_entitlements TO authenticated;
GRANT ALL ON public.user_entitlements TO service_role;

-- RPC function execution grants
REVOKE ALL ON FUNCTION public.get_gift_preview_by_token(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_gift_preview_by_token(text) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.open_gift_by_token(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.open_gift_by_token(text) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.react_to_gift_by_token(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.react_to_gift_by_token(text, text, text) TO anon, authenticated, service_role;

-- Christmas Magic catalog release (legacy gifts and rows preserved).
INSERT INTO public.template_categories (slug, name_ar, description, icon, sort_order, is_active)
VALUES ('christmas', 'سحر الكريسماس', 'ليلة شتوية تفاعلية ورسالة سانتا ومفاجأة خاصة.', '🎄', 0, true)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.templates (
  id, category_id, name, tagline, description, emoji, occasion, default_effect,
  page_bg, primary_color, accent_color, soft_color, closed_cta, stage_hint,
  features, default_config, is_free, price_cents, currency, is_active, sort_order
) VALUES (
  'christmas',
  (SELECT id FROM public.template_categories WHERE slug = 'christmas'),
  'سحر الكريسماس',
  'Christmas Magic · ليلة مليانة مفاجآت',
  'ليلة شتوية سينمائية: شجرة مضيئة، رسالة من سانتا، صندوق ثلاثي الأبعاد، وأمنية للسنة الجديدة.',
  '🎄', 'الكريسماس', 'stars',
  'linear-gradient(155deg,#edf2e7 0%,#f6f1e7 55%,#eadcf6 100%)',
  '#FF5A36', '#D9FF4F', '#F6F1E7',
  'افتح مفاجأتك', 'اكتشف رسالة سانتا، ثم افتح هديتك وأضئ أمنيتك',
  '["ليلة ثلجية وشجرة مضيئة","ظرف سانتا التفاعلي","صندوق مفاجأة ثلاثي الأبعاد","أمنية السنة الجديدة"]'::jsonb,
  '{"christmasMessage":"","newYearWish":"","closing":"","photoUrl":"","photos":[]}'::jsonb,
  true, 0, 'EGP', true, 0
)
ON CONFLICT (id) DO UPDATE
SET is_active = true, is_free = true, price_cents = 0, sort_order = 0;

-- Retire only the old built-in templates from NEW gift selection, not published gifts.
-- Existing commercial/third-party rows are untouched.
UPDATE public.templates SET is_active = false
WHERE id IN ('birthday','letter','memories','challenge','surprise','love','thanks','success','classic','celebration')
  AND is_free = true AND is_active = true;

COMMIT;
