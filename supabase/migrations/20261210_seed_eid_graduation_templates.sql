-- Add the original Eid and graduation gift experiences to the shared catalog.
-- Run after the base schema / 20261210_repair_catalog_slug.sql migration.
-- Safe to re-run: inserts only missing catalog rows and never updates gifts or
-- replaces an existing admin-managed template definition.

BEGIN;

INSERT INTO public.template_categories (slug, name_ar, description, icon, sort_order, is_active)
VALUES ('premium', 'قوالب فرحة المميزة', 'قوالب أصلية بهويات متنوعة للهدايا الشخصية', '✨', 1, true)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.templates (
  id, category_id, name, tagline, description, emoji, occasion, default_effect,
  page_bg, primary_color, accent_color, soft_color, closed_cta, stage_hint,
  features, default_config, is_free, price_cents, currency, is_active, sort_order
) VALUES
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

COMMIT;
