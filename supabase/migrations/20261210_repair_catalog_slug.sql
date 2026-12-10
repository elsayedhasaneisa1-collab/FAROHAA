-- =============================================================================
-- FAROHAA repair migration — fix template_categories slug error (2026-12-10)
-- -----------------------------------------------------------------------------
-- Run this in the Supabase SQL Editor if the full schema.sql reported:
--   ERROR: 42703: column "slug" of relation "template_categories" does not exist
-- It is non-destructive and safe to re-run. It upgrades an older catalog table
-- in place, then seeds the six free templates used by the current FAROHAA app.
-- =============================================================================

BEGIN;

-- 2.7 Catalog seed: six free FAROHAA templates (five premium identities + Christmas).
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
ALTER TABLE public.templates ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

INSERT INTO public.template_categories (slug, name_ar, description, icon, sort_order, is_active)
VALUES ('premium', 'قوالب فرحة المميزة', 'خمسة قوالب مجانية بهويات بصرية مختلفة + الكريسماس', '✨', 1, true)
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
 true,0,'EGP',true,6)
ON CONFLICT (id) DO UPDATE SET
  category_id = EXCLUDED.category_id, name = EXCLUDED.name, tagline = EXCLUDED.tagline,
  description = EXCLUDED.description, emoji = EXCLUDED.emoji, occasion = EXCLUDED.occasion,
  default_effect = EXCLUDED.default_effect, page_bg = EXCLUDED.page_bg,
  primary_color = EXCLUDED.primary_color, accent_color = EXCLUDED.accent_color, soft_color = EXCLUDED.soft_color,
  closed_cta = EXCLUDED.closed_cta, stage_hint = EXCLUDED.stage_hint, features = EXCLUDED.features,
  default_config = EXCLUDED.default_config, is_free = EXCLUDED.is_free, price_cents = EXCLUDED.price_cents,
  currency = EXCLUDED.currency, is_active = EXCLUDED.is_active, sort_order = EXCLUDED.sort_order, updated_at = now();

COMMIT;
