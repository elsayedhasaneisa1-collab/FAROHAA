-- =============================================================================
-- FAROHAA — FULL RESET + FRESH SCHEMA + OWNER ACCOUNT (one-shot script)
-- Generated for the incident: "all SQL failed / template_categories slug missing".
--
-- HOW TO RUN:
--   Supabase Dashboard -> SQL Editor -> New query -> paste THIS whole file -> Run.
--   Or with psql:  psql "$DATABASE_URL" -f supabase/RESET_FAROHAA.sql
--
-- WARNING: This DROPS and recreates the public schema, deleting ALL FAROHAA data,
-- users, gifts, templates and logs in this database. It does NOT touch Supabase's
-- own auth/storage internal schemas/roles. Re-runnable (the owner upsert is safe).
--
-- OWNER LOGIN (the app's existing email+password / scrypt sessions):
--   Email:    owner@farohaa.app
--   Password: Farha#Owner2026!
-- After logging in open /owner. Change the password from the app when available.
-- =============================================================================

BEGIN;

-- 1) Clean the application schema completely (Supabase-safe).
DROP SCHEMA IF EXISTS public CASCADE;
CREATE SCHEMA public;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Minimal auth.uid() stub for plain PostgreSQL. On Supabase the real auth schema/function
-- already exists, so this is skipped and GoTrue's auth.uid() is preserved.
CREATE SCHEMA IF NOT EXISTS auth;
DO $auth_bootstrap$
BEGIN
  IF to_regprocedure('auth.uid()') IS NULL THEN
    CREATE FUNCTION auth.uid() RETURNS uuid
    LANGUAGE sql STABLE
    AS $auth_stub$
      SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $auth_stub$;
  END IF;
END
$auth_bootstrap$;

DO $$
BEGIN
  EXECUTE 'GRANT ALL ON SCHEMA public TO postgres';
  EXECUTE 'GRANT USAGE ON SCHEMA public TO anon';
  EXECUTE 'GRANT USAGE ON SCHEMA public TO authenticated';
  EXECUTE 'GRANT USAGE ON SCHEMA public TO service_role';
EXCEPTION WHEN undefined_object THEN
  -- Plain PostgreSQL without Supabase roles: create the roles used by the app tests.
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
  GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
END $$;

GRANT ALL ON SCHEMA public TO postgres;
GRANT ALL ON ALL TABLES IN SCHEMA public TO postgres;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO postgres;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO postgres;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO postgres;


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

-- 2.7 Catalog seed: eight free FAROHAA templates, including original Eid and graduation experiences.
-- Hardened for older/parallel installs whose catalog tables predate this shape.

-- 2.7.0 Non-destructive compatibility repair for divergent old catalog tables.
ALTER TABLE public.template_categories ADD COLUMN IF NOT EXISTS slug text;
ALTER TABLE public.template_categories ADD COLUMN IF NOT EXISTS name_ar text NOT NULL DEFAULT '';
ALTER TABLE public.template_categories ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '';
ALTER TABLE public.template_categories ADD COLUMN IF NOT EXISTS icon text NOT NULL DEFAULT '🎁';
ALTER TABLE public.template_categories ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;
ALTER TABLE public.template_categories ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

UPDATE public.template_categories
   SET slug = lower(regexp_replace(coalesce(nullif(name_ar, ''), 'category-' || id::text), '[^a-z0-9]+', '-', 'g'))
 WHERE slug IS NULL OR slug = '';

CREATE UNIQUE INDEX IF NOT EXISTS template_categories_slug_key ON public.template_categories(slug);

ALTER TABLE public.templates ADD COLUMN IF NOT EXISTS category_id uuid;
ALTER TABLE public.templates ADD COLUMN IF NOT EXISTS name text NOT NULL DEFAULT '';
ALTER TABLE public.templates ADD COLUMN IF NOT EXISTS tagline text NOT NULL DEFAULT '';
ALTER TABLE public.templates ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '';
ALTER TABLE public.templates ADD COLUMN IF NOT EXISTS emoji text NOT NULL DEFAULT '🎁';
ALTER TABLE public.templates ADD COLUMN IF NOT EXISTS occasion text NOT NULL DEFAULT 'مفاجأة';
ALTER TABLE public.templates ADD COLUMN IF NOT EXISTS default_effect text NOT NULL DEFAULT 'confetti';
ALTER TABLE public.templates ADD COLUMN IF NOT EXISTS page_bg text NOT NULL DEFAULT '';
ALTER TABLE public.templates ADD COLUMN IF NOT EXISTS primary_color text NOT NULL DEFAULT '#FF5A36';
ALTER TABLE public.templates ADD COLUMN IF NOT EXISTS accent_color text NOT NULL DEFAULT '#D9FF4F';
ALTER TABLE public.templates ADD COLUMN IF NOT EXISTS soft_color text NOT NULL DEFAULT '#FFFFFF';
ALTER TABLE public.templates ADD COLUMN IF NOT EXISTS closed_cta text NOT NULL DEFAULT 'افتح هديتك';
ALTER TABLE public.templates ADD COLUMN IF NOT EXISTS stage_hint text NOT NULL DEFAULT '';
ALTER TABLE public.templates ADD COLUMN IF NOT EXISTS features jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.templates ADD COLUMN IF NOT EXISTS default_config jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.templates ADD COLUMN IF NOT EXISTS is_free boolean NOT NULL DEFAULT true;
ALTER TABLE public.templates ADD COLUMN IF NOT EXISTS price_cents integer NOT NULL DEFAULT 0;
ALTER TABLE public.templates ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'EGP';
ALTER TABLE public.templates ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;
ALTER TABLE public.templates ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;

INSERT INTO public.template_categories (slug, name_ar, description, icon, sort_order, is_active)
VALUES ('premium', 'قوالب فرحة المميزة', 'قوالب أصلية بهويات متنوعة للهدايا الشخصية', '✨', 1, true)
ON CONFLICT (slug) DO UPDATE
  SET name_ar = EXCLUDED.name_ar, description = EXCLUDED.description, icon = EXCLUDED.icon,
      sort_order = EXCLUDED.sort_order, is_active = EXCLUDED.is_active;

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
ON CONFLICT (id) DO UPDATE SET
  category_id = EXCLUDED.category_id, name = EXCLUDED.name, tagline = EXCLUDED.tagline,
  description = EXCLUDED.description, emoji = EXCLUDED.emoji, occasion = EXCLUDED.occasion,
  default_effect = EXCLUDED.default_effect, page_bg = EXCLUDED.page_bg,
  primary_color = EXCLUDED.primary_color, accent_color = EXCLUDED.accent_color, soft_color = EXCLUDED.soft_color,
  closed_cta = EXCLUDED.closed_cta, stage_hint = EXCLUDED.stage_hint, features = EXCLUDED.features,
  default_config = EXCLUDED.default_config, is_free = EXCLUDED.is_free, price_cents = EXCLUDED.price_cents,
  currency = EXCLUDED.currency, is_active = EXCLUDED.is_active, sort_order = EXCLUDED.sort_order, updated_at = now();


-- 2.8 Gifts & Customizations (extends existing public.gifts without data loss)
CREATE TABLE IF NOT EXISTS public.gifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  template text NOT NULL DEFAULT 'christmas',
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

-- All legacy template keys are normalized to the current Christmas Magic template.
UPDATE public.gifts
SET template = 'christmas'
WHERE template IS DISTINCT FROM 'christmas';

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

-- 2.10 Media Assets (الصور المرفوعة عبر Catbox API مع منع إعادة الرفع بالـ SHA-256)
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
GRANT SELECT, INSERT, UPDATE, DELETE ON public.media_assets TO authenticated;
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


-- -----------------------------------------------------------------------------
-- 8. Catalog compatibility — the current FAROHAA catalog ships eight free
-- templates, including original Eid and graduation gift experiences.
-- Legacy gift template ids are resolved safely by src/lib/templates.ts at read
-- time, so published gifts are never rewritten or deleted by this migration.
-- -----------------------------------------------------------------------------




-- -----------------------------------------------------------------------------
-- 1. Allow the 'owner' role on public.users
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_role_check'
  ) THEN
    ALTER TABLE public.users DROP CONSTRAINT users_role_check;
  END IF;

  ALTER TABLE public.users
    ADD CONSTRAINT users_role_check
    CHECK (role IN ('user', 'merchant', 'admin', 'owner'));
END $$;

-- -----------------------------------------------------------------------------
-- 2. Owner audit trail (real operation logs shown in /owner)
-- -----------------------------------------------------------------------------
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

-- -----------------------------------------------------------------------------
-- 3. Platform settings (key/value, edited from the Owner Dashboard)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.platform_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.platform_settings (key, value) VALUES
  ('site_name', to_jsonb('فرحة ديجيتال'::text)),
  ('allow_signups', 'true'::jsonb),
  ('maintenance_mode', 'false'::jsonb),
  ('default_template', to_jsonb('royal'::text))
ON CONFLICT (key) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 4. Role helpers
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_owner()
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
      AND u.role IN ('owner', 'admin')
      AND u.is_active = true
  );
$$;

-- Grant owner role to an EXISTING account by its Auth UID.
-- Executable by database owners / service_role only (NOT anon/authenticated).
CREATE OR REPLACE FUNCTION public.make_owner(p_auth_uid uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
BEGIN
  IF p_auth_uid IS NULL THEN
    RAISE EXCEPTION 'p_auth_uid is required';
  END IF;

  UPDATE public.users
  SET role = 'owner',
      is_active = true,
      updated_at = now()
  WHERE auth_user_id = p_auth_uid OR id = p_auth_uid
  RETURNING id INTO v_user_id;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'No existing user found for Auth UID %. Sign the account up first, then run make_owner.', p_auth_uid
      USING ERRCODE = 'no_data_found';
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (v_user_id, 'owner.grant', 'user', v_user_id::text, jsonb_build_object('auth_uid', p_auth_uid));

  RETURN v_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.make_owner(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.make_owner(uuid) TO postgres, service_role;

-- -----------------------------------------------------------------------------
-- 5. Prevent privilege escalation (extend existing trigger to include owner)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_user_privilege_escalation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user NOT IN ('postgres', 'service_role', 'supabase_admin') AND NOT public.is_owner() THEN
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

-- -----------------------------------------------------------------------------
-- 6. RLS for the new Owner tables
-- -----------------------------------------------------------------------------
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS audit_logs_owner_select ON public.audit_logs;
CREATE POLICY audit_logs_owner_select ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.is_owner());

DROP POLICY IF EXISTS audit_logs_service_all ON public.audit_logs;
CREATE POLICY audit_logs_service_all ON public.audit_logs
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS platform_settings_owner_select ON public.platform_settings;
CREATE POLICY platform_settings_owner_select ON public.platform_settings
  FOR SELECT TO authenticated
  USING (public.is_owner());

DROP POLICY IF EXISTS platform_settings_owner_write ON public.platform_settings;
CREATE POLICY platform_settings_owner_write ON public.platform_settings
  FOR ALL TO authenticated
  USING (public.is_owner())
  WITH CHECK (public.is_owner());

DROP POLICY IF EXISTS platform_settings_service_all ON public.platform_settings;
CREATE POLICY platform_settings_service_all ON public.platform_settings
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

GRANT SELECT ON public.audit_logs TO authenticated;
GRANT ALL ON public.audit_logs TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.platform_settings TO authenticated;
GRANT ALL ON public.platform_settings TO service_role;


-- =============================================================================
-- Setup steps after running this migration:
--   1) Create/login the owner account normally in FAROHAA (email + password),
--      or use an existing account.
--   2) Find its Auth UID in Supabase Dashboard -> Authentication -> Users
--      (or public.users.auth_user_id / public.users.id).
--   3) Run:  SELECT public.make_owner('<that-uuid>');
--   4) Sign in at /login and open /owner.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- OWNER ACCOUNT (scrypt hash compatible with src/lib/auth.ts verifyPassword)
-- -----------------------------------------------------------------------------
INSERT INTO public.users (id, email, name, password_hash, role, avatar_url, is_active, created_at, updated_at)
VALUES (
  '00000000-0000-4000-8000-0000000000a1',
  'owner@farohaa.app',
  'المالك',
  'scrypt$e4dfc1ebc6f3f60ca34c017bc7342ea5$072ccddeb89ebab10319fa1955e4dce95864931190cded1c4dc8a8c173cc6bd0a36defa795e043e03a1cf7495d0afbfaf36a53b68cc76fcc2e8a9f511d522108',
  'owner',
  '',
  true,
  now(),
  now()
)
ON CONFLICT (email) DO UPDATE
  SET name = EXCLUDED.name,
      password_hash = EXCLUDED.password_hash,
      role = 'owner',
      is_active = true,
      updated_at = now();

COMMIT;
